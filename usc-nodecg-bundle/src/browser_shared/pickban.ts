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
