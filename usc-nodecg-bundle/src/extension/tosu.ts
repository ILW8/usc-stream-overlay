import exitHook from 'exit-hook';
import WebSocket from 'ws';
import { applyPick } from '@usc-stream-overlay/browser_shared/pickban';
import { isValidWsUrl } from '@usc-stream-overlay/browser_shared/ws-url';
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
  const next = applyPick(
    pickBansReplicant.value,
    mappoolReplicant.value,
    beatmapId,
    pickBansReplicant.value.currentPicker,
  );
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
  tosuStatusReplicant.value.wsStatus = 'CONNECTING';

  let currentWs: WebSocket;
  try {
    currentWs = new WebSocket(tosuStatusReplicant.value.wsUrl);
  } catch (err) {
    // Constructor throws are synchronous and mean the URL is malformed (e.g. a bad
    // value persisted before URL validation existed). Retrying would just spam the
    // log with the same throw -- the operator has to set a new URL instead.
    logger.error(
      `failed to open websocket to ${tosuStatusReplicant.value.wsUrl}`,
      err instanceof Error ? err.stack : err,
    );
    ws = undefined;
    tosuStatusReplicant.value.wsStatus = 'CLOSED';
    return;
  }
  ws = currentWs;
  logger.info(`connecting to ${tosuStatusReplicant.value.wsUrl}`);

  const scheduleReconnect = () => {
    if (currentWs !== ws) return; // superseded by a newer socket
    tosuStatusReplicant.value.wsStatus = 'CLOSED';
    if (!tosuStatusReplicant.value.automaticReconnect) return;
    if (reconnectTimeout) clearTimeout(reconnectTimeout);
    reconnectTimeout = setTimeout(open, 5000);
  };

  currentWs.onopen = () => {
    tosuStatusReplicant.value.wsStatus = 'OPEN';
    logger.info('connected to tosu');
  };
  currentWs.onmessage = ({ data }) => handleMessage(data.toString());
  currentWs.onclose = () => {
    logger.warn('tosu connection closed');
    scheduleReconnect();
  };
  currentWs.onerror = scheduleReconnect;
}

nodecg().listenFor('tosu:open', (wsUrl: string) => {
  if (!isValidWsUrl(wsUrl)) {
    logger.warn(`ignoring invalid tosu ws url (must be ws:// or wss://): ${wsUrl}`);
    return;
  }
  logger.info(`ws url set to ${wsUrl}`);
  tosuStatusReplicant.value.wsUrl = wsUrl;
  open();
});

nodecg().listenFor('tosu:close', () => {
  // Match gosumemory: an explicit close also disarms auto-reconnect so the socket
  // stays down until the operator (RE)OPENs.
  tosuStatusReplicant.value.automaticReconnect = false;
  ws?.terminate();
});

// Cancel a pending reconnect the moment auto-reconnect is switched off from the dashboard.
tosuStatusReplicant.on('change', (newVal, oldVal) => {
  if (oldVal && oldVal.automaticReconnect && !newVal.automaticReconnect && reconnectTimeout) {
    clearTimeout(reconnectTimeout);
  }
});

tosuStatusReplicant.value.wsStatus = 'CLOSED';
if (tosuStatusReplicant.value.automaticReconnect) {
  open();
} else {
  logger.info('automatic reconnection is disabled');
}

exitHook(() => {
  if (reconnectTimeout) clearTimeout(reconnectTimeout);
  const current = ws;
  ws = undefined;
  current?.terminate();
});
