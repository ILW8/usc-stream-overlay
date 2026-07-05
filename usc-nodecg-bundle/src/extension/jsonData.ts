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
  // Load + parse all three files into locals first. If any of them is malformed,
  // the Promise.all rejects before any replicant is touched, so a bad file never
  // leaves the replicants in a partially-updated (mixed old/new) state.
  const [beatmaps, teams, regions] = await Promise.all([
    loadJson('beatmaps.json'),
    loadJson('teams.json'),
    loadJson('regions.json'),
  ]);
  mappoolReplicant.value = beatmaps;
  teamsReplicant.value = teams;
  regionsReplicant.value = regions;
  logger.info('loaded beatmaps, teams and regions');
}

reloadData().catch((err) => {
  logger.error(
    'initial JSON load failed; keeping previous replicant values',
    err instanceof Error ? err.stack : err,
  );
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
