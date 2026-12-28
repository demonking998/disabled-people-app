"""Step-free and accessibility facts for every TfL station (Underground, Overground, Elizabeth line, DLR, tram).

Source: TfL open data "station data detailed" (Powered by TfL Open Data; contains OS data
(c) Crown copyright and database rights). https://api.tfl.gov.uk/stationdata/tfl-stationdata-detailed.zip

Usage: python3 scripts/build_tfl.py tfl-stationdata-detailed.zip tfl.json
Output: {"built": date, "stations": [{id, name, lat, lon, atco: [platform stop codes], lifts, level, ramp, plats,
          step, gap, toilet: {acc, radar, cp, baby, where, hours} or null, bb}]}
  lifts = number of lifts; plats = platforms (one per line and direction); level = platforms with a marked
  level-boarding point; ramp = platforms where staff put down a ramp; step / gap = largest step and gap
  between platform and train in mm; bb = Blue Badge parking spaces (0 = none, -1 = some, number unknown).
"""
import csv, datetime, io, json, sys, zipfile


def rows(z, name):
    return csv.DictReader(io.TextIOWrapper(z.open(name), encoding='utf-8-sig'))


def yes(v):
    return v.strip().lower() == 'true'


def num(v):
    try:
        return int(float(v))
    except ValueError:
        return None


def build(z):
    st = {}
    for r in rows(z, 'Stations.csv'):
        bb = -1 if yes(r['BlueBadgeCarParking']) else 0
        if bb and num(r['BlueBadgeCarParkSpaces'] or ''):
            bb = num(r['BlueBadgeCarParkSpaces'])
        st[r['UniqueId']] = {'id': r['UniqueId'], 'name': r['Name'].strip(), 'lat': 0, 'lon': 0, 'atco': [], 'lifts': 0,
                             'level': 0, 'ramp': 0, 'plats': 0, 'step': None, 'gap': None, 'toilet': None, 'bb': bb}
    pts = {}
    for r in rows(z, 'StationPoints.csv'):
        if r['StationUniqueId'] in st and r['Lat']:
            pts.setdefault(r['StationUniqueId'], []).append((float(r['Lat']), float(r['Lon'])))
    for k, p in pts.items():
        st[k]['lat'] = round(sum(a for a, _ in p) / len(p), 6)
        st[k]['lon'] = round(sum(b for _, b in p) / len(p), 6)
    plat = {}
    for r in rows(z, 'Platforms.csv'):
        if r['StationUniqueId'] in st:
            plat[r['UniqueId']] = r['StationUniqueId']
            if r['PlatformNaptanCode'] and r['PlatformNaptanCode'] not in st[r['StationUniqueId']]['atco']:
                st[r['StationUniqueId']]['atco'].append(r['PlatformNaptanCode'])
    for r in rows(z, 'PlatformServices.csv'):
        s = st.get(plat.get(r['PlatformUniqueId']))
        if not s:
            continue
        s['plats'] += 1
        s['level'] += yes(r['DesignatedLevelAccessPoint'])
        s['ramp'] += yes(r['LevelAccessByManualRamp'])
        for k, col in (('step', 'MaxStep'), ('gap', 'MaxGap')):
            v = num(r[col] or '')
            if v is not None:
                s[k] = max(s[k] or 0, v)
    for r in rows(z, 'Lifts.csv'):
        if r['StationUniqueId'] in st:
            st[r['StationUniqueId']]['lifts'] += 1
    for r in rows(z, 'Toilets.csv'):
        s = st.get(r['StationUniqueId'])
        if not s:
            continue
        t = s['toilet'] or {'acc': False, 'radar': False, 'cp': False, 'baby': False, 'where': '', 'hours': ''}
        acc = yes(r['IsAccessible']) or r['Type'] == 'ChangingPlaces'
        t['acc'] |= acc
        t['cp'] |= r['Type'] == 'ChangingPlaces'
        t['baby'] |= yes(r['HasBabyChanging']) or r['Type'] == 'Baby Changing'
        if acc or not t['where']:
            t['radar'] |= acc and yes(r['RadarKey'])
            t['where'] = r['Location'].strip() + (' (inside the ticket gates)' if yes(r['IsInsideGateLine']) else '')
            t['hours'] = r['OpeningHours'].strip()
        s['toilet'] = t
    return [s for s in st.values() if s['lat']]


def main(src, out):
    stations = build(zipfile.ZipFile(src))
    json.dump({'built': datetime.date.today().isoformat(), 'stations': stations}, open(out, 'w'), separators=(',', ':'))
    print(f'{len(stations)} TfL stations, {sum(1 for s in stations if s["lifts"])} with lifts, '
          f'{sum(1 for s in stations if s["toilet"] and s["toilet"]["acc"])} with an accessible toilet')


if __name__ == '__main__':
    main(*sys.argv[1:3])
