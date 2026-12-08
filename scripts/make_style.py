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
