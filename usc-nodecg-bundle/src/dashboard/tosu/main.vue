<script setup lang="ts">
import { ref, watch } from 'vue';
import ncg from '@usc-stream-overlay/browser_shared/nodecg';
import { useReplicant } from '@usc-stream-overlay/browser_shared/vue-replicants';

const tosuStatus = useReplicant('tosuStatus');

// wsUrl stays a local draft (not a direct replicant bind) so the extension can
// validate it before persisting/opening -- ponytail: validation lives in tosu:open.
const wsUrlDraft = ref('');
watch(() => tosuStatus.data?.wsUrl, (v) => {
  if (v && !wsUrlDraft.value) wsUrlDraft.value = v;
}, { immediate: true });

const open = () => ncg.sendMessage('tosu:open', wsUrlDraft.value);
const close = () => ncg.sendMessage('tosu:close');

function setAutoReconnect(v: boolean) {
  if (!tosuStatus.data) return;
  tosuStatus.data.automaticReconnect = v;
  tosuStatus.save();
}
</script>

<template>
  <div v-if="tosuStatus.data">
    <div class="text-h6 q-mb-md">tosu Status</div>

    <QInput
      v-model="wsUrlDraft"
      class="q-pa-xs"
      filled
      dense
      label="WebSocket URL"
      spellcheck="false"
      @keyup.enter="open"
    />
    <div class="row">
      <div class="col">
        <QInput
          class="q-pa-xs"
          filled
          dense
          disable
          :model-value="`Status: ${tosuStatus.data.wsStatus}`"
        />
      </div>
      <div>
        <QBtn class="q-ma-xs" color="green-10" label="(RE)OPEN" @click="open" />
        <QBtn
          class="q-ma-xs"
          color="orange-10"
          label="CLOSE"
          :disabled="tosuStatus.data.wsStatus === 'CLOSED'"
          @click="close"
        />
      </div>
    </div>
    <QItem v-ripple="false" tag="label">
      <QItemSection>
        <QItemLabel>Auto-reconnect</QItemLabel>
      </QItemSection>
      <QItemSection avatar>
        <QToggle
          class="q-ma-xs"
          dense
          :model-value="tosuStatus.data.automaticReconnect"
          @update:model-value="setAutoReconnect"
        />
      </QItemSection>
    </QItem>
  </div>
</template>
