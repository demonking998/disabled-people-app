#!/usr/bin/env node
// Analyse the built-in UK data with the app's own rules (classify.js).
// Usage: node scripts/analyse.js [data/osm] > report.json
'use strict';
const fs = require('fs'), path = require('path');
const { CATS, fromOsm } = require('../classify.js');
const dir = process.argv[2] || path.join(__dirname, '..', 'data', 'osm');

const CITIES = {
  London: [51.507, -0.128], Birmingham: [52.480, -1.903], Manchester: [53.481, -2.243], Leeds: [53.797, -1.548],
  Glasgow: [55.861, -4.251], Edinburgh: [55.953, -3.189], Cardiff: [51.481, -3.179], Belfast: [54.597, -5.930],
  Bristol: [51.454, -2.588], Liverpool: [53.408, -2.991], Newcastle: [54.978, -1.618], Sheffield: [53.381, -1.470],
  Nottingham: [52.954, -1.158], Leicester: [52.637, -1.140], Southampton: [50.910, -1.404], Aberdeen: [57.149, -2.094],
  Swansea: [51.621, -3.944], Plymouth: [50.375, -4.143], Norwich: [52.630, 1.297], Inverness: [57.478, -4.224]
};
const km = (a, b, c, d) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.hypot(x, y) * 6371; };
// Rough nation split (good enough for a summary, not for borders).
function nation(lat, lon) {
  if (lon < -5.35 && lat > 54.0 && lat < 55.4) return 'Northern Ireland';
  const border = lon <= -3.1 ? 54.95 : lon >= -2.0 ? 55.8 : 54.95 + (lon + 3.1) * (0.85 / 1.1);
  if (lat > border) return 'Scotland';
  if (lat > 51.35 && lat < 53.45 && lon < -2.7 && lon > -5.4 && !(lat > 53.0 && lon > -3.05)) return 'Wales';
  return 'England';
}
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const top = (o, n = 15) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);

const r = { raw: 0, shown: 0, dropped: 0, byCat: {}, byNation: {}, byCity: {}, unnamed: {}, droppedKinds: {}, otherKinds: {},
  complete: { name: 0, address: 0, hours: 0, phone: 0, website: 0, accessNotes: 0 },
  toilets: { total: 0, accessible: 0, notAccessible: 0, unknown: 0, radar: 0, changing: 0, free: 0, paid: 0, feeUnknown: 0 },
  parking: { total: 0, blueBadge: 0, free: 0, paid: 0, feeUnknown: 0, withSpaces: 0 },
  venues: { full: 0, partial: 0, withToilet: 0, withLoop: 0 } };
const kind = t => ['amenity', 'tourism', 'leisure', 'shop', 'healthcare', 'office', 'craft', 'building', 'man_made', 'historic', 'sport', 'club', 'place', 'landuse', 'natural', 'railway', 'public_transport']
  .filter(k => t[k]).slice(0, 1).map(k => k + '=' + (k === 'shop' ? '*' : t[k]))[0] || 'untyped';

const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
for (const key of index.tiles) {
  for (const e of JSON.parse(fs.readFileSync(path.join(dir, key + '.json'), 'utf8'))) {
    r.raw++;
    const p = fromOsm(e), t = e.tags;
    if (!p) { r.dropped++; inc(r.droppedKinds, kind(t)); continue; }
    r.shown++;
    for (const c of p.cats) inc(r.byCat, c);
    inc(r.byNation, nation(p.lat, p.lon));
    for (const [c, [la, lo]] of Object.entries(CITIES)) if (km(p.lat, p.lon, la, lo) < 10) inc(r.byCity, c);
    if (!t.name) inc(r.unnamed, p.cats[0]);
    if (p.cats.includes('other')) inc(r.otherKinds, kind(t));
    if (t.name) r.complete.name++;
    if (p.address) r.complete.address++;
    if (p.hours) r.complete.hours++;
    if (p.phone) r.complete.phone++;
    if (p.website) r.complete.website++;
    if (p.notes) r.complete.accessNotes++;
    if (t.amenity === 'toilets') {
      const T = r.toilets; T.total++;
      if (p.cats.includes('toilets')) T.accessible++; else if (t.wheelchair === 'no') T.notAccessible++; else T.unknown++;
      if (p.feats.includes('radar')) T.radar++;
      if (p.cats.includes('changing')) T.changing++;
      if (t.fee === 'no') T.free++; else if (t.fee === 'yes') T.paid++; else T.feeUnknown++;
    }
    if (p.cats.includes('parking') || p.cats.includes('carparks')) {
      const P = r.parking; P.total++;
      if (p.cats.includes('parking')) P.blueBadge++;
      if (t.fee === 'no') P.free++; else if (t.fee === 'yes') P.paid++; else P.feeUnknown++;
      if (t.capacity) P.withSpaces++;
    }
    if (!['toilets', 'publictoilets', 'parking', 'carparks', 'changing'].includes(p.cats[0])) {
      if (p.feats.includes('wheelchair')) r.venues.full++; else if (p.feats.includes('partial')) r.venues.partial++;
      if (p.feats.includes('toilet')) r.venues.withToilet++;
      if (p.feats.includes('loop')) r.venues.withLoop++;
    }
  }
}
r.built = index.built;
r.labels = Object.fromEntries(CATS.map(c => [c.id, c.label]));
r.droppedKinds = top(r.droppedKinds, 25);
r.otherKinds = top(r.otherKinds, 25);
process.stdout.write(JSON.stringify(r, null, 1));
