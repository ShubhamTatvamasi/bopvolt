import { WORLD, type Level, type Orb, type Pad, type Palette, type Saw, type Shard, type Solid, type Spike } from './types';

const xAt = (beat: number) => WORLD.startX + (WORLD.introBeats + beat) * WORLD.beatWidth;

const spike = (id: string, beat: number, offset = 0): Spike => ({
  id: `${id}-spike-${beat}-${offset}`,
  x: xAt(beat) + offset * 42,
  y: WORLD.floorY - 42,
  width: 42,
  height: 42,
});

const spikes = (id: string, beat: number, count = 1) =>
  Array.from({ length: count }, (_, index) => spike(id, beat, index));

const block = (id: string, beat: number, widthInBeats: number, height: number): Solid => ({
  id: `${id}-block-${beat}`,
  x: xAt(beat),
  y: WORLD.floorY - height,
  width: widthInBeats * WORLD.beatWidth,
  height,
});

const saw = (id: string, beat: number, clearance = 32): Saw => ({
  id: `${id}-saw-${beat}`,
  x: xAt(beat) + 20,
  y: WORLD.floorY - clearance,
  radius: 29,
});

const pad = (id: string, beat: number): Pad => ({
  id: `${id}-pad-${beat}`,
  x: xAt(beat),
  y: WORLD.floorY - 10,
  width: 58,
  height: 10,
});

const orb = (id: string, beat: number, y = 310): Orb => ({
  id: `${id}-orb-${beat}`,
  x: xAt(beat),
  y,
  radius: 24,
});

const shard = (id: string, beat: number, y: number, index: number): Shard => ({
  id: `${id}-shard-${index}`,
  x: xAt(beat),
  y,
});

interface TrackSpec {
  id: string;
  name: string;
  subtitle: string;
  difficulty: string;
  difficultyRank: number;
  bpm: number;
  beats: number;
  palette: Palette;
  solids?: Solid[];
  spikes?: Spike[];
  saws?: Saw[];
  pads?: Pad[];
  orbs?: Orb[];
  shards?: Shard[];
}

const makeLevel = (spec: TrackSpec, number: number): Level => {
  const speed = (WORLD.beatWidth * spec.bpm) / 60;
  const finishX = xAt(spec.beats);

  return {
    ...spec,
    number,
    speed,
    finishX,
    duration: (finishX - WORLD.startX) / speed,
    solids: spec.solids ?? [],
    spikes: spec.spikes ?? [],
    saws: spec.saws ?? [],
    pads: spec.pads ?? [],
    orbs: spec.orbs ?? [],
    shards: spec.shards ?? [],
  };
};

const firstLight = 'first-light';
const nightCurrent = 'night-current';
const solarStatic = 'solar-static';

export const LEVELS: Level[] = [
  makeLevel({
    id: firstLight,
    name: 'First Light',
    subtitle: 'Find your feet in the static.',
    difficulty: 'Easy',
    difficultyRank: 1,
    bpm: 120,
    beats: 62,
    palette: {
      background: '#080b1c',
      backgroundEnd: '#171038',
      primary: '#66f7d4',
      secondary: '#8b72ff',
      danger: '#ff5c93',
      grid: '#443b78',
    },
    spikes: [
      ...spikes(firstLight, 0),
      ...spikes(firstLight, 4),
      ...spikes(firstLight, 8),
      ...spikes(firstLight, 11, 2),
      ...spikes(firstLight, 17),
      ...spikes(firstLight, 21, 2),
      ...spikes(firstLight, 28),
      ...spikes(firstLight, 32, 2),
      ...spikes(firstLight, 36),
      ...spikes(firstLight, 41, 3),
      ...spikes(firstLight, 46),
      ...spikes(firstLight, 49, 2),
      ...spikes(firstLight, 54),
      ...spikes(firstLight, 57, 2),
    ],
    solids: [block(firstLight, 14, 0.8, 58), block(firstLight, 38, 0.9, 46)],
    pads: [pad(firstLight, 24)],
    shards: [
      shard(firstLight, 10.6, 302, 0),
      shard(firstLight, 25.2, 224, 1),
      shard(firstLight, 48.6, 290, 2),
    ],
  }, 1),
  makeLevel({
    id: nightCurrent,
    name: 'Night Current',
    subtitle: 'Ride the signal after dark.',
    difficulty: 'Normal',
    difficultyRank: 2,
    bpm: 128,
    beats: 72,
    palette: {
      background: '#070b18',
      backgroundEnd: '#092d3b',
      primary: '#66d9ff',
      secondary: '#b478ff',
      danger: '#ff6685',
      grid: '#245568',
    },
    spikes: [
      ...spikes(nightCurrent, 0),
      ...spikes(nightCurrent, 3, 2),
      ...spikes(nightCurrent, 8),
      ...spikes(nightCurrent, 11),
      ...spikes(nightCurrent, 14, 2),
      ...spikes(nightCurrent, 19),
      ...spikes(nightCurrent, 22, 3),
      ...spikes(nightCurrent, 28),
      ...spikes(nightCurrent, 31, 2),
      ...spikes(nightCurrent, 37),
      ...spikes(nightCurrent, 40, 2),
      ...spikes(nightCurrent, 46, 3),
      ...spikes(nightCurrent, 52),
      ...spikes(nightCurrent, 56, 2),
      ...spikes(nightCurrent, 62),
      ...spikes(nightCurrent, 65, 3),
      ...spikes(nightCurrent, 70),
    ],
    solids: [
      block(nightCurrent, 16, 0.8, 62),
      block(nightCurrent, 33, 1.1, 58),
      block(nightCurrent, 49, 1.2, 70),
      block(nightCurrent, 59, 0.9, 52),
    ],
    saws: [saw(nightCurrent, 6), saw(nightCurrent, 25.5), saw(nightCurrent, 44), saw(nightCurrent, 68)],
    pads: [pad(nightCurrent, 24), pad(nightCurrent, 51)],
    orbs: [orb(nightCurrent, 42, 304)],
    shards: [
      shard(nightCurrent, 9, 292, 0),
      shard(nightCurrent, 25, 214, 1),
      shard(nightCurrent, 54, 284, 2),
    ],
  }, 2),
  makeLevel({
    id: solarStatic,
    name: 'Solar Static',
    subtitle: 'Hold your nerve at full voltage.',
    difficulty: 'Hard',
    difficultyRank: 3,
    bpm: 136,
    beats: 80,
    palette: {
      background: '#100816',
      backgroundEnd: '#381127',
      primary: '#ffe66d',
      secondary: '#ff7a66',
      danger: '#ff4f81',
      grid: '#713147',
    },
    spikes: [
      ...spikes(solarStatic, 0, 2),
      ...spikes(solarStatic, 4),
      ...spikes(solarStatic, 7, 2),
      ...spikes(solarStatic, 12),
      ...spikes(solarStatic, 15, 3),
      ...spikes(solarStatic, 20),
      ...spikes(solarStatic, 23, 2),
      ...spikes(solarStatic, 29, 3),
      ...spikes(solarStatic, 34),
      ...spikes(solarStatic, 37, 2),
      ...spikes(solarStatic, 43),
      ...spikes(solarStatic, 46, 3),
      ...spikes(solarStatic, 52, 2),
      ...spikes(solarStatic, 57),
      ...spikes(solarStatic, 60, 2),
      ...spikes(solarStatic, 66, 3),
      ...spikes(solarStatic, 71),
      ...spikes(solarStatic, 74, 2),
      ...spikes(solarStatic, 78),
    ],
    solids: [
      block(solarStatic, 9, 0.9, 62),
      block(solarStatic, 25, 1.1, 68),
      block(solarStatic, 39, 0.9, 54),
      block(solarStatic, 54, 1.2, 72),
      block(solarStatic, 68, 0.9, 56),
    ],
    saws: [
      saw(solarStatic, 18),
      saw(solarStatic, 32),
      saw(solarStatic, 50),
      saw(solarStatic, 64),
      saw(solarStatic, 76),
    ],
    pads: [pad(solarStatic, 21), pad(solarStatic, 48)],
    orbs: [orb(solarStatic, 41, 296), orb(solarStatic, 62, 300)],
    shards: [
      shard(solarStatic, 13, 278, 0),
      shard(solarStatic, 49, 204, 1),
      shard(solarStatic, 72, 274, 2),
    ],
  }, 3),
];

export const getLevel = (id: string) => LEVELS.find((level) => level.id === id) ?? LEVELS[0];
