import { WORLD, type Checkpoint, type GameStatus, type Level, type Player, type Rect, type RunResult, type SimulationEvent } from './types';

const FIXED_STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 8;
export const MAX_FRAME_TIME = 0.125;
const COYOTE_TIME = 0.09;
const JUMP_BUFFER_TIME = 0.13;

export const rectanglesOverlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

export const circleIntersectsRect = (x: number, y: number, radius: number, rect: Rect) => {
  const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.height));
  const dx = x - closestX;
  const dy = y - closestY;
  return dx * dx + dy * dy < radius * radius;
};

export class Simulation {
  readonly level: Level;
  readonly practice: boolean;
  player: Player;
  status: Extract<GameStatus, 'playing' | 'dead' | 'complete'> = 'playing';
  attempt = 1;
  elapsed = 0;
  checkpoint: Checkpoint | null = null;
  collected = new Set<string>();
  usedOrbs = new Set<string>();
  private events: SimulationEvent[] = [];
  private accumulator = 0;
  private nextCheckpointX = WORLD.startX + 560;

  constructor(level: Level, practice = false) {
    this.level = level;
    this.practice = practice;
    this.player = this.freshPlayer(WORLD.startX);
  }

  private freshPlayer(x: number, y = WORLD.floorY - WORLD.playerSize): Player {
    return {
      x,
      y,
      previousX: x,
      previousY: y,
      vy: 0,
      rotation: 0,
      grounded: true,
      coyote: COYOTE_TIME,
      jumpBuffer: 0,
      holding: false,
    };
  }

  get progress() {
    return Math.max(0, Math.min(1, (this.player.x - WORLD.startX) / (this.level.finishX - WORLD.startX)));
  }

  get interpolation() {
    return Math.max(0, Math.min(1, this.accumulator / FIXED_STEP));
  }

  press() {
    if (this.status !== 'playing') return;
    this.player.holding = true;

    if (!this.player.grounded && this.tryOrb()) {
      this.player.jumpBuffer = 0;
      return;
    }

    this.player.jumpBuffer = JUMP_BUFFER_TIME;
  }

  release() {
    this.player.holding = false;
    if (this.player.vy < -360) this.player.vy = -360;
  }

  cancelInput() {
    this.player.holding = false;
    this.player.jumpBuffer = 0;
  }

  private tryOrb() {
    const centerX = this.player.x + WORLD.playerSize / 2;
    const centerY = this.player.y + WORLD.playerSize / 2;
    let activated = false;

    for (const ring of this.level.orbs) {
      if (this.usedOrbs.has(ring.id)) continue;
      const distance = Math.hypot(centerX - ring.x, centerY - ring.y);
      if (distance > 84) continue;
      this.usedOrbs.add(ring.id);
      this.player.vy = WORLD.orbVelocity;
      this.player.grounded = false;
      this.player.coyote = 0;
      this.events.push({ type: 'orb' });
      activated = true;
      break;
    }

    return activated;
  }

  private jump() {
    this.player.vy = WORLD.jumpVelocity;
    this.player.grounded = false;
    this.player.coyote = 0;
    this.player.jumpBuffer = 0;
    this.events.push({ type: 'jump' });
  }

  advance(frameTime: number) {
    if (this.status !== 'playing') return;
    this.accumulator += Math.max(0, Math.min(frameTime, MAX_FRAME_TIME));
    let steps = 0;

    while (this.accumulator >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME && this.status === 'playing') {
      this.step(FIXED_STEP);
      this.accumulator -= FIXED_STEP;
      steps += 1;
    }
  }

  private step(dt: number) {
    const player = this.player;
    const size = WORLD.playerSize;
    this.elapsed += dt;
    player.previousX = player.x;
    player.previousY = player.y;
    player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
    player.coyote = player.grounded ? COYOTE_TIME : Math.max(0, player.coyote - dt);

    if (player.jumpBuffer > 0 && (player.grounded || player.coyote > 0)) this.jump();

    const gravity = player.holding && player.vy < 0 ? WORLD.gravity * 0.72 : WORLD.gravity;
    player.vy = Math.min(WORLD.maxFallSpeed, player.vy + gravity * dt);
    player.x += this.level.speed * dt;
    player.y += player.vy * dt;
    player.grounded = false;

    const previousBottom = player.previousY + size;
    const playerRect = (): Rect => ({ x: player.x + 3, y: player.y + 3, width: size - 6, height: size - 6 });

    if (player.y + size >= WORLD.floorY) {
      player.y = WORLD.floorY - size;
      player.vy = 0;
      player.grounded = true;
    }

    for (const solid of this.level.solids) {
      if (player.x + size < solid.x || player.x > solid.x + solid.width) continue;
      const overlapsHorizontally = player.x + size > solid.x + 3 && player.x < solid.x + solid.width - 3;
      const crossedTop = previousBottom <= solid.y + 5 && player.y + size >= solid.y && player.vy >= 0;

      if (overlapsHorizontally && crossedTop) {
        player.y = solid.y - size;
        player.vy = 0;
        player.grounded = true;
      } else if (rectanglesOverlap(playerRect(), solid)) {
        this.die();
        return;
      }
    }

    if (player.grounded) {
      player.rotation = Math.round(player.rotation / (Math.PI / 2)) * (Math.PI / 2);
      player.coyote = COYOTE_TIME;
      if (player.jumpBuffer > 0) this.jump();
    } else {
      player.rotation += dt * 6.4;
    }

    for (const launchPad of this.level.pads) {
      if (!rectanglesOverlap(playerRect(), launchPad)) continue;
      player.vy = WORLD.padVelocity;
      player.grounded = false;
      player.coyote = 0;
      this.events.push({ type: 'pad' });
      break;
    }

    const hurtbox = playerRect();
    for (const hazard of this.level.spikes) {
      const fairHitbox = {
        x: hazard.x + 9,
        y: hazard.y + 11,
        width: hazard.width - 18,
        height: hazard.height - 11,
      };
      if (rectanglesOverlap(hurtbox, fairHitbox)) {
        this.die();
        return;
      }
    }

    for (const hazard of this.level.saws) {
      if (circleIntersectsRect(hazard.x, hazard.y, hazard.radius * 0.74, hurtbox)) {
        this.die();
        return;
      }
    }

    const centerX = player.x + size / 2;
    const centerY = player.y + size / 2;
    for (const collectible of this.level.shards) {
      if (this.collected.has(collectible.id)) continue;
      if (Math.hypot(centerX - collectible.x, centerY - collectible.y) > 38) continue;
      this.collected.add(collectible.id);
      this.events.push({ type: 'shard', id: collectible.id });
    }

    if (this.practice && player.grounded && player.x >= this.nextCheckpointX) {
      if (this.isSafeCheckpoint()) this.saveCheckpoint();
    }

    if (player.y > WORLD.floorY + 240) {
      this.die();
      return;
    }

    if (player.x >= this.level.finishX) {
      player.x = this.level.finishX;
      this.status = 'complete';
      this.events.push({ type: 'complete' });
    }
  }

  private isSafeCheckpoint() {
    const left = this.player.x + WORLD.playerSize + 24;
    const right = this.player.x + 250;
    const spikeAhead = this.level.spikes.some((hazard) => hazard.x + hazard.width > left && hazard.x < right);
    const sawAhead = this.level.saws.some((hazard) => hazard.x + hazard.radius > left && hazard.x - hazard.radius < right);
    const blockAhead = this.level.solids.some((solid) => solid.x + solid.width > left && solid.x < right);
    const padAhead = this.level.pads.some((launchPad) => launchPad.x + launchPad.width > left && launchPad.x < right);
    return !spikeAhead && !sawAhead && !blockAhead && !padAhead;
  }

  saveCheckpoint() {
    if (!this.practice || this.status !== 'playing' || !this.player.grounded) return false;
    this.checkpoint = {
      x: this.player.x,
      y: this.player.y,
      shards: [...this.collected],
    };
    this.nextCheckpointX = this.player.x + 560;
    this.events.push({ type: 'checkpoint' });
    return true;
  }

  private die() {
    if (this.status !== 'playing') return;
    this.status = 'dead';
    this.player.holding = false;
    this.events.push({ type: 'die', progress: this.progress });
  }

  restart() {
    const restore = this.practice ? this.checkpoint : null;
    this.player = this.freshPlayer(restore?.x ?? WORLD.startX, restore?.y);
    this.collected = new Set(restore?.shards ?? []);
    this.usedOrbs = new Set();
    this.status = 'playing';
    this.accumulator = 0;
    this.attempt += 1;
    if (!restore) {
      this.elapsed = 0;
      this.nextCheckpointX = WORLD.startX + 560;
    } else {
      this.nextCheckpointX = restore.x + 560;
    }
  }

  drainEvents() {
    const pending = this.events;
    this.events = [];
    return pending;
  }

  getResult(): RunResult {
    return {
      levelId: this.level.id,
      time: this.elapsed,
      shards: [...this.collected],
      attempts: this.attempt,
      practice: this.practice,
    };
  }
}
