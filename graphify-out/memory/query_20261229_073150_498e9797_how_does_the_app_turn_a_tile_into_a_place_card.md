---
type: "query"
date: "2026-12-29T07:31:50.289426+00:00"
question: "How does the app turn a tile into a place card?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["fetchTiles()", "fetchArea()", "render()", "passes()", "markerFor()", "access()", "select()", "taCard()", "ttCard()", "fuelCard()"]
---

# Q: How does the app turn a tile into a place card?

## Answer

Expanded from original query via vocab: [fetch, tiles, fromosm, classify, merged, render, marker, select, card, detail, access, passes]. DFS from fetchTiles(), render(), select() found 103 nodes; graph links are undirected, so call direction was checked in app.js. Chain: tileReady loads data/osm/index.json (app.js L753). fetchArea() (L775) runs on map moves and calls fetchTiles() when tiles exist, else asks Overpass. fetchTiles() (L755) picks the 0.1-degree tiles on screen plus a margin, downloads new ones, and turns each raw record into a place with fromOsm() from classify.js (L769, classify.js L138), stored in the osm map by id, then calls render(). render() (L427) takes allPlaces() (built-in, your own and published places), keeps those that pass the Filters via passes() (L411) and the zoom rule for small unnamed places, makes one kept marker per place with markerFor() (L364), and draws the nearest 150 in the list with access() (L382) as the one-line access summary. Tapping a marker (click handler in markerFor) or a list item (list click, L1102) calls select(p) (L480), which builds the card: name, category, distance, access line, action buttons, then ttCard, taCard, fuelCard, feature badges, address, hours, phone, Plus Code and source; afterwards liveLifts() for TfL stations, googleAccess() with a Google key, and w3words() with a what3words key. Graph gap: no edge from app.js to classify.js fromOsm, because app.js gets it from the shared AccessData object (app.js L3).

## Outcome

- Signal: useful

## Source Nodes

- fetchTiles()
- fetchArea()
- render()
- passes()
- markerFor()
- access()
- select()
- taCard()
- ttCard()
- fuelCard()
- liveLifts()
- googleAccess()
- classify_fromosm