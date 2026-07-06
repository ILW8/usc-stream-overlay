<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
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

// left-click: red / right-click: blue / +ctrl: ban / +shift: reset
// (same as the old OBS Interact bindings)
function onMapMouse(event: MouseEvent, b: PoolBeatmap) {
  if (!pickBans.data || !mappool.data) return;
  const color: TeamColor = event.button === 2 ? 'blue' : 'red';
  if (event.shiftKey) pickBans.data = applyReset(pickBans.data, b.beatmap_id);
  else if (event.ctrlKey) {
    pickBans.data = applyBan(pickBans.data, mappool.data, b.beatmap_id, color);
  } else pickBans.data = applyPick(pickBans.data, mappool.data, b.beatmap_id, color);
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

const reloadStatus = ref<'ok' | 'error' | null>(null);
let reloadStatusTimeout: number | undefined;
function reloadData() {
  ncg.sendMessage('jsondata:reload')
    .then(() => { reloadStatus.value = 'ok'; })
    .catch(() => { reloadStatus.value = 'error'; })
    .finally(() => {
      window.clearTimeout(reloadStatusTimeout);
      reloadStatusTimeout = window.setTimeout(() => { reloadStatus.value = null; }, 4000);
    });
}
onUnmounted(() => window.clearTimeout(reloadStatusTimeout));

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
    <div class="row items-center q-gutter-sm q-mb-sm">
      <QChip
        :color="pickBans.data?.currentPicker === 'blue' ? 'blue' : 'red'"
        text-color="white"
      >
        {{ (pickBans.data?.currentPicker ?? 'red').toUpperCase() }} PICK
      </QChip>
      <QBtn color="grey-8" icon="swap_horiz" label="Switch pick" @click="switchPicker" />
      <QToggle
        :model-value="settings.data?.autopick ?? false"
        label="Autopick"
        @update:model-value="toggle('autopick')"
      />
      <QToggle
        :model-value="settings.data?.autoAdvance ?? false"
        label="Auto advance"
        @update:model-value="toggle('autoAdvance')"
      />
      <QChip v-if="advanceCountdown !== null" outline color="amber" icon="timer">
        gameplay in {{ advanceCountdown }}s
      </QChip>
    </div>

    <div v-for="[mod, maps] in modGroups" :key="mod" class="mod-group">
      <div class="mod-name">{{ mod }}</div>
      <div class="maps">
        <QCard
          v-for="b in maps"
          :key="b.beatmap_id"
          flat
          class="map"
          :class="[entryFor(b)?.type, entryFor(b)?.color]"
          @click="onMapMouse($event, b)"
          @contextmenu.prevent="onMapMouse($event, b)"
        >
          <QCardSection class="q-pa-xs">
            <div class="identifier">{{ b.identifier }}</div>
            <div class="title ellipsis">{{ b.artist }} - {{ b.title }}</div>
            <div class="state ellipsis">{{ cardLabel(b) }}</div>
          </QCardSection>
        </QCard>
      </div>
    </div>

    <div class="row items-center q-gutter-sm q-mt-sm">
      <QBtn
        :color="confirmingReset ? 'red-10' : 'red-9'"
        icon="restart_alt"
        :label="confirmingReset ? 'Are you sure?' : 'Reset all'"
        @click="resetAll"
      />
      <QBtn color="grey-8" icon="refresh" label="Reload _data JSON" @click="reloadData" />
      <span v-if="reloadStatus" class="reload-status" :class="{ error: reloadStatus === 'error' }">
        {{ reloadStatus === 'ok' ? 'reloaded ✓' : 'reload FAILED — check JSON / NodeCG log' }}
      </span>
    </div>
    <div class="hint text-caption">
      left-click: red pick &middot; right-click: blue pick
      &middot; +ctrl: ban &middot; +shift: reset
    </div>
  </div>
</template>

<style scoped>
.panel {
  user-select: none;
}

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
  width: 190px;
  border: 2px solid #555;
  cursor: pointer;
}

.map.pick.red { border-color: #ff6b6b; }
.map.pick.blue { border-color: #6bb5ff; }
.map.pick.none { border-color: #eee; }
.map.ban { opacity: 0.45; border-style: dashed; }

.identifier { font-weight: bold; }

.title,
.state { font-size: 11px; }

.state { color: #ffd479; }

.reload-status { color: #7bd47b; font-size: 11px; }
.reload-status.error { color: #ff6b6b; }

.hint {
  margin-top: 6px;
  color: #999;
}
</style>
