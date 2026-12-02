import type { GameSettings, SimulationEvent } from './types';

type SoundEffect = SimulationEvent['type'] | 'click';

export interface MusicScheduleCursor {
  step: number;
  nextStepTime: number;
}

export const getMusicStartTiming = (beatOffset: number, bpm: number) => {
  const offset = Math.max(0, beatOffset);
  const step = Math.ceil(offset * 2);
  return { step, delay: Math.max(0, (step - offset * 2) * (30 / bpm)) };
};

export const skipMissedMusicSteps = (cursor: MusicScheduleCursor, currentTime: number, bpm: number): MusicScheduleCursor => {
  const stepDuration = 30 / bpm;
  const missed = Math.max(0, Math.ceil((currentTime - cursor.nextStepTime) / stepDuration));
  return {
    step: cursor.step + missed,
    nextStepTime: cursor.nextStepTime + missed * stepDuration,
  };
};

export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private soundBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private scheduler: ReturnType<typeof setInterval> | null = null;
  private musicSources = new Set<AudioScheduledSourceNode>();
  private musicGeneration = 0;
  private nextStepTime = 0;
  private step = 0;
  private bpm = 120;
  private track = 0;
  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  private ensure() {
    if (this.context) return this.context;
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    this.master = context.createGain();
    this.musicBus = context.createGain();
    this.soundBus = context.createGain();
    this.master.gain.value = 0.55;
    this.musicBus.gain.value = this.settings.music ? 0.3 : 0;
    this.soundBus.gain.value = this.settings.sound ? 0.55 : 0;
    this.musicBus.connect(this.master);
    this.soundBus.connect(this.master);
    this.master.connect(context.destination);

    this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.12), context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
    return context;
  }

  private tone(
    destination: AudioNode,
    frequency: number,
    start: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    endFrequency?: number,
  ) {
    const context = this.ensure();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(destination);
    if (destination === this.musicBus) this.musicSources.add(oscillator);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
    oscillator.onended = () => {
      this.musicSources.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
  }

  private noiseHit(start: number, volume: number, highpass: number, duration = 0.06) {
    if (!this.noise || !this.musicBus) return;
    const context = this.ensure();
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = this.noise;
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    this.musicSources.add(source);
    source.start(start);
    source.stop(start + duration);
    source.onended = () => {
      this.musicSources.delete(source);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  private scheduleMusicStep(step: number, time: number) {
    if (!this.musicBus) return;
    const inBar = step % 8;
    const transpose = [0, 3, 5][this.track] ?? 0;
    const root = 55 * 2 ** (transpose / 12);

    if (step % 2 === 0) {
      this.tone(this.musicBus, 132, time, 0.17, 0.52, 'sine', 43);
      const bassPattern = [0, 0, 3, 5];
      const note = bassPattern[Math.floor(inBar / 2)] ?? 0;
      this.tone(this.musicBus, root * 2 ** (note / 12), time, 0.21, 0.16, 'triangle');
    }

    if (step % 2 === 1) this.noiseHit(time, 0.07, 5_500, 0.045);
    if (inBar === 4) this.noiseHit(time, 0.12, 1_300, 0.1);

    const melody = [12, 19, 24, 19, 15, 22, 24, 27];
    const frequency = root * 2 ** ((melody[inBar] ?? 12) / 12);
    this.tone(this.musicBus, frequency * 2, time, 0.12, inBar % 2 === 0 ? 0.055 : 0.035, 'sine');
  }

  private schedule = () => {
    if (!this.context) return;
    const now = this.context.currentTime;
    const cursor = skipMissedMusicSteps({ step: this.step, nextStepTime: this.nextStepTime }, now, this.bpm);
    this.step = cursor.step;
    this.nextStepTime = cursor.nextStepTime;

    while (this.nextStepTime < now + 0.12) {
      this.scheduleMusicStep(this.step, this.nextStepTime);
      this.nextStepTime += 30 / this.bpm;
      this.step += 1;
    }
  };

  async startMusic(bpm: number, beatOffset = 0, track = 0) {
    this.stopMusic();
    if (!this.settings.music) return;
    const generation = this.musicGeneration;
    const context = this.ensure();
    await context.resume();
    if (generation !== this.musicGeneration || !this.settings.music) return;

    this.bpm = bpm;
    this.track = track;
    const timing = getMusicStartTiming(beatOffset, bpm);
    this.step = timing.step;
    this.nextStepTime = context.currentTime + 0.06 + timing.delay;
    this.schedule();
    this.scheduler = setInterval(() => {
      if (generation === this.musicGeneration) this.schedule();
    }, 25);
  }

  stopMusic() {
    this.musicGeneration += 1;
    if (this.scheduler !== null) clearInterval(this.scheduler);
    this.scheduler = null;
    for (const source of this.musicSources) {
      try {
        source.stop();
      } catch {
        // A source that has already ended needs no further cleanup.
      }
    }
    this.musicSources.clear();
  }

  updateSettings(settings: GameSettings) {
    this.settings = { ...settings };
    if (!this.context) return;
    const now = this.context.currentTime;
    this.musicBus?.gain.setTargetAtTime(settings.music ? 0.3 : 0, now, 0.02);
    this.soundBus?.gain.setTargetAtTime(settings.sound ? 0.55 : 0, now, 0.02);
  }

  play(effect: SoundEffect) {
    if (!this.settings.sound) return;
    const context = this.ensure();
    if (context.state === 'suspended') void context.resume();
    if (!this.soundBus) return;
    const now = context.currentTime;

    switch (effect) {
      case 'jump':
        this.tone(this.soundBus, 250, now, 0.075, 0.11, 'square', 390);
        break;
      case 'pad':
        this.tone(this.soundBus, 180, now, 0.16, 0.16, 'sawtooth', 620);
        break;
      case 'orb':
        this.tone(this.soundBus, 420, now, 0.14, 0.13, 'sine', 840);
        break;
      case 'shard':
        this.tone(this.soundBus, 660, now, 0.16, 0.13, 'sine', 1_020);
        this.tone(this.soundBus, 990, now + 0.055, 0.13, 0.08, 'sine');
        break;
      case 'checkpoint':
        this.tone(this.soundBus, 440, now, 0.1, 0.1, 'triangle', 660);
        break;
      case 'die':
        this.tone(this.soundBus, 190, now, 0.3, 0.2, 'sawtooth', 42);
        break;
      case 'complete':
        [0, 4, 7, 12].forEach((note, index) => {
          this.tone(this.soundBus!, 440 * 2 ** (note / 12), now + index * 0.09, 0.28, 0.12, 'triangle');
        });
        break;
      case 'click':
        this.tone(this.soundBus, 480, now, 0.04, 0.055, 'sine', 560);
        break;
    }
  }

  destroy() {
    this.stopMusic();
    if (this.context) void this.context.close();
    this.context = null;
  }
}
