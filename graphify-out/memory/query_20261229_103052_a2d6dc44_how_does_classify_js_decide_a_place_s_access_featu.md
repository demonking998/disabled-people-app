---
type: "query"
date: "2026-12-29T10:30:52.026636+00:00"
question: "How does classify.js decide a place's access features?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["classify.js", "AccessData", "classify_fromosm", "classify_cats", "build_data.py", "Shared classification rules (classify.js)", "RADAR toilet tagging fix (centralkey=nks, radar_key_needed=yes)"]
---

# Q: How does classify.js decide a place's access features?

## Answer

The graph holds only 4 points for classify.js (the file, AccessData, classify_cats, classify_fromosm) and none of its functions, because everything sits inside one wrapper block (AccessData, L3); the answer comes from reading the file and checking scripts/build_data.py. fromOsm (L138) needs a position, runs classify(tags) (L87) and drops the place if no category. classify: accessible toilet = toilet with wheelchair yes/limited, disabled=yes, RADAR key, toilets:wheelchair=yes or Changing Places (L91); RADAR = centralkey nks/radar or radar_key_needed=yes (L69); Changing Places = any changing_place tag or changing_table:adult=yes (L89); Blue Badge parking = disabled parking space or car park with capacity:disabled not no/0 (L93); every public petrol station (L98); every station and stop (L97); venues only when wheelchair is yes/designated/limited (L99), so untagged or wheelchair=no venues never appear; other public toilets and public car parks get grey categories (L95-96, L115-116). osmFeatures (L120) sets the badges. isVerified (L170) passes own places, stations, stops, petrol stations and places with wheelchair/partial/toilet/changing/radar/parking. build_data.py wanted() (L40) keeps records with the same rules, except it has no Shopmobility rule, while classify.js L94 shows any place named Shopmobility.

## Outcome

- Signal: useful

## Source Nodes

- classify.js
- AccessData
- classify_fromosm
- classify_cats
- build_data.py
- Shared classification rules (classify.js)
- RADAR toilet tagging fix (centralkey=nks, radar_key_needed=yes)