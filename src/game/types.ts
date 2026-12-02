export const WORLD = {
  floorY: 440,
  playerSize: 38,
  startX: 120,
  beatWidth: 144,
  introBeats: 5,
  gravity: 2_250,
  jumpVelocity: -790,
  padVelocity: -1_020,
  orbVelocity: -780,
  maxFallSpeed: 1_250,
} as const;

export type GameStatus = 'menu' | 'playing' | 'paused' | 'dead' | 'complete';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Solid extends Rect {
  id: string;
}

export interface Spike extends Rect {
  id: string;
}

export interface Saw {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface Pad extends Rect {
  id: string;
}

export interface Orb {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface Shard {
  id: string;
  x: number;
  y: number;
}

export interface Palette {
  background: string;
  backgroundEnd: string;
  primary: string;
  secondary: string;
  danger: string;
  grid: string;
}

export interface Level {
  id: string;
  number: number;
  name: string;
  subtitle: string;
  difficulty: string;
  difficultyRank: number;
  bpm: number;
  beats: number;
  speed: number;
  duration: number;
  finishX: number;
  palette: Palette;
  solids: Solid[];
  spikes: Spike[];
  saws: Saw[];
  pads: Pad[];
  orbs: Orb[];
  shards: Shard[];
}

export interface Player {
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  vy: number;
  rotation: number;
  grounded: boolean;
  coyote: number;
  jumpBuffer: number;
  holding: boolean;
}

export interface Checkpoint {
  x: number;
  y: number;
  shards: string[];
}

export type SimulationEvent =
  | { type: 'jump' }
  | { type: 'pad' }
  | { type: 'orb' }
  | { type: 'shard'; id: string }
  | { type: 'checkpoint' }
  | { type: 'die'; progress: number }
  | { type: 'complete' };

export interface RunResult {
  levelId: string;
  time: number;
  shards: string[];
  attempts: number;
  practice: boolean;
}

export interface RuntimeSnapshot {
  status: GameStatus;
  levelId: string;
  progress: number;
  attempt: number;
  shards: number;
  practice: boolean;
  hasCheckpoint: boolean;
  elapsed: number;
}

export interface GameSettings {
  music: boolean;
  sound: boolean;
  reducedMotion: boolean;
  screenShake: boolean;
  haptics: boolean;
}
