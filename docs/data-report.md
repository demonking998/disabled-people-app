# Access Map UK — data analysis

Data: OpenStreetMap UK extract, built 2026-12-07 with `scripts/build_data.py`.
Numbers from `node scripts/analyse.js` (same rules as the app, `classify.js`).

## What is on the map
| | Places |
|---|---:|
| Places read from OpenStreetMap | 324,074 |
| Shown in the app | 293,139 |
| Left out (benches, post boxes, bins, roadside bays… marked accessible) | 30,935 |

| Category | Places |
|---|---:|
| Public car parks | 196,188 |
| Blue Badge parking (bays and car parks with disabled spaces) | 27,016 |
| Shops | 18,843 |
| Food & drink | 14,708 |
| Accessible toilets | 9,176 |
| Services & offices | 8,857 |
| Other public toilets | 7,382 |
| Transport (stations, platforms, tram stops) | 3,579 |
| Entertainment | 3,342 |
| Health | 2,363 |
| Other places | 2,164 |
| Places to stay | 1,376 |
| Parks & outdoors | 1,168 |
| Education | 747 |
| Changing Places | 35 |

By nation (approximate borders): England 224,556 · Scotland 35,688 · Wales 20,686 · Northern Ireland 12,209.

Within 10 km of: London 10,806 · Manchester 5,203 · Birmingham 4,586 · Edinburgh 3,840 · Belfast 3,634 ·
Nottingham 3,466 · Glasgow 3,050 · Southampton 2,573 · Liverpool 2,496 · Newcastle 2,435 · Bristol 2,373 ·
Leeds 2,239 · Leicester 2,079 · Sheffield 2,061 · Aberdeen 1,846 · Cardiff 1,607 · Norwich 1,586 ·
Swansea 987 · Plymouth 976 · Inverness 424.

## Toilets (12,851 public toilets)
- Accessible: 5,469 (43%) · Not accessible: 607 (5%) · **Not recorded: 6,775 (53%)**
- RADAR / National Key Scheme: 170 · Changing Places: 33
- Free: 5,547 · Paid: 742 · Fee not recorded: 6,562

## Parking (223,204 car parks and bays)
- Blue Badge: 27,016
- Free: 37,232 · Paid: 11,718 · **Fee not recorded: 174,254 (78%)**
- Total spaces recorded: 22,034

## Venues (shops, food, entertainment and others)
- Fully wheelchair accessible: 45,053 · Partly: 11,490
- Say they have an accessible toilet: 3,108 · Hearing loop: 21

## How complete the details are
| Detail | Places that have it |
|---|---:|
| Name | 74,041 (25%; most unnamed ones are car parks) |
| Address | 42,710 |
| Website | 27,871 |
| Opening hours | 24,699 |
| Phone | 15,367 |
| Written access notes | 3,141 |

## Fixes made from this analysis
- RADAR toilets are tagged `centralkey=nks` or `radar_key_needed=yes` in the UK (was 0 found, now 170).
- Changing Places are tagged `changing_table:adult=yes` (was 2, now 35).
- `disabled=yes` on toilets now counts as accessible.
- Roadside parking bays without names are left out (they buried the map); unnamed car parks,
  toilets and Blue Badge bays only appear when zoomed in, like Google Maps.
- "Other" shrank from 6,959 to 2,164: platforms and tram stops → Transport; schools, colleges →
  Education (new); banks, ATMs, vets, petrol stations, offices, tourist info → Services & offices;
  pitches and sports → Entertainment; bird hides, dog parks → Parks.

## Gaps OpenStreetMap cannot fill (add these yourself in the app)
- **Changing Places**: only 35 recorded, far fewer than exist. Add them in the app or on OpenStreetMap.
- **Hearing loops**: only 21 recorded.
- **Blue Light Card, CEA Card, Access Card, Sunflower, free carer tickets, BSL, quiet hours**: not recorded in OpenStreetMap at all.
- **Events**: not in OpenStreetMap; add them in the app.
- Half of toilets and most car parks do not say whether they are accessible or free.
