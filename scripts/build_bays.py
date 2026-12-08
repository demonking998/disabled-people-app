"""Blue Badge (disabled) parking bays that councils publish as open data, as one list.

Usage: python3 scripts/build_bays.py bays.json
Output: {"built": date, "bays": [{lat, lon, council, spaces, info}]}

Only a few councils publish their on-street disabled bays; add more to SOURCES as they appear
(search data.gov.uk for "disabled parking bays"). Each source must return GeoJSON in WGS84.
"""
import datetime, json, sys, urllib.request

ARCGIS = '/query?where=1%3D1&outFields=*&outSR=4326&f=geojson&resultRecordCount=5000'
SOURCES = [  # (council, GeoJSON url, how to read one feature's properties -> (spaces, info))
    ('City of London',
     'https://www.mapping.cityoflondon.gov.uk/arcgis/services/INSPIRE/MapServer/WFSServer?service=WFS&version=2.0.0'
     '&request=GetFeature&typeNames=INSPIRE:Blue_Badge_Parking_Bays&outputFormat=GEOJSON&srsName=EPSG:4326',
     lambda p: (p.get('Number_of_Spaces'), '. '.join(x for x in (p.get('Location'), p.get('Hours_Available'),
                                                                     p.get('Additional_Information')) if x and x != 'null'))),
    ('City of Edinburgh Council',
     'https://services2.arcgis.com/1qjjJoUN1p26Md36/arcgis/rest/services/EdinParkingBays/FeatureServer/2' + ARCGIS,
     lambda p: (None, p.get('Bay_Type') or '')),
    ('London Borough of Sutton',
     'https://services3.arcgis.com/1OATu14QvcQ3lnMw/arcgis/rest/services/Existing_Parking/FeatureServer/5' + ARCGIS,
     lambda p: (None, p.get('Restriction') or p.get('Type') or '')),
]


def points(g):
    """Every coordinate pair in a GeoJSON geometry."""
    c = g['coordinates']
    while isinstance(c[0][0], list):
        c = [p for part in c for p in part]
    return [c] if isinstance(c[0], (int, float)) else c


def main(out):
    bays = []
    for council, url, read in SOURCES:
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                fc = json.load(r)
        except Exception as e:   # one council's server being down should not stop the rest
            print(f'{council}: not available ({e})')
            continue
        n = 0
        for f in fc.get('features', []):
            if not f.get('geometry'):
                continue
            pts = points(f['geometry'])
            spaces, info = read(f.get('properties') or {})
            try:
                spaces = int(spaces) if spaces else None
            except ValueError:
                spaces = None
            bays.append({'lat': round(sum(p[1] for p in pts) / len(pts), 6), 'lon': round(sum(p[0] for p in pts) / len(pts), 6),
                         'council': council, 'spaces': spaces, 'info': ' '.join(info.split())})
            n += 1
        print(f'{council}: {n} disabled bays')
    json.dump({'built': datetime.date.today().isoformat(), 'bays': bays}, open(out, 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])
