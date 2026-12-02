import { LEVELS } from './levels';
import type { GameSettings, RunResult } from './types';

const STORAGE_KEY = 'bopvolt:save:v1';

export interface LevelProgress {
  best: number;
  completed: boolean;
  bestTime: number | null;
  shards: string[];
  attempts: number;
}

export interface SaveData {
  version: 1;
  settings: GameSettings;
  levels: Record<string, LevelProgress>;
}

const blankProgress = (): LevelProgress => ({
  best: 0,
  completed: false,
  bestTime: null,
  shards: [],
  attempts: 0,
});

export const defaultSave = (reducedMotion = false): SaveData => ({
  version: 1,
  settings: {
    music: true,
    sound: true,
    reducedMotion,
    screenShake: true,
    haptics: true,
  },
  levels: Object.fromEntries(LEVELS.map((level) => [level.id, blankProgress()])),
});

export const parseSave = (raw: string | null, reducedMotion = false): SaveData => {
  const fallback = defaultSave(reducedMotion);
  if (!raw) return fallback;

  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const settings = parsed.settings ?? fallback.settings;
    fallback.settings = {
      music: typeof settings.music === 'boolean' ? settings.music : true,
      sound: typeof settings.sound === 'boolean' ? settings.sound : true,
      reducedMotion: typeof settings.reducedMotion === 'boolean' ? settings.reducedMotion : reducedMotion,
      screenShake: typeof settings.screenShake === 'boolean' ? settings.screenShake : true,
      haptics: typeof settings.haptics === 'boolean' ? settings.haptics : true,
    };

    for (const level of LEVELS) {
      const candidate = parsed.levels?.[level.id];
      if (!candidate) continue;
      const validShardIds = new Set(level.shards.map((shard) => shard.id));
      fallback.levels[level.id] = {
        best: Math.max(0, Math.min(100, Number(candidate.best) || 0)),
        completed: candidate.completed === true,
        bestTime: typeof candidate.bestTime === 'number' && candidate.bestTime > 0 ? candidate.bestTime : null,
        shards: Array.isArray(candidate.shards)
          ? candidate.shards.filter((id): id is string => typeof id === 'string' && validShardIds.has(id))
          : [],
        attempts: Math.max(0, Math.floor(Number(candidate.attempts) || 0)),
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
};

export const loadSave = (reducedMotion = false) => {
  try {
    return parseSave(localStorage.getItem(STORAGE_KEY), reducedMotion);
  } catch {
    return defaultSave(reducedMotion);
  }
};

export const persistSave = (save: SaveData) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // The game still works when storage is blocked or full.
  }
  return save;
};

export const recordAttempt = (save: SaveData, levelId: string) => {
  const progress = save.levels[levelId] ?? blankProgress();
  progress.attempts += 1;
  save.levels[levelId] = progress;
  return persistSave(save);
};

export const recordBest = (save: SaveData, levelId: string, progress: number) => {
  const current = save.levels[levelId] ?? blankProgress();
  current.best = Math.max(current.best, Math.round(progress * 1000) / 10);
  save.levels[levelId] = current;
  return persistSave(save);
};

export const recordCompletion = (save: SaveData, result: RunResult) => {
  if (result.practice) return save;
  const progress = save.levels[result.levelId] ?? blankProgress();
  progress.best = 100;
  progress.completed = true;
  progress.bestTime = progress.bestTime === null ? result.time : Math.min(progress.bestTime, result.time);
  progress.shards = [...new Set([...progress.shards, ...result.shards])];
  save.levels[result.levelId] = progress;
  return persistSave(save);
};

export const isUnlocked = (save: SaveData, levelId: string) => {
  const index = LEVELS.findIndex((level) => level.id === levelId);
  if (index <= 0) return index === 0;
  return save.levels[LEVELS[index - 1].id]?.completed === true;
};

export const resetProgress = (save: SaveData) => {
  save.levels = Object.fromEntries(LEVELS.map((level) => [level.id, blankProgress()]));
  return persistSave(save);
};
