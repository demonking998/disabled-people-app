# Access Map UK

A UK-only map of places for disabled people: accessible toilets, Changing Places,
Blue Badge parking, entertainment, parks, food, shops, health, transport, places
to stay and public services. Works on phones and computers, uses GPS ("Near me"),
and can be installed to a phone's home screen.

## Where the places come from
1. **OpenStreetMap** (whole UK, loaded live for the area on screen when zoomed in).
   Uses tags such as `wheelchair`, `toilets:wheelchair`, `changing_places`,
   `centralkey=radar`, `capacity:disabled`, `hearing_loop`.
2. **Your own list**, `data/places.json`: places you add and check yourself.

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

## Before going big
- The free OpenStreetMap tile and Overpass servers are for light use. For many users,
  switch to a paid tile/data provider (e.g. MapTiler, Stadia, or your own Overpass server).
- For many people adding places with moderation, move `places.json` to a database
  (e.g. Supabase or Firebase) with logins.
