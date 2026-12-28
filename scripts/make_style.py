"""Make data/map-style.json: OpenFreeMap's 'liberty' style recoloured in a familiar Google-Maps-like palette.
Usage: curl -s https://tiles.openfreemap.org/styles/liberty -o /tmp/liberty.json && python3 scripts/make_style.py /tmp/liberty.json"""
import json, sys

s = json.load(open(sys.argv[1]))
LAND, URBAN, PARK, WOOD, WATER = '#f5f5f3', '#eef0f2', '#c3ecca', '#b4e0bd', '#90daee'
ROAD, CASE, MAJOR, MAJOR_CASE, MWAY, MWAY_CASE = '#ffffff', '#dadce0', '#fff6d0', '#e9d68d', '#fdd76b', '#e3a93a'
INK, MUTED = '#3c4043', '#5f6368'

def paint(l, **kv):
    l.setdefault('paint', {}).update({k.replace('_', '-'): v for k, v in kv.items()})

for l in s['layers']:
    i, t = l['id'], l['type']
    if i == 'background': paint(l, background_color=LAND)
    elif i == 'natural_earth': paint(l, raster_opacity=0.25)
    elif i in ('park', 'landcover_grass', 'landuse_pitch', 'landuse_track', 'landuse_cemetery'):
        paint(l, fill_color=PARK); l['paint'].pop('fill-outline-color', None)
    elif i == 'park_outline': paint(l, line_color=PARK)
    elif i == 'landcover_wood': paint(l, fill_color=WOOD)
    elif i == 'landuse_residential': paint(l, fill_color=URBAN)
    elif i == 'landuse_hospital': paint(l, fill_color='#fde7e7')
    elif i == 'landuse_school': paint(l, fill_color='#e8eefb')
    elif i == 'landcover_sand': paint(l, fill_color='#f6efd9')
    elif i == 'water': paint(l, fill_color=WATER)
    elif i.startswith('waterway') and t == 'line': paint(l, line_color=WATER)
    elif i == 'aeroway_fill': paint(l, fill_color='#e8eaed')
    elif i == 'building': paint(l, fill_color='#e8e9ed', fill_outline_color='#d7d9de')
    elif i == 'building-3d': paint(l, fill_extrusion_color='#e8e9ed')
    elif t == 'line' and l.get('source-layer') == 'transportation':
        casing = 'casing' in i
        if 'rail' in i: paint(l, line_color='#bdc1c6')
        elif 'path_pedestrian' in i: paint(l, line_color='#e3e5e8' if casing else '#ffffff')
        elif 'motorway' in i: paint(l, line_color=MWAY_CASE if casing else MWAY)
        elif 'trunk_primary' in i: paint(l, line_color=MAJOR_CASE if casing else MAJOR)
        elif any(k in i for k in ('secondary', 'link', 'minor', 'street', 'service')): paint(l, line_color=CASE if casing else ROAD)
    elif t == 'symbol':
        p = l.get('paint', {})
        if 'text-color' in p or l.get('layout', {}).get('text-field'):
            if i.startswith(('water', 'waterway')): paint(l, text_color='#3a7fa8', text_halo_color='#ffffff')
            elif i.startswith(('poi', 'airport')): paint(l, text_color=MUTED, text_halo_color='#ffffff')
            elif i.startswith('highway-name'): paint(l, text_color=MUTED, text_halo_color='#ffffff')
            elif i.startswith('label_'): paint(l, text_color='#202124' if i in ('label_city', 'label_city_capital', 'label_town') else INK, text_halo_color='#ffffff')
s['name'] = 'Access Map (Google-like)'
json.dump(s, open('data/map-style.json', 'w'), separators=(',', ':'))
print('wrote data/map-style.json')

# ---- Satellite "hybrid" style: real aerial photos with white labels on top, like Google's satellite view.
import copy
src = json.load(open(sys.argv[1]))
sat = {k: v for k, v in src.items() if k != 'layers'}
sat['name'] = 'Access Map satellite'
sat['sources'] = {
    # Esri World Imagery "Clarity": the same photos as World Imagery, but the sharpest, newest
    # capture of each place. Its last level is 18 in the UK; Esri's z19-20 there are the same
    # photos blown up (or "Map data not yet available"), so the app stops satellite zoom at 19.
    'esri': {'type': 'raster', 'tileSize': 256, 'maxzoom': 18,
             'tiles': ['https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
             },
    'openmaptiles': src['sources']['openmaptiles'],
}
layers = [{'id': 'background', 'type': 'background', 'paint': {'background-color': '#1d2a1d'}},
          {'id': 'imagery', 'type': 'raster', 'source': 'esri',
           'paint': {'raster-contrast': 0.15, 'raster-saturation': 0.1, 'raster-fade-duration': 150}}]
# Hybrid, like Google's: see-through road lines over the photos at every zoom (yellow main roads,
# white streets, dashed footpaths), so you can match the photo to the street names.
ROADS = [  # (layer kind, colour, zoom -> width)
    ('motorway', 'rgba(255,200,80,.85)', [5, .6, 18, 8]),
    ('trunk_primary', 'rgba(255,230,150,.75)', [8, .5, 18, 6.5]),
    ('secondary_tertiary', 'rgba(255,255,255,.6)', [11, .4, 18, 5]),
    ('link', 'rgba(255,255,255,.55)', [13, .4, 18, 3.5]),
    ('minor', 'rgba(255,255,255,.5)', [13, .4, 18, 3.5]),
    ('street', 'rgba(255,255,255,.5)', [13, .4, 18, 3.5]),
    ('service_track', 'rgba(255,255,255,.4)', [15, .3, 18, 2]),
    ('path_pedestrian', 'rgba(255,255,255,.7)', [15, .6, 18, 1.6]),
]
for l in src['layers']:
    if l['type'] != 'line' or not l['id'].startswith(('road_', 'bridge_')) or l['id'].endswith(('_casing', '_hatching')):
        continue
    kind = next((k for k in ROADS if l['id'].split('_', 1)[1] in (k[0], k[0] + '_link')), None)
    if not kind:
        continue
    r = copy.deepcopy(l)
    z0, w0, z1, w1 = kind[2]
    r['minzoom'] = max(r.get('minzoom', 0), z0)
    r['paint'] = {'line-color': kind[1], 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], z0, w0, z1, w1]}
    if kind[0] == 'path_pedestrian':
        r['paint']['line-dasharray'] = [1.5, 1.5]
    layers.append(r)
for l in src['layers']:
    if l['type'] != 'symbol' or 'shield' in l['id'] or 'one_way' in l['id']: continue
    r = copy.deepcopy(l)
    p = r.setdefault('paint', {})
    p.update({'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,.8)', 'text-halo-width': 1.6, 'text-halo-blur': 0.5})
    if r['id'].startswith('highway-name'):
        r.setdefault('layout', {})['text-size'] = ['interpolate', ['linear'], ['zoom'], 13, 12, 18, 16]
    layers.append(r)
sat['layers'] = layers
json.dump(sat, open('data/map-style-sat.json', 'w'), separators=(',', ':'))
# HD for phones and other sharp screens: photos one zoom level more detailed, drawn at half size.
sat['sources']['esri']['tileSize'] = 128
json.dump(sat, open('data/map-style-sat-hd.json', 'w'), separators=(',', ':'))
print('wrote data/map-style-sat.json and data/map-style-sat-hd.json')
