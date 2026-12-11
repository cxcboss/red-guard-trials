// The gate carries the same sequence through a pause, reload or retry.
// Only a completed attempt (loss included) rolls a new night shift.
export const ranks = ["见习守卫", "巡场员", "领班", "指挥官"];
export const rankOf = (data) => Math.floor(data.tour.length / 3);
export const fragments = [
  "跑道尽头有张017号牌",
  "糖饼背面刻着零点",
  "零点传来017的声音",
  "值班表上少了一个名字",
  "017把钥匙藏进糖罐",
  "广播里有人在求救",
  "桥下还有一条路",
  "求救声来自回声室",
  "你接管了最后一道门",
];
export const paths = [
  { name: "追踪信号", ids: [5, 4, 1, 9], ending: "017的证词传遍了赛场" },
  { name: "护送队友", ids: [4, 7, 1, 9], ending: "你带着017走出了大门" },
];
export const echoLevel = { id: 9, type: "signal", name: "回声室", goal: 3, time: 34 };
export const modifiers = { 5: "变速灯", 4: "游移金区", 7: "限时脱模", 1: "长序列", 9: "回声室" };
export function normalizeNight(old, unlocked = true) {
  const active = unlocked && Number.isInteger(old?.seed) && old.seed > 0 && old.seed <= 0xffffffff;
  const step = active && [1, 2, 3].includes(old.step) ? old.step : 0;
  const time = (n) => (Number.isFinite(n) && n > 0 && n < 600 ? n : 0);
  return {
    route: old?.route === 1 ? 1 : 0,
    step,
    seed: active ? old.seed : 0,
    elapsed: step ? time(old.elapsed) : 0,
    best: paths.map((_, i) => time(old?.best?.[i])),
  };
}
export function seeded(seed) {
  let x = seed >>> 0 || 0xb1593f;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}
export function beginNight(data) {
  if (!rankOf(data)) return null;
  const n = data.night;
  n.seed ||= 1 + Math.floor(Math.random() * 0xffffffff);
  const { route, step, seed } = n;
  const id = paths[route].ids[step];
  return {
    id,
    route,
    step,
    seed,
    night: true,
    assisted: false,
    settled: false,
    tour: false,
    stage: null,
    profile: { ...data, settings: { ...data.settings, auto: false } },
  };
}
export function nightLevel(run, base) {
  const rng = seeded(run.seed);
  const level = { ...base, night: true, seed: run.seed };
  if (run.id === 5)
    Object.assign(level, {
      time: 15,
      phases: Array.from({ length: 9 }, () => 1.48 + 1.24 * rng()),
      stops: Array.from({ length: 9 }, () => 0.98 + 1.23 * rng()),
      warning: 0.42,
    });
  if (run.id === 7) Object.assign(level, { time: 19, pattern: 1 + Math.floor(rng() * 2) });
  if (run.id === 4) level.time = 18;
  if (run.id === 1) level.time = 23;
  return level;
}
export function finishNight(data, run, round, win) {
  const n = data.night;
  if (run.settled || !run.night || run.id !== round.level.id) return null;
  run.settled = true;
  if (n.step !== run.step || n.seed !== run.seed || n.route !== run.route || round.data.settings.auto)
    return { stale: true };
  const finished = win && run.step === 3;
  const elapsed = n.elapsed + round.elapsed;
  const prize = finished ? (n.best[n.route] ? 160 : 400) : 0;
  if (finished) {
    n.best[n.route] = Math.min(n.best[n.route] || Infinity, elapsed);
    data.coins = Math.min(999999999, data.coins + prize);
  }
  if (!win || finished) {
    n.step = 0;
    n.elapsed = 0;
    n.seed = 0;
  } else {
    n.step++;
    n.elapsed = elapsed;
  }
  return { win, finished, elapsed, prize };
}
// Play one short phrase, then let the player repeat it. A missed note
// replays that phrase, never a new sequence. Timing uses the game's clock.
export class Echo {
  constructor(seed, lives = 2) {
    this.lives = lives;
    const rng = seeded(seed ^ 0x654192);
    this.waves = [3, 4, 5].map((n) => Array.from({ length: n }, () => Math.floor(rng() * 3)));
    this.wave = this.misses = 0;
    this.reset();
  }
  reset() {
    this.age = -0.52;
    this.index = 0;
    this.ready = false;
    this.lit = -1;
    this.beat = -1;
  }
  tick(dt) {
    this.age += dt;
    if (this.ready || this.wave === 3) return;
    const period = 0.72 - this.wave * 0.075;
    const beat = Math.floor(this.age / period);
    const line = this.waves[this.wave];
    if (beat >= line.length) {
      this.ready = true;
      this.lit = -1;
      return;
    }
    this.lit = beat < 0 || this.age / period - beat > 0.66 ? -1 : line[beat];
    if (beat >= 0 && beat !== this.beat) {
      this.beat = beat;
      return line[beat];
    }
  }
  input(i) {
    if (!this.ready || ![0, 1, 2].includes(i)) return;
    const seq = this.waves[this.wave];
    if (i !== seq[this.index]) {
      this.reset();
      return ++this.misses >= this.lives ? "loss" : "again";
    }
    if (++this.index < seq.length) return "hit";
    this.wave++;
    this.reset();
    return this.wave === 3 ? "win" : "next";
  }
}
