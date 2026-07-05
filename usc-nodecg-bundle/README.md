# usc-nodecg-bundle

NodeCG port of the USC stream overlay. Currently covers the **mappool** scene;
picks/bans are managed from the NodeCG dashboard instead of OBS Interact.

## Requirements

- Node.js 18+
- tosu running on the tournament client (v2 websocket)

## Running

```bash
npm install
npm run build
npm start        # NodeCG on http://localhost:9090
```

Dashboard: <http://localhost:9090> -> "Pick & Ban" panel.

- Left-click a map: red pick. Right-click: blue pick. +Ctrl: ban. +Shift: reset.
- AUTOPICK picks the map the referee selects in the lobby for the current picker.
- AUTO ADVANCE switches OBS mappool -> gameplay 10 s after a pick, and
  gameplay -> mappool after a match ends (handled by the graphic via
  `window.obsstudio`, so it only works inside OBS).
- Pick/ban state persists across refreshes and NodeCG restarts; RESET ALL
  clears it (two clicks).
- Mappool/teams/regions come from `../_data/*.json`; use RELOAD _data JSON
  after editing them per round.
- Panels only function inside the NodeCG dashboard (http://localhost:9090) — opening a panel URL standalone will not connect.

## OBS setup

In the `mappool` OBS scene, point the browser source at:

    http://localhost:9090/bundles/usc-nodecg-bundle/graphics/mappool/main.html

- Page permissions ("control level"): **Advanced** or higher (needed for
  auto-advance scene switching).
- Leave **"Shutdown source when not visible" unchecked** — the graphic must
  keep running during gameplay to switch back to the mappool scene.
- Scene names must stay `gameplay` and `mappool` (constants in
  `src/graphics/mappool/main.vue`).
