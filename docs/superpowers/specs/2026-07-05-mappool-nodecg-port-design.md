# Mappool scene → NodeCG port — design

Date: 2026-07-05
Status: approved (pending spec review)

## Goal

Port the `scenes/mappool` OBS browser-source overlay to a NodeCG bundle so picks/bans
are managed from the NodeCG dashboard instead of the OBS "Interact" dialog, with pick/ban
state surviving refreshes. First milestone of an eventual full migration of all scenes.

## Context — current architecture

- Static scenes (`main`, `mappool`, `names`, `winner`) served by tosu's static server;
  each connects independently to tosu's v2 websocket (`ws://<host>/websocket/v2`).
- Mappool scene inputs: `tourney.team.left/right` (team names → colors via
  `_data/teams.json` + `_data/regions.json`), `beatmap.id` (autopick),
  `tourney.ipcState` (auto-advance), `_data/beatmaps.json` (the pool).
- Mappool scene is the only scene with cross-scene effects: it switches OBS scenes via
  `window.obsstudio` (auto-advance). `localStorage['current_pick']` is written but read
  by nothing else — vestigial, will not be ported.
- All operator interaction (pick/ban clicks, toggles) happens inside the browser source
  via OBS Interact. The control bar is positioned off-canvas (`left: 1920px`), so none
  of it is visible on stream — the on-stream surface is only the map grid.

## Decisions (from brainstorming)

1. **Fresh scaffold** from `zoton2/nodecg-vue-ts-template` (Vue 3 + TS + Vite), in a new
   `usc-nodecg-bundle/` directory in this repo. The 4wc-stream-overlay bundle is a code
   reference, not a fork base.
2. **Keep `window.obsstudio`** for OBS scene switching (no obs-websocket dependency).
   Consequence: only the mappool graphic (running inside OBS) can switch scenes; the
   dashboard influences switching via replicants only.
3. **Milestone 1 keeps all current behaviors**: dashboard pick/ban/reset, autopick,
   auto-advance, team-color theming.
4. **`_data/*.json` stay the source of truth**, loaded into replicants by the extension.
5. **Manual "GO TO: scene" buttons are dropped** (operator uses OBS's own UI; auto-advance
   covers the mappool↔gameplay flow).

## Architecture

```
usc-nodecg-bundle/
  schemas/            JSON schemas → generated TS types
  src/
    extension/        tosu websocket client, autopick, JSON data loader
    dashboard/        pickban panel (+ small data/status panel)
    graphics/         mappool graphic (on-stream)
    browser_shared/   replicant helpers (per template)
    types/
```

### Replicants

| name        | persistent | content |
|-------------|------------|---------|
| `tosu`      | no  | `{ state: number, teamLeft: string, teamRight: string, beatmapId: number }` — minimal projection of the tosu v2 feed |
| `tosuStatus`| yes | `{ wsUrl: string, connected: boolean }` — URL is operator-editable |
| `mappool`   | no  | contents of `_data/beatmaps.json` |
| `teams`     | no  | contents of `_data/teams.json` |
| `regions`   | no  | contents of `_data/regions.json` |
| `pickBans`  | yes | `{ entries: { [beatmapId]: { type: 'pick'\|'ban', color: 'red'\|'blue'\|'none', time: number } }, currentPicker: 'red'\|'blue' }` — `color: 'none'` is used for the TB pick |
| `settings`  | yes | `{ autopick: boolean, autoAdvance: boolean }` |

`pickBans` being persistent is the headline reliability win: state survives graphic
refreshes, dashboard reloads, and NodeCG restarts (OBS Interact state did not).

### Extension (Node)

- **tosu.ts** — reconnecting websocket client to tosu v2; writes the `tosu` replicant
  (only on change). Hosts the **autopick** logic: on `beatmapId` change (ignoring the
  first value seen after connect, matching current behavior), if `settings.autopick` is
  on, the map is in the pool, and it has no pickBans entry → record a pick for
  `currentPicker` with `time: Date.now()`, then flip `currentPicker`.
- **jsonData.ts** — reads `../_data/*.json` (path relative to bundle, configurable via
  bundle config) into `mappool`/`teams`/`regions` at startup; `listenFor('reloadData')`
  re-reads on demand.

### Dashboard — Pick & Ban panel

Mod-grouped map grid mirroring the graphic's layout. Interaction preserves current
muscle memory: left-click = red, right-click = blue, +Ctrl = ban, +Shift = reset.
Plus: current-picker indicator, SWITCH PICK button, AUTOPICK toggle, AUTO ADVANCE
toggle, reset-all with confirmation, auto-advance countdown display (derived from the
latest pick's `time`), tosu connection status, reload-data button. (Status/reload may
live in a second small panel if the pickban panel gets crowded.)

Pick/ban semantics (ported exactly from `scenes/mappool/index.js`):

- **Pick** on a normal map: entry `{ type: 'pick', color }`, replaces any ban; flips
  `currentPicker` to the opposite of `color`.
- **Pick** on the TB map (`mods` contains `TB`): entry
  `{ type: 'pick', color: 'none' }` — displayed as "Tiebreaker", no team color.
- **Ban**: entry `{ type: 'ban', color }`; disallowed on TB (no-op).
- **Reset**: removes the entry.

### Graphic — mappool

On-stream port of the current visuals: header/footer, mod-group columns, map cards
(cover image, mod icon, title, difficulty, mapper, picked/banned label, blink overlay on
the most recent pick, CUSTOM!/ORIGINAL! labels). `style.css` transfers nearly as-is;
jQuery DOM-building becomes Vue components (reference:
`4wc-nodecg-bundle/src/graphics/mappool/beatmap-card.vue`). Rendered purely from
replicants — the graphic has zero operator interactivity.

Team colors: on `tosu.teamLeft/teamRight` change, look up team → region → color from
replicants and set the `--red`/`--blue` CSS variables (fallback: current accent color).

The graphic keeps the `window.obsstudio` responsibilities (it is the only component
inside OBS), all gated on `settings.autoAdvance`:

- **Pick → gameplay**: when a new pick entry appears (TB picks included; re-picking the
  same map with the same color is idempotent, matching current behavior), start a 10 s
  timer
  (`pick.time + 10000 - now`, so it is refresh-safe), then
  `obsstudio.setCurrentScene('gameplay')`. Re-pick with a different color restarts the
  timer; reset cancels it.
- **Match end → mappool**: on tosu state transition Ranking(4) → Idle(1), wait 1 s, then
  switch to `mappool` — only if the current OBS scene is `gameplay` (e.g. never yank the
  winner scene). Any other state transition cancels the pending switch.
- Scene names `gameplay`/`mappool` remain constants (they match the USC2026 OBS scene
  collection).

### Error handling

- tosu websocket: auto-reconnect with backoff; `tosuStatus.connected` surfaces state on
  the dashboard.
- Missing team/region lookup → fallback accent color (current behavior).
- Malformed/missing `_data` JSON: extension logs and keeps previous replicant value;
  dashboard shows load failure.

## OBS deployment changes

- Mappool browser source URL →
  `http://localhost:9090/bundles/usc-nodecg-bundle/graphics/mappool.html`.
- Keep page permission (control level) at ADVANCED or higher; keep
  "Shutdown source when not visible" unchecked (required for match-end → mappool
  auto-advance, same as today).
- All other scenes/sources unchanged (still tosu-served); mixed operation is fine since
  every consumer talks to tosu independently.

## Testing

- Template's Vite dev flow for graphic/dashboard iteration in a normal browser
  (`window.obsstudio` absent → obsstudio calls are no-ops, as in the current code).
- One extension unit self-check for autopick logic (beatmap-change → pick entry rules).
- Manual verification checklist before first tournament use: pick/ban/reset from
  dashboard reflected in graphic; persistence across graphic refresh and NodeCG restart;
  autopick on lobby map change; both auto-advance directions in OBS; team colors on
  team-name change.

## Out of scope (later phases)

- Phase 2: port `main` (gameplay) graphic — requires widening the `tosu` replicant
  (scores, stars, chat) or letting graphics subscribe to tosu directly; decide then.
- Phase 3: port `names` and `winner`; retire tosu static serving.
- obs-websocket-based scene control (revisit if `window.obsstudio` becomes limiting).
