import { seeded } from "./night.js";
import { bridgePanel, makeBridgePlan } from "../staging.js";

const bound = (n) => Math.max(0, Math.min(1, n));
const smooth = (t) => t * t * (3 - 2 * t);

// Each exchange is a single press. The center gives a stronger pull.
// There is a short recovery phase so holding or button mashing never repeats a pull.
export class Tug {
  constructor(seed) {
    this.drift = seed ? 0.063 : 0;
    this.points = 0;
    this.misses = 0;
    this.perfect = 0;
    this.phase = 0;
    this.cool = 0;
    this.offset = 0;
    this.impulse = 0;
    this.centers = [0.5, 0.7, 0.31, 0.62, 0.38, 0.73, 0.48, 0.28];
    if (seed) {
      const rng = seeded(seed);
      this.centers = this.centers.map(() => 0.25 + 0.5 * rng());
      this.surgeAt = 1 + Math.floor(3 * rng());
    }
  }
  get surge() {
    return this.surgeAt === this.points + this.misses;
  }
  get target() {
    return (
      this.centers[(this.points + this.misses) % this.centers.length] +
      this.drift * Math.sin(this.phase * 0.66)
    );
  }
  get radius() {
    return 0.153 - 0.014 * this.points;
  }
  get cursor() {
    return 0.5 - 0.475 * Math.cos(this.phase);
  }
  get gap() {
    return Math.abs(this.cursor - this.target);
  }
  tap() {
    if (this.cool > 0) return;
    const grade = this.gap < 0.055 ? 2 : this.gap <= this.radius ? 1 : 0;
    this.double = grade === 2 && this.surge;
    this.cool = 0.34;
    this.impulse = grade ? -0.22 : 0.19;
    if (grade === 2) this.perfect++;
    if (grade) this.points += this.double ? 2 : 1;
    else this.misses++;
    return grade;
  }
  tick(dt) {
    this.cool = Math.max(0, this.cool - dt);
    this.phase += dt * (2.46 + this.points * 0.27);
    this.impulse *= Math.exp(-dt * 5);
    const to = (this.misses - this.points) * 0.18 + this.impulse;
    this.offset += (to - this.offset) * (1 - Math.exp(-dt * 10));
  }
}

// Preview a sequence of two, then three, then four cells. The avatar and the
// follow camera both use this same trajectory, including left/right switches.
export class Crossing {
  constructor(route, night = false) {
    this.night = night;
    this.route = route;
    this.step = 0;
    this.age = 0;
    this.flight = null;
    this.frame = { x: 0, z: 6.71, y: 0, surfaceY: 0, phase: 0, heading: Math.PI, ready: true, row: 9 };
    this.reveal();
  }
  reveal() {
    this.age = 0;
    this.start = this.step;
    this.end = this.start === 0 ? 2 : this.start === 2 ? 5 : 9;
    this.duration = this.start === 0 ? 2.8 : 2.2;
    if (this.night) {
      this.end = this.step === 0 ? 4 : 9;
      this.duration = this.step === 0 ? 2.65 : 2.5;
    }
  }
  get preview() {
    return this.age < this.duration;
  }
  get ready() {
    return !this.preview && !this.flight && this.step < 9;
  }
  get cue() {
    return this.route.slice(this.start, this.end);
  }
  choose(lane) {
    if (!this.ready) return;
    this.flight = {
      from: this.frame,
      to: bridgePanel(8 - this.step, lane),
      age: 0,
      correct: this.route[this.step] === lane,
    };
  }
  tick(dt) {
    this.age += dt;
    const flight = this.flight;
    if (!flight) return;
    flight.age += dt;
    const { from, to } = flight;
    // 110 ms push-off, a ballistic arc, then flex both knees to absorb impact.
    const airtime = 0.56;
    const phase = bound(flight.age / 0.8),
      jump = bound((flight.age - 0.11) / airtime);
    const travel = 0.92 * jump + 0.08 * smooth(jump);
    const dx = to.x - from.x,
      dz = to.z - from.z;
    const tilt = Math.atan2(dx, -dz);
    this.frame = {
      x: from.x + travel * dx,
      z: from.z + travel * dz,
      y: 4.905 * airtime * airtime * jump * (1 - jump),
      surfaceY: from.surfaceY * (1 - travel) - 0.035 * travel,
      phase,
      heading: Math.PI - tilt * smooth(bound(phase / 0.24)) * smooth(bound((1 - phase) / 0.24)),
      row: 8 - this.step,
      ready: phase >= 1,
    };
    if (phase < 1) return;
    this.flight = null;
    if (!flight.correct) return "crack";
    this.step++;
    if (this.step === 9) return "finish";
    if (this.step === this.end) this.reveal();
    return "land";
  }
}

export function prepareContest(r) {
  const k = r.level.type;
  if (k === "rope") {
    r.tug = new Tug(r.level.seed);
    r.time = r.level.night ? r.level.time : 22;
  }
  if (k === "bridge") {
    if (r.level.night) r.bridgePlan = makeBridgePlan(seeded(r.level.seed ^ 0xb124a));
    r.memory = new Crossing(r.bridgePlan.lanes, r.level.night);
    r.recall = !!(r.data.tour?.length >= 6);
    r.bridgeStep = r.memory.frame;
    r.time = r.level.night ? r.level.time : 32;
  }
}

export function act(r, lane) {
  if (r.ending || r.ended) return;
  if (r.memory) {
    if (!r.memory.ready) return;
    r.memory.choose(lane);
    r.sound.play("jump");
    return;
  }
  const grade = r.tug.tap();
  if (grade === undefined) return;
  r.sound.play(grade === 2 ? "perfect" : grade ? "rope" : "tick");
  r.speak(r.tug.double ? "连拉两格" : ["脱力", "拉回一格", "完美发力"][grade], 0.48);
  r.errors = r.tug.misses;
  if (r.tug.points === 5) {
    r.hits = 1;
    r.end(true, "拿下对决");
  }
  if (r.errors >= 3) r.end(false, "脱力三次");
}
export function advanceContest(r, dt) {
  const { tug, memory, world } = r,
    auto = r.data.settings.auto;
  r.noteTime -= dt;
  if (tug) tug.tick(dt);
  if (r.ending) {
    r.ending.age += dt;
    r.ending.wait -= dt;
    if (r.ending.wait <= 0) {
      r.ended = true;
      r.finish(r.ending);
      return;
    }
  } else {
    r.elapsed += dt;
    if (memory) {
      const before = memory.preview;
      const event = memory.tick(dt);
      if (before && !memory.preview) r.sound.play("green");
      if (memory.ready && auto && memory.age > memory.duration + 0.3) act(r, memory.route[memory.step]);
      r.hits = memory.step;
      r.bridgeStep = memory.frame;
      if (event === "crack") {
        const p = world.people[0],
          f = memory.frame;
        p.dead = p.dropped = true;
        p.dropY = f.surfaceY;
        const tile = world.tiles[bridgePanel(f.row, 1 - memory.route[memory.step]).tile];
        tile.visible = false;
        world.shatter(f.x, -0.035, f.z, { x: f.x, y: 0, z: f.z });
        r.sound.play("glass");
        r.end(false, "踏错了玻璃");
      } else if (event === "finish") r.end(true, "成功过桥");
      else if (event) r.sound.play("land");
    }
    if (tug && auto && tug.gap < 0.042) act(r);
    r.time = Math.max(0, r.time - dt);
    if (!r.time) r.end(false, "时间用尽");
  }
  world.update(dt, r);
  r.draw();
  r.ui();
}
