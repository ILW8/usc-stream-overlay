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
