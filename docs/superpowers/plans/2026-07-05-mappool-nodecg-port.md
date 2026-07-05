# Mappool NodeCG Port Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the `scenes/mappool` OBS overlay to a NodeCG bundle (`usc-nodecg-bundle/`) so picks/bans are managed from a dashboard panel instead of OBS Interact, with persistent state.

**Architecture:** Fresh scaffold from `zoton2/nodecg-vue-ts-template` (Vue 3 + TS + Vite + `vite-plugin-nodecg`). A Node extension owns the tosu websocket and autopick; a persistent `pickBans` replicant carries pick/ban state; the graphic is a pure renderer that also runs `window.obsstudio` auto-advance. `C:\Users\daohe\WebstormProjects\4wc-stream-overlay\4wc-nodecg-bundle` is a known-good instance of the same template — when the current template's layout diverges from what a task assumes, mirror the 4wc bundle's layout.

**Tech Stack:** NodeCG 2.x, Vue 3, TypeScript, Vite, `nodecg-vue-composable`, `ws`, vitest.

**Spec:** `docs/superpowers/specs/2026-07-05-mappool-nodecg-port-design.md`

## Global Constraints

- Node.js >= 18. All `npm`/`npx` commands run from `usc-nodecg-bundle/` unless stated otherwise.
- Bundle name / replicant namespace: `usc-nodecg-bundle`. Module alias: `@usc-stream-overlay` -> `usc-nodecg-bundle/src/`.
- tosu v2 websocket default URL: `ws://127.0.0.1:24050/websocket/v2`.
- OBS scene names are the constants `gameplay` and `mappool`. Pick -> gameplay delay: `10000` ms. Ranking->Idle -> mappool delay: `1000` ms.
- OBS control only via `window.obsstudio`, and only inside the mappool graphic. No obs-websocket.
- `_data/*.json` (repo root) is the data source of truth; the extension reads it relative to its own `__dirname`.
- Keep the template's ESLint config; run `npm run lint` before each commit and fix what it reports.
- Commit at the end of every task (steps include the commands).

---

### Task 1: Scaffold the bundle from the template

**Files:**
- Create: `usc-nodecg-bundle/` (entire template tree)
- Modify: `usc-nodecg-bundle/package.json`, `usc-nodecg-bundle/tsconfig.browser.json`, `usc-nodecg-bundle/tsconfig.extension.json`, `usc-nodecg-bundle/vite.config.mjs`, `usc-nodecg-bundle/src/extension/index.ts`, `usc-nodecg-bundle/src/extension/util/nodecg.ts`
- Delete: template example graphics/panels/schemas (exact names discovered after clone)

**Interfaces:**
- Consumes: nothing (first task).
- Produces: a building, startable empty bundle; `src/extension/util/nodecg.ts` exporting `set(ctx)`, `get()`, `createLogger(prefix)`; the `@usc-stream-overlay` alias working in extension and browser code.

- [ ] **Step 1: Clone the template**

Run (from repo root `usc-stream-overlay/`):
```bash
git clone --depth 1 https://github.com/zoton2/nodecg-vue-ts-template.git usc-nodecg-bundle
rm -rf usc-nodecg-bundle/.git
```
Expected: directory `usc-nodecg-bundle/` with `src/`, `schemas/`, `package.json`, `vite.config.mjs`, `tsconfig.browser.json`, `tsconfig.extension.json`.

- [ ] **Step 2: Rename identity and alias**

In `usc-nodecg-bundle/`, replace every occurrence of the template alias `@nodecg-vue-ts-template` with `@usc-stream-overlay` in these files (template README lists the same set): `tsconfig.browser.json`, `tsconfig.extension.json`, `vite.config.mjs`, `src/extension/index.ts`, plus any other `src/**` file a grep finds:
```bash
grep -rl "@nodecg-vue-ts-template" .
```
In `package.json` set:
```json
"name": "usc-nodecg-bundle",
"description": "USC stream overlay NodeCG bundle",
```
and leave `scripts`, `dependencies`, `devDependencies` as the template has them.

- [ ] **Step 3: Remove template example content**

Delete the template's example graphic/panel/replicant files: every file under `src/graphics/` and `src/dashboard/` whose name is `example*` (keep `template.html` and any shared helpers), `schemas/exampleReplicant.json` if present, and example `require('./...')` lines and example code in `src/extension/index.ts`. Reduce `src/extension/index.ts` to exactly:

```ts
/* eslint-disable global-require */

// This must go first so we can use module aliases!
/* eslint-disable import/first */
// eslint-disable-next-line @typescript-eslint/no-var-requires
require('module-alias').addAlias('@usc-stream-overlay', require('path').join(__dirname, '..'));

import type NodeCG from '@nodecg/types';
import { Configschema } from '@usc-stream-overlay/types/schemas';
import { set } from './util/nodecg';

export = (nodecg: NodeCG.ServerAPI<Configschema>): void => {
  set(nodecg);
};
```

In `package.json`, set the NodeCG manifest to have no graphics/panels yet:
```json
"nodecg": {
  "compatibleRange": "^2.0.0",
  "dashboardPanels": [],
  "graphics": []
}
```
(If the template's `compatibleRange` is narrower, e.g. `^2.2.1`, keep the template's value.)

If `src/extension/util/nodecg.ts` does not exist in the template, create it with this content (if it exists, just fix the alias import and ensure `createLogger` is present):

```ts
import type NodeCG from '@nodecg/types';
import { Configschema } from '@usc-stream-overlay/types/schemas';
import type { LoggerInterface } from '@nodecg/types/shared/logger-interface';

let nodecg: NodeCG.ServerAPI<Configschema>;

export function set(ctx: typeof nodecg): void {
  nodecg = ctx;
}

export function get(): typeof nodecg {
  return nodecg;
}

type PrefixedLogger = Omit<LoggerInterface, 'name' | 'replicants'>;

export const createLogger = (prefix: string): PrefixedLogger => {
  const prefixMessage = (msg: string) => `[${prefix}] ${msg}`;
  const baseLogger = get().log;

  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    trace: (...args: any[]) => baseLogger.info(prefixMessage(args.join(' '))),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    debug: (...args: any[]) => baseLogger.debug(prefixMessage(args.join(' '))),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    info: (...args: any[]) => baseLogger.info(prefixMessage(args.join(' '))),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    warn: (...args: any[]) => baseLogger.warn(prefixMessage(args.join(' '))),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    error: (...args: any[]) => baseLogger.error(prefixMessage(args.join(' '))),
  };
};
```

- [ ] **Step 4: Install and build**

Run (from `usc-nodecg-bundle/`):
```bash
npm install
npm run schema-types
npm run build
```
Expected: all three succeed. `schema-types` generates `src/types/schemas` typings from `configschema.json` + `schemas/`; `build` produces `dashboard/`, `graphics/` (empty pages are fine), `extension/`.

- [ ] **Step 5: Verify NodeCG starts and mounts the bundle**

Run (from `usc-nodecg-bundle/`): `npm start`, then open `http://localhost:9090` in a browser.
Expected: NodeCG dashboard loads; the startup log mentions the `usc-nodecg-bundle` bundle with no errors. Stop with Ctrl+C.
If the bundle does not mount when started from the bundle directory, compare against how `4wc-nodecg-bundle` runs (`npm start` = `nodecg start` from the bundle dir) and fix before continuing — this exact pattern is known to work there.

- [ ] **Step 6: Verify build outputs are git-ignored, then commit**

Check `usc-nodecg-bundle/.gitignore` covers: `node_modules/`, `dashboard/`, `graphics/`, `extension/`, `shared/`, `db/`, `logs/`, `.cache`. Append any missing lines.

```bash
git add usc-nodecg-bundle
git commit -m "feat: scaffold usc-nodecg-bundle from nodecg-vue-ts-template"
```

---

### Task 2: Replicant schemas, registry, and pick/ban logic with tests

**Files:**
- Create: `usc-nodecg-bundle/schemas/tosu.json`, `schemas/tosuStatus.json`, `schemas/mappool.json`, `schemas/teams.json`, `schemas/regions.json`, `schemas/pickBans.json`, `schemas/settings.json`
- Create/Replace: `usc-nodecg-bundle/src/browser_shared/replicants.ts`, `src/browser_shared/vue-replicants.ts`, `src/browser_shared/nodecg.ts`, `src/browser_shared/pickban.ts`
- Create/Replace: `usc-nodecg-bundle/src/extension/util/replicants.ts`
- Test: `usc-nodecg-bundle/src/browser_shared/pickban.test.ts`
- Modify: `usc-nodecg-bundle/package.json` (vitest devDependency + `test` script)

**Interfaces:**
- Consumes: `get()` from `src/extension/util/nodecg.ts` (Task 1).
- Produces:
  - Generated types `TosuData`, `TosuStatus`, `MappoolData`, `PoolBeatmap`, `TeamsData`, `RegionsData`, `PickBans`, `PickBanEntry`, `OverlaySettings` from `@usc-stream-overlay/types/schemas`.
  - `useReplicant(name)` (browser) typed over `ReplicantTypes` = `{ tosu, tosuStatus, mappool, teams, regions, pickBans, settings }`; returns nodecg-vue-composable's `{ data, save() }`.
  - Extension replicant instances: `tosuReplicant`, `tosuStatusReplicant`, `mappoolReplicant`, `teamsReplicant`, `regionsReplicant`, `pickBansReplicant`, `settingsReplicant`.
  - Pure functions from `@usc-stream-overlay/browser_shared/pickban`:
    - `opposite(color: TeamColor): TeamColor`
    - `isTiebreaker(mods: string): boolean`
    - `applyPick(state: PickBans, mappool: MappoolData, beatmapId: number, color: TeamColor): PickBans`
    - `applyBan(state: PickBans, mappool: MappoolData, beatmapId: number, color: TeamColor): PickBans`
    - `applyReset(state: PickBans, beatmapId: number): PickBans`
    - `type TeamColor = 'red' | 'blue'`
  - Browser `nodecg` API instance exported as default from `@usc-stream-overlay/browser_shared/nodecg` (for `sendMessage`).

- [ ] **Step 1: Write the seven schemas**

`schemas/tosu.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "TosuData",
  "type": "object",
  "default": { "state": 1, "teamLeft": "", "teamRight": "", "beatmapId": 0 },
  "required": ["state", "teamLeft", "teamRight", "beatmapId"],
  "properties": {
    "state": { "type": "integer" },
    "teamLeft": { "type": "string" },
    "teamRight": { "type": "string" },
    "beatmapId": { "type": "integer" }
  },
  "additionalProperties": false
}
```

`schemas/tosuStatus.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "TosuStatus",
  "type": "object",
  "default": { "wsUrl": "ws://127.0.0.1:24050/websocket/v2", "connected": false },
  "required": ["wsUrl", "connected"],
  "properties": {
    "wsUrl": { "type": "string" },
    "connected": { "type": "boolean" }
  },
  "additionalProperties": false
}
```

`schemas/mappool.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "MappoolData",
  "type": "object",
  "default": { "stage": "", "beatmaps": [] },
  "required": ["beatmaps"],
  "properties": {
    "stage": { "type": "string" },
    "beatmaps": {
      "type": "array",
      "items": {
        "title": "PoolBeatmap",
        "type": "object",
        "required": ["beatmap_id", "identifier", "mods", "title", "artist", "mapper", "difficulty", "beatmapset_id"],
        "properties": {
          "beatmap_id": { "type": "integer" },
          "identifier": { "type": "string" },
          "mods": { "type": "string" },
          "sr": { "type": "number" },
          "bpm": { "type": "number" },
          "title": { "type": "string" },
          "artist": { "type": "string" },
          "mapper": { "type": "string" },
          "difficulty": { "type": "string" },
          "beatmapset_id": { "type": "integer" },
          "ez_mult": { "type": "number" },
          "custom": { "type": "boolean" },
          "original": { "type": "boolean" }
        },
        "additionalProperties": true
      }
    }
  },
  "additionalProperties": false
}
```

`schemas/teams.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "TeamsData",
  "type": "array",
  "default": [],
  "items": {
    "title": "Team",
    "type": "object",
    "required": ["team", "region"],
    "properties": {
      "team": { "type": "string" },
      "seed": { "type": "string" },
      "code": { "type": "string" },
      "region": { "type": "string" },
      "players": { "type": "array", "items": { "type": "string" } }
    },
    "additionalProperties": true
  }
}
```

`schemas/regions.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "RegionsData",
  "type": "array",
  "default": [],
  "items": {
    "title": "Region",
    "type": "object",
    "required": ["name", "color"],
    "properties": {
      "name": { "type": "string" },
      "color": { "type": "string" }
    },
    "additionalProperties": false
  }
}
```

`schemas/pickBans.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PickBans",
  "type": "object",
  "default": { "entries": {}, "currentPicker": "red" },
  "required": ["entries", "currentPicker"],
  "properties": {
    "currentPicker": { "type": "string", "enum": ["red", "blue"] },
    "entries": {
      "type": "object",
      "patternProperties": {
        "^[0-9]+$": {
          "title": "PickBanEntry",
          "type": "object",
          "required": ["type", "color", "time"],
          "properties": {
            "type": { "type": "string", "enum": ["pick", "ban"] },
            "color": { "type": "string", "enum": ["red", "blue", "none"] },
            "time": { "type": "integer" }
          },
          "additionalProperties": false
        }
      },
      "additionalProperties": false
    }
  },
  "additionalProperties": false
}
```

`schemas/settings.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "OverlaySettings",
  "type": "object",
  "default": { "autopick": false, "autoAdvance": false },
  "required": ["autopick", "autoAdvance"],
  "properties": {
    "autopick": { "type": "boolean" },
    "autoAdvance": { "type": "boolean" }
  },
  "additionalProperties": false
}
```

- [ ] **Step 2: Generate the types**

Run: `npm run schema-types`
Expected: succeeds; the generated file under `src/types/` now exports `TosuData`, `TosuStatus`, `MappoolData`, `PoolBeatmap`, `TeamsData`, `RegionsData`, `PickBans`, `PickBanEntry`, `OverlaySettings`. Open it and confirm those exact names; if the generator derived different names, adjust the schema `title`s until they match (later tasks import these names verbatim).

- [ ] **Step 3: Write the replicant registry (browser + extension)**

`src/browser_shared/replicants.ts` (replace the template's file):
```ts
import {
  MappoolData,
  OverlaySettings,
  PickBans,
  RegionsData,
  TeamsData,
  TosuData,
  TosuStatus,
} from '../types/schemas';

export const namespace = 'usc-nodecg-bundle';

export interface ReplicantTypes {
  tosu: TosuData;
  tosuStatus: TosuStatus;
  mappool: MappoolData;
  teams: TeamsData;
  regions: RegionsData;
  pickBans: PickBans;
  settings: OverlaySettings;
}

export const replicantOptions = {
  tosu: { persistent: false },
  tosuStatus: { persistent: true },
  mappool: { persistent: false },
  teams: { persistent: false },
  regions: { persistent: false },
  pickBans: { persistent: true }, // survives graphic refreshes and NodeCG restarts
  settings: { persistent: true },
} as const;
```

`src/browser_shared/vue-replicants.ts` (replace the template's file):
```ts
import { useReplicant as baseUseReplicant } from 'nodecg-vue-composable';
import { namespace, replicantOptions, ReplicantTypes } from './replicants';

// eslint-disable-next-line @typescript-eslint/no-non-null-assertion,import/prefer-default-export
export const useReplicant = <N extends keyof ReplicantTypes, T extends ReplicantTypes[N]>(name: N) => baseUseReplicant<T>(name, namespace, replicantOptions[name])!;
```

`src/browser_shared/nodecg.ts` (new — typed access to the browser-global NodeCG API):
```ts
/// <reference types="@nodecg/types/augment-window" />

export default window.nodecg;
```
(If `@nodecg/types/augment-window` does not resolve in this template version, check how the template's own example panel accessed `nodecg` in the pre-Task-1 git history of the clone, and use that mechanism instead — the export shape must stay `default: { sendMessage(name: string, data?: unknown): void }`.)

`src/extension/util/replicants.ts` (replace the template's file):
```ts
import { namespace, replicantOptions, ReplicantTypes } from '@usc-stream-overlay/browser_shared/replicants';
import { get as nodecg } from './nodecg';

function getReplicant<N extends keyof ReplicantTypes, T extends ReplicantTypes[N]>(name: N) {
  return nodecg().Replicant<T>(name, namespace, { ...replicantOptions[name], defaultValue: undefined as unknown as T });
}

export const tosuReplicant = getReplicant('tosu');
export const tosuStatusReplicant = getReplicant('tosuStatus');
export const mappoolReplicant = getReplicant('mappool');
export const teamsReplicant = getReplicant('teams');
export const regionsReplicant = getReplicant('regions');
export const pickBansReplicant = getReplicant('pickBans');
export const settingsReplicant = getReplicant('settings');
```

- [ ] **Step 4: Add vitest and write the failing test**

Run: `npm install --save-dev vitest`
Add to `package.json` scripts: `"test": "vitest run"`.

`src/browser_shared/pickban.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import type { MappoolData, PickBans } from '../types/schemas';
import { applyBan, applyPick, applyReset, opposite } from './pickban';

const mappool: MappoolData = {
  stage: 'test',
  beatmaps: [
    { beatmap_id: 1, identifier: 'NM1', mods: 'NM', title: 't', artist: 'a', mapper: 'm', difficulty: 'd', beatmapset_id: 10 },
    { beatmap_id: 2, identifier: 'TB', mods: 'TB', title: 't', artist: 'a', mapper: 'm', difficulty: 'd', beatmapset_id: 20 },
  ],
};
const empty: PickBans = { entries: {}, currentPicker: 'red' };

describe('opposite', () => {
  it('flips colors', () => {
    expect(opposite('red')).toBe('blue');
    expect(opposite('blue')).toBe('red');
  });
});

describe('applyPick', () => {
  it('records a pick and flips the current picker', () => {
    const next = applyPick(empty, mappool, 1, 'red');
    expect(next.entries['1']).toMatchObject({ type: 'pick', color: 'red' });
    expect(typeof next.entries['1'].time).toBe('number');
    expect(next.currentPicker).toBe('blue');
  });

  it('marks tiebreaker picks with color none but still flips the picker', () => {
    const next = applyPick(empty, mappool, 2, 'blue');
    expect(next.entries['2']).toMatchObject({ type: 'pick', color: 'none' });
    expect(next.currentPicker).toBe('red');
  });

  it('replaces an existing ban', () => {
    const banned = applyBan(empty, mappool, 1, 'blue');
    const next = applyPick(banned, mappool, 1, 'red');
    expect(next.entries['1'].type).toBe('pick');
  });

  it('is a no-op for maps not in the pool', () => {
    expect(applyPick(empty, mappool, 999, 'red')).toBe(empty);
  });
});

describe('applyBan', () => {
  it('records a ban without flipping the picker', () => {
    const next = applyBan(empty, mappool, 1, 'blue');
    expect(next.entries['1']).toMatchObject({ type: 'ban', color: 'blue' });
    expect(next.currentPicker).toBe('red');
  });

  it('is a no-op on the tiebreaker', () => {
    expect(applyBan(empty, mappool, 2, 'red')).toBe(empty);
  });
});

describe('applyReset', () => {
  it('removes an entry', () => {
    const picked = applyPick(empty, mappool, 1, 'red');
    expect(applyReset(picked, 1).entries['1']).toBeUndefined();
  });

  it('is a no-op for unknown ids', () => {
    expect(applyReset(empty, 1).entries).toEqual({});
  });
});
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `./pickban`.

- [ ] **Step 6: Implement `pickban.ts`**

`src/browser_shared/pickban.ts`:
```ts
import type { MappoolData, PickBans } from '../types/schemas';

export type TeamColor = 'red' | 'blue';

export const opposite = (color: TeamColor): TeamColor => (color === 'red' ? 'blue' : 'red');

export const isTiebreaker = (mods: string): boolean => mods.includes('TB');

const findMap = (mappool: MappoolData, beatmapId: number) => mappool.beatmaps.find((b) => b.beatmap_id === beatmapId);

/**
 * Record a pick. TB picks get color 'none' (shown as "Tiebreaker").
 * Picking always flips currentPicker to the opposite of the picking color,
 * matching the old overlay's switchPick(color). Returns a new state object.
 */
export function applyPick(state: PickBans, mappool: MappoolData, beatmapId: number, color: TeamColor): PickBans {
  const map = findMap(mappool, beatmapId);
  if (!map) return state;
  return {
    currentPicker: opposite(color),
    entries: {
      ...state.entries,
      [beatmapId.toString()]: {
        type: 'pick',
        color: isTiebreaker(map.mods) ? 'none' : color,
        time: Date.now(),
      },
    },
  };
}

/** Record a ban. Not allowed on the tiebreaker (returns state unchanged). Does not flip currentPicker. */
export function applyBan(state: PickBans, mappool: MappoolData, beatmapId: number, color: TeamColor): PickBans {
  const map = findMap(mappool, beatmapId);
  if (!map || isTiebreaker(map.mods)) return state;
  return {
    ...state,
    entries: {
      ...state.entries,
      [beatmapId.toString()]: { type: 'ban', color, time: Date.now() },
    },
  };
}

/** Remove any pick/ban on a map. */
export function applyReset(state: PickBans, beatmapId: number): PickBans {
  const { [beatmapId.toString()]: removed, ...entries } = state.entries;
  return { ...state, entries };
}
```

- [ ] **Step 7: Run tests and build to verify they pass**

Run: `npm test`
Expected: PASS (10 tests).
Run: `npm run build`
Expected: succeeds (confirms the registry files typecheck in both tsconfigs).

- [ ] **Step 8: Commit**

```bash
git add usc-nodecg-bundle
git commit -m "feat: replicant schemas, registry, and tested pick/ban logic"
```

---

### Task 3: Extension — JSON data loader and tosu client with autopick

**Files:**
- Create: `usc-nodecg-bundle/src/extension/jsonData.ts`, `usc-nodecg-bundle/src/extension/tosu.ts`
- Modify: `usc-nodecg-bundle/src/extension/index.ts`, `usc-nodecg-bundle/package.json` (deps)

**Interfaces:**
- Consumes: extension replicants and `applyPick` from Task 2; `createLogger`/`get` from Task 1.
- Produces:
  - NodeCG messages the dashboard can send: `'jsondata:reload'` (re-reads `_data/*.json`; acks) and `'tosu:setUrl'` with a `string` ws URL (stores it in `tosuStatus.wsUrl` and reconnects).
  - `tosu` replicant continuously updated with `{ state, teamLeft, teamRight, beatmapId }`; `tosuStatus.connected` reflecting the socket; `mappool`/`teams`/`regions` replicants filled from `_data/`.
  - Autopick: writes pick entries into the `pickBans` replicant.

- [ ] **Step 1: Install runtime deps**

Run: `npm install ws exit-hook@^2.2.1 && npm install --save-dev @types/ws`
(`exit-hook` v2 is the last CommonJS version — v3+ is ESM-only and will not load from the compiled extension. Skip whichever packages the template already has.)

- [ ] **Step 2: Write `jsonData.ts`**

`src/extension/jsonData.ts`:
```ts
import { promises as fs } from 'fs';
import path from 'path';
import { createLogger, get as nodecg } from './util/nodecg';
import { mappoolReplicant, regionsReplicant, teamsReplicant } from './util/replicants';

const logger = createLogger('jsonData');

// compiled file lives at <bundle>/extension/extension/jsonData.js -> ../../../_data is <repo>/_data
const dataDir = path.join(__dirname, '../../../_data');

async function loadJson(name: string) {
  const raw = await fs.readFile(path.join(dataDir, name), 'utf8');
  return JSON.parse(raw);
}

async function reloadData() {
  mappoolReplicant.value = await loadJson('beatmaps.json');
  teamsReplicant.value = await loadJson('teams.json');
  regionsReplicant.value = await loadJson('regions.json');
  logger.info('loaded beatmaps, teams and regions');
}

reloadData().catch((err) => {
  logger.error('initial JSON load failed; keeping previous replicant values', err instanceof Error ? err.stack : err);
});

nodecg().listenFor('jsondata:reload', async (_, ack) => {
  try {
    await reloadData();
    if (ack && !ack.handled) ack(null);
  } catch (err) {
    logger.error('JSON reload failed', err instanceof Error ? err.stack : err);
    if (ack && !ack.handled) ack(err as Error);
  }
});
```

- [ ] **Step 3: Write `tosu.ts`**

`src/extension/tosu.ts`:
```ts
import exitHook from 'exit-hook';
import WebSocket from 'ws';
import { applyPick } from '@usc-stream-overlay/browser_shared/pickban';
import { createLogger, get as nodecg } from './util/nodecg';
import {
  mappoolReplicant,
  pickBansReplicant,
  settingsReplicant,
  tosuReplicant,
  tosuStatusReplicant,
} from './util/replicants';

const logger = createLogger('tosu');

let ws: WebSocket | undefined;
let reconnectTimeout: NodeJS.Timeout | undefined;
let lastProjectedRaw = '';
// The first beatmap id seen after a (re)connect is whatever map is already
// loaded -- never autopick it. Matches the old overlay's page-load behaviour.
let lastSeenBeatmapId: number | undefined;

function maybeAutopick(beatmapId: number) {
  if (!settingsReplicant.value.autopick) return;
  if (pickBansReplicant.value.entries[beatmapId.toString()]) return;
  const next = applyPick(pickBansReplicant.value, mappoolReplicant.value, beatmapId, pickBansReplicant.value.currentPicker);
  if (next === pickBansReplicant.value) return; // not a pool map
  pickBansReplicant.value = next;
  logger.info(`autopicked beatmap ${beatmapId}`);
}

function handleMessage(raw: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    logger.warn('could not parse tosu message');
    return;
  }

  // projection of the tosu v2 payload (tourney.ipcState / tourney.team / beatmap.id)
  const projected = {
    state: data.tourney?.ipcState ?? 1,
    teamLeft: data.tourney?.team?.left ?? '',
    teamRight: data.tourney?.team?.right ?? '',
    beatmapId: data.beatmap?.id ?? 0,
  };
  const projectedRaw = JSON.stringify(projected);
  if (projectedRaw !== lastProjectedRaw) {
    lastProjectedRaw = projectedRaw;
    tosuReplicant.value = projected;
  }

  if (projected.beatmapId !== 0 && projected.beatmapId !== lastSeenBeatmapId) {
    if (lastSeenBeatmapId !== undefined) maybeAutopick(projected.beatmapId);
    lastSeenBeatmapId = projected.beatmapId;
  }
}

function open() {
  if (reconnectTimeout) clearTimeout(reconnectTimeout);
  ws?.terminate();
  lastSeenBeatmapId = undefined;

  const currentWs = new WebSocket(tosuStatusReplicant.value.wsUrl);
  ws = currentWs;
  logger.info(`connecting to ${tosuStatusReplicant.value.wsUrl}`);

  const scheduleReconnect = () => {
    if (currentWs !== ws) return; // superseded by a newer socket
    tosuStatusReplicant.value.connected = false;
    if (reconnectTimeout) clearTimeout(reconnectTimeout);
    reconnectTimeout = setTimeout(open, 5000);
  };

  currentWs.onopen = () => {
    tosuStatusReplicant.value.connected = true;
    logger.info('connected to tosu');
  };
  currentWs.onmessage = ({ data }) => handleMessage(data.toString());
  currentWs.onclose = () => {
    logger.warn('tosu connection closed, retrying in 5s');
    scheduleReconnect();
  };
  currentWs.onerror = scheduleReconnect;
}

nodecg().listenFor('tosu:setUrl', (wsUrl: string) => {
  logger.info(`ws url set to ${wsUrl}`);
  tosuStatusReplicant.value.wsUrl = wsUrl;
  open();
});

tosuStatusReplicant.value.connected = false;
open();

exitHook(() => {
  if (reconnectTimeout) clearTimeout(reconnectTimeout);
  const current = ws;
  ws = undefined;
  current?.terminate();
});
```

- [ ] **Step 4: Wire into the extension entry**

In `src/extension/index.ts`, inside the exported function after `set(nodecg);`, add:
```ts
  require('./jsonData');
  require('./tosu');
```

- [ ] **Step 5: Build and verify against a live (or absent) tosu**

Run: `npm run build`, then `npm start`.
Expected in the NodeCG log:
- `[jsonData] loaded beatmaps, teams and regions`
- `[tosu] connecting to ws://127.0.0.1:24050/websocket/v2`
- If tosu is running: `[tosu] connected to tosu`.
- If tosu is not running: `[tosu] tosu connection closed, retrying in 5s` repeating every ~5s and nothing else erroring.

With NodeCG running, open `http://localhost:9090/` and in the browser devtools console on the dashboard page run:
```js
NodeCG.waitForReplicants(nodecg.Replicant('mappool', 'usc-nodecg-bundle')).then(() => console.log(nodecg.Replicant('mappool', 'usc-nodecg-bundle').value.stage));
```
Expected: logs the stage from `_data/beatmaps.json` (currently `Round of 16`). Stop NodeCG.

- [ ] **Step 6: Lint and commit**

```bash
npm run lint
git add usc-nodecg-bundle
git commit -m "feat: extension json loader and tosu client with autopick"
```

---

### Task 4: Dashboard Pick & Ban panel

**Files:**
- Create: `usc-nodecg-bundle/src/dashboard/pickban.ts`, `usc-nodecg-bundle/src/dashboard/pickban/main.vue`
- Modify: `usc-nodecg-bundle/package.json` (manifest)

**Interfaces:**
- Consumes: `useReplicant`, `pickban` helpers, browser `nodecg` (Tasks 2-3 message names `'jsondata:reload'`, `'tosu:setUrl'`).
- Produces: the operator UI. No new programmatic interfaces.

- [ ] **Step 1: Register the panel**

In `package.json` set:
```json
"dashboardPanels": [
  {
    "name": "pickban",
    "title": "Pick & Ban",
    "file": "pickban.html",
    "width": 6
  }
]
```

- [ ] **Step 2: Write the panel entry**

`src/dashboard/pickban.ts`:
```ts
import { createApp } from 'vue';
import App from './pickban/main.vue';

createApp(App).mount('#app');
```
(If the template's dashboard entries also import Quasar CSS/plugins, this panel does not need them — plain CSS below.)

- [ ] **Step 3: Write the panel component**

`src/dashboard/pickban/main.vue`:
```vue
<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import ncg from '@usc-stream-overlay/browser_shared/nodecg';
import {
  applyBan, applyPick, applyReset, opposite, TeamColor,
} from '@usc-stream-overlay/browser_shared/pickban';
import { useReplicant } from '@usc-stream-overlay/browser_shared/vue-replicants';
import type { PoolBeatmap } from '@usc-stream-overlay/types/schemas';

const AUTO_ADVANCE_DELAY_MS = 10000;

const mappool = useReplicant('mappool');
const pickBans = useReplicant('pickBans');
const settings = useReplicant('settings');
const tosu = useReplicant('tosu');
const tosuStatus = useReplicant('tosuStatus');

const modGroups = computed(() => {
  const groups = new Map<string, PoolBeatmap[]>();
  mappool.data?.beatmaps.forEach((b) => {
    if (!groups.has(b.mods)) groups.set(b.mods, []);
    groups.get(b.mods)?.push(b);
  });
  return groups;
});

const entryFor = (b: PoolBeatmap) => pickBans.data?.entries[b.beatmap_id.toString()];

const teamName = (color: TeamColor) => (color === 'red'
  ? tosu.data?.teamLeft || 'Red Team'
  : tosu.data?.teamRight || 'Blue Team');

const cardLabel = (b: PoolBeatmap) => {
  const entry = entryFor(b);
  if (!entry) return '';
  if (entry.color === 'none') return 'Tiebreaker';
  return `${entry.type === 'ban' ? 'Banned' : 'Picked'} by ${teamName(entry.color as TeamColor)}`;
};

// left-click: red / right-click: blue / +ctrl: ban / +shift: reset (same as the old OBS Interact bindings)
function onMapMouse(event: MouseEvent, b: PoolBeatmap) {
  if (!pickBans.data || !mappool.data) return;
  const color: TeamColor = event.button === 2 ? 'blue' : 'red';
  if (event.shiftKey) pickBans.data = applyReset(pickBans.data, b.beatmap_id);
  else if (event.ctrlKey) pickBans.data = applyBan(pickBans.data, mappool.data, b.beatmap_id, color);
  else pickBans.data = applyPick(pickBans.data, mappool.data, b.beatmap_id, color);
  pickBans.save();
}

function switchPicker() {
  if (!pickBans.data) return;
  pickBans.data.currentPicker = opposite(pickBans.data.currentPicker);
  pickBans.save();
}

function toggle(key: 'autopick' | 'autoAdvance') {
  if (!settings.data) return;
  settings.data[key] = !settings.data[key];
  settings.save();
}

const confirmingReset = ref(false);
function resetAll() {
  if (!confirmingReset.value) {
    confirmingReset.value = true;
    setTimeout(() => { confirmingReset.value = false; }, 3000);
    return;
  }
  if (pickBans.data) {
    pickBans.data = { ...pickBans.data, entries: {} };
    pickBans.save();
  }
  confirmingReset.value = false;
}

function reloadData() {
  ncg.sendMessage('jsondata:reload');
}

const wsUrlDraft = ref('');
watch(() => tosuStatus.data?.wsUrl, (v) => {
  if (v && !wsUrlDraft.value) wsUrlDraft.value = v;
}, { immediate: true });
function applyWsUrl() {
  ncg.sendMessage('tosu:setUrl', wsUrlDraft.value);
}

// auto-advance countdown, derived from the newest pick's timestamp (same clock the graphic uses)
const now = ref(Date.now());
const ticker = window.setInterval(() => { now.value = Date.now(); }, 250);
onUnmounted(() => window.clearInterval(ticker));

const advanceCountdown = computed(() => {
  if (!settings.data?.autoAdvance || !pickBans.data) return null;
  const pickTimes = Object.values(pickBans.data.entries)
    .filter((e) => e.type === 'pick')
    .map((e) => e.time);
  if (!pickTimes.length) return null;
  const remaining = Math.max(...pickTimes) + AUTO_ADVANCE_DELAY_MS - now.value;
  return remaining > 0 ? Math.ceil(remaining / 1000) : null;
});
</script>

<template>
  <div class="panel">
    <div class="toolbar">
      <span class="picker" :class="pickBans.data?.currentPicker">
        {{ (pickBans.data?.currentPicker ?? 'red').toUpperCase() }} PICK
      </span>
      <button @click="switchPicker">SWITCH PICK</button>
      <button :class="{ on: settings.data?.autopick }" @click="toggle('autopick')">
        AUTOPICK: {{ settings.data?.autopick ? 'ON' : 'OFF' }}
      </button>
      <button :class="{ on: settings.data?.autoAdvance }" @click="toggle('autoAdvance')">
        AUTO ADVANCE: {{ settings.data?.autoAdvance ? 'ON' : 'OFF' }}
      </button>
      <span v-if="advanceCountdown !== null" class="countdown">&rarr; gameplay in {{ advanceCountdown }}s</span>
    </div>

    <div v-for="[mod, maps] in modGroups" :key="mod" class="mod-group">
      <div class="mod-name">{{ mod }}</div>
      <div class="maps">
        <div
          v-for="b in maps"
          :key="b.beatmap_id"
          class="map"
          :class="[entryFor(b)?.type, entryFor(b)?.color]"
          @click="onMapMouse($event, b)"
          @contextmenu.prevent="onMapMouse($event, b)"
        >
          <span class="identifier">{{ b.identifier }}</span>
          <span class="title">{{ b.artist }} - {{ b.title }}</span>
          <span class="state">{{ cardLabel(b) }}</span>
        </div>
      </div>
    </div>

    <div class="toolbar footer">
      <button class="danger" @click="resetAll">{{ confirmingReset ? 'ARE YOU SURE?' : 'RESET ALL' }}</button>
      <button @click="reloadData">RELOAD _data JSON</button>
      <span class="status" :class="{ ok: tosuStatus.data?.connected }">
        tosu: {{ tosuStatus.data?.connected ? 'connected' : 'disconnected' }}
      </span>
      <input v-model="wsUrlDraft" class="ws-url" spellcheck="false" />
      <button @click="applyWsUrl">SET URL</button>
    </div>
    <div class="hint">left-click: red pick &middot; right-click: blue pick &middot; +ctrl: ban &middot; +shift: reset</div>
  </div>
</template>

<style scoped>
.panel {
  font-family: sans-serif;
  color: #eee;
  user-select: none;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.toolbar.footer {
  margin-top: 10px;
}

button {
  background: #444;
  color: #eee;
  border: 1px solid #666;
  padding: 4px 10px;
  cursor: pointer;
}

button.on {
  background: #2c6e31;
}

button.danger {
  background: #6e2c2c;
}

.picker {
  font-weight: bold;
  padding: 4px 10px;
}

.picker.red { color: #ff6b6b; }
.picker.blue { color: #6bb5ff; }

.countdown { font-weight: bold; }

.mod-group {
  display: flex;
  gap: 8px;
  margin-bottom: 6px;
}

.mod-name {
  width: 34px;
  font-weight: bold;
  padding-top: 6px;
}

.maps {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
}

.map {
  display: flex;
  flex-direction: column;
  width: 190px;
  padding: 4px 6px;
  background: #333;
  border: 2px solid #555;
  cursor: pointer;
}

.map.pick.red { border-color: #ff6b6b; }
.map.pick.blue { border-color: #6bb5ff; }
.map.pick.none { border-color: #eee; }
.map.ban { opacity: 0.45; border-style: dashed; }

.identifier { font-weight: bold; }

.title,
.state {
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state { color: #ffd479; }

.status { color: #ff6b6b; }
.status.ok { color: #7bd47b; }

.ws-url {
  width: 240px;
  background: #222;
  color: #eee;
  border: 1px solid #555;
  padding: 3px 6px;
}

.hint {
  margin-top: 6px;
  font-size: 11px;
  color: #999;
}
</style>
```

- [ ] **Step 4: Build and verify interactively**

Run: `npm run build`, then `npm start`, open `http://localhost:9090`.
Expected checks (all against the live panel):
1. Panel "Pick & Ban" appears, maps grouped by mod with USC pool data.
2. Left-click NM1: card border turns red, label "Picked by Red Team" (or the live tosu team name), picker chip flips to BLUE PICK.
3. Right-click another map: blue pick, chip flips to RED PICK.
4. Ctrl+left-click: red ban, dashed border; picker chip does NOT flip.
5. Ctrl+left-click the TB map: nothing happens. Left-click TB: label "Tiebreaker", white border.
6. Shift+click a picked map: entry clears.
7. Toggle AUTO ADVANCE on, pick a map: countdown "→ gameplay in 10s…" ticks down and disappears.
8. Refresh the page: all pick/ban state is still there (persistent replicant).
9. RESET ALL: first click arms ("ARE YOU SURE?"), second click clears everything.
10. RELOAD _data JSON succeeds (no error in NodeCG log).
Stop NodeCG.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add usc-nodecg-bundle
git commit -m "feat: pick & ban dashboard panel"
```

---

### Task 5: Mappool graphic with OBS auto-advance

**Files:**
- Create: `usc-nodecg-bundle/src/graphics/mappool.ts`, `src/graphics/mappool/main.vue`, `src/graphics/mappool/beatmap-card.vue`, `src/graphics/mappool/style.css`
- Create: `usc-nodecg-bundle/src/assets/common.css`, `usc-nodecg-bundle/src/assets/fonts/` (copies)
- Modify: `usc-nodecg-bundle/package.json` (manifest)

**Interfaces:**
- Consumes: `useReplicant` (Task 2); replicant contents produced by Tasks 3-4.
- Produces: the on-stream graphic at `/bundles/usc-nodecg-bundle/graphics/mappool.html`. No programmatic interfaces.

- [ ] **Step 1: Copy shared assets**

Copy from repo root into the bundle:
```bash
mkdir -p usc-nodecg-bundle/src/assets/fonts
cp _shared/common.css usc-nodecg-bundle/src/assets/common.css
cp _shared/fonts/*.ttf usc-nodecg-bundle/src/assets/fonts/
```
`common.css` references `fonts/...` relatively, so it works unchanged from its new location.

- [ ] **Step 2: Port the scene stylesheet**

Create `src/graphics/mappool/style.css` as a copy of `scenes/mappool/style.css` with exactly these changes:
1. Delete line 1 (`@import url('../../_shared/common.css');`) — the entry file imports the copied `common.css` instead.
2. Delete everything from the `.controls {` rule to the end of the file (the off-canvas control bar, `.control-group`, `.control-item`, `.control-label`, `.scene-button`, `.activeScene`, `.current-picker*`, `.button`, `.toggle*`, and the `::-webkit-scrollbar*` rules) — controls now live on the dashboard.
3. Append at the end:
```css
.blink-overlay.blinking {
  animation:
    blinker 1s cubic-bezier(0.36, 0.06, 0.01, 0.57) 300ms 8,
    slowPulse 5000ms ease-in-out 8000ms 18;
}
```
Known quirks preserved on purpose (do NOT "fix" them — visual parity first): `var(--light)` / `var(--dark)` are referenced but defined nowhere (so the blink overlay is effectively invisible, exactly as today), `.noise` has no base styling, and `.custom-label` has `display: none`.

- [ ] **Step 3: Register the graphic and write the entry**

In `package.json` set:
```json
"graphics": [
  {
    "file": "mappool.html",
    "width": 1920,
    "height": 1080
  }
]
```

`src/graphics/mappool.ts`:
```ts
import '../assets/common.css';
import './mappool/style.css';
import { createApp } from 'vue';
import App from './mappool/main.vue';

createApp(App).mount('#app');
```

- [ ] **Step 4: Write the beatmap card component**

`src/graphics/mappool/beatmap-card.vue`:
```vue
<script setup lang="ts">
import { computed } from 'vue';
import { useReplicant } from '@usc-stream-overlay/browser_shared/vue-replicants';
import type { PoolBeatmap } from '@usc-stream-overlay/types/schemas';

const props = defineProps<{ beatmap: PoolBeatmap }>();

const pickBans = useReplicant('pickBans');
const tosu = useReplicant('tosu');

const entry = computed(() => pickBans.data?.entries[props.beatmap.beatmap_id.toString()]);

const stateClasses = computed(() => ({
  picked: entry.value?.type === 'pick',
  banned: entry.value?.type === 'ban',
  red: entry.value?.color === 'red',
  blue: entry.value?.color === 'blue',
}));

const label = computed(() => {
  if (!entry.value) return '';
  if (entry.value.color === 'none') return 'Tiebreaker';
  const teamName = entry.value.color === 'red'
    ? tosu.data?.teamLeft || 'Red Team'
    : tosu.data?.teamRight || 'Blue Team';
  return entry.value.type === 'ban' ? `Banned by ${teamName}` : `Picked by ${teamName}`;
});

// only the newest pick blinks, matching the old overlay clearing the previous pick's animation
const isLatestPick = computed(() => {
  if (entry.value?.type !== 'pick' || !pickBans.data) return false;
  const newest = Object.entries(pickBans.data.entries)
    .filter(([, e]) => e.type === 'pick')
    .sort(([, a], [, b]) => b.time - a.time)[0];
  return newest?.[0] === props.beatmap.beatmap_id.toString();
});
</script>

<template>
  <div class="map" :id="`map-${beatmap.identifier.toLowerCase()}`" :class="stateClasses">
    <div class="map-image-container">
      <div class="map-image-container-inside">
        <div
          class="map-image"
          :style="{ backgroundImage: `url('https://assets.ppy.sh/beatmaps/${beatmap.beatmapset_id}/covers/cover.jpg?1')` }"
        />
      </div>
    </div>
    <div class="map-content">
      <div class="picked-by-label" :class="stateClasses">{{ label }}</div>
      <div class="mod-icon" :class="[beatmap.mods.toLowerCase(), { banned: entry?.type === 'ban' }]">
        {{ beatmap.identifier.toUpperCase() }}
      </div>
      <div class="map-stats">
        <div class="map-stats-section map-top">
          <div class="map-title">{{ beatmap.artist }} - {{ beatmap.title }}</div>
        </div>
        <div class="map-stats-section map-bottom">
          <div class="map-difficulty-container">
            <div class="map-difficulty">{{ beatmap.difficulty }}</div>
          </div>
          <div class="map-mapper">{{ beatmap.mapper }}</div>
        </div>
      </div>
    </div>
    <div v-if="isLatestPick" :key="entry?.color" class="blink-overlay blinking" />
    <div class="noise" />
    <div v-if="beatmap.custom" class="custom-label">{{ beatmap.original ? 'ORIGINAL!' : 'CUSTOM!' }}</div>
  </div>
</template>
```

- [ ] **Step 5: Write the main graphic component (team colors + OBS auto-advance)**

`src/graphics/mappool/main.vue`:
```vue
<script setup lang="ts">
import { computed, watch } from 'vue';
import { useReplicant } from '@usc-stream-overlay/browser_shared/vue-replicants';
import BeatmapCard from './beatmap-card.vue';

const SCENES = { gameplay: 'gameplay', mappool: 'mappool' };
const PICK_TO_TRANSITION_DELAY_MS = 10000;
const RANKING_TO_MAPPOOL_DELAY_MS = 1000;
const TourneyState = { Idle: 1, Ranking: 4 };

const mappool = useReplicant('mappool');
const pickBans = useReplicant('pickBans');
const teams = useReplicant('teams');
const regions = useReplicant('regions');
const tosu = useReplicant('tosu');
const settings = useReplicant('settings');

const modPoolNames = computed(() => [...new Set(mappool.data?.beatmaps.map((b) => b.mods) ?? [])]);

// ---- team accent colors from teams.json + regions.json ----
const regionColor = (name: string | undefined) => {
  const team = teams.data?.find((t) => t.team === name);
  const region = regions.data?.find((r) => r.name === team?.region);
  return region?.color ?? 'var(--accent-mod-dt)';
};

watch(
  () => [tosu.data?.teamLeft, tosu.data?.teamRight, teams.data, regions.data],
  () => {
    document.documentElement.style.setProperty('--red', regionColor(tosu.data?.teamLeft));
    document.documentElement.style.setProperty('--blue', regionColor(tosu.data?.teamRight));
  },
  { deep: true, immediate: true },
);

// ---- OBS auto-advance (this graphic is the only code running inside OBS) ----
interface ObsStudio {
  getCurrentScene: (cb: (scene: { name: string }) => void) => void;
  setCurrentScene: (name: string) => void;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const obs: ObsStudio | undefined = (window as any).obsstudio;

if (obs) {
  // pick -> gameplay after 10s
  const scheduled: Record<string, { color: string; timeoutId: number }> = {};
  let initialised = false;

  watch(() => pickBans.data, (state) => {
    if (!state) return;
    if (!initialised) {
      // state present at page load already ran its timers before the refresh -- never fire late switches
      initialised = true;
      return;
    }
    if (!settings.data?.autoAdvance) return;

    Object.entries(state.entries).forEach(([id, entry]) => {
      if (entry.type !== 'pick') return;
      const remaining = entry.time + PICK_TO_TRANSITION_DELAY_MS - Date.now();
      if (remaining <= 0) return;
      if (scheduled[id]?.color === entry.color) return; // idempotent on (map, color), like the old overlay
      if (scheduled[id]) window.clearTimeout(scheduled[id].timeoutId);
      scheduled[id] = {
        color: entry.color,
        timeoutId: window.setTimeout(() => obs.setCurrentScene(SCENES.gameplay), remaining),
      };
    });

    // a reset cancels the pending switch for that map
    Object.keys(scheduled).forEach((id) => {
      if (!state.entries[id]) {
        window.clearTimeout(scheduled[id].timeoutId);
        delete scheduled[id];
      }
    });
  }, { deep: true });

  // match end (Ranking -> Idle) -> back to mappool, only if OBS is on the gameplay scene
  let lastState: number | undefined;
  let backToMappoolTimeout: number | undefined;

  watch(() => tosu.data?.state, (newState) => {
    if (newState === undefined) return;
    if (settings.data?.autoAdvance) {
      if (lastState === TourneyState.Ranking && newState === TourneyState.Idle) {
        backToMappoolTimeout = window.setTimeout(() => {
          obs.getCurrentScene((scene) => {
            if (scene.name !== SCENES.gameplay) return; // e.g. on winner screen
            obs.setCurrentScene(SCENES.mappool);
          });
        }, RANKING_TO_MAPPOOL_DELAY_MS);
      }
      if (lastState !== newState && newState !== TourneyState.Idle) {
        window.clearTimeout(backToMappoolTimeout);
      }
    }
    lastState = newState;
  });
}
</script>

<template>
  <div class="main">
    <div class="header" />
    <div class="mappool-container" id="mappool_container">
      <div
        v-for="mod in modPoolNames"
        :key="mod"
        class="mod-container"
        :id="`mod-container-${mod.toLowerCase()}`"
      >
        <BeatmapCard
          v-for="b in (mappool.data?.beatmaps ?? []).filter((m) => m.mods === mod)"
          :key="b.beatmap_id"
          :beatmap="b"
        />
      </div>
    </div>
    <div class="footer" />
  </div>
</template>
```

- [ ] **Step 6: Build and verify in a browser next to the dashboard**

Run: `npm run build`, then `npm start`. Open two tabs: `http://localhost:9090` (dashboard) and `http://localhost:9090/bundles/usc-nodecg-bundle/graphics/mappool.html`.
Expected:
1. Graphic shows the pool grouped by mod, USC card styling (Inter font, mod-colored icons, cover images).
2. Every dashboard action from Task 4 Step 4 reflects in the graphic within ~100 ms: red/blue borders, "Picked by …"/"Banned by …" labels, "Tiebreaker" on TB, reset clears.
3. No console errors about `obsstudio` (it is absent in a normal browser; auto-advance code is skipped entirely).
4. Refresh the graphic mid-draft: state fully restored.
Stop NodeCG.

- [ ] **Step 7: Compare against the original scene side by side**

Open `scenes/mappool/index.html` via the tosu static server if available, otherwise compare against a screenshot/recollection of the old scene. Layout, spacing, fonts, and colors of the map grid must match. Fix CSS deviations before committing (the stylesheet was copied verbatim, so deviations mean a markup mismatch in the components).

- [ ] **Step 8: Lint and commit**

```bash
npm run lint
git add usc-nodecg-bundle
git commit -m "feat: mappool graphic with obs auto-advance"
```

---

### Task 6: Deployment docs and end-to-end verification

**Files:**
- Create/Replace: `usc-nodecg-bundle/README.md`
- Modify: `README.md` (repo root, one pointer line)

**Interfaces:**
- Consumes: everything prior.
- Produces: operator documentation and a verified deployment.

- [ ] **Step 1: Write the bundle README**

Replace `usc-nodecg-bundle/README.md` with:

````markdown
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

## OBS setup

In the `mappool` OBS scene, point the browser source at:

    http://localhost:9090/bundles/usc-nodecg-bundle/graphics/mappool.html

- Page permissions ("control level"): **Advanced** or higher (needed for
  auto-advance scene switching).
- Leave **"Shutdown source when not visible" unchecked** — the graphic must
  keep running during gameplay to switch back to the mappool scene.
- Scene names must stay `gameplay` and `mappool` (constants in
  `src/graphics/mappool/main.vue`).
````

- [ ] **Step 2: Add pointer in the repo root README**

Append to the repo root `README.md`:
```markdown

## NodeCG bundle

The mappool scene has been ported to NodeCG — see [`usc-nodecg-bundle/`](usc-nodecg-bundle/README.md).
The remaining scenes (`main`, `names`, `winner`) are still served via tosu.
```

- [ ] **Step 3: End-to-end verification with tosu + OBS**

This needs the real tournament setup (tosu + OBS with the USC2026 scene collection). Run through the checklist and record pass/fail for each item; report any failure instead of claiming success:

1. OBS mappool browser source swapped to the NodeCG graphic URL, control level Advanced, shutdown-when-not-visible unchecked. Graphic renders identically to the old scene.
2. With two team names set in the tosu tourney client, `--red`/`--blue` accents match the teams' region colors.
3. Pick from the dashboard -> graphic updates on stream; AUTO ADVANCE on -> OBS switches to `gameplay` after 10 s.
4. Finish a map (Ranking -> Idle) -> OBS switches back to `mappool` after ~1 s, but NOT when OBS is on a different scene (e.g. winner).
5. AUTOPICK on: referee changes lobby map -> pick registered for the current picker; the first map seen after NodeCG start is NOT autopicked.
6. Kill and restart NodeCG mid-draft: picks/bans and toggles all restored.

- [ ] **Step 4: Commit**

```bash
git add usc-nodecg-bundle/README.md README.md
git commit -m "docs: nodecg bundle usage and obs deployment notes"
```
