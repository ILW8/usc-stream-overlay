import { describe, expect, it } from 'vitest';
import type { MappoolData, PickBans } from '../types/schemas';
import { applyBan, applyPick, applyReset, opposite } from './pickban';

const mappool: MappoolData = {
  stage: 'test',
  beatmaps: [
    { beatmap_id: 1, identifier: 'NM1', mods: 'NM', title: 't', artist: 'a', mapper: 'm', difficulty: 'd', beatmapset_id: 10 },
    { beatmap_id: 2, identifier: 'TB', mods: 'TB', title: 't', artist: 'a', mapper: 'm', difficulty: 'd', beatmapset_id: 20 },
  ],
};
const empty: PickBans = { entries: {}, currentPicker: 'red' };

describe('opposite', () => {
  it('flips colors', () => {
    expect(opposite('red')).toBe('blue');
    expect(opposite('blue')).toBe('red');
  });
});

describe('applyPick', () => {
  it('records a pick and flips the current picker', () => {
    const next = applyPick(empty, mappool, 1, 'red');
    expect(next.entries['1']).toMatchObject({ type: 'pick', color: 'red' });
    expect(typeof next.entries['1'].time).toBe('number');
    expect(next.currentPicker).toBe('blue');
  });

  it('marks tiebreaker picks with color none but still flips the picker', () => {
    const next = applyPick(empty, mappool, 2, 'blue');
    expect(next.entries['2']).toMatchObject({ type: 'pick', color: 'none' });
    expect(next.currentPicker).toBe('red');
  });

  it('replaces an existing ban', () => {
    const banned = applyBan(empty, mappool, 1, 'blue');
    const next = applyPick(banned, mappool, 1, 'red');
    expect(next.entries['1'].type).toBe('pick');
  });

  it('is a no-op for maps not in the pool', () => {
    expect(applyPick(empty, mappool, 999, 'red')).toBe(empty);
  });
});

describe('applyBan', () => {
  it('records a ban without flipping the picker', () => {
    const next = applyBan(empty, mappool, 1, 'blue');
    expect(next.entries['1']).toMatchObject({ type: 'ban', color: 'blue' });
    expect(next.currentPicker).toBe('red');
  });

  it('is a no-op on the tiebreaker', () => {
    expect(applyBan(empty, mappool, 2, 'red')).toBe(empty);
  });
});

describe('applyReset', () => {
  it('removes an entry', () => {
    const picked = applyPick(empty, mappool, 1, 'red');
    expect(applyReset(picked, 1).entries['1']).toBeUndefined();
  });

  it('is a no-op for unknown ids', () => {
    expect(applyReset(empty, 1).entries).toEqual({});
  });
});
