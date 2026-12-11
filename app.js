'use strict';
{
const { CATS, CAT, FEATS, FEAT, yes, okv, fromOsm, isVerified } = AccessData;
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

// ---------- Helpers ----------
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const say = t => { $('#status').textContent = t; };
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const save = s => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch {} };
// ---------- Public transport times ----------
const DAYS = ['Mon–Thu', 'Friday', 'Saturday', 'Sunday'];
// The timetable day runs 04:00 to 03:59, so at 00:30 on Saturday "today" is still Friday.
const dayIdx = () => [3, 0, 0, 0, 0, 1, 2][new Date(Date.now() - 4 * 3600e3).getDay()];
const hhmm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + (m >= 1440 ? ' (after midnight)' : '');
const plural = v => ({ bus: 'buses', coach: 'coaches' }[v] || v + 's');
const vehicle = p => /metro/.test(p.modes) || p.kind === 'subway' ? 'train' : /tram/.test(p.modes) || p.kind === 'tram' ? 'tram' : p.kind === 'ferry' ? 'boat' : p.kind === 'coach' ? 'coach' : 'bus';
function ttLine(p) {
  const r = p.routes ? (p.routes.split(' ').length > 6 ? p.routes.split(' ').slice(0, 6).join(', ') + '…' : p.routes.split(' ').join(', ')) : '';
  if (!p.tt) return [r && 'Routes ' + r, p.kind === 'rail' || p.kind === 'subway' ? 'Tap for live departures' : ''].filter(Boolean).join(' · ');
  const i = dayIdx(), f = p.tt[i * 2], l = p.tt[i * 2 + 1];
  const today = f === -2 ? 'Runs all night' : f < 0 ? `No ${plural(vehicle(p))} today` : `Today ${hhmm(f).slice(0, 5)} – ${hhmm(l).slice(0, 5)}`;
  return [r && 'Routes ' + r, today].filter(Boolean).join(' · ');
}
function ttCard(p) {
  if (!p.kind) return '';
  const v = vehicle(p), rows = [];
  if (p.tt) {
    for (let i = 0; i < DAYS.length; i++) {
      const f = p.tt[i * 2], l = p.tt[i * 2 + 1];
      rows.push(`<tr${i === dayIdx() ? ' class="today"' : ''}><th scope="row">${DAYS[i]}${i === dayIdx() ? ' (today)' : ''}</th>${f === -2 ? '<td colspan="2">Runs all night (24 hours)</td>' : f < 0 ? `<td colspan="2">No ${plural(v)}</td>` : `<td>${hhmm(f)}</td><td>${hhmm(l)}</td>`}</tr>`);
    }
  }
  const routes = p.routes ? `<p class="routes"><span>Routes:</span> ${p.routes.split(' ').map(r => `<span class="rt">${esc(r)}</span>`).join(' ')}</p>` : '';
  const rail = (p.kind === 'rail' || p.kind === 'subway') && p.crs
    ? `<p class="row"><a class="btn small primary" href="https://www.nationalrail.co.uk/live-trains/departures/${esc(p.crs)}/" target="_blank" rel="noopener">Live departures</a>
       <a class="btn small" href="https://www.nationalrail.co.uk/stations/${esc(p.crs)}/" target="_blank" rel="noopener">Station access &amp; opening times</a>
       <a class="btn small" href="https://www.nationalrail.co.uk/help-and-assistance/passenger-assist/" target="_blank" rel="noopener">Book help: Passenger Assist</a></p>` : '';
  const title = p.tt ? `First and last ${v} from here` : p.kind === 'rail' ? 'Trains' : p.kind === 'subway' ? 'Underground' : 'Services';
  return `<section class="pc-tt" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${routes}
    ${rows.length ? `<table><thead><tr><th></th><th scope="col">First</th><th scope="col">Last</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    <p class="hint">From the national bus, tram and Underground timetables (Bus Open Data Service, DfT), week of ${esc(ttDate || dataDate)}. Times can change; check before you travel.</p>` : ''}
    ${rail}${!rows.length && !rail ? '<p class="hint">No timetable for this stop yet.</p>' : ''}
    ${p.feats.some(f => ['wheelchair', 'partial', 'nowc'].includes(f)) ? '' : '<p class="hint">Wheelchair access at this stop is not recorded yet.</p>'}</section>`;
}
// TfL's step-free facts for a London station (lifts, level boarding, ramps, toilets), and live lift faults.
const howMany = (n, all) => n === all ? 'every platform' : `${n} of ${all} platforms`;
function taCard(p) {
  const a = p.ta;
  if (!a) return '';
  const li = [a.lifts ? `${a.lifts} lift${a.lifts > 1 ? 's' : ''} in the station` : 'No lifts in the station'];
  if (a.level) li.push(`Level boarding (no step) at a marked point on ${howMany(a.level, a.plats)}`);
  if (a.ramp) li.push(`Staff ramp onto the train on ${howMany(a.ramp, a.plats)}: ask staff`);
  if (a.step != null || a.gap != null) li.push(`Step up to the train: up to ${a.step ?? '?'} mm; gap: up to ${a.gap ?? '?'} mm`);
  const t = a.toilet;
  if (t) li.push(t.acc ? `Accessible toilet${t.cp ? ' (Changing Places)' : ''}: ${t.where}${t.hours ? ', ' + t.hours.toLowerCase() : ''}${t.radar ? ' · RADAR key' : ''}` : `Toilets (not accessible): ${t.where}`);
  if (a.bb) li.push(a.bb > 0 ? `${a.bb} Blue Badge parking spaces` : 'Blue Badge parking');
  return `<section class="pc-tt pc-ta" aria-label="Step-free access"><h3>Step-free access</h3>
    <ul>${li.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p id="d-lifts" class="hint" role="status">Checking for lift faults…</p>
    <p class="hint">Powered by TfL Open Data.</p></section>`;
}
let liftCache = null;
async function liveLifts(p) {
  try {
    if (!liftCache || Date.now() - liftCache.t > 120e3) liftCache = { t: Date.now(), d: await (await fetch('https://api.tfl.gov.uk/Disruptions/Lifts/v2/')).json() };
    const el = $('#d-lifts');
    if (selected !== p || !el) return;
    const m = liftCache.d.filter(x => x.stationUniqueId === p.ta.id).map(x => x.message);
    el.className = m.length ? 'warn' : 'hint';
    el.textContent = m.length ? 'Lift fault now: ' + m.join(' ') : p.ta.lifts ? 'All lifts are working now (TfL live status).' : 'No lift faults reported.';
  } catch {
    const el = $('#d-lifts');
    if (el) el.textContent = 'Live lift status is not available right now.';
  }
}
// Google's accessibility details for a named place, asked live (Google's terms: show with credit, never store).
const GKEY = 'accessmap-gkey';
const googleKey = () => { try { return localStorage.getItem(GKEY) || window.ACCESSMAP_CONFIG?.googleKey || ''; } catch { return ''; } };
const GENERIC = /^(Accessible toilet|Changing Places toilet|Public toilet|Blue Badge parking|Car park|Petrol station)$/;
const gCache = new Map();
async function googleAccess(p) {
  const box = $('#d-google');
  if (!box) return;
  box.innerHTML = '<section class="pc-tt pc-ta" aria-label="Accessibility on Google Maps"><h3>Accessibility on Google Maps</h3><p class="hint" role="status">Checking Google…</p></section>';
  let g = gCache.get(p.id), msg = '';
  if (g === undefined) {
    try {
      const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': googleKey(), 'X-Goog-FieldMask': 'places.displayName,places.location,places.accessibilityOptions,places.googleMapsUri' },
        body: JSON.stringify({ textQuery: p.name, maxResultCount: 3, locationBias: { circle: { center: { latitude: p.lat, longitude: p.lon }, radius: 100 } } })
      });
      if (!r.ok) throw new Error(r.status === 400 || r.status === 403 ? 'key' : 'net');
      const near = ((await r.json()).places || []).map(x => [x, L.latLng(x.location.latitude, x.location.longitude).distanceTo([p.lat, p.lon])])
        .filter(([, d]) => d <= 150).sort((a, b) => a[1] - b[1]);
      g = near.length ? near[0][0] : null;
      gCache.set(p.id, g);
    } catch (e) {
      msg = e.message === 'key' ? 'Google did not accept the key. Check it under Filters.' : 'Google accessibility info is not available right now.';
    }
  }
  if (selected !== p || !$('#d-google')) return;
  const a = g?.accessibilityOptions || {}, yn = v => v === true ? 'Yes' : v === false ? 'No' : '';
  const rows = [['Wheelchair-accessible entrance', a.wheelchairAccessibleEntrance], ['Accessible toilet', a.wheelchairAccessibleRestroom],
    ['Accessible parking', a.wheelchairAccessibleParking], ['Wheelchair-accessible seating', a.wheelchairAccessibleSeating]].filter(r => yn(r[1]));
  const body = msg ? `<p class="hint">${esc(msg)}</p>`
    : !g ? '<p class="hint">Google has no matching place here.</p>'
    : !rows.length ? '<p class="hint">Google has no accessibility details for this place yet.</p>'
    : `<table><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td class="${v ? 'yes' : 'no'}">${yn(v)}</td></tr>`).join('')}</tbody></table>`;
  $('#d-google').innerHTML = `<section class="pc-tt pc-ta" aria-label="Accessibility on Google Maps"><h3>Accessibility on Google Maps</h3>${body}
    ${g?.googleMapsUri ? `<p class="hint"><a href="${esc(g.googleMapsUri)}" target="_blank" rel="noopener">Open in Google Maps</a></p>` : ''}
    <p class="gcredit">Google Maps</p></section>`;
}
// Petrol stations: who fills up, and how to ask for help at the pump.
// fuelService (free app, not ours) asks the station's staff to come and fill up for you. The store page shows
// "Open" when it is installed: Play Store on Android, App Store on iPhone / iPad, its own link page elsewhere.
const UA = navigator.userAgent;
const FUELSERVICE = /Android/i.test(UA) ? 'market://details?id=org.fuelservice.app'
  : /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'https://apps.apple.com/gb/app/fuelservice/id989579263'
  : 'https://get.fuelservice.org/';
function fuelCard(p) {
  if (!p.cats.includes('fuel')) return '';
  const help = p.feats.includes('fuelhelp');
  return `<section class="pc-tt pc-ta" aria-label="Help to refuel"><h3>Help to refuel</h3>
    <p>${help ? '<strong>Staff fill up your car here (full service).</strong>' : 'Self-service: staff may help if you ask.'}</p>
    <p class="row"><a class="btn small primary" href="${FUELSERVICE}" target="_blank" rel="noopener"><span class="ms" aria-hidden="true">local_gas_station</span> Ask for help with fuelService</a></p>
    <ul><li><strong>fuelService</strong> is a free app: choose this station and it asks staff to come and fill up for you.</li>
    <li>Or call the station before you arrive${p.phone ? ' (use the Call button above)' : ''} and tell them when you will be there.</li>
    <li>At the pump, many stations ask you to sound your horn or flash your lights once if you need help.</li></ul></section>`;
}
const when = p => { const o = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }; const s = p.start ? new Date(p.start).toLocaleString('en-GB', o) : ''; return s + (p.end ? ' to ' + new Date(p.end).toLocaleString('en-GB', new Date(p.end).toDateString() === new Date(p.start).toDateString() ? { hour: '2-digit', minute: '2-digit' } : o) : ''); };
const fmtDist = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1609.34).toFixed(m < 16000 ? 1 : 0) + ' mi';

// ---------- State ----------
const st = load();
st.places ||= {};          // id -> place (added or edited on this device)
st.deleted ||= [];         // ids of published places removed on this device
st.off ||= [];             // categories switched off
const osm = new Map();     // id -> place from OpenStreetMap
let published = [];        // places from data/places.json
let loadedBoxes = [], me = null, selected = null, adding = false, pendingPos = null, ctrl = null;

// ---------- Map ----------
const map = L.map('map', { minZoom: 5, maxZoom: 20, maxBounds: UK_BOUNDS.pad(0.2), maxBoundsViscosity: 0.8, zoomControl: false })
  .setView([START.lat, START.lon], START.zoom);
map.attributionControl.setPrefix(false);   // keeps the map credits to one short line on phones
L.control.zoom({ position: 'bottomright' }).addTo(map);
// A clean, Google-Maps-like vector basemap from OpenFreeMap (free, no key), drawn with MapLibre.
// Falls back to standard OpenStreetMap tiles where the device cannot draw vector maps (no WebGL).
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl'); } catch { return false; } })();
const STYLE = { map: new URL('data/map-style.json', location.href).href, sat: new URL(devicePixelRatio > 1.4 ? 'data/map-style-sat-hd.json' : 'data/map-style-sat.json', location.href).href };
const ESRI_ATTR = 'Imagery &copy; Esri, Vantor, Earthstar Geographics';
// Satellite photos are sharp to zoom 18 and still clear at 19; past that they are only blown up.
const SAT_MAX_ZOOM = 19;
st.sat = st.sat !== false;   // opens on real satellite photos with labels, like Google Maps' satellite view
// With WebGL: one MapLibre map that switches between the street style and the satellite style.
// With a Google key, satellite view waits for Google's photos instead of loading Esri's first.
const BLANK = { version: 8, sources: {}, layers: [] };
const glLayer = hasGL && L.maplibreGL
  ? L.maplibreGL({ style: st.sat ? (googleKey() ? BLANK : STYLE.sat) : STYLE.map })
  : null;
if (glLayer) {   // fixed street-data credits (the plugin would read them from the first style, which may be BLANK)
  glLayer.getAttribution = () => '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  glLayer.addTo(map);
}
// Without WebGL: plain raster tiles.
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const CLARITY = 'https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const streetLayer = glLayer ? null : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTR });
const satLayer = glLayer ? null : L.layerGroup([
  L.tileLayer(CLARITY, { maxZoom: SAT_MAX_ZOOM, maxNativeZoom: 18 }),
  L.tileLayer(ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: SAT_MAX_ZOOM, maxNativeZoom: 19, attribution: OSM_ATTR }),
]);
const cluster = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 40, disableClusteringAtZoom: 16, spiderfyOnMaxZoom: true }).addTo(map);
let meMarker = null, meCircle = null, meAcc = 0;
const markers = new Map();
// Optional: Google's satellite photos, much sharper in UK towns, with the same Google key as the
// accessibility info ("Map Tiles API" switched on for it). Google's rules: show the Google Maps logo
// and Google's own photo credits with the photos, and don't store them (the app never does).
const GSAT = 'accessmap-gsat';
let gsat = null, gsatMsg = '';   // the Google session in use; what Filters says about it
async function googleSatStyle() {
  const key = googleKey();
  if (!key) return null;
  try {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(GSAT)); } catch {}
    if (!s || s.key !== key || s.expiry * 1000 < Date.now() + 864e5) {   // a session lasts two weeks
      const r = await fetch('https://tile.googleapis.com/v1/createSession?key=' + encodeURIComponent(key), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mapType: 'satellite', language: 'en-GB', region: 'GB' }) });
      if (!r.ok) throw new Error('Google said ' + r.status);
      const j = await r.json();
      s = { key, session: j.session, expiry: +j.expiry || Date.now() / 1000 + 7 * 86400 };
      try { localStorage.setItem(GSAT, JSON.stringify(s)); } catch {}
    }
    const style = await (await fetch(STYLE.sat)).json();
    style.sources.esri = { type: 'raster', tileSize: style.sources.esri.tileSize, maxzoom: 20,
      tiles: [`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(s.session)}&key=${encodeURIComponent(key)}`] };
    gsatMsg = 'Satellite view is using Google Maps photos.';
    return { style, s };
  } catch {
    gsatMsg = 'Google did not give satellite photos for this key, so the free Esri photos are shown. To use Google\'s photos, switch on "Map Tiles API" for the key.';
    return null;
  }
}
// Google Maps logo and Google's photo credits, bottom left, apart from the other map credits.
const gBadge = L.control({ position: 'bottomleft' });
gBadge.onAdd = () => L.DomUtil.create('div', 'gbadge');
gBadge.addTo(map);
gBadge.getContainer().hidden = true;
gBadge.getContainer().innerHTML = '<img src="vendor/google-maps-logo.png" alt="Google Maps" height="18"><span></span>';
let creditTimer = 0;
function googleCredits() {   // Google's credits change with the place shown; also tells how far its photos zoom
  clearTimeout(creditTimer);
  if (!gsat || !st.sat) return;
  creditTimer = setTimeout(async () => {
    const b = map.getBounds(), c = map.getCenter(), f = n => n.toFixed(5);
    try {
      const r = await fetch(`https://tile.googleapis.com/tile/v1/viewport?session=${encodeURIComponent(gsat.session)}&key=${encodeURIComponent(gsat.key)}` +
        `&zoom=${Math.round(map.getZoom())}&north=${f(Math.min(b.getNorth(), 89))}&south=${f(Math.max(b.getSouth(), -89))}&east=${f(b.getEast())}&west=${f(b.getWest())}`);
      if (!r.ok || !gsat) return;
      const j = await r.json();
      gBadge.getContainer().querySelector('span').textContent = j.copyright || '';
      const top = (j.maxZoomRects || []).filter(q => c.lat <= q.north && c.lat >= q.south && c.lng <= q.east && c.lng >= q.west)
        .reduce((a, q) => Math.max(a, q.maxZoom), 0);
      if (top && st.sat) map.setMaxZoom(Math.min(20, Math.max(SAT_MAX_ZOOM, top + 1)));
    } catch {}
  }, 500);
}
map.on('moveend', googleCredits);
let imgAttr = '', styleReq = 0;
function useImagery(google) {   // which photos are on: Google's, Esri's (google false) or none (street map)
  gsat = google || null;
  const a = st.sat && !google ? ESRI_ATTR : '';
  if (a !== imgAttr) { if (imgAttr) map.attributionControl.removeAttribution(imgAttr); if (a) map.attributionControl.addAttribution(a); imgAttr = a; }
  gBadge.getContainer().hidden = !gsat;
  map.setMaxZoom(st.sat ? (gsat ? 20 : SAT_MAX_ZOOM) : 20);   // zooms out a step if needed
  if ($('#gsat-status')) $('#gsat-status').textContent = googleKey() ? gsatMsg : '';
  googleCredits();
}
let baseShown = null;
function setBase(sat) {
  st.sat = sat; save(st);
  if (glLayer) {
    const gl = glLayer.getMaplibreMap(), n = ++styleReq;
    if (sat && googleKey()) {
      googleSatStyle().then(g => { if (n !== styleReq) return; gl.setStyle(g ? g.style : STYLE.sat); useImagery(g && g.s); });
    } else {
      if (baseShown !== null) gl.setStyle(sat ? STYLE.sat : STYLE.map);
      useImagery(null);
    }
  } else {
    if (sat) { map.removeLayer(streetLayer); satLayer.addTo(map); } else { map.removeLayer(satLayer); streetLayer.addTo(map); }
    useImagery(null);
  }
  baseShown = sat;
  for (const b of document.querySelectorAll('.layers, #layers2')) {
    b.setAttribute('aria-pressed', sat);
    b.setAttribute('aria-label', sat ? 'Show the street map' : 'Show satellite photos');
  }
  $('#layers .lbl').textContent = sat ? 'Map' : 'Satellite';
  $('#layers').classList.toggle('to-map', sat);
}
$('#layers').addEventListener('click', () => setBase(!st.sat));
$('#layers2').addEventListener('click', () => setBase(!st.sat));
setBase(st.sat);

const catOf = p => CAT[p.cats[0]] || CAT.other;
// Google-Maps-like markers: small round category icons; the selected place gets a big red pin.
const iconFor = (p, sel) => {
  const c = catOf(p);
  if (sel) return L.divIcon({ className: '', iconSize: [36, 50], iconAnchor: [18, 49],
    html: `<div class="pin sel"><svg viewBox="0 0 30 40" width="36" height="50" aria-hidden="true"><path d="M15 39S28 25.5 28 15A13 13 0 0 0 2 15C2 25.5 15 39 15 39z" fill="#ea4335" stroke="#b31412" stroke-width="1.2"/><circle cx="15" cy="15" r="5" fill="#b31412"/></svg></div>` });
  return L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13],
    html: `<div class="poi${p.src !== 'osm' ? ' mine' : ''}" style="background:${c.color}"><span class="ms" aria-hidden="true">${p.icon || c.icon}</span></div>` });
};
// One-line access summary, like the rating line in Google Maps.
function access(p) {
  const f = p.feats;
  const wc = f.includes('toilet') && p.cats[0] !== 'toilets' ? ' · accessible toilet' : '';
  if (f.includes('wheelchair')) return ['ok', 'Wheelchair accessible' + wc];
  if (f.includes('partial')) return ['part', 'Partly wheelchair accessible' + wc];
  if (f.includes('nowc')) return ['bad', 'Not wheelchair accessible'];
  if (f.includes('unknown')) return ['part', 'Wheelchair access not recorded'];
  if (p.cats[0] === 'parking') return ['ok', 'Blue Badge parking'];
  if (f.includes('toilet')) return ['ok', 'Accessible toilet'];
  return null;
}
function setSheet(s) {
  document.body.dataset.sheet = s;
  setTab(s === 'closed' ? 'explore' : 'nearby');
  $('#handle').setAttribute('aria-label', s === 'full' ? 'Show less of the list' : 'Show more of the list');
}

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
  if ($('#f-ver').checked && !isVerified(p)) return false;
  if ($('#f-full').checked && !p.feats.includes('wheelchair') && !['toilets', 'parking', 'changing', 'events'].includes(p.cats[0])) return false;
  if (st.blc && !p.feats.includes('bluelight')) return false;
  if ($('#f-wc').checked && !p.feats.some(f => ['toilet', 'changing', 'radar'].includes(f))) return false;
  if ($('#f-free').checked && !p.feats.includes('free')) return false;
  const need = $('#f-feat').value;
  if (need && !p.feats.includes(need)) return false;
  if (p.cats.includes('events') && (p.end || p.start) && new Date(p.end || p.start) < new Date()) return false;
  return true;
}
const origin = () => me || map.getCenter();

// ---------- Render ----------
function render() {
  const z = map.getZoom(), near = map.getBounds().pad(0.6);
  // Small unnamed things (car park bays, unnamed toilets) appear only when zoomed in, like Google Maps.
  const shown = allPlaces().filter(p => passes(p) && (p.src !== 'osm' || (p.mz || 13) <= z));
  cluster.clearLayers();
  markers.clear();
  cluster.addLayers(shown.filter(p => near.contains([p.lat, p.lon])).map(p => {
    const m = L.marker([p.lat, p.lon], { icon: iconFor(p, selected?.id === p.id), title: p.name, keyboard: true, riseOnHover: true });
    m.on('click', () => select(p));
    markers.set(p.id, m);
    return m;
  }));
  const counts = {};
  const b = map.getBounds();
  const lq = $('#lq').value.trim().toLowerCase();
  const inView = shown.filter(p => b.contains([p.lat, p.lon]) && (!lq || p.name.toLowerCase().includes(lq)));
  for (const p of allPlaces()) if (b.contains([p.lat, p.lon]) && (!$('#f-ver').checked || isVerified(p))) for (const c of p.cats) counts[c] = (counts[c] || 0) + 1;
  renderChips(counts);
  const o = L.latLng(origin());
  inView.forEach(p => { p._d = o.distanceTo([p.lat, p.lon]); });
  inView.sort((x, y) => x._d - y._d);
  $('#list').innerHTML = inView.slice(0, 150).map(p => {
    const c = catOf(p), ac = access(p);
    return `<li><button type="button" data-id="${esc(p.id)}"><span>
      <span class="nm">${esc(p.name)}</span>
      <span class="sub">${esc(p.kindLabel || c.label)}${p.stopRef ? ' ' + esc(p.stopRef) : ''} · ${fmtDist(p._d)}</span>
      ${p.kind ? `<span class="sub tt">${esc(ttLine(p))}</span>` : ''}
      ${p.start ? `<span class="sub">${esc(when(p))}</span>` : ''}
      ${p.feats.includes('bluelight') ? '<span class="sub blc">Blue Light Card discount</span>' : ''}
      ${ac ? `<span class="acc ${ac[0]}"><span class="ms" aria-hidden="true">accessible</span>${ac[1]}</span>` : ''}
      </span><span class="dot" style="background:${c.color}"><span class="ms" aria-hidden="true">${p.icon || c.icon}</span></span></button></li>`;
  }).join('');
  if (!ctrl) {
    if (st.blc && !inView.length) say('No Blue Light Card places added in this area yet. When you know a place that takes the card, add it with the add-place button and tick “Blue Light Card discount”.');
    else if (map.getZoom() < MIN_ZOOM_TO_LOAD && !inView.length) say('Search a town or postcode, or press “Near me”, then zoom in to see accessible places.');
    else say(((k, n) => `${n} ${$('#f-ver').checked ? 'verified ' : ''}place${n === 1 ? '' : 's'}${k ? ` and ${k} station${k === 1 ? '' : 's'} and stop${k === 1 ? '' : 's'}` : ''} in this area`)(inView.filter(p => p.kind).length, inView.filter(p => !p.kind).length) + `${me ? ', nearest to you first' : ''}.` + ((n => me && n ? ` Nearest: ${n.name}, ${fmtDist(n._d)} away.` : '')(inView.find(p => p.kind !== 'bus' && p.kind !== 'coach'))) + (map.getZoom() < MIN_ZOOM_TO_LOAD ? ' Zoom in to load more.' : ''));
  }
}
function renderChips(counts = {}) {
  $('#catchips').innerHTML = CATS.map(c => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${!st.off.includes(c.id)}">
    <span class="ms" aria-hidden="true" style="color:${c.color}">${c.icon}</span>${esc(c.label)}${counts[c.id] ? ` <span class="n">${counts[c.id]}</span>` : ''}</button>`).join('');
}

function select(p) {
  clearSpot(); stopTalking();
  const prev = selected;
  selected = p;
  if (prev && markers.has(prev.id)) markers.get(prev.id).setIcon(iconFor(prev, false));
  if (markers.has(p.id)) markers.get(p.id).setIcon(iconFor(p, true)).setZIndexOffset(1000);
  const c = catOf(p), ac = access(p);
  const cats = p.kind ? p.kindLabel + (p.stopRef ? ' ' + p.stopRef : '') : p.cats.map(x => CAT[x]?.label).filter(Boolean).join(' · ');
  const dist = fmtDist(L.latLng(origin()).distanceTo([p.lat, p.lon])) + (me ? ' away' : ' from map centre');
  const feats = p.feats.filter(f => !['wheelchair', 'partial', 'nowc', 'unknown'].includes(f) || !ac)
    .map(f => `<li class="badge ${['partial', 'nowc', 'unknown', 'paid'].includes(f) ? (f === 'nowc' ? 'bad' : 'part') : 'ok'}">${esc(FEAT[f] || f)}</li>`).join('')
    + (p.tfac || []).map(f => `<li class="badge ok">${esc(f)}</li>`).join('');
  const web = safeUrl(p.website), tel = p.phone.replace(/[^\d+]/g, '');
  const info = [
    ['event', p.start ? esc(when(p)) : ''], ['location_on', esc(p.address)], ['schedule', esc(p.hours)],
    ['call', p.phone ? `<a href="tel:${esc(tel)}">${esc(p.phone)}</a>` : ''],
    ['language', web ? `<a href="${esc(web)}" target="_blank" rel="noopener">${esc(p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''],
    ['local_parking', esc(p.spaces)], ['payments', esc(p.fee)], ['info', esc(p.notes)], [p.kind ? p.icon || 'train' : 'apartment', esc(p.operator)]
  ].filter(r => r[1]).map(([i, v]) => `<li><span class="ms" aria-hidden="true">${i}</span><span>${v}</span></li>`).join('');
  const dir = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
  const edit = p.src === 'osm' && ['naptan', 'council'].includes(p.osmType) ? ''
    : p.src === 'osm'
    ? `<a class="act" href="https://www.openstreetmap.org/edit?${p.osmType}=${p.osmId}" target="_blank" rel="noopener"><span class="c"><span class="ms" aria-hidden="true">edit</span></span>Fix</a>
       <button class="act" type="button" id="d-copy"><span class="c"><span class="ms" aria-hidden="true">content_copy</span></span>Copy</button>`
    : `<button class="act" type="button" id="d-edit"><span class="c"><span class="ms" aria-hidden="true">edit</span></span>Edit</button>
       <button class="act" type="button" id="d-del"><span class="c"><span class="ms" aria-hidden="true">delete</span></span>Delete</button>`;
  const src = p.osmType === 'naptan' ? 'From the national bus, tram and Underground timetables (Bus Open Data Service)' : p.osmType === 'council' ? `From ${p.operator} open data (Open Government Licence)` : p.src === 'osm' ? 'From OpenStreetMap' + (p.checked ? ', last checked on site ' + p.checked : '') + (dataDate ? ' (data of ' + dataDate + ')' : '') : p.src === 'mine' ? 'Added on this device' + (p.updated ? ', ' + p.updated.slice(0, 10) : '') : 'Added by Access Map UK' + (p.updated ? ', ' + p.updated.slice(0, 10) : '');
  const d = $('#detail');
  d.innerHTML = `<div class="pc-top"><button class="iconbtn" type="button" id="d-close" aria-label="Back to the list"><span class="ms" aria-hidden="true">arrow_back</span></button></div>
    <div class="pc-head"><h2 tabindex="-1">${esc(p.name)}</h2><p class="pc-cat">${esc(cats)} · ${dist}</p>
    ${ac ? `<p class="pc-acc ${ac[0]}"><span class="ms" aria-hidden="true">accessible</span>${ac[1]}</p>` : ''}</div>
    <div class="pc-acts">
      <a class="act primary" href="${dir}" target="_blank" rel="noopener"><span class="c"><span class="ms" aria-hidden="true">directions</span></span>Directions</a>
      <a class="act" href="${waze(p.lat, p.lon)}" target="_blank" rel="noopener"><span class="c"><span class="ms" aria-hidden="true">navigation</span></span>Waze</a>
      ${p.phone ? `<a class="act" href="tel:${esc(tel)}"><span class="c"><span class="ms" aria-hidden="true">call</span></span>Call</a>` : ''}
      ${web ? `<a class="act" href="${esc(web)}" target="_blank" rel="noopener"><span class="c"><span class="ms" aria-hidden="true">language</span></span>Website</a>` : ''}
      <button class="act" type="button" id="d-share"><span class="c"><span class="ms" aria-hidden="true">share</span></span>Share</button>
      ${SAY_BTN}
      ${edit}
    </div>
    ${ttCard(p)}${taCard(p)}${fuelCard(p)}<div id="d-google"></div>
    ${feats ? `<ul class="pc-feats" aria-label="Access features">${feats}</ul>` : ''}
    <ul class="pc-info">${info}<li class="loc"><span class="ms" aria-hidden="true">pin_drop</span><span><a href="${plusUrl(plusCode(p.lat, p.lon))}" target="_blank" rel="noopener">${plusCode(p.lat, p.lon)}</a> · <a id="d-w3" class="w3w" href="https://what3words.com/${p.lat.toFixed(6)},${p.lon.toFixed(6)}" target="_blank" rel="noopener">///${w3wKey() ? '…' : ' 3 words'}</a></span></li></ul>
    <p class="pc-src">${esc(src)}</p><div id="d-confirm"></div>`;
  d.hidden = false;
  if (p.ta) liveLifts(p);
  if (googleKey() && !p.kind && !GENERIC.test(p.name)) googleAccess(p);
  if (w3wKey()) w3words(p.lat.toFixed(6), p.lon.toFixed(6)).then(j => {
    const a = $('#d-w3'); if (selected !== p || !a) return;
    a.textContent = '///' + j.words; a.href = 'https://what3words.com/' + j.words;
  }).catch(() => { const a = $('#d-w3'); if (a && selected === p) a.textContent = '/// 3 words'; });
  $('#results').hidden = true;
  if (['closed', 'peek'].includes(document.body.dataset.sheet)) setSheet('half');
  $('#panel').scrollTop = 0;
  d.querySelector('h2').focus({ preventScroll: true });
}
function closeDetail() {
  clearSpot(); stopTalking();
  if (selected && markers.has(selected.id)) markers.get(selected.id).setIcon(iconFor(selected, false));
  selected = null;
  $('#detail').hidden = true;
  $('#results').hidden = false;
}

// ---------- Exact location: Plus Code (free, works offline) and what3words (needs a what3words key) ----------
const OLC = '23456789CFGHJMPQRVWX';
// Open Location Code ("Plus Code") of 11 characters: a box about 3 m across. Google Maps and Apple Maps find it.
function plusCode(lat, lng) {
  let la = Math.floor(Math.round((Math.min(Math.max(lat, -90), 90) + 90) * 25e6 * 1e6) / 1e6);
  let lo = Math.floor(Math.round((((lng + 180) % 360) + 360) % 360 * 8192e3 * 1e6) / 1e6);
  la = Math.min(la, 180 * 25e6 - 1);
  let c = '';
  for (let i = 0; i < 5; i++) { c = OLC[(la % 5) * 4 + lo % 4] + c; la = Math.floor(la / 5); lo = Math.floor(lo / 4); }
  for (let i = 0; i < 5; i++) { c = OLC[la % 20] + OLC[lo % 20] + c; la = Math.floor(la / 20); lo = Math.floor(lo / 20); }
  return c.slice(0, 8) + '+' + c.slice(8, 11);
}
const W3KEY = 'accessmap-w3wkey';
const w3wKey = () => { try { return localStorage.getItem(W3KEY) || window.ACCESSMAP_CONFIG?.what3wordsKey || ''; } catch { return ''; } };
let spotMarker = null;
function clearSpot() { if (spotMarker) { spotMarker.remove(); spotMarker = null; } }
// The card for "my location" (blue dot / pin button) or a point long-pressed on the map.
function showSpot(ll, mine, update, sub) {
  if (!ll) return;
  if (!update) stopTalking();
  if (selected && !selected.spot && markers.has(selected.id)) markers.get(selected.id).setIcon(iconFor(selected, false));
  clearSpot();
  if (!mine) spotMarker = L.marker(ll, { icon: iconFor({ cats: [] }, true), title: 'Dropped pin', zIndexOffset: 1000 }).addTo(map);
  const lat = ll.lat.toFixed(6), lon = ll.lng.toFixed(6), pc = plusCode(ll.lat, ll.lng);
  selected = { id: 'spot', spot: true, mine, lat: ll.lat, lon: ll.lng, acc: mine ? meAcc : 0, pc, w3: '' };
  const acc = Math.round(meAcc), gmaps = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
  const d = $('#detail');
  d.innerHTML = `<div class="pc-top"><button class="iconbtn" type="button" id="d-close" aria-label="Back to the list"><span class="ms" aria-hidden="true">arrow_back</span></button></div>
    <div class="pc-head"><h2 tabindex="-1">${mine ? 'My exact location' : 'Dropped pin'}</h2>
    <p class="pc-cat">${mine ? `GPS accurate to about ${acc} m` : sub || 'The point you pressed on the map'}</p>
    ${mine && acc > 20 ? '<p class="pc-acc part"><span class="ms" aria-hidden="true">gps_not_fixed</span>Not precise yet. Go near a window or outside; the codes update by themselves.</p>' : ''}</div>
    <div class="pc-acts">
      <button class="act primary" type="button" id="s-share"><span class="c"><span class="ms" aria-hidden="true">share</span></span>Share</button>
      <button class="act" type="button" id="s-copy"><span class="c"><span class="ms" aria-hidden="true">content_copy</span></span>Copy</button>
      <a class="act" id="s-sms" href="${smsHref(selected)}"><span class="c"><span class="ms" aria-hidden="true">sms</span></span>${carer() ? 'Text carer' : 'Text'}</a>
      ${mine ? '' : `<a class="act" href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}" target="_blank" rel="noopener"><span class="c"><span class="ms" aria-hidden="true">directions</span></span>Directions</a>
`}
      ${SAY_BTN}
    </div>
    <dl class="codes">
      <dt>what3words</dt><dd id="s-w3w"><a class="code w3w" href="https://what3words.com/${lat},${lon}" target="_blank" rel="noopener">///${w3wKey() ? '…' : ' Tap to see the 3 words'}</a>
        <span class="hint">${w3wKey() ? 'Finding the 3 words…' : 'Opens what3words at this exact spot; press Navigate there to go. To show the words here, add a what3words key under Filters.'}</span></dd>
      <dt>Plus Code</dt><dd><a class="code" href="${plusUrl(pc)}" target="_blank" rel="noopener">${pc}</a><span class="hint">Marks a 3 m square. Tap to open it in Google Maps, or type it into any map app. The app works it out even with no signal.</span></dd>
      <dt>Coordinates</dt><dd><a class="code" ${mapsLink(lat, lon, 'Pin')}>${lat}, ${lon}</a><span class="hint">Tap to open in your map app.</span></dd>
    </dl>
    <div class="openin" role="group" aria-label="Open this spot in another map"><span>Open in</span>${openIn(lat, lon, mine ? 'My location' : 'Dropped pin')}</div>
    <p class="hint">Tip: you can also type a Plus Code, ///3 words or coordinates into the search box to go there.</p>
    <p class="hint">In an emergency, call 999 and read out these codes. If you are deaf or cannot speak, register for emergencySMS now: text <b>register</b> to 999 and follow the replies.</p>`;
  d.hidden = false;
  $('#results').hidden = true;
  if (w3wKey()) w3words(lat, lon).then(j => {
      if (selected?.pc !== pc) return;
      selected.w3 = j.words;
      $('#s-sms').href = smsHref(selected);
      $('#s-w3w').innerHTML = `<a class="code w3w" href="https://what3words.com/${esc(j.words)}" target="_blank" rel="noopener">///${esc(j.words)}</a><span class="hint">Near ${esc(j.nearestPlace || 'here')}. Tap to open it on what3words. Most UK 999 services accept what3words.</span>`;
    }).catch(e => { if (selected?.pc === pc) $('#s-w3w .hint').textContent = `what3words did not give the words${e.message ? ' (' + e.message + ')' : ''}. Check your key under Filters; the link above still works.`; });
  if (update) return;
  if (['closed', 'peek'].includes(document.body.dataset.sheet)) setSheet('half');
  $('#panel').scrollTop = 0;
  d.querySelector('h2').focus({ preventScroll: true });
}
const CARER = 'accessmap-carer';
const carer = () => { try { return (localStorage.getItem(CARER) || '').replace(/[^\d+]/g, ''); } catch { return ''; } };
const spotUrl = p => `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
// "?&body=" works for both Android and iPhone messages apps.
const smsHref = p => `sms:${carer()}?&body=${encodeURIComponent(spotText(p) + ' ' + spotUrl(p))}`;
const waze = (lat, lon) => `https://www.waze.com/ul?ll=${lat.toFixed(6)},${lon.toFixed(6)}&navigate=yes`;

// ---------- Read aloud: the phone's own voice in the app, the browser's voice on the web ----------
const nativeApp = () => !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor.nativePromise);
const SAY_BTN = nativeApp() || 'speechSynthesis' in window
  ? '<button class="act" type="button" id="d-say"><span class="c"><span class="ms" aria-hidden="true">volume_up</span></span><span class="t">Listen</span></button>' : '';
let talking = false;
function stopTalking() {
  if (!talking) return;
  talking = false;
  if (nativeApp()) window.Capacitor.nativePromise('TextToSpeech', 'stop', {}).catch(() => {}); else speechSynthesis.cancel();
  const b = $('#d-say');
  if (b) { b.querySelector('.ms').textContent = 'volume_up'; b.querySelector('.t').textContent = 'Listen'; }
}
function readAloud(b) {
  if (talking) { stopTalking(); return; }
  const d = $('#detail'), txt = e => { const c = e.cloneNode(true); c.querySelectorAll('.ms').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
  const q = sel => [...d.querySelectorAll(sel)].map(txt).filter(Boolean);
  const spell = code => code.split('+').map(x => x.split('').join(' ')).join(', plus, ');
  const p = selected;
  const text = (p.spot
    ? [...q('h2'), ...q('.pc-cat'), ...q('.pc-acc'), 'Plus Code: ' + spell(p.pc), p.w3 ? 'what3words: ' + p.w3.split('.').join(', ') : '']
    : [...q('h2'), ...q('.pc-cat'), ...q('.pc-acc'), ...q('.pc-feats li'), ...q('.pc-info li:not(.loc) > span:last-child')]).filter(Boolean).join('. ');
  talking = true;
  b.querySelector('.ms').textContent = 'stop'; b.querySelector('.t').textContent = 'Stop';
  const done = () => { if (talking) stopTalking(); };
  if (nativeApp()) window.Capacitor.nativePromise('TextToSpeech', 'speak', { text, lang: 'en-GB', rate: 1, pitch: 1, volume: 1, category: 'playback' }).then(done, done);
  else { const u = new SpeechSynthesisUtterance(text); u.lang = 'en-GB'; u.onend = u.onerror = done; speechSynthesis.cancel(); speechSynthesis.speak(u); }
}
function spotText(p) {
  const at = `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
  return `${p.mine ? 'My location' : 'Location'}: ${p.w3 ? `///${p.w3} https://what3words.com/${p.w3}` : `3 words: https://what3words.com/${at}`} · Plus Code ${p.pc} · ${at.replace(',', ', ')} · Google Maps:`;
}
// Links that open a spot in map apps. Android's "geo:" link offers every map app on the phone.
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(navigator.userAgent);
const plusUrl = pc => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pc)}`;
const appleUrl = (lat, lon, label) => `https://maps.apple.com/?ll=${lat},${lon}&q=${encodeURIComponent(label)}`;
const geoUrl = (lat, lon, label) => `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(label)})`;
const mapsLink = (lat, lon, label) => ANDROID ? `href="${geoUrl(lat, lon, label)}"`
  : `href="${IOS ? appleUrl(lat, lon, label) : `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`}" target="_blank" rel="noopener"`;
function openIn(lat, lon, label) {
  return [ANDROID && ['Any map app', geoUrl(lat, lon, label), true],
    ['Google Maps', `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`],
    IOS && ['Apple Maps', appleUrl(lat, lon, label)],
    ['Waze', waze(+lat, +lon)],
    ['what3words', `https://what3words.com/${lat},${lon}`],
    ['OpenStreetMap', `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=19/${lat}/${lon}`]
  ].filter(Boolean).map(([t, u, here]) => `<a class="btn small" href="${esc(u)}"${here ? '' : ' target="_blank" rel="noopener"'}>${t}</a>`).join('');
}
// what3words answers, kept for this visit so each spot is asked once.
const w3cache = new Map();
function w3words(lat, lon) {
  const k = lat + ',' + lon;
  if (!w3cache.has(k)) w3cache.set(k, fetch(`https://api.what3words.com/v3/convert-to-3wa?coordinates=${k}&language=en&key=${encodeURIComponent(w3wKey())}`)
    .then(r => r.json()).then(j => { if (!j.words) throw new Error(j.error?.message || ''); return j; })
    .catch(e => { w3cache.delete(k); throw e; }));
  return w3cache.get(k);
}
// Plus Code -> the middle of its box. A short code ("VR44+GJH") is the match nearest to ref.
function plusDecode(code, ref) {
  const m = /^([2-9CFGHJMPQRVWX]{2,8})\+([2-9CFGHJMPQRVWX]{0,3})$/i.exec(code.replace(/\s/g, ''));
  if (!m || m[1].length % 2 || m[2].length === 1) return null;
  const pad = 8 - m[1].length;
  if (pad && !ref) return null;
  const all = ((pad ? plusCode(ref.lat, ref.lng).replace('+', '').slice(0, pad) : '') + m[1] + m[2]).toUpperCase();
  let lat = -90, lng = -180, r = 20, latRes = 20, lngRes = 20;
  for (let k = 0; k < Math.min(all.length, 10) / 2; k++) { lat += OLC.indexOf(all[2 * k]) * r; lng += OLC.indexOf(all[2 * k + 1]) * r; latRes = lngRes = r; r /= 20; }
  if (all.length > 10) { latRes /= 5; lngRes /= 4; const g = OLC.indexOf(all[10]); lat += Math.floor(g / 4) * latRes; lng += (g % 4) * lngRes; }
  lat += latRes / 2; lng += lngRes / 2;
  if (pad) {
    const R = Math.pow(20, 2 - pad / 2), h = R / 2;
    if (ref.lat + h < lat && lat - R >= -90) lat -= R; else if (ref.lat - h > lat && lat + R <= 90) lat += R;
    if (ref.lng + h < lng) lng -= R; else if (ref.lng - h > lng) lng += R;
  }
  return L.latLng(lat, lng);
}
// "///filled.count.soap" typed in the search box.
async function findWords(words) {
  if (w3wKey()) {
    try {
      const j = await (await fetch(`https://api.what3words.com/v3/convert-to-coordinates?words=${encodeURIComponent(words)}&key=${encodeURIComponent(w3wKey())}`)).json();
      if (j.coordinates) { const ll = L.latLng(j.coordinates.lat, j.coordinates.lng); map.setView(ll, 18); showSpot(ll, false, false, '///' + words + ', the place you searched for'); say(''); return; }
    } catch {}
  }
  // Without a what3words key the app cannot look the words up itself; what3words' own page shows the place.
  clearSpot(); stopTalking();
  selected = { id: 'words' };
  const d = $('#detail');
  d.innerHTML = `<div class="pc-top"><button class="iconbtn" type="button" id="d-close" aria-label="Back to the list"><span class="ms" aria-hidden="true">arrow_back</span></button></div>
    <div class="pc-head"><h2 tabindex="-1" class="w3w">///${esc(words)}</h2><p class="pc-cat">A what3words address</p></div>
    <p class="openin"><a class="btn primary" href="https://what3words.com/${encodeURIComponent(words)}" target="_blank" rel="noopener">Open ///${esc(words)} on what3words</a></p>
    <p class="hint">what3words shows the exact 3 m square; press <b>Navigate</b> there to go with Google Maps, Apple Maps or Waze. To jump to 3-word addresses inside this app, add a what3words key under Filters.</p>`;
  d.hidden = false; $('#results').hidden = true;
  if (['closed', 'peek'].includes(document.body.dataset.sheet)) setSheet('half');
  d.querySelector('h2').focus({ preventScroll: true });
  say('');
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
let tileIndex = null, dataDate = '', ttDate = '';
const tilesDone = new Set();
const tileReady = fetch('data/osm/index.json').then(r => r.ok ? r.json() : null)
  .then(j => { if (j?.tiles) { tileIndex = new Set(j.tiles); dataDate = j.built; ttDate = j.transit || ''; } }).catch(() => {});
async function fetchTiles(b = map.getBounds().pad(0.2)) {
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
    const pcm = /^([2-9CFGHJMPQRVWX]{2,8}\+[2-9CFGHJMPQRVWX]{0,3})(?:[\s,]+(.+))?$/i.exec(q);
    if (pcm) {   // Plus Code, maybe a short one with a town: "VR44+GJH Gloucester"
      let ref = map.getCenter();
      if (pcm[2]) { const r = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=gb&q=' + encodeURIComponent(pcm[2]))).json(); if (r[0]) ref = L.latLng(+r[0].lat, +r[0].lon); }
      const ll = plusDecode(pcm[1], ref);
      if (ll) { map.setView(ll, 18); showSpot(ll, false, false, 'Plus Code ' + pcm[1].toUpperCase() + ', the place you searched for'); say(''); return; }
    }
    const co = /^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/.exec(q);
    if (co) { const ll = L.latLng(+co[1], +co[2]); map.setView(ll, 18); showSpot(ll, false, false, 'The coordinates you searched for'); say(''); return; }
    const w3 = /^(?:\/\/\/|w3w\.co\/|what3words\.com\/)?\s*([a-z]+\.[a-z]+\.[a-z]+)$/i.exec(q);
    if (w3) { await findWords(w3[1].toLowerCase()); return; }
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
    me = ll; meAcc = pos.coords.accuracy;
    if (selected?.mine && (ll.distanceTo([selected.lat, selected.lon]) > 3 || Math.abs(meAcc - selected.acc) > 5)) showSpot(ll, true, true);
    if (!meMarker) {
      meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [20, 20] }), title: 'You are here: tap for your exact location', zIndexOffset: 1000 }).addTo(map).on('click', () => showSpot(me, true));
      meCircle = L.circle(ll, { radius: pos.coords.accuracy, color: '#1a73e8', weight: 1, fillOpacity: .1 }).addTo(map);
    } else { meMarker.setLatLng(ll); meCircle.setLatLng(ll).setRadius(pos.coords.accuracy); }
    if (first) { first = false; if (then) then(ll); else nearMe(ll); }
    render();
  }, err => {
    say(err.code === 1 ? 'Location permission was refused. You can search for a place instead.' : 'Could not get your location. Try again or search instead.');
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}

// "Near me": load the area around the person, then frame the nearest accessible places.
async function nearMe(ll) {
  say('Finding accessible places near you…');
  map.setView(ll, 16);
  if ($('#s-osm').checked) {
    await tileReady;
    if (tileIndex) await fetchTiles(L.latLngBounds([ll.lat - 0.1, ll.lng - 0.15], [ll.lat + 0.1, ll.lng + 0.15]));
  }
  const near = allPlaces()
    .filter(p => passes(p) && (p.src !== 'osm' || (p.mz || 13) <= 15) && p.kind !== 'bus' && p.kind !== 'coach')
    .map(p => [p, ll.distanceTo([p.lat, p.lon])])
    .sort((a, b) => a[1] - b[1]).slice(0, 5);
  if (!near.length) { map.setView(ll, 15); if (st.blc) return; say('No accessible places found near you with these filters. Try turning some filters off.'); return; }
  map.fitBounds(L.latLngBounds([ll, ...near.map(([p]) => [p.lat, p.lon])]), { padding: [60, 60], maxZoom: 17 });
  if (map.getZoom() < 15) map.setView(ll, 15);
  if (['closed', 'peek'].includes(document.body.dataset.sheet)) setSheet('half');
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
  closeDetail();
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
map.on('contextmenu', ev => { if (!adding) showSpot(ev.latlng, false); });
$('#spot').addEventListener('click', () => me ? (map.setView(me, Math.max(map.getZoom(), 17)), showSpot(me, true)) : locate(ll => { map.setView(ll, 17); showSpot(ll, true); }));
$('#search').addEventListener('submit', ev => { ev.preventDefault(); search($('#q').value); });
$('#locate').addEventListener('click', () => locate());
$('#add').addEventListener('click', () => setAdding(!adding));
$('#addcancel').addEventListener('click', () => setAdding(false));
$('#addhere').addEventListener('click', () => me ? openForm(null, me) : locate(ll => { map.setView(ll, 17); openForm(null, ll); }));
function toggleFilters(open) {
  $('#filterbox').hidden = !open;
  $('#filters').setAttribute('aria-expanded', open);
  if (open) $('#f-full').focus(); else $('#filters').focus();
}
$('#filters').addEventListener('click', () => toggleFilters($('#filterbox').hidden));
$('#fb-close').addEventListener('click', () => toggleFilters(false));
$('#handle').addEventListener('click', () => setSheet({ closed: 'half', peek: 'half', half: 'full', full: 'closed' }[document.body.dataset.sheet] || 'half'));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('#filterbox').hidden) toggleFilters(false);
  else if (selected) closeDetail();
  else if (adding) setAdding(false);
});
$('#textsize').addEventListener('click', () => {
  st.big = !st.big; save(st);
  document.documentElement.classList.toggle('big', st.big);
  $('#textsize').setAttribute('aria-pressed', st.big);
  setTimeout(() => map.invalidateSize(), 50);
});
$('#contrast').addEventListener('click', () => {
  st.hc = !st.hc; save(st);
  document.documentElement.classList.toggle('hc', st.hc);
  $('#contrast').setAttribute('aria-pressed', st.hc);
});
$('#carer').value = (() => { try { return localStorage.getItem(CARER) || ''; } catch { return ''; } })();
$('#carer').addEventListener('change', e => {
  try { e.target.value.trim() ? localStorage.setItem(CARER, e.target.value.trim()) : localStorage.removeItem(CARER); } catch {}
  if (selected?.spot) showSpot(L.latLng(selected.lat, selected.lon), selected.mine, true);
});
$('#lq').addEventListener('input', () => render());
$('#f-feat').innerHTML = '<option value="">Any</option>' + FEATS.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
$('#f-ver').checked = st.ver !== false;
$('#f-ver').addEventListener('change', e => { st.ver = e.target.checked; save(st); });
// "Has accessible toilet" chip and the filter checkbox are one setting.
const setWc = on => { st.wc = on; save(st); $('#f-wc').checked = on; $('#wcchip').setAttribute('aria-pressed', on); render(); fetchArea(); };
$('#f-wc').checked = !!st.wc; $('#wcchip').setAttribute('aria-pressed', !!st.wc);
$('#f-wc').addEventListener('change', e => setWc(e.target.checked));
$('#blcchip').setAttribute('aria-pressed', !!st.blc);
$('#blcchip').addEventListener('click', () => { st.blc = !st.blc; save(st); $('#blcchip').setAttribute('aria-pressed', st.blc); render(); });
$('#wcchip').addEventListener('click', () => setWc(!$('#f-wc').checked));
$('#w3wkey').value = (() => { try { return localStorage.getItem(W3KEY) || ''; } catch { return ''; } })();
$('#w3wkey').addEventListener('change', e => {
  try { e.target.value.trim() ? localStorage.setItem(W3KEY, e.target.value.trim()) : localStorage.removeItem(W3KEY); } catch {}
  if (selected?.spot) showSpot(L.latLng(selected.lat, selected.lon), selected.mine, true);
});
$('#gkey').value = (() => { try { return localStorage.getItem(GKEY) || ''; } catch { return ''; } })();
$('#gkey').addEventListener('change', e => {
  try { e.target.value.trim() ? localStorage.setItem(GKEY, e.target.value.trim()) : localStorage.removeItem(GKEY); localStorage.removeItem(GSAT); } catch {}
  gCache.clear();
  gsatMsg = '';
  setBase(st.sat);   // switches the satellite photos to Google's, or back to Esri's
});
for (const id of ['#f-ver', '#f-full', '#f-free', '#f-feat', '#s-osm', '#s-mine']) $(id).addEventListener('change', () => { render(); fetchArea(); });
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
  setTimeout(() => select(p), 400);
});
$('#detail').addEventListener('click', ev => {
  const p = selected, t = ev.target.closest('button');
  if (!t || !p) return;
  if (t.id === 'd-close') { closeDetail(); return; }
  if (t.id === 'd-say') { readAloud(t); return; }
  if (p.spot) {
    const url = spotUrl(p);
    if (t.id === 's-share' && navigator.share) navigator.share({ title: 'My location', text: spotText(p), url }).catch(() => {});
    else if (t.id === 's-share' || t.id === 's-copy') navigator.clipboard?.writeText(spotText(p) + ' ' + url).then(() => say('Location copied.'), () => say(spotText(p)));
    return;
  }
  if (t.id === 'd-share') {
    const url = `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
    if (navigator.share) navigator.share({ title: p.name, text: p.name + (p.address ? ', ' + p.address : ''), url }).catch(() => {});
    else navigator.clipboard?.writeText(p.name + ' ' + url).then(() => say('Link copied.'), () => say(url));
  }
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
if (st.hc) { document.documentElement.classList.add('hc'); $('#contrast').setAttribute('aria-pressed', 'true'); }
renderChips();
fetch('data/places.json').then(r => r.ok ? r.json() : []).then(arr => {
  published = arr.map(p => norm({ ...p, src: 'published' })).filter(p => p.cats.length);
  render();
}).catch(() => render());
render();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor) navigator.serviceWorker.register('sw.js').catch(() => {});

// ---------- Phone tab bar (Explore / Nearby / Contribute / Filters) ----------
function setTab(t) {
  for (const b of document.querySelectorAll('#tabs button')) b.toggleAttribute('aria-current', b.dataset.tab === t);
  for (const b of document.querySelectorAll('#tabs button[aria-current]')) b.setAttribute('aria-current', 'page');
}
$('#tabs').addEventListener('click', e => {
  const t = e.target.closest('button')?.dataset.tab;
  if (!t) return;
  if (t === 'explore') { if (!$('#filterbox').hidden) toggleFilters(false); if (selected) closeDetail(); setSheet('closed'); }
  else if (t === 'nearby') { if (selected) closeDetail(); if (me) setSheet('half'); else locate(); }
  else if (t === 'add') $('#add').click();
  else if (t === 'filters') $('#filters').click();
});

// ---------- Voice search (where the browser supports it) ----------
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Speech) {
  $('#mic').hidden = false;
  $('#mic').addEventListener('click', () => {
    const r = new Speech();
    r.lang = 'en-GB'; r.interimResults = false;
    say('Listening… say a UK town, place or postcode.');
    r.onresult = e => { const q = e.results[0][0].transcript; $('#q').value = q; search(q); };
    r.onerror = () => say('Voice search did not work. Try typing instead.');
    r.start();
  });
}
L.control.scale({ position: 'bottomleft', maxWidth: 100 }).addTo(map);
}
