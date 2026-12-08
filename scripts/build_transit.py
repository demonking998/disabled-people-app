#!/usr/bin/env python3
"""Work out first and last departures, and the routes, at every UK bus / tram / coach / ferry stop.

Input: the Bus Open Data Service (DfT) GTFS file for the whole country (England, plus Wales and
Scotland where operators publish), free with no key:
  curl -L -o itm_all_gtfs.zip https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/all/
  python3 scripts/build_transit.py itm_all_gtfs.zip transit.json

Output transit.json: {ATCO stop code: [name, lat, lon, modes, routes,
                                       weekday first, weekday last, sat first, sat last, sun first, sun last]}
Times are minutes after midnight; a "day" runs 04:00 to 03:59, so late buses after midnight show as
over 1440 (e.g. 1470 = 00:30). -1 = no service that day; -2 = runs all night (24-hour or night service).
Days are taken from the coming 7 days of the timetable, so run it again when timetables change.
"""
import csv, datetime, io, json, sys, zipfile

WK, SA, SU, MON_THU = 1, 2, 4, 8   # Friday nights are left out of the weekday 'all night' check
MODE = {'0': 'tram', '1': 'metro', '2': 'rail', '3': 'bus', '4': 'ferry', '5': 'tram', '6': 'cable', '7': 'cable', '200': 'coach', '700': 'bus', '900': 'tram'}


def rows(z, name):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))


def main(src, out):
    z = zipfile.ZipFile(src)
    today = datetime.date.today()
    days = [today + datetime.timedelta(d) for d in range(7)]
    keys = [d.strftime('%Y%m%d') for d in days]
    dtype = [WK | MON_THU if d.weekday() < 4 else WK if d.weekday() == 4 else SA if d.weekday() == 5 else SU for d in days]
    names = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

    # Which day types each service runs on in the coming week.
    runs = {}
    for r in rows(z, 'calendar.txt'):
        runs[r['service_id']] = {k for d, k in zip(days, keys)
                                  if r[names[d.weekday()]] == '1' and r['start_date'] <= k <= r['end_date']}
    for r in rows(z, 'calendar_dates.txt'):
        s = runs.setdefault(r['service_id'], set())
        if r['date'] in keys:
            (s.add if r['exception_type'] == '1' else s.discard)(r['date'])
    smask = {}
    for sid, ks in runs.items():
        m = 0
        for k in ks:
            m |= dtype[keys.index(k)]
        smask[sid] = m

    routes = {r['route_id']: (r['route_short_name'].strip(), MODE.get(r['route_type'], 'bus')) for r in rows(z, 'routes.txt')}
    rlist, ridx = [], {}
    for rid, v in routes.items():
        ridx[rid] = len(rlist); rlist.append(v)

    trips = {}
    for r in rows(z, 'trips.txt'):
        m = smask.get(r['service_id'], 0)
        if m and r['route_id'] in ridx:
            trips[r['trip_id']] = (m, ridx[r['route_id']])
    print(f'{len(trips)} trips run in the week from {today}', flush=True)

    first = {}   # stop -> [wk, sa, su] earliest minute
    last = {}
    served = {}  # stop -> set of route indexes
    nights = {}  # stop -> [wk, sa, su] has departures between 01:00 and 04:00
    with z.open('stop_times.txt') as f:
        rd = csv.reader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))
        h = next(rd)
        it, idp, ist, ipk = h.index('trip_id'), h.index('departure_time'), h.index('stop_id'), h.index('pickup_type')
        cur, info, n = None, None, 0
        for row in rd:
            n += 1
            if n % 20_000_000 == 0:
                print(f'  {n // 1_000_000}M stop times', flush=True)
            if row[it] != cur:
                cur = row[it]; info = trips.get(cur)
            if info is None or row[ipk] == '1':
                continue
            t = row[idp]
            if not t:
                continue
            mins = int(t[:-6]) * 60 + int(t[-5:-3])
            if mins < 240:
                mins += 1440             # early-hours journeys belong to the evening before
            night = 1500 <= mins < 1680  # a departure between 01:00 and 04:00
            s = row[ist]
            fs = first.get(s)
            if fs is None:
                fs = first[s] = [99999, 99999, 99999]; last[s] = [-1, -1, -1]; served[s] = set(); nights[s] = [0, 0, 0]
            ls = last[s]
            m, ri = info
            for i, bit in enumerate((WK, SA, SU)):
                if m & (MON_THU if i == 0 else bit):   # weekday times from Mon-Thu journeys (Friday nights differ)
                    if mins < fs[i]: fs[i] = mins
                    if mins > ls[i]: ls[i] = mins
                    if night and (i or m & MON_THU): nights[s][i] = 1
            served[s].add(ri)
    print(f'{n} stop times read; {len(first)} stops have services', flush=True)

    res = {}
    for r in rows(z, 'stops.txt'):
        s = r['stop_id']
        if s not in first or not r['stop_lat']:
            continue
        rs = sorted({rlist[i][0] for i in served[s] if rlist[i][0]}, key=lambda x: (len(x), x))
        modes = sorted({rlist[i][1] for i in served[s]})
        fs, ls = first[s], last[s]
        tt = []
        for i in range(3):
            tt += [-2, -2] if nights[s][i] else [fs[i], ls[i]] if ls[i] >= 0 else [-1, -1]
        res[s] = [r['stop_name'], round(float(r['stop_lat']), 6), round(float(r['stop_lon']), 6), ' '.join(modes), ' '.join(rs[:40])] + tt
    json.dump({'built': today.isoformat(), 'stops': res}, open(out, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'wrote {len(res)} stops to {out}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
