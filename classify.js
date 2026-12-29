'use strict';
// Shared by the app (browser) and scripts/analyse.js (Node): categories, features and OSM classification.
const AccessData = (() => {
// Categories. Edit labels / colours / icons here (icons are Material Symbols names).
const CATS = [
  { id: 'toilets',  label: 'Accessible toilets',   icon: 'wc',              color: '#0b5cad' },
  { id: 'publictoilets', label: 'Other public toilets', icon: 'wc',         color: '#5f6b7a' },
  { id: 'changing', label: 'Changing Places',      icon: 'family_restroom', color: '#6a1b9a' },
  { id: 'parking',  label: 'Blue Badge parking',   icon: 'local_parking',   color: '#1f4fa3' },
  { id: 'carparks', label: 'Public car parks',     icon: 'local_parking',   color: '#3d4b5c' },
  { id: 'fuel',     label: 'Petrol stations',      icon: 'local_gas_station', color: '#c43e00' },
  { id: 'events',   label: 'Events',               icon: 'event',           color: '#d81b60' },
  { id: 'fun',      label: 'Entertainment',        icon: 'attractions',     color: '#b3155b' },
  { id: 'parks',    label: 'Parks & outdoors',     icon: 'park',            color: '#2e7d32' },
  { id: 'food',     label: 'Food & drink',         icon: 'restaurant',      color: '#b44a00' },
  { id: 'shops',    label: 'Shops',                icon: 'shopping_bag',    color: '#6d4c41' },
  { id: 'health',   label: 'Health',               icon: 'local_hospital',  color: '#c62828' },
  { id: 'transport',label: 'Transport',            icon: 'train',           color: '#00695c' },
  { id: 'stay',     label: 'Places to stay',       icon: 'bed',             color: '#4527a0' },
  { id: 'education', label: 'Education',           icon: 'school',          color: '#0277bd' },
  { id: 'services', label: 'Services & offices',   icon: 'account_balance', color: '#37474f' },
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
  ['bluelight', 'Blue Light Card discount'], ['fuelhelp', 'Staff fill up your car (full service)']
];
// Labels only shown for OpenStreetMap data (not offered in the form).
const NOTES = { nowc: 'Not wheelchair accessible', unknown: 'Wheelchair access not recorded', paid: 'Charge applies' };
const FEAT = { ...Object.fromEntries(FEATS), ...NOTES };

const yes = v => v === 'yes' || v === 'designated';
const okv = v => yes(v) || v === 'limited';

// ---------- OSM classification ----------
const A = {
  fun: ['cinema', 'theatre', 'arts_centre', 'concert_hall', 'nightclub', 'events_venue', 'planetarium', 'casino'],
  food: ['restaurant', 'cafe', 'pub', 'bar', 'fast_food', 'ice_cream', 'food_court', 'biergarten'],
  health: ['hospital', 'clinic', 'doctors', 'dentist', 'pharmacy'],
  transport: ['bus_station', 'ferry_terminal', 'bicycle_rental', 'car_rental', 'charging_station', 'taxi'],
  education: ['school', 'college', 'university', 'kindergarten', 'childcare', 'language_school', 'music_school', 'driving_school'],
  services: ['library', 'townhall', 'post_office', 'bank', 'atm', 'bureau_de_change', 'place_of_worship', 'community_centre', 'social_facility', 'police', 'fire_station', 'courthouse', 'social_centre', 'veterinary', 'fuel', 'parcel_locker', 'post_depot', 'toy_library']
};
const T = {
  fun: ['museum', 'gallery', 'zoo', 'aquarium', 'theme_park', 'attraction', 'artwork'],
  services: ['information'],
  parks: ['viewpoint', 'picnic_site'],
  stay: ['hotel', 'guest_house', 'hostel', 'motel', 'apartment', 'camp_site', 'caravan_site', 'chalet']
};
const LEIS = {
  fun: ['sports_centre', 'stadium', 'bowling_alley', 'water_park', 'swimming_pool', 'ice_rink', 'fitness_centre', 'miniature_golf', 'amusement_arcade', 'escape_game'],
  parks: ['park', 'garden', 'nature_reserve', 'playground', 'beach_resort', 'bird_hide', 'dog_park', 'common', 'recreation_ground'],
  fun2: ['pitch', 'track', 'golf_course', 'marina', 'horse_riding', 'sports_hall']
};

// UK RADAR / National Key Scheme toilets: centralkey=nks (or radar), or radar_key_needed=yes.
const isRadar = t => /^(nks|radar)$/i.test(t.centralkey || '') || t.radar_key_needed === 'yes';
// Shopmobility centres hire mobility scooters and wheelchairs, so they always count, whatever their tags say.
const isShopmobility = name => /shopmobility/i.test(name || '');

// Public transport: which kind of station or stop this is.
const KIND = {
  bus: ['Bus stop', 'directions_bus'], coach: ['Coach stop', 'directions_bus'], bus_station: ['Bus station', 'directions_bus'],
  rail: ['Railway station', 'train'], subway: ['Underground station', 'subway'], tram: ['Tram stop', 'tram'],
  ferry: ['Ferry terminal', 'directions_boat'], cable: ['Cable car station', 'train']
};
function transportKind(t) {
  if (t.amenity === 'bus_station' || (t.public_transport === 'station' && t.bus === 'yes' && !t.railway)) return 'bus_station';
  if (t.amenity === 'ferry_terminal') return 'ferry';
  if (t.aerialway === 'station') return 'cable';
  if (t.railway === 'tram_stop' || t.station === 'light_rail' || (t.public_transport === 'station' && (t.tram === 'yes' || t.light_rail === 'yes') && t.train !== 'yes')) return 'tram';
  if (t.railway === 'station' || t.railway === 'halt' || t.public_transport === 'station') return t.station === 'subway' || t.subway === 'yes' ? 'subway' : 'rail';
  if (t.highway === 'bus_stop') return t.coach === 'yes' && t.bus !== 'yes' ? 'coach' : 'bus';
  return '';
}

function classify(t) {
  const v = new Set(), a = t.amenity, wc = okv(t.wheelchair);
  const changing = Object.keys(t).some(k => /changing_place/.test(k) && yes(t[k])) || yes(t['changing_table:adult']);
  const radar = isRadar(t);
  const toilet = (a === 'toilets' && (wc || yes(t.disabled) || radar)) || yes(t['toilets:wheelchair']) || changing;
  const cap = t['capacity:disabled'];
  const parking = (a === 'parking_space' && t.parking_space === 'disabled') || (a === 'parking' && cap && !/^(no|0)$/.test(cap));
  if (isShopmobility(t.name)) v.add('services');
  const carpark = a === 'parking' && !parking && !/^(private|no)$/.test(t.access || '') && !(['street_side', 'lane', 'on_kerb', 'half_on_kerb'].includes(t.parking) && !t.name);
  const publicToilet = a === 'toilets' && !toilet && !/^(private|no|customers)$/.test(t.access || '');
  if (transportKind(t)) v.add('transport');
  if (a === 'fuel') return /^(private|no|customers|military)$/.test(t.access || '') ? [] : toilet ? ['fuel', 'toilets'] : ['fuel'];
  if (wc && a !== 'toilets' && a !== 'parking' && !parking) {
    for (const k in A) if (A[k].includes(a)) v.add(k);
    for (const k in T) if (T[k].includes(t.tourism)) v.add(k);
    for (const k in LEIS) if (LEIS[k].includes(t.leisure)) v.add(k === 'fun2' ? 'fun' : k);
    if (t.healthcare) v.add('health');
    if (t.shop || t.craft || a === 'marketplace') v.add('shops');
    if (t.natural === 'beach') v.add('parks');
    if (['station', 'halt', 'platform', 'tram_stop', 'stop', 'subway_entrance'].includes(t.railway) || ['station', 'platform'].includes(t.public_transport) || t.aeroway === 'terminal') v.add('transport');
    if (t.office) v.add('services');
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
  if (isRadar(t)) f.push('radar');
  if (cats.includes('parking')) f.push('parking');
  if (yes(t.hearing_loop) || yes(t.induction_loop)) f.push('loop');
  if (yes(t.elevator)) f.push('lift');
  if (t.fee === 'no') f.push('free'); else if (t.fee === 'yes') f.push('paid');
  if (cats.includes('transport') && t.wheelchair === 'no') f.push('nowc');
  if (cats.includes('fuel') && (t.self_service === 'no' || yes(t.full_service))) f.push('fuelhelp');
  if (cats.includes('publictoilets') || cats.includes('carparks') || cats.includes('fuel')) {
    if (t.wheelchair === 'no' || t['toilets:wheelchair'] === 'no') f.push('nowc'); else if (!t.wheelchair && ['publictoilets', 'fuel'].includes(cats[0])) f.push('unknown');
  }
  return f;
}

function fromOsm(e) {
  const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (lat == null) return null;
  const cats = classify(t);
  if (!cats.length) return null;
  const kind = transportKind(t);
  const ref = [t.local_ref, t['naptan:Indicator']].find(x => x && x.length <= 10 && !/\d{5}/.test(x)) || '';
  const ind = /^([A-Z]{1,2}\d{0,2}|\d{1,3})$/.test(ref) ? 'Stop ' + ref : ref;
  const tfac = [yes(t.shelter) && 'Shelter', yes(t.bench) && 'Seating', yes(t.tactile_paving) && 'Tactile paving',
    (yes(t.departures_board) || /yes|realtime|timetable/.test(t.passenger_information_display || '')) && 'Departure board',
    yes(t.toilets) && 'Toilets', yes(t.elevator) && 'Lift'].filter(Boolean);
  const addr = [t['addr:housenumber'], t['addr:street'], t['addr:city'] || t['addr:town'], t['addr:postcode']].filter(Boolean).join(', ');
  return {
    id: 'osm-' + e.type + '-' + e.id, src: 'osm', osmType: e.type, osmId: e.id, lat, lon, cats,
    kind, kindLabel: kind ? KIND[kind][0] : '', icon: kind ? KIND[kind][1] : '', tfac,
    stopRef: kind === 'bus' || kind === 'coach' ? ind : '', crs: t['ref:crs'] || '', operator: t.operator || t.network || '',
    routes: e.tt?.[1] || (t.route_ref || '').replace(/;/g, ' '), tt: e.tt ? e.tt.slice(2) : null, modes: e.tt?.[0] || '', ta: e.ta || null,
    name: kind && !t.name ? KIND[kind][0] : t.name || (cats[0] === 'fuel' && t.brand ? t.brand + ' petrol station' : '') || ({ fuel: 'Petrol station', toilets: 'Accessible toilet', changing: 'Changing Places toilet', publictoilets: 'Public toilet', parking: 'Blue Badge parking', carparks: 'Car park' }[cats[0]] || CAT[cats[0]].label),
    feats: osmFeatures(t, cats), address: addr, phone: t.phone || t['contact:phone'] || '',
    website: t.website || t['contact:website'] || '', hours: t.opening_hours || '',
    notes: [e.info, t['wheelchair:description'], t['toilets:wheelchair:description'], t['deaf:description'], t['blind:description']].filter(Boolean).join(' '),
    checked: t['check_date:wheelchair'] || t.check_date || t['survey:date'] || '',
    mz: kind === 'bus' || kind === 'coach' ? 16 : kind ? 13 : t.name ? 13 : cats[0] === 'carparks' ? 16 : cats[0] === 'fuel' ? 13 : ['parking', 'publictoilets'].includes(cats[0]) ? 15 : 14,
    spaces: [t.capacity && t.capacity + ' spaces', /^\d+$/.test(t['capacity:disabled'] || '') && t['capacity:disabled'] + ' Blue Badge'].filter(Boolean).join(', '),
    fee: t.fee === 'no' ? 'Free' : t.fee === 'yes' ? 'Charge applies' + (t.charge ? ' (' + t.charge + ')' : '') : ''
  };
}


// A place counts as verified when its access for disabled people is actually recorded.
const VERIFIED = ['wheelchair', 'partial', 'toilet', 'changing', 'radar', 'parking'];
// Stations, stops, petrol stations and Shopmobility centres are always shown, with their access recorded or "not recorded".
const isVerified = p => p.src !== 'osm' || !!p.kind || p.cats.includes('fuel') || isShopmobility(p.name) || p.feats.some(f => VERIFIED.includes(f));

return { KIND, transportKind, VERIFIED, isVerified, CATS, CAT, FEATS, NOTES, FEAT, yes, okv, classify, osmFeatures, fromOsm };
})();
if (typeof module !== 'undefined') module.exports = AccessData;
