import { namespace, replicantOptions, ReplicantTypes } from '@usc-stream-overlay/browser_shared/replicants';
import { get as nodecg } from './nodecg';

function getReplicant<N extends keyof ReplicantTypes, T extends ReplicantTypes[N]>(name: N) {
  return nodecg().Replicant<T>(
    name,
    namespace,
    { ...replicantOptions[name], defaultValue: undefined as unknown as T },
  );
}

export const tosuReplicant = getReplicant('tosu');
export const tosuStatusReplicant = getReplicant('tosuStatus');
export const mappoolReplicant = getReplicant('mappool');
export const teamsReplicant = getReplicant('teams');
export const regionsReplicant = getReplicant('regions');
export const pickBansReplicant = getReplicant('pickBans');
export const settingsReplicant = getReplicant('settings');
