#!/usr/bin/env python3
"""Build the app's built-in UK data from an OpenStreetMap extract.

Usage:
  pip install osmium
  curl -o uk.osm.pbf https://download.openstreetmap.fr/extracts/europe/united_kingdom-latest.osm.pbf
  python3 scripts/build_transit.py itm_all_gtfs.zip transit.json      # optional: bus times, see that script
  python3 scripts/build_data.py uk.osm.pbf data/osm [transit.json]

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
                  r'local_ref|ref:crs|shelter|bench|tactile_paving|departures_board|passenger_information_display|toilets)$')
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
    if a == 'toilets' and t.get('access') not in ('private', 'no', 'customers'):
        return True
    if t.get('centralkey', '').lower() in ('nks', 'radar') or t.get('radar_key_needed') == 'yes':
        return True
    if t.get('changing_table:adult') in OK:
        return True
    return any('changing_place' in k and v in OK for k, v in t.items())


class H(osmium.SimpleHandler):
    def __init__(self, transit):
        super().__init__()
        self.tiles = {}
        self.n = 0
        self.transit = transit   # ATCO code -> [name, lat, lon, modes, routes, 6 times]
        self.used = set()

    def add(self, typ, oid, lat, lon, tags):
        tags = {k: v for k, v in tags.items() if KEEP.match(k)}
        key = f'{math.floor(lat * 10)}_{math.floor(lon * 10)}'
        e = {'type': typ, 'id': oid, 'lat': round(lat, 6), 'lon': round(lon, 6), 'tags': tags}
        atco = tags.pop('naptan:AtcoCode', None)   # only needed to join the timetable
        if tags.get('highway') == 'bus_stop':
            for k in ('public_transport', 'bus'):
                tags.pop(k, None)
        if atco in self.transit:
            e['tt'] = self.transit[atco][3:]
            self.used.add(atco)
        self.tiles.setdefault(key, []).append(e)
        self.n += 1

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


def main(src, out, transit_file=None):
    tj = json.load(open(transit_file)) if transit_file else {}
    transit, transit_date = tj.get('stops', {}), tj.get('built', '')
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith('.json'):
            os.remove(os.path.join(out, f))
    h = H(transit)
    h.apply_file(src, locations=True, idx='flex_mem')
    matched = len(h.used)
    # Timetabled stops that OpenStreetMap does not have yet: add them from the timetable data.
    extra = 0
    for atco, r in transit.items():
        if atco in h.used:
            continue
        modes = r[3].split()
        tags = {'name': r[0], 'naptan:AtcoCode': atco}
        if 'tram' in modes or 'metro' in modes:
            tags['railway'] = 'tram_stop'
        elif modes == ['ferry']:
            tags['amenity'] = 'ferry_terminal'
        else:
            tags['highway'] = 'bus_stop'
            if modes == ['coach']:
                tags['coach'] = 'yes'
        h.add('naptan', atco, r[1], r[2], tags)
        extra += 1
    print(f'{matched} OpenStreetMap stops matched to timetables, {extra} more stops added from timetables')
    for key, items in h.tiles.items():
        with open(os.path.join(out, key + '.json'), 'w') as f:
            json.dump(items, f, separators=(',', ':'), ensure_ascii=False)
    with open(os.path.join(out, 'index.json'), 'w') as f:
        json.dump({'built': datetime.date.today().isoformat(), 'transit': transit_date, 'count': h.n, 'tiles': sorted(h.tiles)}, f, separators=(',', ':'))
    print(f'{h.n} places in {len(h.tiles)} tiles')


if __name__ == '__main__':
    main(*sys.argv[1:4])
