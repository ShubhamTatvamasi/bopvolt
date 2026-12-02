import { describe, expect, it } from 'vitest';
import { getMusicStartTiming, skipMissedMusicSteps } from '../../src/game/audio';

describe('music timing helpers', () => {
  it('resumes on the next half beat with its fractional delay', () => {
    expect(getMusicStartTiming(2.25, 120)).toEqual({ step: 5, delay: 0.125 });
    const fractional = getMusicStartTiming(1.1, 150);
    expect(fractional.step).toBe(3);
    expect(fractional.delay).toBeCloseTo(0.16, 10);
  });

  it('does not add a delay at an exact half-beat boundary', () => {
    expect(getMusicStartTiming(3, 120)).toEqual({ step: 6, delay: 0 });
    expect(getMusicStartTiming(-1, 120)).toEqual({ step: 0, delay: 0 });
  });

  it('skips missed steps after a scheduler stall instead of returning past notes', () => {
    const cursor = skipMissedMusicSteps({ step: 8, nextStepTime: 10 }, 11.1, 120);
    expect(cursor.step).toBe(13);
    expect(cursor.nextStepTime).toBeCloseTo(11.25, 10);
    expect(cursor.nextStepTime).toBeGreaterThanOrEqual(11.1);
  });

  it('leaves a future schedule cursor unchanged', () => {
    const cursor = { step: 4, nextStepTime: 12.25 };
    expect(skipMissedMusicSteps(cursor, 12, 120)).toEqual(cursor);
  });
});
