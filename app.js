'use strict';
{
// ---------- Configuration ----------
const UK_BOUNDS = L.latLngBounds([49.7, -8.9], [61.0, 2.1]);
const START = { lat: 52.6, lon: -1.9, zoom: 6 };
const MIN_ZOOM_TO_LOAD = 13;            // OSM data loads when zoomed in to town level
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];
const STORE = 'accessmap.v1';

// Categories. Edit labels / colours / icons here (icons are Material Symbols names).
const CATS = [
  { id: 'toilets',  label: 'Accessible toilets',   icon: 'wc',              color: '#0b5cad' },
  { id: 'publictoilets', label: 'Other public toilets', icon: 'wc',         color: '#5f6b7a' },
  { id: 'changing', label: 'Changing Places',      icon: 'family_restroom', color: '#6a1b9a' },
  { id: 'parking',  label: 'Blue Badge parking',   icon: 'local_parking',   color: '#1f4fa3' },
  { id: 'carparks', label: 'Public car parks',     icon: 'local_parking',   color: '#3d4b5c' },
  { id: 'events',   label: 'Events',               icon: 'event',           color: '#d81b60' },
  { id: 'fun',      label: 'Entertainment',        icon: 'attractions',     color: '#b3155b' },
  { id: 'parks',    label: 'Parks & outdoors',     icon: 'park',            color: '#2e7d32' },
  { id: 'food',     label: 'Food & drink',         icon: 'restaurant',      color: '#b44a00' },
  { id: 'shops',    label: 'Shops',                icon: 'shopping_bag',    color: '#6d4c41' },
  { id: 'health',   label: 'Health',               icon: 'local_hospital',  color: '#c62828' },
  { id: 'transport',label: 'Transport',            icon: 'train',           color: '#00695c' },
  { id: 'stay',     label: 'Places to stay',       icon: 'bed',             color: '#4527a0' },
  { id: 'services', label: 'Public services',      icon: 'account_balance', color: '#37474f' },
  { id: 'other',    label: 'Other places',         icon: 'place',           color: '#546e7a' }
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));

// Access features people can record for their own places.
const FEATS = [
  ['wheelchair', 'Wheelchair accessible'], ['partial', 'Partly wheelchair accessible'],
  ['stepfree', 'Step-free entrance'], ['toilet', 'Accessible toilet'],
  ['changing', 'Changing Places toilet'], ['radar', 'RADAR key toilet'],
  ['parking', 'Blue Badge parking'], ['lift', 'Lift'], ['loop', 'Hearing loop'],
  ['bsl', 'BSL / sign language'], ['dogs', 'Assistance dogs welcome'],
  ['quiet', 'Quiet / sensory hours'], ['seating', 'Seating & rest areas'],
  ['braille', 'Large print / Braille'], ['scooter', 'Mobility scooter hire'],
  ['wide', 'Wide doors & aisles'], ['free', 'Free (no charge)'],
  ['carer', 'Free carer / companion ticket'], ['cea', 'CEA Card accepted'],
  ['accesscard', 'Access Card (Nimbus) accepted'], ['sunflower', 'Hidden Disabilities Sunflower'],
  ['bluelight', 'Blue Light Card discount']
];
// Labels only shown for OpenStreetMap data (not offered in the form).
const NOTES = { nowc: 'Not wheelchair accessible', unknown: 'Wheelchair access not recorded', paid: 'Charge applies' };
const FEAT = { ...Object.fromEntries(FEATS), ...NOTES };

// ---------- Helpers ----------
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const yes = v => v === 'yes' || v === 'designated';
const okv = v => yes(v) || v === 'limited';
const say = t => { $('#status').textContent = t; };
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const save = s => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch {} };
const when = p => { const o = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }; const s = p.start ? new Date(p.start).toLocaleString('en-GB', o) : ''; return s + (p.end ? ' to ' + new Date(p.end).toLocaleString('en-GB', new Date(p.end).toDateString() === new Date(p.start).toDateString() ? { hour: '2-digit', minute: '2-digit' } : o) : ''); };
const fmtDist = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1609.34).toFixed(m < 16000 ? 1 : 0) + ' mi';

// ---------- OSM classification ----------
const A = {
  fun: ['cinema', 'theatre', 'arts_centre', 'concert_hall', 'nightclub', 'events_venue', 'planetarium', 'casino'],
  food: ['restaurant', 'cafe', 'pub', 'bar', 'fast_food', 'ice_cream', 'food_court', 'biergarten'],
  health: ['hospital', 'clinic', 'doctors', 'dentist', 'pharmacy'],
  transport: ['bus_station', 'ferry_terminal'],
  services: ['library', 'townhall', 'post_office', 'bank', 'place_of_worship', 'community_centre', 'social_facility', 'police', 'courthouse', 'social_centre']
};
const T = {
  fun: ['museum', 'gallery', 'zoo', 'aquarium', 'theme_park', 'attraction'],
  parks: ['viewpoint', 'picnic_site'],
  stay: ['hotel', 'guest_house', 'hostel', 'motel', 'apartment', 'camp_site', 'caravan_site', 'chalet']
};
const LEIS = {
  fun: ['sports_centre', 'stadium', 'bowling_alley', 'water_park', 'swimming_pool', 'ice_rink', 'fitness_centre', 'miniature_golf', 'amusement_arcade', 'escape_game'],
  parks: ['park', 'garden', 'nature_reserve', 'playground', 'beach_resort']
};

function classify(t) {
  const v = new Set(), a = t.amenity, wc = okv(t.wheelchair);
  const changing = Object.keys(t).some(k => /changing_place/.test(k) && yes(t[k]));
  const toilet = (a === 'toilets' && wc) || yes(t['toilets:wheelchair']) || changing;
  const cap = t['capacity:disabled'];
  const parking = (a === 'parking_space' && t.parking_space === 'disabled') || (a === 'parking' && cap && !/^(no|0)$/.test(cap));
  if (/shopmobility/i.test(t.name || '')) v.add('services');
  const carpark = a === 'parking' && !parking && !/^(private|no)$/.test(t.access || '');
  const publicToilet = a === 'toilets' && !toilet && !/^(private|no|customers)$/.test(t.access || '');
  if (wc && a !== 'toilets' && a !== 'parking' && !parking) {
    for (const k in A) if (A[k].includes(a)) v.add(k);
    for (const k in T) if (T[k].includes(t.tourism)) v.add(k);
    for (const k in LEIS) if (LEIS[k].includes(t.leisure)) v.add(k);
    if (t.healthcare) v.add('health');
    if (t.shop || a === 'marketplace') v.add('shops');
    if (t.natural === 'beach') v.add('parks');
    if (['station', 'halt'].includes(t.railway) || t.public_transport === 'station' || t.aeroway === 'terminal') v.add('transport');
    if (t.office === 'government') v.add('services');
    if (!v.size && !toilet && t.name) v.add('other');
  }
  // The first category sets the map icon: a toilet block shows as a toilet, a venue as the venue.
  const out = a === 'toilets' ? [] : [...v];
  if (parking) out.unshift('parking');
  if (changing) out.push('changing');
  if (toilet) out.push('toilets');
  if (publicToilet) out.push('publictoilets');
  if (carpark) out.push('carparks');
  return [...new Set(a === 'toilets' ? [...out, ...v] : out)];
}

function osmFeatures(t, cats) {
  const f = [];
  if (yes(t.wheelchair)) f.push('wheelchair'); else if (t.wheelchair === 'limited') f.push('partial');
  if (cats.includes('toilets')) f.push('toilet');
  if (cats.includes('changing')) f.push('changing');
  if (t.centralkey === 'radar') f.push('radar');
  if (cats.includes('parking')) f.push('parking');
  if (yes(t.hearing_loop) || yes(t.induction_loop)) f.push('loop');
  if (yes(t.elevator)) f.push('lift');
  if (t.fee === 'no') f.push('free'); else if (t.fee === 'yes') f.push('paid');
  if (cats.includes('publictoilets') || cats.includes('carparks')) {
    if (t.wheelchair === 'no') f.push('nowc'); else if (!t.wheelchair && cats[0] === 'publictoilets') f.push('unknown');
  }
  return f;
}

function fromOsm(e) {
  const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (lat == null) return null;
  const cats = classify(t);
  if (!cats.length) return null;
  const addr = [t['addr:housenumber'], t['addr:street'], t['addr:city'] || t['addr:town'], t['addr:postcode']].filter(Boolean).join(', ');
  return {
    id: 'osm-' + e.type + '-' + e.id, src: 'osm', osmType: e.type, osmId: e.id, lat, lon, cats,
    name: t.name || ({ toilets: 'Accessible toilet', changing: 'Changing Places toilet', publictoilets: 'Public toilet', parking: 'Blue Badge parking', carparks: 'Car park' }[cats[0]] || CAT[cats[0]].label),
    feats: osmFeatures(t, cats), address: addr, phone: t.phone || t['contact:phone'] || '',
    website: t.website || t['contact:website'] || '', hours: t.opening_hours || '',
    notes: [t['wheelchair:description'], t['toilets:wheelchair:description'], t['deaf:description'], t['blind:description']].filter(Boolean).join(' '),
    spaces: [t.capacity && t.capacity + ' spaces', /^\d+$/.test(t['capacity:disabled'] || '') && t['capacity:disabled'] + ' Blue Badge'].filter(Boolean).join(', '),
    fee: t.fee === 'no' ? 'Free' : t.fee === 'yes' ? 'Charge applies' + (t.charge ? ' (' + t.charge + ')' : '') : ''
  };
}

// ---------- State ----------
const st = load();
st.places ||= {};          // id -> place (added or edited on this device)
st.deleted ||= [];         // ids of published places removed on this device
st.off ||= [];             // categories switched off
const osm = new Map();     // id -> place from OpenStreetMap
let published = [];        // places from data/places.json
let loadedBoxes = [], me = null, selected = null, adding = false, pendingPos = null, ctrl = null;

// ---------- Map ----------
const map = L.map('map', { minZoom: 5, maxBounds: UK_BOUNDS.pad(0.2), maxBoundsViscosity: 0.8, zoomControl: true })
  .setView([START.lat, START.lon], START.zoom);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
const cluster = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 45, disableClusteringAtZoom: 17 }).addTo(map);
let meMarker = null, meCircle = null;

const iconFor = p => {
  const c = CAT[p.cats[0]] || CAT.other;
  return L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 17],
    html: `<div class="pin${p.src !== 'osm' ? ' mine' : ''}" style="background:${c.color}"><span class="ms" aria-hidden="true">${c.icon}</span></div>` });
};

// ---------- Data access ----------
function allPlaces() {
  const out = [];
  if ($('#s-osm').checked) out.push(...osm.values());
  if ($('#s-mine').checked) {
    const ids = new Set();
    for (const p of Object.values(st.places)) { out.push(p); ids.add(p.id); }
    for (const p of published) if (!ids.has(p.id) && !st.deleted.includes(p.id)) out.push(p);
  }
  return out;
}
function passes(p) {
  if (!p.cats.some(c => !st.off.includes(c))) return false;
  if ($('#f-full').checked && !p.feats.includes('wheelchair') && !['toilets', 'parking', 'changing', 'events'].includes(p.cats[0])) return false;
  if ($('#f-free').checked && !p.feats.includes('free')) return false;
  const need = $('#f-feat').value;
  if (need && !p.feats.includes(need)) return false;
  if (p.cats.includes('events') && (p.end || p.start) && new Date(p.end || p.start) < new Date()) return false;
  return true;
}
const origin = () => me || map.getCenter();

// ---------- Render ----------
function render() {
  const shown = allPlaces().filter(passes);
  cluster.clearLayers();
  cluster.addLayers(shown.map(p => {
    const m = L.marker([p.lat, p.lon], { icon: iconFor(p), title: p.name, alt: p.name, keyboard: true });
    m.on('click', () => select(p));
    return m;
  }));
  const counts = {};
  const b = map.getBounds();
  const lq = $('#lq').value.trim().toLowerCase();
  const inView = shown.filter(p => b.contains([p.lat, p.lon]) && (!lq || p.name.toLowerCase().includes(lq)));
  for (const p of allPlaces()) if (b.contains([p.lat, p.lon])) for (const c of p.cats) counts[c] = (counts[c] || 0) + 1;
  renderChips(counts);
  const o = L.latLng(origin());
  inView.forEach(p => { p._d = o.distanceTo([p.lat, p.lon]); });
  inView.sort((x, y) => x._d - y._d);
  $('#list').innerHTML = inView.slice(0, 150).map(p => {
    const c = CAT[p.cats[0]] || CAT.other;
    return `<li><button type="button" data-id="${esc(p.id)}"><span class="pin${p.src !== 'osm' ? ' mine' : ''}" style="background:${c.color}"><span class="ms" aria-hidden="true">${c.icon}</span></span>
      <span><span class="nm">${esc(p.name)}</span><span class="sub">${esc(p.start ? when(p) : p.cats.map(x => CAT[x]?.label).join(' · '))}</span></span>
      <span class="dist">${fmtDist(p._d)}</span></button></li>`;
  }).join('');
  if (!ctrl) {
    if (map.getZoom() < MIN_ZOOM_TO_LOAD && !inView.length) say('Search a town or postcode, or press “Near me”, then zoom in to see accessible places.');
    else say(`${inView.length} place${inView.length === 1 ? '' : 's'} in this area${me ? ', nearest to you first' : ''}.` + (map.getZoom() < MIN_ZOOM_TO_LOAD ? ' Zoom in to load more.' : ''));
  }
}
function renderChips(counts = {}) {
  $('#chips').innerHTML = CATS.map(c => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${!st.off.includes(c.id)}">
    <span class="dot" style="background:${c.color}"><span class="ms" aria-hidden="true">${c.icon}</span></span>${esc(c.label)}${counts[c.id] ? ` <span class="n">${counts[c.id]}</span>` : ''}</button>`).join('');
}

function select(p) {
  selected = p;
  const c = p.cats.map(x => CAT[x]?.label).filter(Boolean).join(' · ');
  const badges = p.feats.map(f => `<li class="badge ${['partial', 'nowc', 'unknown', 'paid'].includes(f) ? 'part' : 'ok'}">${esc(FEAT[f] || f)}</li>`).join('');
  const rows = [
    ['When', p.start ? esc(when(p)) : ''], ['Address', esc(p.address)], ['Opening', esc(p.hours)], ['Phone', esc(p.phone)],
    ['Spaces', esc(p.spaces)], ['Fee', esc(p.fee)],
    ['Website', safeUrl(p.website) ? `<a href="${esc(safeUrl(p.website))}" target="_blank" rel="noopener">${esc(p.website)}</a>` : ''],
    ['Notes', esc(p.notes)],
    ['Distance', fmtDist(L.latLng(origin()).distanceTo([p.lat, p.lon])) + (me ? ' from you' : ' from map centre')],
    ['Source', p.src === 'osm' ? 'OpenStreetMap' + (dataDate ? ' (data from ' + dataDate + ')' : '') : p.src === 'mine' ? 'Added on this device' : 'Access Map UK'],
    ['Updated', p.updated ? esc(p.updated.slice(0, 10)) : '']
  ].filter(r => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  const dir = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
  const edit = p.src === 'osm'
    ? `<a class="btn" href="https://www.openstreetmap.org/edit?${p.osmType}=${p.osmId}" target="_blank" rel="noopener"><span class="ms" aria-hidden="true">edit</span>Fix on OpenStreetMap</a>
       <button class="btn" type="button" id="d-copy">Save a copy to edit</button>`
    : `<button class="btn" type="button" id="d-edit"><span class="ms" aria-hidden="true">edit</span>Edit</button><button class="btn" type="button" id="d-del">Delete</button>`;
  const d = $('#detail');
  d.innerHTML = `<button class="btn icon close" type="button" id="d-close" aria-label="Close details"><span class="ms" aria-hidden="true">close</span></button>
    <h2 tabindex="-1">${esc(p.name)}</h2><p class="cat">${esc(c)}</p>
    ${badges ? `<ul class="badges" aria-label="Access features">${badges}</ul>` : ''}<dl>${rows}</dl>
    <div class="row"><a class="btn primary" href="${dir}" target="_blank" rel="noopener"><span class="ms" aria-hidden="true">directions</span>Directions</a>${edit}</div><div id="d-confirm"></div>`;
  d.hidden = false;
  $('#panel').scrollTop = 0;
  d.querySelector('h2').focus();
}

// ---------- Loading OpenStreetMap data ----------
function query(s, w, n, e) {
  const bb = `(${s},${w},${n},${e})`;
  const skip = '[!"highway"][!"barrier"][!"entrance"][!"kerb"][!"door"][!"building:part"]';
  return `[out:json][timeout:25];(
nwr["wheelchair"~"^(yes|limited|designated)$"]${skip}${bb};
nwr["toilets:wheelchair"~"^(yes|designated)$"]${bb};
nwr["amenity"="parking_space"]["parking_space"="disabled"]${bb};
nwr["amenity"="parking"]["capacity:disabled"]${bb};
nwr[~"changing_place"~"^(yes|designated)$"]${bb};
nwr["centralkey"="radar"]${bb};
nwr["amenity"="toilets"]["access"!~"^(private|no|customers)$"]${bb};
nwr["amenity"="parking"]["access"!~"^(private|no)$"]${bb};
);out center tags 4000;`;
}
let timer = null, retries = 0;
function onMove() {
  retries = 0;
  clearTimeout(timer);
  timer = setTimeout(fetchArea, 600);
  render();
}
// Built-in data: data/osm/<lat>_<lon>.json tiles made by scripts/build_data.py.
let tileIndex = null, dataDate = '';
const tilesDone = new Set();
const tileReady = fetch('data/osm/index.json').then(r => r.ok ? r.json() : null)
  .then(j => { if (j?.tiles) { tileIndex = new Set(j.tiles); dataDate = j.built; } }).catch(() => {});
async function fetchTiles() {
  const b = map.getBounds().pad(0.2);
  const keys = [];
  for (let la = Math.floor(b.getSouth() * 10); la <= Math.floor(b.getNorth() * 10); la++)
    for (let lo = Math.floor(b.getWest() * 10); lo <= Math.floor(b.getEast() * 10); lo++) {
      const k = la + '_' + lo;
      if (tileIndex.has(k) && !tilesDone.has(k)) keys.push(k);
    }
  if (!keys.length) { render(); return; }
  say('Loading accessible places in this area…');
  await Promise.all(keys.map(async k => {
    tilesDone.add(k);
    try {
      const r = await fetch('data/osm/' + k + '.json');
      if (!r.ok) throw new Error(r.status);
      for (const e of await r.json()) { const p = fromOsm(e); if (p) osm.set(p.id, p); }
    } catch { tilesDone.delete(k); }
  }));
  render();
}

async function fetchArea() {
  if (!$('#s-osm').checked || map.getZoom() < MIN_ZOOM_TO_LOAD) { render(); return; }
  await tileReady;
  if (tileIndex) return fetchTiles();
  const v = map.getBounds();
  if (loadedBoxes.some(b => b.contains(v))) return;
  const b = v.pad(0.3);
  ctrl?.abort();
  ctrl = new AbortController();
  const sig = ctrl.signal;
  say('Loading accessible places in this area…');
  const q = query(...[b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(x => x.toFixed(4)));
  try {
    let data = null;
    for (const url of OVERPASS) {
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: sig });
        if (r.ok) { data = await r.json(); break; }
      } catch (e) { if (e.name === 'AbortError') throw e; }
    }
    if (!data) throw new Error('down');
    for (const e of data.elements || []) { const p = fromOsm(e); if (p) osm.set(p.id, p); }
    loadedBoxes.push(b);
    retries = 0;
    ctrl = null;
    render();
  } catch (e) {
    if (e.name === 'AbortError') return;
    ctrl = null;
    render();
    if (retries < 3) {
      retries++;
      say(`The free map data service is busy. Trying again (${retries} of 3)…`);
      clearTimeout(timer);
      timer = setTimeout(fetchArea, 3000 * retries);
    } else say('Could not load OpenStreetMap data right now (the free service is busy). Move the map to try again.');
  }
}

// ---------- Search & location ----------
async function search(q) {
  q = q.trim();
  if (!q) return;
  say('Searching…');
  try {
    if (/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(q)) {
      const r = await (await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(q))).json();
      if (r.result) { map.setView([r.result.latitude, r.result.longitude], 16); return; }
    } else if (/^[A-Z]{1,2}\d[A-Z\d]?$/i.test(q)) {
      const r = await (await fetch('https://api.postcodes.io/outcodes/' + encodeURIComponent(q))).json();
      if (r.result) { map.setView([r.result.latitude, r.result.longitude], 14); return; }
    }
    const u = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=gb&q=' + encodeURIComponent(q);
    const r = await (await fetch(u, { headers: { 'Accept-Language': 'en-GB' } })).json();
    if (r[0]) {
      const bb = r[0].boundingbox.map(Number);
      map.fitBounds([[bb[0], bb[2]], [bb[1], bb[3]]], { maxZoom: 16 });
      if (map.getZoom() < MIN_ZOOM_TO_LOAD) map.setZoom(MIN_ZOOM_TO_LOAD);
    } else say(`No UK place found for “${q}”.`);
  } catch { say('Search is not available right now. Check your connection.'); }
}

let watchId = null;
function locate(then) {
  if (!navigator.geolocation) { say('Your device does not share its location with this browser.'); return; }
  say('Finding your location…');
  let first = true;
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(pos => {
    const ll = L.latLng(pos.coords.latitude, pos.coords.longitude);
    if (!UK_BOUNDS.contains(ll)) { say('You appear to be outside the UK. This map covers the UK only.'); return; }
    me = ll;
    if (!meMarker) {
      meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [20, 20] }), title: 'You are here', zIndexOffset: 1000 }).addTo(map);
      meCircle = L.circle(ll, { radius: pos.coords.accuracy, color: '#1a73e8', weight: 1, fillOpacity: .1 }).addTo(map);
    } else { meMarker.setLatLng(ll); meCircle.setLatLng(ll).setRadius(pos.coords.accuracy); }
    if (first) { first = false; if (then) then(ll); else map.setView(ll, Math.max(map.getZoom(), 15)); }
    render();
  }, err => {
    say(err.code === 1 ? 'Location permission was refused. You can search for a place instead.' : 'Could not get your location. Try again or search instead.');
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}

// ---------- Add / edit own places ----------
function setAdding(on) {
  adding = on;
  $('#add').setAttribute('aria-pressed', on);
  $('#addbanner').hidden = !on;
  document.body.classList.toggle('adding', on);
}
function openForm(p, ll) {
  const f = $('#placeform');
  f.reset();
  $('#dlg-title').textContent = p ? 'Edit place' : 'Add an accessible place';
  $('#pf-cat').innerHTML = CATS.map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join('');
  $('#pf-feats').innerHTML = FEATS.map(([k, v]) => `<label><input type="checkbox" name="feat" value="${k}"${p?.feats.includes(k) ? ' checked' : ''}> ${esc(v)}</label>`).join('');
  if (p) for (const k of ['name', 'address', 'phone', 'website', 'notes']) f.elements[k].value = p[k] || '';
  f.elements.cat.value = p?.cats[0] || 'toilets';
  f.elements.start.value = p?.start || ''; f.elements.end.value = p?.end || '';
  $('#pf-when').hidden = f.elements.cat.value !== 'events';
  pendingPos = { p, lat: p ? p.lat : ll.lat, lon: p ? p.lon : ll.lng };
  $('#pf-pos').textContent = `Location: ${pendingPos.lat.toFixed(5)}, ${pendingPos.lon.toFixed(5)}`;
  $('#dlg').showModal();
}
$('#placeform').addEventListener('submit', ev => {
  ev.preventDefault();
  const f = ev.target, g = k => f.elements[k].value.trim();
  if (!g('name')) { f.elements.name.focus(); return; }
  if (g('cat') === 'events' && !g('start')) { f.elements.start.focus(); return; }
  const old = pendingPos.p;
  const editable = old && old.src !== 'osm';
  const p = {
    id: editable ? old.id : 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    src: 'mine', lat: +pendingPos.lat.toFixed(6), lon: +pendingPos.lon.toFixed(6),
    name: g('name'), cats: [g('cat')], feats: [...f.querySelectorAll('[name=feat]:checked')].map(x => x.value),
    address: g('address'), phone: g('phone'), website: g('website'), notes: g('notes'),
    hours: old?.hours || '', updated: new Date().toISOString(),
    start: g('cat') === 'events' ? g('start') : '', end: g('cat') === 'events' ? g('end') : ''
  };
  if (p.feats.includes('changing') && !p.cats.includes('toilets') && p.cats[0] !== 'changing') p.cats.push('changing');
  if (p.feats.includes('toilet') && p.cats[0] !== 'toilets') p.cats.push('toilets');
  st.places[p.id] = p;
  if (st.off.includes(p.cats[0])) st.off = st.off.filter(c => c !== p.cats[0]);
  save(st);
  $('#dlg').close();
  setAdding(false);
  render();
  select(p);
  say(`Saved “${p.name}”.`);
});
$('#pf-cat').addEventListener('change', e => { $('#pf-when').hidden = e.target.value !== 'events'; });
$('#pf-cancel').addEventListener('click', () => { $('#dlg').close(); setAdding(false); });

function removePlace(p) {
  delete st.places[p.id];
  if (published.some(x => x.id === p.id)) st.deleted.push(p.id);
  save(st);
  $('#detail').hidden = true;
  render();
  say(`Deleted “${p.name}”.`);
}

function mergedMine() {
  const m = new Map(published.filter(p => !st.deleted.includes(p.id)).map(p => [p.id, p]));
  for (const p of Object.values(st.places)) m.set(p.id, p);
  return [...m.values()].map(({ _d, src, ...p }) => p);
}

// ---------- Events ----------
map.on('moveend', onMove);
map.on('click', ev => { if (adding) openForm(null, ev.latlng); });
$('#search').addEventListener('submit', ev => { ev.preventDefault(); search($('#q').value); });
$('#locate').addEventListener('click', () => locate());
$('#add').addEventListener('click', () => setAdding(!adding));
$('#addcancel').addEventListener('click', () => setAdding(false));
$('#addhere').addEventListener('click', () => me ? openForm(null, me) : locate(ll => { map.setView(ll, 17); openForm(null, ll); }));
$('#filters').addEventListener('click', () => {
  const box = $('#filterbox'), open = box.hidden;
  box.hidden = !open;
  $('#filters').setAttribute('aria-expanded', open);
  setTimeout(() => map.invalidateSize(), 50);
});
$('#textsize').addEventListener('click', () => {
  st.big = !st.big; save(st);
  document.documentElement.classList.toggle('big', st.big);
  $('#textsize').setAttribute('aria-pressed', st.big);
  setTimeout(() => map.invalidateSize(), 50);
});
$('#lq').addEventListener('input', () => render());
$('#f-feat').innerHTML = '<option value="">Any</option>' + FEATS.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
for (const id of ['#f-full', '#f-free', '#f-feat', '#s-osm', '#s-mine']) $(id).addEventListener('change', () => { render(); fetchArea(); });
$('#chips').addEventListener('click', ev => {
  const b = ev.target.closest('[data-cat]');
  if (!b) return;
  const c = b.dataset.cat;
  st.off = st.off.includes(c) ? st.off.filter(x => x !== c) : [...st.off, c];
  save(st);
  render();
  $(`[data-cat="${c}"]`).focus();
});
$('#list').addEventListener('click', ev => {
  const b = ev.target.closest('[data-id]');
  if (!b) return;
  const p = allPlaces().find(x => x.id === b.dataset.id);
  if (!p) return;
  map.setView([p.lat, p.lon], Math.max(map.getZoom(), 17));
  select(p);
});
$('#detail').addEventListener('click', ev => {
  const p = selected, t = ev.target.closest('button');
  if (!t || !p) return;
  if (t.id === 'd-close') { $('#detail').hidden = true; return; }
  if (t.id === 'd-edit') openForm(p);
  if (t.id === 'd-copy') openForm({ ...p, src: 'osm' });
  if (t.id === 'd-del') $('#d-confirm').innerHTML = `<p class="confirm">Delete “${esc(p.name)}”? <button class="btn small" type="button" id="d-yes">Yes, delete</button> <button class="btn small" type="button" id="d-no">Keep it</button></p>`;
  if (t.id === 'd-yes') removePlace(p);
  if (t.id === 'd-no') $('#d-confirm').innerHTML = '';
});
$('#export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(mergedMine(), null, 1)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'places.json' });
  document.body.append(a); a.click(); a.remove();
  say(`Downloaded ${mergedMine().length} places as places.json.`);
});
$('#import').addEventListener('change', async ev => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const arr = JSON.parse(await file.text());
    let n = 0;
    for (const p of arr) {
      if (typeof p.lat !== 'number' || typeof p.lon !== 'number' || !p.name || !UK_BOUNDS.contains([p.lat, p.lon])) continue;
      st.places[p.id || 'p-' + Date.now().toString(36) + n] = norm({ ...p, src: 'mine' });
      n++;
    }
    save(st); render(); say(`Imported ${n} places.`);
  } catch { say('That file is not a valid places.json.'); }
  ev.target.value = '';
});

function norm(p) {
  return {
    id: String(p.id), src: p.src || 'published', lat: p.lat, lon: p.lon, name: String(p.name),
    cats: (c => c.length ? c : ['other'])((Array.isArray(p.cats) ? p.cats : [p.cat]).filter(c => CAT[c])), feats: (p.feats || []).filter(f => FEAT[f]),
    address: p.address || '', phone: p.phone || '', website: p.website || '', notes: p.notes || '', hours: p.hours || '', updated: p.updated || '',
    start: p.start || '', end: p.end || ''
  };
}

// ---------- Start ----------
if (st.big) { document.documentElement.classList.add('big'); $('#textsize').setAttribute('aria-pressed', 'true'); }
renderChips();
fetch('data/places.json').then(r => r.ok ? r.json() : []).then(arr => {
  published = arr.map(p => norm({ ...p, src: 'published' })).filter(p => p.cats.length);
  render();
}).catch(() => render());
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
