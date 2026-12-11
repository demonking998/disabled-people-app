# Access Map UK

A UK-only map of places for disabled people: accessible toilets, Changing Places,
Blue Badge parking, entertainment, parks, food, shops, health, transport, places
to stay and public services. Works on phones and computers, uses GPS ("Near me"),
and can be installed to a phone's home screen.

## Where the places come from
1. **OpenStreetMap, built in** (`data/osm/`): about 324,000 UK places — accessible
   venues, all public toilets, Changing Places, RADAR toilets, Blue Badge parking and
   all public car parks (free/paid). Uses tags such as `wheelchair`, `toilets:wheelchair`,
   `changing_places`, `centralkey=radar`, `capacity:disabled`, `fee`, `hearing_loop`.
   Refresh it monthly:
   ```
   pip install osmium
   curl -o uk.osm.pbf https://download.openstreetmap.fr/extracts/europe/united_kingdom-latest.osm.pbf
   # optional, for first/last bus, tram and ferry times at every stop (free, no key):
   curl -L -o itm_all_gtfs.zip https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/all/
   python3 scripts/build_transit.py itm_all_gtfs.zip transit.json
   # optional, TfL step-free facts for London stations (free, no key):
   curl -o tfl.zip https://api.tfl.gov.uk/stationdata/tfl-stationdata-detailed.zip
   python3 scripts/build_tfl.py tfl.zip tfl.json
   # optional, council Blue Badge bays (City of London, Edinburgh, Sutton open data):
   python3 scripts/build_bays.py bays.json
   python3 scripts/build_data.py uk.osm.pbf data/osm --transit transit.json --tfl tfl.json --bays bays.json
   ```
   Petrol stations (all of them, with wheelchair access and full-service where recorded) come from OpenStreetMap too.
   Wheelmap.org shows the same OpenStreetMap wheelchair data, so edits made there arrive with the next refresh.
   After adding an icon to the app, add its name to `scripts/get_fonts.py` and run it (fonts are kept in `vendor/`).
   If `data/osm` is missing, the app falls back to the live Overpass API.
2. **Your own list**, `data/places.json`: places and **events** you add and check yourself,
   including things OpenStreetMap doesn't record: Blue Light Card discount, CEA Card,
   Access Card (Nimbus), Hidden Disabilities Sunflower, free carer tickets, BSL, quiet hours.

## Updating places
- In the app: **Add place** → tap the map → fill in the form. Saved on that device.
- **Filters → Download my places** gives `places.json`. Replace `data/places.json`
  with it and publish again; everyone then sees your places.
- Wrong OpenStreetMap data: **Fix on OpenStreetMap** on the place, which improves it for everyone.

`places.json` is a list of:
```json
{ "id": "p-1", "name": "…", "lat": 51.5, "lon": -0.12, "cats": ["toilets"],
  "feats": ["wheelchair","toilet","radar"], "address": "", "phone": "",
  "website": "", "notes": "", "hours": "", "updated": "2026-12-07" }
```
Categories and features are listed at the top of `app.js` (`CATS`, `FEATS`).

## Run / publish
It is plain static files. Locally: `python3 -m http.server`, open http://localhost:8000.
Publish free on GitHub Pages or Netlify. GPS needs **https**.

## Map photos
Satellite view uses Esri World Imagery "Clarity" (free, no key): sharp to zoom 18, so satellite zoom stops at 19.
With a Google key that has **Map Tiles API** switched on (Filters, or `config.js`), satellite view uses
Google's photos instead, usually sharper in UK towns, to zoom 20. The Google Maps logo and Google's photo
credits then show bottom left, as Google's rules require, and the photos are never stored. Google charges
after a free monthly allowance. If Google refuses the key, the app goes back to Esri's photos.

## Exact location

The pin button (or tapping the blue "you are here" dot) opens **My exact location**; a long press anywhere on the map drops a pin with the same card. The card shows:

- a **Plus Code** (Open Location Code, 11 characters, a box about 3 m across), worked out in the app with no internet and no key. Google Maps and Apple Maps search find it;
- the **what3words** address, if a what3words API key is saved under Filters (or `what3wordsKey` in `config.js`). what3words only converts coordinates to words on its paid plans (Basic and up); its free plan has AutoSuggest only. Without a key the card links to the spot on what3words.com instead;
- the coordinates, Share and Copy buttons, and how to register for emergencySMS (text "register" to 999).
- every code is a link: the 3 words open what3words at that spot (`https://what3words.com/<lat>,<lon>` works without a key and shows the words there), the Plus Code opens Google Maps, the coordinates open the phone's map app (`geo:` on Android, Apple Maps on iPhone). An **Open in** row offers Any map app (Android), Google Maps, Apple Maps (Apple devices), Waze, what3words and OpenStreetMap. Place cards also show their Plus Code and a what3words link.
- the search box takes Plus Codes (full, or short with a town: `VR44+GJH Gloucester`, decoded in the app), coordinates, and `///three.word.address` (looked up with a what3words key; without one the app offers to open it on what3words).
- a **Text** button that opens a text message with the location; with a carer's mobile saved under Filters it becomes **Text carer** and fills in their number.

## Other help for disabled people

- **Listen** on every card reads it aloud: the phone's own voice in the app (`@capacitor-community/text-to-speech`, as Android's WebView has no web speech), the browser's voice on the website.
- **Stronger colours** (chip next to Larger text): black text, darker lines, underlined links, a yellow focus ring.
- **Waze** next to Directions; **Book help: Passenger Assist** on National Rail station cards.

## Phone and tablet apps

The same app runs as an installed app on Android and on iPhone / iPad (Capacitor). All places and
timetables are built into the app, so they work without internet; the map pictures still need a connection.
Needs Node 24 or newer.

    npm install
    npm run www                  # copies the app into www/

Android (needs Android Studio, or the Android SDK with its licence accepted):

    npx cap sync android && cd android && ./gradlew assembleDebug
    # -> android/app/build/outputs/apk/debug/app-debug.apk, install on a phone or tablet

iPhone and iPad (needs a Mac with Xcode):

    npx cap sync ios && npx cap open ios
    # in Xcode: choose your Apple ID under Signing & Capabilities, pick your iPhone or iPad, press Run.
    # The App Store needs the Apple Developer Program.

The app id is `uk.accessmap.app`; change it in capacitor.config.json (and in Xcode / android/app/build.gradle)
before publishing if that name is taken.

## Before going big
- The free OpenStreetMap map-picture (tile) server is for light use. For many users,
  switch to a paid tile provider (e.g. MapTiler or Stadia Maps).
- For many people adding places with moderation, move `places.json` to a database
  (e.g. Supabase or Firebase) with logins.
