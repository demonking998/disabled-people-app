#!/usr/bin/env python3
"""Build the app's built-in UK data from an OpenStreetMap extract.

Usage:
  pip install osmium
  curl -o uk.osm.pbf https://download.openstreetmap.fr/extracts/europe/united_kingdom-latest.osm.pbf
  python3 scripts/build_transit.py itm_all_gtfs.zip transit.json      # optional: bus times, see that script
  python3 scripts/build_tfl.py tfl-stationdata-detailed.zip tfl.json  # optional: TfL station access, see that script
  python3 scripts/build_bays.py bays.json                              # optional: council Blue Badge bays
  python3 scripts/build_data.py uk.osm.pbf data/osm [--transit transit.json] [--tfl tfl.json] [--bays bays.json]

Writes data/osm/index.json (list of tile keys + build date) and one
data/osm/<lat>_<lon>.json per 0.1 x 0.1 degree tile, each a list of
{type,id,lat,lon,tags} like the Overpass API returns. The app classifies them.
Run it again (e.g. monthly) to refresh the data.
"""
import json, math, os, re, sys, datetime
import osmium

KEEP = re.compile(r'^(name|amenity|tourism|leisure|shop|craft|healthcare|natural|railway|public_transport|aeroway|office|'
                  r'wheelchair|toilets:wheelchair|.*changing_place.*|centralkey|central_key|radar_key_needed|disabled|changing_table:adult|parking|parking_space|capacity|capacity:disabled|'
                  r'fee|charge|access|hearing_loop|induction_loop|elevator|addr:(housenumber|street|city|town|postcode)|'
                  r'phone|contact:phone|check_date|check_date:wheelchair|survey:date|website|contact:website|opening_hours|'
                  r'(wheelchair|toilets:wheelchair|deaf|blind):description|'
                  r'highway|aerialway|station|bus|coach|tram|train|subway|light_rail|operator|network|route_ref|naptan:AtcoCode|naptan:Indicator|'
                  r'local_ref|ref:crs|shelter|bench|tactile_paving|departures_board|passenger_information_display|toilets|'
                  r'brand|self_service|full_service)$')
SKIP_WC = ('highway', 'barrier', 'entrance', 'kerb', 'door', 'building:part')
OK = {'yes', 'designated'}


def is_transport(t):
    if t.get('naptan:Status') == 'inactive' or t.get('disused') == 'yes':
        return False
    return (t.get('highway') == 'bus_stop' or t.get('amenity') in ('bus_station', 'ferry_terminal')
            or t.get('railway') in ('station', 'halt', 'tram_stop') or t.get('public_transport') == 'station'
            or t.get('aerialway') == 'station')


def wanted(t):
    a = t.get('amenity')
    if is_transport(t):
        return True
    if t.get('wheelchair') in ('yes', 'limited', 'designated') and not any(k in t for k in SKIP_WC):
        return True
    if t.get('toilets:wheelchair') in OK:
        return True
    if a == 'parking_space' and t.get('parking_space') == 'disabled':
        return True
    if a == 'parking' and t.get('access') not in ('private', 'no'):
        return True
    if a == 'fuel' and t.get('access') not in ('private', 'no', 'customers', 'military'):
        return True
    if a == 'toilets' and t.get('access') not in ('private', 'no', 'customers'):
        return True
    if t.get('centralkey', '').lower() in ('nks', 'radar') or t.get('radar_key_needed') == 'yes':
        return True
    if t.get('changing_table:adult') in OK:
        return True
    if 'shopmobility' in t.get('name', '').lower():   # same rule as classify.js: Shopmobility is always shown
        return True
    return any('changing_place' in k and v in OK for k, v in t.items())


class H(osmium.SimpleHandler):
    def __init__(self, transit):
        super().__init__()
        self.tiles = {}
        self.n = 0
        self.transit = transit   # ATCO code -> [name, lat, lon, modes, routes, 8 times]
        self.used = set()
        self.untimed = {}        # (rounded lat, lon) -> named stops with no timetable match, to join by place
        self.bays = set()        # rounded places of OpenStreetMap's disabled parking spaces, to skip council duplicates

    def add(self, typ, oid, lat, lon, tags):
        tags = {k: v for k, v in tags.items() if KEEP.match(k)}
        key = f'{math.floor(lat * 10)}_{math.floor(lon * 10)}'
        e = {'type': typ, 'id': oid, 'lat': round(lat, 6), 'lon': round(lon, 6), 'tags': tags}
        atco = tags.pop('naptan:AtcoCode', None)   # only needed to join the timetable
        if tags.get('highway') == 'bus_stop':
            for k in ('public_transport', 'bus'):
                tags.pop(k, None)
        if atco:
            e['_atco'] = [atco]   # to find the station's TfL access facts; dropped before writing
        if atco in self.transit:
            e['tt'] = self.transit[atco][3:]
            self.used.add(atco)
        elif typ != 'naptan' and tags.get('name') and (tags.get('highway') == 'bus_stop' or tags.get('railway') in ('tram_stop', 'station', 'halt')):
            self.untimed.setdefault((round(lat, 3), round(lon, 3)), []).append(e)
        if tags.get('parking_space') == 'disabled':
            self.bays.add((round(lat, 4), round(lon, 4)))
        self.tiles.setdefault(key, []).append(e)
        self.n += 1
        return e

    def same_stop(self, name, lat, lon, station):
        """The OpenStreetMap stop that a timetable stop with no stop-code match belongs to: a bus stop with
        the same name within 5 m, or, for Underground / tram platforms, the same-named station within 300 m."""
        reach, cells, name = (300, 3, station_name(name)) if station else (5, 1, name.lower())
        best, bd = None, reach
        for dl in range(-cells, cells + 1):
            for dn in range(-cells, cells + 1):
                for e in self.untimed.get((round(lat + dl / 1000, 3), round(lon + dn / 1000, 3)), []):
                    d = math.hypot(e['lat'] - lat, (e['lon'] - lon) * math.cos(math.radians(lat))) * 111_000
                    if d <= bd and (e['tags'].get('railway') in ('station', 'halt', 'tram_stop') if station else 'tt' not in e) and \
                            (station_name(e['tags']['name']) if station else e['tags']['name'].lower()) == name:
                        best, bd = e, d
        return best

    def node(self, n):
        if not n.tags:
            return
        t = dict(n.tags)
        if wanted(t):
            self.add('node', n.id, n.location.lat, n.location.lon, t)

    def way(self, w):
        if not w.tags:
            return
        t = dict(w.tags)
        if not wanted(t):
            return
        pts = [(nd.lat, nd.lon) for nd in w.nodes if nd.location.valid()]
        if not pts:
            return
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts = pts[:-1]
        self.add('way', w.id, sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts), t)


def station_name(n):
    """'Leyton Underground Station' and 'Leyton' are one station; so are 'Victoria (Manchester Metrolink)' and 'Victoria'."""
    n = re.sub(r'\s*\(.*?\)', '', n.lower())
    return re.sub(r'\s+(underground|rail|railway|tram|metro|dlr|overground)?\s*(station|stop)$', '', n).strip()


def merge_tt(a, b):
    """One station's timetable from two platforms: earliest first, latest last, all night if either is."""
    out = [' '.join(dict.fromkeys(a[0].split() + b[0].split())), a[1] if b[1] in a[1] else f'{a[1]} {b[1]}'.strip()]
    for i in range(2, len(a), 2):
        p, q = a[i:i + 2], b[i:i + 2]
        out += [-2, -2] if -2 in (p[0], q[0]) else q if p[0] == -1 else p if q[0] == -1 else [min(p[0], q[0]), max(p[1], q[1])]
    return out


def add_tfl(tiles, stations):
    """Put TfL's step-free facts on the station pins: the pin that holds one of the station's platform codes,
    or a station of the same name within 400 m."""
    by_atco = {a: s for s in stations for a in s['atco']}
    grid = {}
    for s in stations:
        grid.setdefault((round(s['lat'], 2), round(s['lon'], 2)), []).append(s)
    n = 0
    for items in tiles.values():
        for e in items:
            t = e['tags']
            if not (t.get('railway') in ('station', 'halt', 'tram_stop') or t.get('public_transport') == 'station') or 'name' not in t:
                continue
            s = next((by_atco[a] for a in e.get('_atco', ()) if a in by_atco), None)
            if not s:
                name = station_name(t['name'])
                for dl in (-0.01, 0, 0.01):
                    for dn in (-0.01, 0, 0.01):
                        for c in grid.get((round(e['lat'] + dl, 2), round(e['lon'] + dn, 2)), []):
                            d = math.hypot(c['lat'] - e['lat'], (c['lon'] - e['lon']) * math.cos(math.radians(e['lat']))) * 111_000
                            if d <= 400 and station_name(c['name']) == name:
                                s = c
            if s:
                e['ta'] = {k: v for k, v in s.items() if k not in ('lat', 'lon', 'atco', 'name')}
                n += 1
    print(f'TfL step-free facts on {n} station pins ({len(stations)} TfL stations)')


def add_bays(h, bays):
    """Council Blue Badge bays, unless OpenStreetMap already has a disabled space within about 10 m."""
    n = 0
    for i, b in enumerate(bays):
        if any((round(b['lat'] + dl, 4), round(b['lon'] + dn, 4)) in h.bays for dl in (-1e-4, 0, 1e-4) for dn in (-1e-4, 0, 1e-4)):
            continue
        tags = {'amenity': 'parking_space', 'parking_space': 'disabled', 'operator': b['council']}
        if b['spaces']:
            tags['capacity'] = str(b['spaces'])
        e = h.add('council', i, b['lat'], b['lon'], tags)
        e['info'] = b['info']
        n += 1
    print(f'{n} council Blue Badge bays added ({len(bays) - n} already on OpenStreetMap)')


def main(src, out, transit_file=None, tfl_file=None, bays_file=None):
    tj = json.load(open(transit_file)) if transit_file else {}
    transit, transit_date = tj.get('stops', {}), tj.get('built', '')
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith('.json'):
            os.remove(os.path.join(out, f))
    h = H(transit)
    h.apply_file(src, locations=True, idx='flex_mem')
    matched = len(h.used)
    # Timetabled stops that OpenStreetMap does not have yet: add them from the timetable data,
    # unless OpenStreetMap has the same stop or station without its stop code (see same_stop).
    extra = joined = 0
    for atco, r in transit.items():
        if atco in h.used:
            continue
        modes = r[3].split()
        twin = h.same_stop(r[0], r[1], r[2], station='metro' in modes or 'tram' in modes)
        if twin:
            twin['tt'] = merge_tt(twin['tt'], r[3:]) if 'tt' in twin else r[3:]
            twin.setdefault('_atco', []).append(atco)
            joined += 1
            continue
        tags = {'name': r[0], 'naptan:AtcoCode': atco}
        if 'metro' in modes:
            tags.update(railway='station', station='subway')
        elif 'tram' in modes:
            tags['railway'] = 'tram_stop'
        elif modes == ['ferry']:
            tags['amenity'] = 'ferry_terminal'
        else:
            tags['highway'] = 'bus_stop'
            if modes == ['coach']:
                tags['coach'] = 'yes'
        h.add('naptan', atco, r[1], r[2], tags)
        extra += 1
    print(f'{matched} OpenStreetMap stops matched to timetables by stop code, {joined} by name and place; '
          f'{extra} more stops added from timetables')
    if tfl_file:
        add_tfl(h.tiles, json.load(open(tfl_file))['stations'])
    if bays_file:
        add_bays(h, json.load(open(bays_file))['bays'])
    for key, items in h.tiles.items():
        for e in items:
            e.pop('_atco', None)
        with open(os.path.join(out, key + '.json'), 'w') as f:
            json.dump(items, f, separators=(',', ':'), ensure_ascii=False)
    with open(os.path.join(out, 'index.json'), 'w') as f:
        json.dump({'built': datetime.date.today().isoformat(), 'transit': transit_date, 'count': h.n, 'tiles': sorted(h.tiles)}, f, separators=(',', ':'))
    print(f'{h.n} places in {len(h.tiles)} tiles')


if __name__ == '__main__':
    args, opts = [a for a in sys.argv[1:] if not a.startswith('--')], {}
    for flag in ('--transit', '--tfl', '--bays'):
        if flag in sys.argv:
            v = sys.argv[sys.argv.index(flag) + 1]
            opts[flag[2:] + '_file'] = v
            args.remove(v)
    if len(args) > 2:          # old form: build_data.py pbf out transit.json
        opts['transit_file'] = args.pop()
    main(*args, **opts)
