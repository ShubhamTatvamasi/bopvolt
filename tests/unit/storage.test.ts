import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../../src/game/levels';
import {
  defaultSave,
  isUnlocked,
  loadSave,
  parseSave,
  persistSave,
  recordBest,
  recordCompletion,
  resetProgress,
  storageStatus,
} from '../../src/game/storage';
import type { RunResult } from '../../src/game/types';

const result = (practice = false): RunResult => ({
  levelId: LEVELS[0].id,
  time: 31.25,
  shards: [LEVELS[0].shards[0].id],
  attempts: 4,
  practice,
});

describe('save data', () => {
  beforeEach(() => {
    localStorage.clear();
    storageStatus.available = true;
    vi.mocked(localStorage.getItem).mockClear();
    vi.mocked(localStorage.setItem).mockClear();
  });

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

  it('rejects non-finite numbers and duplicate shards', () => {
    const level = LEVELS[0];
    const shard = level.shards[0].id;
    const save = parseSave(`{"levels":{"${level.id}":{"bestTime":1e400,"attempts":1e400,"shards":["${shard}","${shard}"]}}}`);
    expect(save.levels[level.id].bestTime).toBeNull();
    expect(save.levels[level.id].attempts).toBe(0);
    expect(save.levels[level.id].shards).toEqual([shard]);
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

  it('merges stale-tab writes with the latest records', () => {
    recordCompletion(defaultSave(), result());
    const staleTab = defaultSave();
    staleTab.settings.music = false;
    const output = persistSave(staleTab);
    expect(output.settings.music).toBe(false);
    expect(output.levels[LEVELS[0].id].completed).toBe(true);
    expect(output.levels[LEVELS[0].id].shards).toEqual([LEVELS[0].shards[0].id]);
    expect(isUnlocked(output, LEVELS[1].id)).toBe(true);
  });

  it('uses monotonic records when merging progress', () => {
    const first = recordBest(defaultSave(), LEVELS[0].id, 0.3);
    first.levels[LEVELS[0].id].shards = [LEVELS[0].shards[0].id];
    persistSave(first);
    const second = recordBest(defaultSave(), LEVELS[0].id, 0.7);
    second.levels[LEVELS[0].id].shards = [LEVELS[0].shards[1].id];
    const output = persistSave(second);
    expect(output.levels[LEVELS[0].id].best).toBe(70);
    expect(output.levels[LEVELS[0].id].shards).toHaveLength(2);
  });

  it('allows reset to replace rather than merge old progress', () => {
    let save = recordCompletion(defaultSave(), result());
    save = resetProgress(save);
    expect(save.levels[LEVELS[0].id].completed).toBe(false);
    expect(loadSave().levels[LEVELS[0].id].completed).toBe(false);
  });

  it('reports storage write failures without discarding in-memory state', () => {
    vi.mocked(localStorage.setItem).mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const save = defaultSave();
    save.settings.music = false;
    const output = persistSave(save);
    expect(output.settings.music).toBe(false);
    expect(storageStatus.available).toBe(false);
    loadSave();
    expect(storageStatus.available).toBe(true);
  });
});
