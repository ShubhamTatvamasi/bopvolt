import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels';
import { WORLD } from '../../src/game/types';

 describe('level data', () => {
  it('provides three complete, ordered tracks', () => {
    expect(LEVELS).toHaveLength(3);
    expect(LEVELS.map((level) => level.number)).toEqual([1, 2, 3]);
    expect(new Set(LEVELS.map((level) => level.id)).size).toBe(3);
  });

  it.each(LEVELS)('$name has a coherent beat grid and three shards', (level) => {
    expect(level.speed).toBeCloseTo((WORLD.beatWidth * level.bpm) / 60);
    expect(level.duration).toBeGreaterThan(25);
    expect(level.duration).toBeLessThan(50);
    expect(level.shards).toHaveLength(3);
    expect(level.finishX).toBeGreaterThan(WORLD.startX);

    const lastHazard = Math.max(
      ...level.spikes.map((item) => item.x + item.width),
      ...level.saws.map((item) => item.x + item.radius),
      WORLD.startX,
    );
    expect(lastHazard).toBeLessThan(level.finishX);
  });

  it.each(LEVELS)('$name uses unique object ids and valid coordinates', (level) => {
    const objects = [...level.solids, ...level.spikes, ...level.saws, ...level.pads, ...level.orbs, ...level.shards];
    const ids = objects.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of objects) {
      expect(Number.isFinite(item.x)).toBe(true);
      expect(Number.isFinite(item.y)).toBe(true);
      expect(item.x).toBeGreaterThan(WORLD.startX);
      expect(item.x).toBeLessThan(level.finishX);
    }
  });
});
