import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels';
import { Simulation } from '../../src/game/simulation';
import { WORLD } from '../../src/game/types';

const playTrack = (simulation: Simulation) => {
  const level = simulation.level;
  for (let tick = 0; tick < 8_000 && simulation.status === 'playing'; tick += 1) {
    const player = simulation.player;
    const centerX = player.x + WORLD.playerSize / 2;
    const centerY = player.y + WORLD.playerSize / 2;

    if (!player.grounded && player.vy >= 0) simulation.release();

    if (!player.grounded) {
      const ring = level.orbs.find((item) => !simulation.usedOrbs.has(item.id) && Math.hypot(centerX - item.x, centerY - item.y) < 78);
      if (ring) simulation.press();
    }

    if (player.grounded) {
      const upcoming = [
        ...level.spikes.map((item) => ({ type: 'spike', x: item.x, end: item.x + item.width })),
        ...level.saws.map((item) => ({ type: 'saw', x: item.x - item.radius, end: item.x + item.radius })),
        ...level.solids.map((item) => ({ type: 'solid', x: item.x, end: item.x + item.width })),
        ...level.pads.map((item) => ({ type: 'pad', x: item.x, end: item.x + item.width })),
      ].filter((item) => item.end > player.x + 10).sort((a, b) => a.x - b.x)[0];

      if (upcoming) {
        const distance = upcoming.x - (player.x + WORLD.playerSize);
        const jumpDistance = upcoming.type === 'solid' ? 130 : upcoming.type === 'spike' ? 68 : 112;
        if (upcoming.type !== 'pad' && distance < jumpDistance && distance > -20) {
          simulation.press();
        }
      }
    }

    simulation.advance(1 / 60);
    const events = simulation.drainEvents();
    if (events.some((event) => event.type === 'pad')) simulation.press();
  }
  return simulation;
};

describe('track playthrough heuristic', () => {
  it.each(LEVELS)('$name has a survivable line', (level) => {
    const simulation = playTrack(new Simulation(level));
    expect(
      simulation.status,
      `stopped at ${(simulation.progress * 100).toFixed(1)}% (x=${simulation.player.x.toFixed(1)}, y=${simulation.player.y.toFixed(1)}, vy=${simulation.player.vy.toFixed(1)})`,
    ).toBe('complete');
  });
});
