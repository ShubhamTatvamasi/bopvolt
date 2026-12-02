import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels';
import { Simulation, circleIntersectsRect, rectanglesOverlap } from '../../src/game/simulation';
import { WORLD } from '../../src/game/types';

const step = (simulation: Simulation, frames = 1) => {
  for (let index = 0; index < frames; index += 1) simulation.advance(1 / 60);
};

describe('collision helpers', () => {
  it('detects rectangle overlap without counting touching edges', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(rectanglesOverlap(a, { x: 9, y: 9, width: 4, height: 4 })).toBe(true);
    expect(rectanglesOverlap(a, { x: 10, y: 0, width: 4, height: 4 })).toBe(false);
  });

  it('handles circles near rectangle corners', () => {
    const rect = { x: 10, y: 10, width: 20, height: 20 };
    expect(circleIntersectsRect(5, 15, 6, rect)).toBe(true);
    expect(circleIntersectsRect(0, 0, 6, rect)).toBe(false);
  });
});

describe('simulation', () => {
  it('ends a run when the first hazard is not cleared', () => {
    const simulation = new Simulation(LEVELS[0]);
    for (let frame = 0; frame < 300 && simulation.status === 'playing'; frame += 1) step(simulation);
    expect(simulation.status).toBe('dead');
    expect(simulation.progress).toBeGreaterThan(0);
    expect(simulation.progress).toBeLessThan(0.2);
    expect(simulation.drainEvents().some((event) => event.type === 'die')).toBe(true);
  });

  it('can clear the opening hazard with a held jump', () => {
    const simulation = new Simulation(LEVELS[0]);
    while (simulation.player.x < 650 && simulation.status === 'playing') step(simulation);
    simulation.press();
    step(simulation, 55);
    simulation.release();
    expect(simulation.status).toBe('playing');
    expect(simulation.player.x).toBeGreaterThan(LEVELS[0].spikes[0].x + 42);
    expect(simulation.drainEvents().some((event) => event.type === 'jump')).toBe(true);
  });

  it('produces the same state across different render-frame sequences', () => {
    const steady = new Simulation(LEVELS[0]);
    const variable = new Simulation(LEVELS[0]);
    steady.press();
    variable.press();
    for (let frame = 0; frame < 30; frame += 1) steady.advance(1 / 60);
    for (let frame = 0; frame < 15; frame += 1) variable.advance(1 / 30);
    expect(variable.player.x).toBeCloseTo(steady.player.x, 8);
    expect(variable.player.y).toBeCloseTo(steady.player.y, 8);
    expect(variable.player.vy).toBeCloseTo(steady.player.vy, 8);
  });

  it('honors a jump pressed shortly before landing', () => {
    const simulation = new Simulation(LEVELS[0]);
    simulation.press();
    while (!(simulation.player.vy > 0 && simulation.player.y > 360) && simulation.status === 'playing') step(simulation);
    simulation.release();
    simulation.drainEvents();
    simulation.press();
    let bufferedJump = false;
    for (let frame = 0; frame < 20; frame += 1) {
      step(simulation);
      if (simulation.drainEvents().some((event) => event.type === 'jump')) bufferedJump = true;
    }
    expect(bufferedJump).toBe(true);
  });

  it('allows a coyote jump just after leaving a ledge', () => {
    const level = {
      ...LEVELS[0],
      spikes: [],
      saws: [],
      pads: [],
      orbs: [],
      solids: [{ id: 'ledge', x: WORLD.startX - 50, y: 300, width: 70, height: 140 }],
    };
    const simulation = new Simulation(level);
    simulation.player.y = 300 - WORLD.playerSize;
    while (simulation.player.grounded) step(simulation);
    simulation.press();
    step(simulation);
    expect(simulation.player.vy).toBeLessThan(0);
    expect(simulation.drainEvents().some((event) => event.type === 'jump')).toBe(true);
  });

  it('restarts from a practice checkpoint with its shard snapshot', () => {
    const simulation = new Simulation(LEVELS[0], true);
    while (simulation.player.x < 600) step(simulation);
    expect(simulation.saveCheckpoint()).toBe(true);
    simulation.drainEvents();
    for (let frame = 0; frame < 180 && simulation.status === 'playing'; frame += 1) step(simulation);
    expect(simulation.status).toBe('dead');
    simulation.restart();
    expect(simulation.status).toBe('playing');
    expect(simulation.player.x).toBeCloseTo(600, 0);
    expect(simulation.attempt).toBe(2);
  });

  it('activates a nearby ring once per attempt', () => {
    const level = {
      ...LEVELS[0],
      orbs: [{ id: 'test-ring', x: WORLD.startX + 19, y: 300, radius: 24 }],
    };
    const simulation = new Simulation(level);
    simulation.player.y = 281;
    simulation.player.grounded = false;
    simulation.press();
    expect(simulation.player.vy).toBe(WORLD.orbVelocity);
    expect(simulation.usedOrbs.has('test-ring')).toBe(true);
    const firstEvents = simulation.drainEvents();
    expect(firstEvents.some((event) => event.type === 'orb')).toBe(true);
    simulation.player.vy = 0;
    simulation.press();
    expect(simulation.player.vy).toBe(0);
  });

  it('launches from a pad on contact', () => {
    const level = {
      ...LEVELS[0],
      spikes: [],
      saws: [],
      pads: [{ id: 'test-pad', x: WORLD.startX + 5, y: WORLD.floorY - 10, width: 58, height: 10 }],
    };
    const simulation = new Simulation(level);
    step(simulation);
    expect(simulation.player.vy).toBe(WORLD.padVelocity);
    expect(simulation.drainEvents().some((event) => event.type === 'pad')).toBe(true);
  });
});
