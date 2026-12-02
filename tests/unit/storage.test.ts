import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels';
import { defaultSave, isUnlocked, parseSave, recordBest, recordCompletion } from '../../src/game/storage';
import type { RunResult } from '../../src/game/types';

const result = (practice = false): RunResult => ({
  levelId: LEVELS[0].id,
  time: 31.25,
  shards: [LEVELS[0].shards[0].id],
  attempts: 4,
  practice,
});

describe('save data', () => {
  it('returns safe defaults for missing or malformed data', () => {
    expect(parseSave(null).version).toBe(1);
    expect(parseSave('{broken').levels[LEVELS[0].id].best).toBe(0);
    expect(parseSave('null').settings.music).toBe(true);
  });

  it('sanitizes untrusted progress and settings', () => {
    const save = parseSave(JSON.stringify({
      settings: { music: false, sound: 'yes', reducedMotion: true },
      levels: {
        [LEVELS[0].id]: { best: 800, attempts: -3, shards: ['not-a-shard'], completed: true },
      },
    }));
    expect(save.settings.music).toBe(false);
    expect(save.settings.sound).toBe(true);
    expect(save.settings.reducedMotion).toBe(true);
    expect(save.levels[LEVELS[0].id].best).toBe(100);
    expect(save.levels[LEVELS[0].id].attempts).toBe(0);
    expect(save.levels[LEVELS[0].id].shards).toEqual([]);
  });

  it('unlocks the next track only after a normal completion', () => {
    let save = defaultSave();
    expect(isUnlocked(save, LEVELS[0].id)).toBe(true);
    expect(isUnlocked(save, LEVELS[1].id)).toBe(false);
    save = recordCompletion(save, result(true));
    expect(isUnlocked(save, LEVELS[1].id)).toBe(false);
    save = recordCompletion(save, result());
    expect(isUnlocked(save, LEVELS[1].id)).toBe(true);
    expect(save.levels[LEVELS[0].id].best).toBe(100);
    expect(save.levels[LEVELS[0].id].bestTime).toBe(31.25);
  });

  it('keeps the highest normal-run progress', () => {
    let save = defaultSave();
    save = recordBest(save, LEVELS[0].id, 0.425);
    save = recordBest(save, LEVELS[0].id, 0.2);
    expect(save.levels[LEVELS[0].id].best).toBe(42.5);
  });
});
