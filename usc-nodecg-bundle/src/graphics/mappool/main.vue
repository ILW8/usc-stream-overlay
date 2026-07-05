<script setup lang="ts">
import { computed, watch } from 'vue';
import { useReplicant } from '@usc-stream-overlay/browser_shared/vue-replicants';
import type { PickBans } from '@usc-stream-overlay/types/schemas';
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

  // Cancels timers for entries that are gone or no longer a pick (reset, or a ban
  // overwriting a pick), then -- if auto-advance is on -- arms timers for live picks.
  // Runs on every pickBans sync (including the first, i.e. after a graphic refresh) so
  // a pick made just before a reload still fires at its original pick.time + 10s, and a
  // stale pick from more than 10s ago is correctly skipped by the `remaining <= 0` check.
  // `obs` is narrowed non-undefined by the enclosing `if (obs)` -- kept as a `const`
  // arrow function (rather than a function declaration) so that narrowing carries in.
  const syncSchedules = (state: PickBans) => {
    // unconditional: cancels even while auto-advance is off
    Object.keys(scheduled).forEach((id) => {
      if (!state.entries[id] || state.entries[id].type !== 'pick') {
        window.clearTimeout(scheduled[id].timeoutId);
        delete scheduled[id];
      }
    });

    if (!settings.data?.autoAdvance) return;

    Object.entries(state.entries).forEach(([id, entry]) => {
      if (entry.type !== 'pick') return;
      const remaining = entry.time + PICK_TO_TRANSITION_DELAY_MS - Date.now();
      if (remaining <= 0) return;
      // idempotent on (map, color), like the old overlay
      if (scheduled[id]?.color === entry.color) return;
      if (scheduled[id]) window.clearTimeout(scheduled[id].timeoutId);
      scheduled[id] = {
        color: entry.color,
        timeoutId: window.setTimeout(() => obs.setCurrentScene(SCENES.gameplay), remaining),
      };
    });
  };

  watch(() => pickBans.data, (state) => {
    if (!state) return;
    syncSchedules(state);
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

  // turning auto-advance on arms timers for any picks still inside their live window;
  // turning it off disarms every pending scene switch
  watch(() => settings.data?.autoAdvance, (enabled) => {
    if (enabled) {
      if (pickBans.data) syncSchedules(pickBans.data);
      return;
    }
    Object.keys(scheduled).forEach((id) => {
      window.clearTimeout(scheduled[id].timeoutId);
      delete scheduled[id];
    });
    window.clearTimeout(backToMappoolTimeout);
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
