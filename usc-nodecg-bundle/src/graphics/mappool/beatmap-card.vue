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
          :style="{
            backgroundImage:
              `url('https://assets.ppy.sh/beatmaps/${beatmap.beatmapset_id}/covers/cover.jpg?1')`,
          }"
        />
      </div>
    </div>
    <div class="map-content">
      <div class="picked-by-label" :class="stateClasses">{{ label }}</div>
      <div
        class="mod-icon"
        :class="[beatmap.mods.toLowerCase(), { banned: entry?.type === 'ban' }]"
      >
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
    <div v-if="beatmap.custom" class="custom-label">
      {{ beatmap.original ? 'ORIGINAL!' : 'CUSTOM!' }}
    </div>
  </div>
</template>
