import { Sound } from "../audio.js";
import { renderTrack, trackFor } from "./score.js";

export const defaultMix = { musicVolume: 62, soundVolume: 84 };
export const gainFor = (percent) => Math.max(0, Math.min(1, percent / 100)) ** 2;
const db = (n) => 10 ** (n / 20);
function fade(param, value, now, seconds = 0.025) {
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, seconds);
}
function bus(ctx, parent, gain = 1) {
  const node = ctx.createGain();
  node.gain.value = gain;
  node.connect(parent);
  return node;
}

export class GameAudio extends Sound {
  constructor(settings) {
    super(settings);
    this.cue = 0;
    this.takes = 0;
    this.energy = 0.1;
    this.cache = new Map();
  }
  unlock() {
    super.unlock();
    const ctx = this.ctx;
    if (!ctx || this.master) return;
    this.out.disconnect();
    this.master = bus(ctx, ctx.destination, db(-1.8));
    this.out.threshold.value = -6;
    this.out.knee.value = 4;
    this.out.ratio.value = 12;
    this.out.attack.value = 0.003;
    this.out.release.value = 0.17;
    this.out.connect(this.master);
    this.musicBus.disconnect();
    this.fxBus.disconnect();
    this.mixBus = bus(ctx, this.out, db(4));
    this.duck = bus(ctx, this.mixBus);
    this.musicBus.connect(this.duck);
    this.fxBus.connect(this.mixBus);
    this.uiBus = bus(ctx, this.fxBus, 0.8);
    this.sync();
  }
  sync() {
    if (!this.ctx) return;
    const s = this.settings,
      now = this.ctx.currentTime;
    fade(this.musicBus.gain, s.music ? gainFor(s.musicVolume ?? defaultMix.musicVolume) : 0, now);
    fade(this.fxBus.gain, s.sound ? gainFor(s.soundVolume ?? defaultMix.soundVolume) : 0, now);
    if (this.master && s.music && !this.silent && this.active?.cue !== this.cue) this.startCue();
  }
  enter(level = null, stage = null) {
    this.cue = trackFor(level, stage);
    this.energy =
      level?.type === "signal"
        ? 0.1
        : level?.type === "trace"
          ? 0.035
          : level?.type === "rope"
            ? 0.69
            : this.cue === 3
              ? 0.68
              : this.cue === 2
                ? 0.43
                : this.cue === 1
                  ? 0.27
                  : 0.06;
    this.sceneState = "playing";
    if (!this.silent && this.ctx && this.settings.music) this.startCue();
  }
  startCue() {
    if (!this.master) return;
    const c = this.ctx;
    if (!this.cache.has(this.cue)) {
      const { rate, bed, pulse } = renderTrack(this.cue);
      const buffers = [bed, pulse].map((arr) => {
        const b = c.createBuffer(1, arr.length, rate);
        b.copyToChannel(arr, 0);
        return b;
      });
      if (this.cache.size >= 2) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(this.cue, buffers);
    }
    const now = c.currentTime;
    if (this.active) {
      fade(this.active.volume.gain, 0, now, 0.08);
      this.active.sources.forEach((s) => s.stop(now + 0.42));
    }
    const volume = bus(c, this.musicBus, 0),
      rhythm = bus(c, volume, this.energy);
    const sources = this.cache.get(this.cue).map((buffer, i) => {
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(i ? rhythm : volume);
      src.start(now + 0.012);
      return src;
    });
    this.active = { cue: this.cue, volume, rhythm, sources };
    this.currentEnergy = this.energy;
    fade(volume.gain, 1, now, 0.095);
  }
  setState(mode) {
    if (!this.active || mode === this.sceneState) return;
    this.sceneState = mode;
    const level = { pause: 0, result: 0.32, flight: 0.37, waiting: 0.6, settings: 0.68 }[mode] ?? 1;
    fade(this.active.volume.gain, level, this.ctx.currentTime, mode === "pause" ? 0.016 : 0.105);
  }
  update(mode, round) {
    if (!this.ctx || this.silent || !this.settings.music) return;
    if (this.active?.cue !== this.cue) this.startCue();
    this.setState(mode);
    if (!round || !this.active || round.ending) return;
    const late = round.time > 0 && round.time <= 5 && round.level.type !== "light";
    const high =
      late || round.red || round.memory?.step >= 5 || round.tug?.points >= 3 || round.combo >= 3;
    const energy = high && !round.echo ? 0.98 : this.energy;
    if (this.currentEnergy !== energy) {
      fade(this.active.rhythm.gain, energy, this.ctx.currentTime, 0.12);
      this.currentEnergy = energy;
    }
  }
  dip(depth, hold) {
    const t = this.ctx.currentTime,
      p = this.duck.gain;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(db(-depth), t, 0.004);
    p.setTargetAtTime(1, t + hold, 0.135);
  }
  play(name, speed = 1) {
    if (this.silent || !this.ctx || !this.settings.sound || this.settings.soundVolume === 0) return;
    const c = this.ctx,
      t = c.currentTime;
    if (name === "scratch" && t - this.lastScratch < 0.047) return;
    if (name === "scratch") this.lastScratch = t;
    const varied = [1, 0.954, 1.044, 0.986, 1.025, 0.968][this.takes++ % 6];
    const tone = (n, a, d, delay = 0, type = "sine", ratio = 1) => {
      const hz = 440 * 2 ** ((n - 69) / 12);
      this.voice(type, hz, hz * ratio, d, a, delay);
    };
    const tap = (f, vol, d, delay = 0) => this.noise(f * varied, f * 0.37, d, vol, delay, 0.95);
    const salient = [
      "red",
      "green",
      "warning",
      "glass",
      "boost",
      "perfect",
      "land",
      "win",
      "lose",
      "tick",
    ].includes(name);
    if (salient)
      this.dip(
        name === "win" || name === "lose" ? 10 : 7,
        name === "win" || name === "lose" ? 0.56 : 0.16,
      );
    if (name === "tap") {
      const old = this.fxBus;
      this.fxBus = this.uiBus;
      try {
        tone(76, 0.102, 0.098, 0, "sine", 0.74);
        tap(2100, 0.066, 0.05);
      } finally {
        this.fxBus = old;
      }
      return;
    }
    switch (name) {
      case "green":
        tone(74, 0.162, 0.21);
        tone(81, 0.134, 0.28, 0.08);
        tap(2400, 0.09, 0.07);
        break;
      case "warning":
        tone(78, 0.15, 0.16);
        tone(78, 0.134, 0.12, 0.115);
        break;
      case "red":
        tone(64, 0.17, 0.35, 0, "triangle", 0.94);
        tone(57, 0.18, 0.33, 0.046, "sine", 0.87);
        tap(850, 0.23, 0.23);
        break;
      case "boost":
        tone(76, 0.121, 0.24, 0, "sine", 1.48);
        tap(3200, 0.23, 0.23);
        break;
      case "land":
        tap(550, 0.39, 0.15);
        tone(48, 0.153, 0.22, 0, "sine", 0.48);
        tone(88, 0.087, 0.46, 0.01);
        tone(95, 0.035, 0.27, 0.047);
        break;
      case "jump":
        tap(820, 0.22, 0.14);
        this.noise(430, 2300, 0.33, 0.125);
        break;
      case "perfect":
        tone(74, 0.165, 0.3);
        tone(81, 0.138, 0.43, 0.067);
        tone(86, 0.105, 0.27, 0.118);
        tap(320, 0.31, 0.25);
        break;
      case "rope":
        tap(360, 0.38, 0.3);
        this.noise(300, 1200, 0.21, 0.23, 0.04, 2.2);
        tone(47, 0.19, 0.28, 0, "triangle", 0.65);
        break;
      case "step":
        tap(370, 0.42, 0.118);
        tap(1800, 0.14, 0.09, 0.035);
        this.voice("sine", 148 * varied, 59, 0.115, 0.19);
        break;
      case "scratch":
        tap(3700, 0.17, 0.074);
        tap(2100, 0.09, 0.066, 0.035);
        break;
      case "signal": {
        const note = [62, 69, 77][speed];
        this.dip(9, 0.3);
        tap(1780, 0.034, 0.066);
        tone(note, 0.21, 0.38);
        tone(note + 12, 0.09, 0.2, 0.004, "triangle");
        tone(note + 19, 0.032, 0.23, 0.02);
        break;
      }
      case "tick":
        tone(83, 0.132, 0.12);
        tap(3100, 0.12, 0.066);
        break;
      case "win":
      case "lose":
      case "coin": {
        const notes =
          name === "win" ? [62, 69, 74, 78, 81] : name === "lose" ? [63, 58, 55, 50] : [81, 88];
        notes.forEach((n, i) => {
          tone(n, 0.168, 0.54, i * 0.102, "triangle");
          tone(n + 12, 0.062, 0.32, 0.012 + i * 0.102);
        });
        if (name === "win") tone(50, 0.136, 0.93, 0.305);
        break;
      }
      default:
        super.play(name, speed);
    }
  }
}
