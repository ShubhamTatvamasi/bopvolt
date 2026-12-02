import { AudioEngine } from './audio';
import { Renderer } from './renderer';
import { MAX_FRAME_TIME, Simulation } from './simulation';
import { WORLD, type GameSettings, type GameStatus, type Level, type RunResult, type RuntimeSnapshot, type SimulationEvent } from './types';

interface RuntimeCallbacks {
  onSnapshot: (snapshot: RuntimeSnapshot) => void;
  onAttempt: (levelId: string) => void;
  onBest: (levelId: string, progress: number) => void;
  onComplete: (result: RunResult) => void;
  onAnnounce: (message: string) => void;
}

export class GameRuntime {
  readonly audio: AudioEngine;
  private renderer: Renderer;
  private simulation: Simulation;
  private callbacks: RuntimeCallbacks;
  private settings: GameSettings;
  private status: GameStatus = 'menu';
  private frame = 0;
  private lastTime = 0;
  private lastSnapshot = 0;
  private lastRender = Number.NEGATIVE_INFINITY;
  private renderedStatus: GameStatus | null = null;
  private deadTime = 0;
  private reportedBest = new Map<string, number>();
  private resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, level: Level, settings: GameSettings, callbacks: RuntimeCallbacks) {
    this.callbacks = callbacks;
    this.settings = { ...settings };
    this.simulation = new Simulation(level);
    this.renderer = new Renderer(canvas);
    this.audio = new AudioEngine(settings);
    this.resizeObserver = new ResizeObserver(() => this.renderer.resize());
    this.resizeObserver.observe(canvas);
    window.addEventListener('resize', this.resize);
    window.addEventListener('pagehide', this.pageHidden);
    window.addEventListener('pageshow', this.pageShown);
    document.addEventListener('visibilitychange', this.visibilityChanged);
    this.frame = requestAnimationFrame(this.loop);
    this.emitSnapshot();
  }

  private resize = () => this.renderer.resize();

  private isHidden() {
    return typeof document !== 'undefined' && document.hidden;
  }

  private visibilityChanged = () => {
    if (this.isHidden()) {
      if (this.status === 'playing') {
        this.pause();
        this.callbacks.onAnnounce('Run paused because the app was hidden.');
      }
    } else {
      // Do not include time spent hidden in either gameplay or the death countdown.
      this.lastTime = performance.now();
    }
  };

  private pageHidden = () => {
    if (this.status === 'playing') this.pause();
    else {
      this.recordBestProgress();
      this.audio.stopMusic();
    }
    this.lastTime = 0;
  };

  private pageShown = () => {
    if (!this.isHidden()) this.lastTime = performance.now();
  };

  private recordBestProgress(progress = this.simulation.progress) {
    if (this.simulation.practice || progress <= 0) return;
    const levelId = this.simulation.level.id;
    if (progress <= (this.reportedBest.get(levelId) ?? 0)) return;
    this.reportedBest.set(levelId, progress);
    this.callbacks.onBest(levelId, progress);
  }

  private loop = (time: number) => {
    const frameTime = this.lastTime ? Math.max(0, (time - this.lastTime) / 1_000) : 0;
    this.lastTime = time;
    const hidden = this.isHidden();

    if (hidden) {
      if (this.status === 'playing') {
        this.pause();
        this.callbacks.onAnnounce('Run paused because the app was hidden.');
      }
    } else if (this.status === 'playing') {
      if (frameTime > MAX_FRAME_TIME) {
        this.pause();
        this.callbacks.onAnnounce('Run paused after a performance interruption. Resume when ready.');
      } else {
        this.simulation.advance(frameTime);
        this.processEvents(this.simulation.drainEvents());
      }
    } else if (this.status === 'dead') {
      this.deadTime += Math.min(frameTime, 0.1);
      const retryDelay = this.simulation.practice ? 0.42 : 0.72;
      if (this.deadTime >= retryDelay) this.restart();
    }

    const renderInterval = this.status === 'menu' ? 1_000 / 30 : 1_000 / 20;
    const fullRate = this.status === 'playing' || this.status === 'dead';
    if (!hidden && (fullRate || this.renderedStatus !== this.status || time - this.lastRender >= renderInterval)) {
      this.renderer.render(this.simulation, this.status, time, this.settings);
      this.lastRender = time;
      this.renderedStatus = this.status;
    }
    if (time - this.lastSnapshot > 90) {
      this.emitSnapshot();
      this.lastSnapshot = time;
    }
    this.frame = requestAnimationFrame(this.loop);
  };

  private processEvents(events: SimulationEvent[]) {
    for (const event of events) {
      this.renderer.handleEvent(event, this.simulation, this.settings);
      this.audio.play(event.type);

      if (event.type === 'die') {
        this.status = 'dead';
        this.deadTime = 0;
        this.audio.stopMusic();
        this.recordBestProgress(event.progress);
        this.vibrate([35, 35, 55]);
        this.callbacks.onAnnounce(`Run ended at ${Math.floor(event.progress * 100)} percent.`);
        this.emitSnapshot();
      } else if (event.type === 'complete') {
        this.status = 'complete';
        this.audio.stopMusic();
        if (!this.simulation.practice) this.reportedBest.set(this.simulation.level.id, 1);
        this.vibrate([25, 45, 25]);
        this.callbacks.onComplete(this.simulation.getResult());
        this.callbacks.onAnnounce('Track complete.');
        this.emitSnapshot();
      } else if (event.type === 'shard') {
        this.callbacks.onAnnounce(`Energy shard ${this.simulation.collected.size} of ${this.simulation.level.shards.length}.`);
      } else if (event.type === 'checkpoint') {
        this.callbacks.onAnnounce('Practice checkpoint saved.');
      }
    }
  }

  private vibrate(pattern: number | number[]) {
    if (this.settings.haptics && 'vibrate' in navigator) navigator.vibrate(pattern);
  }

  private emitSnapshot() {
    this.callbacks.onSnapshot({
      status: this.status,
      levelId: this.simulation.level.id,
      progress: this.simulation.progress,
      attempt: this.simulation.attempt,
      shards: this.simulation.collected.size,
      practice: this.simulation.practice,
      hasCheckpoint: this.simulation.checkpoint !== null,
      elapsed: this.simulation.elapsed,
    });
  }

  private startAudio() {
    if (this.isHidden()) return;
    const beatOffset = (this.simulation.player.x - WORLD.startX) / WORLD.beatWidth;
    void this.audio.startMusic(this.simulation.level.bpm, beatOffset, this.simulation.level.number - 1).catch(() => {
      // Audio is optional. Gameplay continues if a browser denies playback.
    });
  }

  selectLevel(level: Level) {
    if (this.status !== 'menu') return;
    this.simulation = new Simulation(level);
    this.emitSnapshot();
  }

  start(level: Level, practice: boolean) {
    if (this.isHidden()) return;
    if (this.status !== 'menu') this.recordBestProgress();
    this.audio.stopMusic();
    this.simulation = new Simulation(level, practice);
    this.status = 'playing';
    this.deadTime = 0;
    this.lastTime = performance.now();
    this.callbacks.onAttempt(level.id);
    this.startAudio();
    this.emitSnapshot();
    this.callbacks.onAnnounce(`${level.name}, ${practice ? 'practice' : 'normal'} run started.`);
  }

  press() {
    if (this.status === 'dead') {
      this.restart();
      return;
    }
    if (this.status === 'playing') this.simulation.press();
  }

  release() {
    if (this.status === 'playing') this.simulation.release();
  }

  pause() {
    if (this.status !== 'playing') return;
    this.recordBestProgress();
    this.status = 'paused';
    this.simulation.cancelInput();
    this.audio.stopMusic();
    this.emitSnapshot();
  }

  resume() {
    if (this.status !== 'paused' || this.isHidden()) return;
    this.status = 'playing';
    this.lastTime = performance.now();
    this.startAudio();
    this.emitSnapshot();
  }

  restart() {
    if (this.status === 'menu' || this.isHidden()) return;
    if (this.status !== 'complete') this.recordBestProgress();
    this.audio.stopMusic();
    if (this.status === 'complete') this.simulation = new Simulation(this.simulation.level, this.simulation.practice);
    else this.simulation.restart();
    this.status = 'playing';
    this.deadTime = 0;
    this.lastTime = performance.now();
    this.callbacks.onAttempt(this.simulation.level.id);
    this.startAudio();
    this.emitSnapshot();
  }

  dropCheckpoint() {
    if (this.status === 'paused' || this.status === 'playing') {
      const saved = this.simulation.saveCheckpoint();
      if (!saved) this.callbacks.onAnnounce('A checkpoint needs solid ground.');
      this.processEvents(this.simulation.drainEvents());
      this.emitSnapshot();
    }
  }

  toMenu() {
    this.recordBestProgress();
    this.audio.stopMusic();
    const level = this.simulation.level;
    this.simulation = new Simulation(level);
    this.status = 'menu';
    this.deadTime = 0;
    this.emitSnapshot();
  }

  updateSettings(settings: GameSettings) {
    const musicChanged = settings.music !== this.settings.music;
    this.settings = { ...settings };
    this.audio.updateSettings(settings);
    if (musicChanged && this.status === 'playing') {
      if (settings.music) this.startAudio();
      else this.audio.stopMusic();
    }
  }

  playClick() {
    this.audio.play('click');
  }

  destroy() {
    this.recordBestProgress();
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pagehide', this.pageHidden);
    window.removeEventListener('pageshow', this.pageShown);
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.audio.destroy();
  }
}
