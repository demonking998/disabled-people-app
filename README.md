# Access Map UK

A UK-only map of places for disabled people: accessible toilets, Changing Places,
Blue Badge parking, entertainment, parks, food, shops, health, transport, places
to stay and public services. Works on phones and computers, uses GPS ("Near me"),
and can be installed to a phone's home screen.

## Where the places come from
1. **OpenStreetMap, built in** (`data/osm/`): about 324,000 UK places — accessible
   venues, all public toilets, Changing Places, RADAR toilets, Blue Badge parking,
   Shopmobility centres and all public car parks (free/paid). Uses tags such as
   `wheelchair`, `toilets:wheelchair`, `changing_places` or `changing_table:adult=yes`
   (Changing Places), `centralkey=nks` or `radar_key_needed=yes` (RADAR toilets; also
   `centralkey=radar`), `capacity:disabled`, `fee`, `hearing_loop`.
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
- **Filters → Download my places** gives `places.json` (in the phone app the button is **Save or send my places**:
  it opens the phone's share sheet with the file, for Save to Files, Drive, email…). Replace `data/places.json`
  with it and publish again; everyone then sees your places.
- Wrong OpenStreetMap data: **Fix on OpenStreetMap** on the place, which improves it for everyone.
- Something OpenStreetMap doesn't record (Blue Light Card, quiet hours…): **Add info** on the place copies it
  into your own list with the form open.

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
credits then show bottom left, above the other map credits (on tablets and computers just right of the list, where the
other credits also wrap), as Google's rules require, and the
photos are never stored. Google's accessibility details on place cards are asked each time a card opens and never kept. Google charges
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
- Listen also reads today's first and last times, TfL step-free facts and lift faults, help to refuel and Google's accessibility details.
- Keyboard and screen readers: the search box, Filters, the notes, the map buttons and the tab bar come before the list,
  and the map with its markers comes last; focus stays put when the map or list redraws, and closing a card goes back
  to that place in the list. Messages stay until replaced or closed (a progress message such as "Finding your
  location…" goes once the job is done), and never cover the map credits, Google's logo or a button: in Filters
  while it is open, on an open card just under its buttons ("Location copied"), otherwise at the top of the list, and
  on phones with the list closed also in a note under the search bar with a close button. Screen readers hear each
  once. If the phone will not copy, the text is shown selected in a box that stays open, to copy by hand.
- Filters takes the list's place: on phones and upright tablets it is a page of its own from the search bar to the tab
  bar (no map shows beside it, so the map credits can hide), on tablets held sideways and computers it covers the list
  on the left and the map keeps its credits. It closes when a card opens, on Near me, Contribute or another tab.
- Small phones held sideways: search bar and chips in one row, the list on the left, the map buttons in one row
  bottom right (bigger phones held sideways get the tablet layout). Buttons and the list keep clear of the notch,
  the rounded corners and the Android navigation bar on either side. With the list at full height on an upright
  phone or tablet, a bar fills the space behind the search bar, so no map shows without its credits.
- With no internet a note says what still works (in the app: places, stops, Plus Codes; on the website: places
  already loaded and Plus Codes). Screen readers hear it, also when the app opens with no internet, and hear "Back
  online." when the connection returns. Its ×, Escape or Back (once nothing else is open) hides it until the next
  time the connection drops. The map pictures reload when the connection comes back.
- GPS stops while the app is in the background, to save battery, and starts again when you come back (only if it
  was working: a refused permission is not asked again until you press the location button).
- An old position is never shown as current: when the GPS has given nothing new for over a minute (indoors, or after
  the app was in the background), the blue dot turns grey, the list says its distances are from where you were, and
  My exact location says "Old position, from 14:02 (5 minutes ago)", also in what it shares, texts and reads out.

## Phone and tablet apps

The same app runs as an installed app on Android and on iPhone / iPad (Capacitor). All places and
timetables are built into the app, so they work without internet; the map pictures still need a connection.
Needs Node 24 or newer. Native plugins: `@capacitor-community/text-to-speech` (Listen), `@capacitor/share`
(the phone's share sheet for Share and for Save or send my places), `@capacitor/filesystem` (writes `places.json`
into the app's own cache folder for that share sheet; no storage permission) and `@capacitor/app` (Android's Back
button closes the open card, Filters or list first, and only then leaves the app). Run `npm install` and
`npx cap sync` after changing them.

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
