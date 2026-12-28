"""Download the app's fonts (Atkinson Hyperlegible, Material Symbols icons) into vendor/ so the app works offline.

Run again after adding an icon name to ICONS (names must stay in A-Z order).
Usage: python3 scripts/get_fonts.py
"""
import os, re, urllib.request

ICONS = ['accessible', 'account_balance', 'add_circle', 'add_location_alt', 'apartment', 'arrow_back', 'attractions', 'bed', 'call', 'close', 'content_copy', 'contrast', 'delete', 'directions', 'directions_boat', 'directions_bus', 'edit', 'event', 'explore', 'family_restroom', 'gps_not_fixed', 'info', 'language', 'layers', 'local_gas_station', 'local_hospital', 'local_parking', 'location_on', 'mic', 'my_location', 'navigation', 'near_me', 'park', 'payments', 'pin_drop', 'place', 'restaurant', 'schedule', 'school', 'search', 'share', 'shopping_bag', 'sms', 'stop', 'subway', 'text_increase', 'train', 'tram', 'tune', 'volume_up', 'wc&display=block']
URLS = ['https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap',
        'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,500,1,0&icon_names=' + ','.join(ICONS)]
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'}
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
os.makedirs('vendor/fonts', exist_ok=True)
for f in os.listdir('vendor/fonts'):
    os.remove(os.path.join('vendor/fonts', f))
css = ''.join(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read().decode() for u in URLS)


def local(m):
    name = re.sub(r'[^A-Za-z0-9._-]', '_', m.group(1).split('/s/')[-1])[-60:]
    name += '' if name.endswith('.woff2') else '.woff2'
    with open('vendor/fonts/' + name, 'wb') as f:
        f.write(urllib.request.urlopen(urllib.request.Request(m.group(1), headers=UA), timeout=60).read())
    return f'url(fonts/{name})'


css = re.sub(r'url\((https://fonts\.gstatic\.com/[^)]+)\)', local, css)
open('vendor/fonts.css', 'w').write('/* Atkinson Hyperlegible (SIL OFL) and Material Symbols Rounded (Apache 2.0), from Google Fonts. */\n' + css)
print('wrote vendor/fonts.css and', len(os.listdir('vendor/fonts')), 'font files')
