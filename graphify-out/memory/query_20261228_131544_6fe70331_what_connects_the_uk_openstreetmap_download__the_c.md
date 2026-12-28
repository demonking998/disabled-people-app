---
type: "query"
date: "2026-12-28T13:15:44.391843+00:00"
question: "What connects the UK OpenStreetMap download, the council Blue Badge bay data and the other data sources to the rest of the app?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["Monthly OSM data refresh pipeline", "OpenStreetMap built-in place data (data/osm)", "build_data.py", "add_bays()", "fetchTiles()", "app.js"]
---

# Q: What connects the UK OpenStreetMap download, the council Blue Badge bay data and the other data sources to the rest of the app?

## Answer

Expanded from original query via vocab: [openstreetmap, osm, pbf, council, bays, gtfs, tfl, refresh, pipeline, overpass, wheelmap, petrol]. BFS found 108 nodes. The graph has three islands with no path between them: (1) README/data-report concepts, hubbed on 'Monthly OSM data refresh pipeline' and 'OpenStreetMap built-in place data (data/osm)'; (2) build scripts build_data.py (add_bays, add_tfl, merge_tt), build_bays.py, build_tfl.py, build_transit.py; (3) app.js. No source or script has any path to app.js. In the real code they connect through files, which the graph does not model: build_bays.py, build_tfl.py and build_transit.py each write a JSON file; build_data.py reads those plus uk.osm.pbf and writes data/osm/index.json and data/osm/<lat>_<lon>.json tiles (build_data.py L12-13, L226-234); app.js fetches data/osm/index.json (L753) and the tiles (L767) in fetchTiles(), and falls back to live Overpass servers (L9-12). The 3,803 data/osm tiles produced 0 graph nodes.

## Outcome

- Signal: useful

## Source Nodes

- Monthly OSM data refresh pipeline
- OpenStreetMap built-in place data (data/osm)
- build_data.py
- add_bays()
- fetchTiles()
- app.js