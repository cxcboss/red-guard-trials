// Original oscillator score and synthesized effects. All times below are in seconds.
export class Sound {
  constructor(settings) {
    this.settings = settings;
    this.beat = 0;
    this.nextBeat = 0;
    this.sources = new Set();
    this.mode = "home";
  }
  unlock() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (this.unavailable) return;
      try {
        this.ctx = new Audio();
      } catch {
        this.unavailable = true;
        return;
      }
      this.out = this.ctx.createDynamicsCompressor();
      this.out.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.fxBus = this.ctx.createGain();
      this.musicBus.connect(this.out);
      this.fxBus.connect(this.out);
      this.sync();
      const count = this.ctx.sampleRate * 2,
        b = this.ctx.createBuffer(1, count, this.ctx.sampleRate),
        samples = b.getChannelData(0);
      let n = 73021;
      for (let i = 0; i < count; i++) {
        n = (1664525 * n + 1013904223) >>> 0;
        samples[i] = n / 2147483648 - 1;
      }
      this.noiseBuffer = b;
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }
  sync() {
    if (!this.ctx) return;
    this.musicBus.gain.value = this.settings.music ? 1 : 0;
    this.fxBus.gain.value = this.settings.sound ? 1 : 0;
  }
  track(source) {
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }
  quiet() {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {}
    }
    this.sources.clear();
  }
  voice(type, f, end, d, vol, delay = 0, music = false) {
    if (!this.ctx || !(music ? this.settings.music : this.settings.sound))
      return;
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(end, 10), t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(music ? this.musicBus : this.fxBus);
    this.track(o);
    o.start(t);
    o.stop(t + d + 0.01);
  }
  noise(f, to, d, vol, delay = 0, q = 0.7) {
    if (!this.ctx || !this.settings.sound) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      s = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noiseBuffer;
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(filter);
    filter.connect(g);
    g.connect(this.fxBus);
    this.track(s);
    s.start(t, Math.random() * 0.5);
    s.stop(t + d + 0.01);
  }
  play(name, speed = 1) {
    if (this.silent) return;
    const v = (...a) => this.voice(...a),
      n = (...a) => this.noise(...a);
    switch (name) {
      case "tap":
        v("sine", 630, 400, 0.075, 0.06);
        break;
      case "scope":
        n(3200, 800, 0.105, 0.18);
        v("triangle", 380, 180, 0.065, 0.06);
        break;
      case "shot":
        n(4200, 630, 0.16, 0.88);
        n(570, 135, 0.47, 0.55);
        v("triangle", 160, 46, 0.29, 0.34);
        n(1700, 420, 0.44, 0.22, 0.12);
        n(760, 190, 0.27, 0.13, 0.29);
        break;
      case "flight":
        n(1400, 240, 0.82, 0.2, 0.1, 0.45);
        v("sine", 93, 47, 1.15, 0.11);
        break;
      case "pass":
        n(640, 2800, 0.47, 0.2, 0, 0.5);
        break;
      case "rope":
        n(2100, 460, 0.24, 0.29);
        v("triangle", 157, 49, 0.27, 0.1);
        break;
      case "rapid":
        n(2600, 640, 0.11, 0.51);
        v("triangle", 126, 51, 0.13, 0.22);
        break;
      case "reload":
        n(1200, 540, 0.27, 0.32, 0.1 / speed);
        v("square", 126, 85, 0.13, 0.05, 0.14 / speed);
        n(2600, 1000, 0.18, 0.31, 1.02 / speed);
        n(1500, 460, 0.3, 0.39, 1.49 / speed);
        n(2800, 650, 0.14, 0.31, 1.84 / speed);
        break;
      case "glass":
        for (let i = 0; i < 12; i++) {
          const a = 1480 + i * 276;
          v("sine", a, a * 0.68, 0.22 + (i % 4) * 0.09, 0.043, (i % 5) * 0.042);
        }
        n(4100, 780, 0.77, 0.44);
        n(4600, 1800, 0.34, 0.21, 0.52);
        v("sine", 2480, 1650, 0.52, 0.045, 0.64);
        break;
      case "hit":
        n(840, 117, 0.16, 0.25);
        v("sine", 115, 47, 0.14, 0.11);
        v("sine", 930, 710, 0.1, 0.105, 0.055);
        break;
      case "win":
      case "coin":
        (name === "win" ? [392, 494, 587, 784] : [980, 1384]).forEach((f, i) =>
          v("triangle", f, f, 0.33, 0.09, i * 0.115),
        );
        break;
      case "lose":
        [261, 233, 175].forEach((f, i) =>
          v("triangle", f, f * 0.96, 0.34, 0.1, i * 0.14),
        );
        break;
      case "tick":
        v("triangle", 1250, 730, 0.21, 0.09);
        break;
      case "red":
        v("square", 295, 224, 0.35, 0.039);
        n(1200, 430, 0.4, 0.07);
        break;
      case "green":
        [392, 440, 349, 392, 523, 466, 392, 349, 440, 392].forEach((f, i) => {
          const t = (i * 0.399) / speed;
          v("triangle", f, f * 0.985, 0.33, 0.057, t);
          v("sine", f * 2, f * 1.99, 0.18, 0.019, t + 0.018);
        });
        break;
      case "scratch":
        n(3700, 1900, 0.085, 0.095);
        break;
      case "step":
        n(570, 160, 0.11, 0.15);
        break;
    }
  }
  update(mode) {
    if (
      !this.ctx ||
      this.ctx.state !== "running" ||
      !this.settings.music ||
      mode === "pause" ||
      mode === "flight"
    )
      return;
    const t = this.ctx.currentTime;
    if (t < this.nextBeat) return;
    const b = this.beat++ % 32,
      root = [110, 98, 87.31, 103.83][Math.floor(b / 8)];
    if (b % 2 === 0)
      this.voice(
        "sine",
        root,
        root * 0.994,
        0.73,
        mode === "home" ? 0.065 : 0.046,
        0,
        true,
      );
    if ([1, 6, 10, 14, 19, 22, 26, 31].includes(b)) {
      const f = root * [3, 4, 3.56, 4.76][(b >> 1) % 4];
      this.voice("triangle", f, f, 0.42, 0.024, 0, true);
    }
    this.nextBeat = t + (mode === "home" ? 0.37 : 0.29);
  }
  suspend() {
    if (this.ctx?.state === "running") this.ctx.suspend().catch(() => {});
  }
}
