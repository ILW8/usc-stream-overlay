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
      <span v-if="advanceCountdown !== null" class="countdown">
        &rarr; gameplay in {{ advanceCountdown }}s
      </span>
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
      <button class="danger" @click="resetAll">
        {{ confirmingReset ? 'ARE YOU SURE?' : 'RESET ALL' }}
      </button>
      <button @click="reloadData">RELOAD _data JSON</button>
      <span v-if="reloadStatus" class="reload-status" :class="{ error: reloadStatus === 'error' }">
        {{ reloadStatus === 'ok' ? 'reloaded ✓' : 'reload FAILED — check JSON / NodeCG log' }}
      </span>
      <span class="status" :class="{ ok: tosuStatus.data?.connected }">
        tosu: {{ tosuStatus.data?.connected ? 'connected' : 'disconnected' }}
      </span>
      <input v-model="wsUrlDraft" class="ws-url" spellcheck="false" />
      <button @click="applyWsUrl">SET URL</button>
    </div>
    <div class="hint">
      left-click: red pick &middot; right-click: blue pick
      &middot; +ctrl: ban &middot; +shift: reset
    </div>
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

.reload-status { color: #7bd47b; font-size: 11px; }
.reload-status.error { color: #ff6b6b; }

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
