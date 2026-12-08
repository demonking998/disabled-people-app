#!/usr/bin/env python3
"""Work out first and last departures, and the routes, at every UK bus / tram / coach / ferry stop.

Input: the Bus Open Data Service (DfT) GTFS file for the whole country (England, plus Wales and
Scotland where operators publish), free with no key:
  curl -L -o itm_all_gtfs.zip https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/all/
  python3 scripts/build_transit.py itm_all_gtfs.zip transit.json

Output transit.json: {ATCO stop code: [name, lat, lon, modes, routes,
                                       Mon-Thu first, last, Fri first, last, Sat first, last, Sun first, last]}
Times are minutes after midnight; a "day" runs 04:00 to 03:59, so late buses after midnight show as
over 1440 (e.g. 1470 = 00:30). A time from 00:00 to 03:59 counts for the evening of the day it is listed
under, the way London (the main 24-hour network) lists its night journeys.
shortcut: operators that list Friday-night journeys under Saturday get them on Saturday's row instead.
A 02:00-03:59 time written that way (not as 26:00-27:59) only decides "all night" and never becomes a
"last" time: it may be an early-morning journey, and a wrong late "last bus" strands people. -1 = no service that day; -2 = runs all night (departures in both the
02:00 and the 03:00 hour). Days are taken from the coming 7 days of the timetable, so run it again
when timetables change.
"""
import csv, datetime, io, json, sys, zipfile

DAY_TYPES = 4   # Mon-Thu, Fri, Sat, Sun
MODE = {'0': 'tram', '1': 'metro', '2': 'rail', '3': 'bus', '4': 'ferry', '5': 'tram', '6': 'cable', '7': 'cable', '200': 'coach', '700': 'bus', '900': 'tram'}
NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']


def day_type(d):
    return max(0, d.weekday() - 3)   # Mon-Thu 0, Fri 1, Sat 2, Sun 3


def rows(z, name):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))


# 7-bit weekday mask (bit 0 = Monday) -> 4-bit day-type mask
TYPES = [sum({1 << day_type(datetime.date(2024, 1, 1 + d)) for d in range(7) if m >> d & 1}) for m in range(128)]


def build(z, today):
    days = [today + datetime.timedelta(d) for d in range(7)]
    keys = [d.strftime('%Y%m%d') for d in days]
    bit = {k: 1 << d.weekday() for d, k in zip(days, keys)}

    # Which day types each service runs on in the coming week.
    runs = {}
    for r in rows(z, 'calendar.txt'):
        runs[r['service_id']] = {k for d, k in zip(days, keys)
                                  if r[NAMES[d.weekday()]] == '1' and r['start_date'] <= k <= r['end_date']}
    for r in rows(z, 'calendar_dates.txt'):
        s = runs.setdefault(r['service_id'], set())
        if r['date'] in keys:
            (s.add if r['exception_type'] == '1' else s.discard)(r['date'])
    smask = {sid: sum({bit[k] for k in ks}) for sid, ks in runs.items()}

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

    first, last = {}, {}  # stop -> earliest / latest minute per day type
    nights = {}           # stop -> per day type: 1 = a departure in the 02:00 hour, 2 = in the 03:00 hour
    served = {}           # stop -> set of route indexes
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
            m, ri = info
            m = TYPES[m]
            early = mins < 240
            if early:
                mins += 1440   # 00:00-03:59: the evening of the day it is listed under
            night = 1 if 1560 <= mins < 1620 else 2 if 1620 <= mins < 1680 else 0
            lastok = not (early and night)
            s = row[ist]
            fs = first.get(s)
            if fs is None:
                fs = first[s] = [99999] * DAY_TYPES; last[s] = [-1] * DAY_TYPES; nights[s] = [0] * DAY_TYPES; served[s] = set()
            ls, ns = last[s], nights[s]
            for i in range(DAY_TYPES):
                if m & (1 << i):
                    if mins < fs[i]: fs[i] = mins
                    if mins > ls[i] and lastok: ls[i] = mins
                    ns[i] |= night
            served[s].add(ri)
    print(f'{n} stop times read; {len(first)} stops have services', flush=True)

    res = {}
    for r in rows(z, 'stops.txt'):
        s = r['stop_id']
        if s not in first or not r['stop_lat']:
            continue
        rs = sorted({rlist[i][0] for i in served[s] if rlist[i][0]}, key=lambda x: (len(x), x))
        modes = sorted({rlist[i][1] for i in served[s]})
        tt = []
        for i in range(DAY_TYPES):
            tt += [-2, -2] if nights[s][i] == 3 else [first[s][i], last[s][i]] if last[s][i] >= 0 else [-1, -1]
        res[s] = [r['stop_name'], round(float(r['stop_lat']), 6), round(float(r['stop_lon']), 6), ' '.join(modes), ' '.join(rs[:40])] + tt
    return res


def main(src, out):
    today = datetime.date.today()
    res = build(zipfile.ZipFile(src), today)
    json.dump({'built': today.isoformat(), 'stops': res}, open(out, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'wrote {len(res)} stops to {out}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
