import type { Simulation } from './simulation';
import { WORLD, type GameSettings, type GameStatus, type Level, type SimulationEvent } from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const positiveModulo = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;

export class Renderer {
  private canvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private scale = 1;
  private worldWidth = 960;
  private worldHeight = 540;
  private offsetY = 0;
  private lastTime = 0;
  private shake = 0;
  private deathShade = 0;
  private particles: Particle[] = Array.from({ length: 96 }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 4,
    color: '#ffffff',
  }));

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D is not available in this browser.');
    this.canvas = canvas;
    this.context = context;
    this.resize();
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, bounds.width);
    this.height = Math.max(1, bounds.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(this.width * this.dpr);
    const pixelHeight = Math.round(this.height * this.dpr);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }

    const aspect = this.width / this.height;
    this.worldWidth = aspect < 0.85 ? 610 : aspect < 1.35 ? 780 : aspect < 1.9 ? 960 : 1_100;
    this.scale = this.width / this.worldWidth;
    this.worldHeight = this.height / this.scale;
    this.offsetY = this.worldHeight * (aspect < 0.85 ? 0.7 : 0.76) - WORLD.floorY;
  }

  handleEvent(event: SimulationEvent, simulation: Simulation, settings: GameSettings) {
    if (event.type === 'die') {
      this.shake = settings.screenShake && !settings.reducedMotion ? 0.32 : 0;
      this.deathShade = settings.reducedMotion ? 0.08 : 0.2;
      this.burst(simulation.player.x + 19, simulation.player.y + 19, simulation.level.palette.danger, 26, 260, settings);
    } else if (event.type === 'jump') {
      this.burst(simulation.player.x + 10, simulation.player.y + 38, simulation.level.palette.primary, 4, 70, settings);
    } else if (event.type === 'pad' || event.type === 'orb') {
      this.burst(simulation.player.x + 19, simulation.player.y + 28, simulation.level.palette.primary, 12, 150, settings);
    } else if (event.type === 'shard') {
      const shard = simulation.level.shards.find((item) => item.id === event.id);
      if (shard) this.burst(shard.x, shard.y, '#ffffff', 12, 120, settings);
    } else if (event.type === 'complete') {
      this.burst(simulation.player.x, simulation.player.y, simulation.level.palette.primary, 36, 290, settings);
    }
  }

  private burst(x: number, y: number, color: string, count: number, speed: number, settings: GameSettings) {
    if (settings.reducedMotion) return;
    let remaining = count;
    for (const particle of this.particles) {
      if (remaining <= 0) break;
      if (particle.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.35 + Math.random() * 0.65);
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(angle) * velocity;
      particle.vy = Math.sin(angle) * velocity;
      particle.maxLife = particle.life = 0.35 + Math.random() * 0.45;
      particle.size = 3 + Math.random() * 6;
      particle.color = color;
      remaining -= 1;
    }
  }

  private updateEffects(time: number, settings: GameSettings) {
    const dt = this.lastTime ? Math.min(0.05, (time - this.lastTime) / 1_000) : 0;
    this.lastTime = time;
    this.shake = Math.max(0, this.shake - dt);
    this.deathShade = Math.max(0, this.deathShade - dt * 0.45);
    if (settings.reducedMotion) return;

    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.vy += 520 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
  }

  private cameraFor(simulation: Simulation, settings: GameSettings) {
    const player = simulation.player;
    const interpolation = simulation.interpolation;
    const playerX = player.previousX + (player.x - player.previousX) * interpolation;
    const anchor = this.width / this.height < 0.85 ? 0.24 : 0.29;
    const shakeX = this.shake > 0 && !settings.reducedMotion ? (Math.random() - 0.5) * 12 * (this.shake / 0.32) : 0;
    const shakeY = this.shake > 0 && !settings.reducedMotion ? (Math.random() - 0.5) * 10 * (this.shake / 0.32) : 0;
    return { x: playerX - this.worldWidth * anchor, playerX, shakeX, shakeY };
  }

  private drawBackground(level: Level, cameraX: number, time: number, simulation: Simulation, settings: GameSettings) {
    const ctx = this.context;
    const palette = level.palette;
    const gradient = ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, palette.background);
    gradient.addColorStop(1, palette.backgroundEnd);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);

    const horizon = (WORLD.floorY + this.offsetY) * this.scale;
    const parallax = settings.reducedMotion ? 0 : cameraX;
    const starTime = settings.reducedMotion ? 0 : time * 0.004;
    ctx.fillStyle = palette.primary;
    for (let index = 0; index < 32; index += 1) {
      const x = positiveModulo(index * 197 - parallax * 0.035 + starTime, this.width + 80) - 40;
      const y = 28 + positiveModulo(index * 83, Math.max(90, horizon - 100));
      const radius = index % 5 === 0 ? 1.7 : 0.8;
      ctx.globalAlpha = 0.16 + (index % 4) * 0.06;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const gridSize = Math.max(44, 88 * this.scale);
    const gridOffset = -positiveModulo(parallax * 0.14 * this.scale, gridSize);
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    for (let x = gridOffset; x < this.width + gridSize; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, horizon);
    }
    for (let y = positiveModulo(this.offsetY * this.scale, gridSize); y < horizon; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();

    const beat = (simulation.player.x - WORLD.startX) / WORLD.beatWidth;
    const pulse = settings.reducedMotion ? 0.08 : (1 - positiveModulo(beat, 1)) ** 4 * 0.2 + 0.05;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = palette.secondary;
    ctx.fillRect(0, Math.max(0, horizon - 3), this.width, 3);
    ctx.globalAlpha = 1;

    const glow = ctx.createRadialGradient(this.width * 0.75, horizon * 0.35, 0, this.width * 0.75, horizon * 0.35, this.width * 0.5);
    glow.addColorStop(0, `${palette.secondary}24`);
    glow.addColorStop(1, `${palette.secondary}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.width, horizon);
  }

  private drawFloor(level: Level, cameraX: number) {
    const ctx = this.context;
    const bottom = this.worldHeight - this.offsetY + 100;
    ctx.fillStyle = '#070912';
    ctx.fillRect(cameraX - 100, WORLD.floorY, this.worldWidth + 200, bottom - WORLD.floorY);
    ctx.strokeStyle = level.palette.primary;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(cameraX - 100, WORLD.floorY);
    ctx.lineTo(cameraX + this.worldWidth + 100, WORLD.floorY);
    ctx.stroke();

    ctx.strokeStyle = level.palette.grid;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    const start = Math.floor((cameraX - 100) / 96) * 96;
    for (let x = start; x < cameraX + this.worldWidth + 100; x += 96) {
      ctx.moveTo(x, WORLD.floorY);
      ctx.lineTo(x - 48, bottom);
    }
    for (let y = WORLD.floorY + 46; y < bottom; y += 46) {
      ctx.moveTo(cameraX - 100, y);
      ctx.lineTo(cameraX + this.worldWidth + 100, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private visible(x: number, width: number, cameraX: number) {
    return x + width > cameraX - 100 && x - width < cameraX + this.worldWidth + 100;
  }

  private drawWorld(level: Level, simulation: Simulation, cameraX: number, time: number, settings: GameSettings) {
    const ctx = this.context;

    if (level.number === 1) {
      const compact = this.width / this.height < 0.85;
      const hintX = WORLD.startX + (compact ? 430 : 250);
      const hintY = WORLD.floorY - (compact ? 150 : 112);
      if (this.visible(hintX, 200, cameraX)) {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.58;
        ctx.font = '600 14px "Space Grotesk Variable", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TAP OR PRESS SPACE TO JUMP', hintX, hintY);
        ctx.font = '500 11px "Space Grotesk Variable", sans-serif';
        ctx.fillText('HOLD FOR A HIGHER ARC', hintX, hintY + 24);
        ctx.globalAlpha = 1;
      }
    }

    for (const solid of level.solids) {
      if (!this.visible(solid.x, solid.width, cameraX)) continue;
      ctx.fillStyle = `${level.palette.secondary}30`;
      ctx.strokeStyle = level.palette.secondary;
      ctx.lineWidth = 2;
      ctx.fillRect(solid.x, solid.y, solid.width, solid.height);
      ctx.strokeRect(solid.x + 1, solid.y + 1, solid.width - 2, solid.height - 2);
      ctx.globalAlpha = 0.34;
      ctx.beginPath();
      for (let x = solid.x + 16; x < solid.x + solid.width; x += 24) {
        ctx.moveTo(x, solid.y + 8);
        ctx.lineTo(x - 12, solid.y + solid.height - 8);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (const launchPad of level.pads) {
      if (!this.visible(launchPad.x, launchPad.width, cameraX)) continue;
      ctx.fillStyle = level.palette.primary;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(launchPad.x - 5, launchPad.y - 5, launchPad.width + 10, 15);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = level.palette.primary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let index = 0; index < 3; index += 1) {
        const x = launchPad.x + 8 + index * 17;
        ctx.moveTo(x, launchPad.y + 5);
        ctx.lineTo(x + 7, launchPad.y - 3);
        ctx.lineTo(x + 14, launchPad.y + 5);
      }
      ctx.stroke();
    }

    for (const hazard of level.spikes) {
      if (!this.visible(hazard.x, hazard.width, cameraX)) continue;
      ctx.fillStyle = `${level.palette.danger}42`;
      ctx.strokeStyle = level.palette.danger;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hazard.x, hazard.y + hazard.height);
      ctx.lineTo(hazard.x + hazard.width / 2, hazard.y);
      ctx.lineTo(hazard.x + hazard.width, hazard.y + hazard.height);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(hazard.x + hazard.width / 2, hazard.y + 5);
      ctx.lineTo(hazard.x + hazard.width - 6, hazard.y + hazard.height - 3);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (const hazard of level.saws) {
      if (!this.visible(hazard.x, hazard.radius, cameraX)) continue;
      ctx.save();
      ctx.translate(hazard.x, hazard.y);
      ctx.rotate(settings.reducedMotion ? 0 : time * 0.003);
      ctx.fillStyle = `${level.palette.danger}50`;
      ctx.strokeStyle = level.palette.danger;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const teeth = 20;
      for (let index = 0; index < teeth; index += 1) {
        const angle = (index / teeth) * Math.PI * 2;
        const radius = index % 2 === 0 ? hazard.radius : hazard.radius * 0.72;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const ring of level.orbs) {
      if (!this.visible(ring.x, 90, cameraX)) continue;
      const used = simulation.usedOrbs.has(ring.id);
      const pulse = settings.reducedMotion ? 0 : Math.sin(time * 0.006 + ring.x) * 3;
      ctx.strokeStyle = level.palette.primary;
      ctx.lineWidth = 3;
      ctx.globalAlpha = used ? 0.18 : 0.9;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = used ? 0.1 : 0.35;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius + 10 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = used ? 0.18 : 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (const collectible of level.shards) {
      if (simulation.collected.has(collectible.id) || !this.visible(collectible.x, 40, cameraX)) continue;
      const rotation = settings.reducedMotion ? Math.PI / 4 : time * 0.002 + collectible.x;
      ctx.save();
      ctx.translate(collectible.x, collectible.y);
      ctx.rotate(rotation);
      ctx.shadowColor = level.palette.primary;
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = level.palette.primary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(-8, -8, 16, 16);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (simulation.checkpoint) {
      const checkpoint = simulation.checkpoint;
      if (this.visible(checkpoint.x, 30, cameraX)) {
        ctx.strokeStyle = level.palette.primary;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(checkpoint.x, WORLD.floorY);
        ctx.lineTo(checkpoint.x, checkpoint.y - 42);
        ctx.lineTo(checkpoint.x + 27, checkpoint.y - 32);
        ctx.lineTo(checkpoint.x, checkpoint.y - 22);
        ctx.stroke();
      }
    }

    if (this.visible(level.finishX, 60, cameraX)) {
      ctx.fillStyle = `${level.palette.primary}22`;
      ctx.fillRect(level.finishX - 8, 80, 16, WORLD.floorY - 80);
      ctx.strokeStyle = level.palette.primary;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(level.finishX, 80);
      ctx.lineTo(level.finishX, WORLD.floorY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px "Space Grotesk Variable", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FINISH', level.finishX, 64);
    }
  }

  private drawPlayer(simulation: Simulation, camera: ReturnType<Renderer['cameraFor']>, status: GameStatus, settings: GameSettings) {
    if (status === 'dead') return;
    const ctx = this.context;
    const player = simulation.player;
    const size = WORLD.playerSize;
    const y = player.previousY + (player.y - player.previousY) * simulation.interpolation;
    const palette = simulation.level.palette;

    if (!settings.reducedMotion && status === 'playing') {
      for (let index = 4; index >= 1; index -= 1) {
        ctx.save();
        ctx.translate(camera.playerX - index * 12 + size / 2, y + size / 2);
        ctx.rotate(player.rotation - index * 0.07);
        ctx.globalAlpha = 0.035 + (4 - index) * 0.035;
        ctx.fillStyle = palette.primary;
        ctx.fillRect(-size / 2 + 3, -size / 2 + 3, size - 6, size - 6);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(camera.playerX + size / 2, y + size / 2);
    ctx.rotate(player.rotation);
    ctx.shadowColor = palette.primary;
    ctx.shadowBlur = 18;
    ctx.fillStyle = palette.primary;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size / 2, size, size, 6);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = palette.background;
    ctx.beginPath();
    ctx.moveTo(3, -13);
    ctx.lineTo(-9, 3);
    ctx.lineTo(-1, 3);
    ctx.lineTo(-4, 14);
    ctx.lineTo(10, -5);
    ctx.lineTo(2, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawParticles(cameraX: number) {
    const ctx = this.context;
    for (const particle of this.particles) {
      if (!particle.active || !this.visible(particle.x, 10, cameraX)) continue;
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
  }

  render(simulation: Simulation, status: GameStatus, time: number, settings: GameSettings) {
    this.updateEffects(time, settings);
    const camera = this.cameraFor(simulation, settings);
    const ctx = this.context;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawBackground(simulation.level, camera.x, time, simulation, settings);

    ctx.save();
    ctx.scale(this.scale, this.scale);
    ctx.translate(-camera.x + camera.shakeX, this.offsetY + camera.shakeY);
    this.drawFloor(simulation.level, camera.x);
    this.drawWorld(simulation.level, simulation, camera.x, time, settings);
    this.drawParticles(camera.x);
    this.drawPlayer(simulation, camera, status, settings);
    ctx.restore();

    if (this.deathShade > 0) {
      ctx.fillStyle = `rgba(255, 50, 100, ${this.deathShade})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }
}
