import { hints, levelForRun } from "./campaign.js";
import { SugarTin } from "./sugar-tin.js";
import { markEscape, prepareGreen, prepareStop } from "./light-movement.js";
import { advanceFlight } from "./shot-camera.js";
import { makeBridgePlan, bridgeFrame } from "./staging.js";

function writeBrowserHud(id, value) {
  const el = document.getElementById(id);
  if (el.textContent !== value) el.textContent = value;
}
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export class Round {
  constructor(
    level,
    world,
    sound,
    data,
    overlay,
    finish,
    writeHud = writeBrowserHud,
  ) {
    if (level.type === "hard" && !level.fixedGoal) level = { ...level, goal: levelForRun(data, level.id).goal };
    Object.assign(this, {
      level,
      world,
      sound,
      data,
      overlay,
      finish,
      writeHud,
    });
    this.c = overlay.getContext("2d");
    this.elapsed = 0;
    this.time = level.time;
    this.hits = 0;
    this.shots = 0;
    this.errors = 0;
    this.maxAmmo = 3 + data.capacity;
    this.ammo = this.maxAmmo;
    this.reloading = 0;
    this.cool = 0;
    this.holding = false;
    this.red = false;
    this.phase = 0;
    this.progress = 0;
    this.bridgeAge = 0;
    this.bridgeIndex = 0;
    this.ropeSide = -1;
    this.bridgePlan = level.type === "bridge" ? makeBridgePlan() : null;
    this.bridgeStep = this.bridgePlan
      ? bridgeFrame(this.bridgePlan, 0, 0)
      : null;
    this.ropeSide = Math.random() < 0.5 ? -1 : 1;
    this.ropeAge = 0;
    this.violators = new Set();
    this.sugarResolved = 0;
    this.sugarClock = 0;
    this.lightSpeed = 1;
    this.greenClock = 50;
    this.guardSeconds = Math.max(
      18,
      35 - 2 * (data.completed[level.id]?.wins || 0),
    );
    this.turnDelay = 0;
    this.lightPhaseIndex = 0;
    this.autoChoice = 0;
    this.preparingRed = false;
    if (level.type === "light") this.time = this.greenClock;
    this.firstHead = true;
    this.cinematic = null;
    this.reloadDuration = 2.08 - data.reload * 0.23;
    this.pressure = 0;
    this.note = "";
    this.noteTime = 0;
    this.autoAge = 0;
    this.ending = null;
    this.ended = false;
    this.redGrace = 0;
    this.stepClock = 0;
    this.flash = 0;
    this.mark = 0;
    this.tin = level.type === "trace" ? new SugarTin() : null;
    this.hitPoint = null;
    this.waitingStart = level.type === "tutorial" || Boolean(level.startOnPress);
    world.setup(level, data.skin);
    if (level.type === "light") {
      for (const person of world.people) prepareGreen(person);
    }
    if (level.type === "sugar") {
      const pool = [...world.people];
      for (let i = 0; i < Math.floor((world.people.length * 3) / 4); i++) {
        const [p] = pool.splice(Math.floor(Math.random() * pool.length), 1);
        p.cookieFails = true;
        p.cookieDue =
          0.2 +
          Math.random() * 0.6 +
          4 +
          Math.random() +
          (6 + Math.random() * 2) * i;
      }
      for (const p of pool)
        p.cookieDue =
          0.2 + Math.random() * 0.6 + 10 + Math.random() * (level.time - 10);
    }
    this.targets();
    this.resize();
    this.ui();
  }
  resize() {
    const { w, h } = this.world,
      dpr = this.world.overlayScale ?? Math.min(devicePixelRatio || 1, 2);
    this.overlay.width = Math.round(w * dpr);
    this.overlay.height = Math.round(h * dpr);
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  traceLayout() {
    const { w, h } = this.world;
    return { x: w * 0.5, y: h * 0.49, r: Math.min(w * 0.255, h * 0.22) };
  }
  speak(s, t = 1.0) {
    this.note = s;
    this.noteTime = t;
  }
  targets() {
    const { world: w, level: l } = this;
    for (const [i, p] of w.people.entries()) {
      const kind = l.type;
      const marked =
        !p.dead &&
        !p.escaped &&
        (["tutorial", "bonus", "hard"].includes(kind) ||
          (kind === "bridge" &&
            i === this.bridgeIndex &&
            this.bridgeStep?.ready) ||
          (kind === "rope" &&
            this.ropeAge >= 10 &&
            Math.sign(p.baseX) === this.ropeSide) ||
          (kind === "sugar" && this.violators.has(p)) ||
          (kind === "light" && this.red && this.violators.has(p)));
      w.target(p, marked);
    }
  }
  active() {
    if (this.level.type === "rope")
      return this.world.knot.visible ? this.world.knot : null;
    return this.world.people.find((p) => p.target && !p.dead);
  }
  chooseViolators(count) {
    const eligible = this.world.people.filter(
      (p) => !p.dead && !p.escaped && !p.cleared && !this.violators.has(p),
    );
    for (let i = 0; i < count && eligible.length; i++) {
      const at = Math.floor(Math.random() * eligible.length);
      const [p] = eligible.splice(at, 1);
      this.violators.add(p);
      markEscape(p, this.data.completed[this.level.id]?.wins || 0);
    }
    const preset = this.world.people[32];
    if (
      !this.level.rounds &&
      this.lightPhaseIndex === 1 &&
      preset &&
      !preset.dead &&
      !preset.escaped &&
      !this.violators.has(preset)
    ) {
      this.violators.add(preset);
      markEscape(preset, this.data.completed[this.level.id]?.wins || 0);
    }
    this.targets();
  }
  tag(point, success) {
    this.hitPoint = point;
    this.mark = success ? 0.43 : 0.25;
    this.hitGood = success;
  }
  end(win, reason) {
    if (this.ending || this.ended) return;
    this.cancel();
    this.ending = { win, reason, wait: win ? 0.85 : 0.64, age: 0 };
    this.speak(win ? "任务完成" : reason, 0.64);
    this.sound.play(win ? "win" : "lose");
  }
  press(x, y, inputTime) {
    if (this.ended || this.ending || this.cinematic || this.holding) return;
    this.waitingStart = false;
    const kind = this.level.type;
    if (kind === "trace") {
      this.holding = true;
      this.pathPos = { x, y };
      this.carve(x, y);
      return;
    }
    if (kind === "run") {
      this.holding = true;
      return;
    }
    if (kind === "light" && (!this.red || !this.violators.size)) return;
    if (this.reloading > 0 || this.cool > 0) return;
    this.holding = true;
    this.holdStart = inputTime;
    this.autoHoldAge = 0;
    if (kind === "bonus") this.cool = 0.6;
    else this.sound.play("scope");
    this.world.beginAim(x, y);
  }
  drag(x, y) {
    if (!this.holding || this.ending) return;
    if (this.level.type === "trace") {
      this.carve(x, y);
      return;
    }
    if (this.level.type !== "run") {
      this.world.dragAim(x, y, this.data.settings.sensitivity);
    }
  }
  carve(x, y) {
    const point = { x, y };
    const added = this.tin.scratch(
      this.pathPos || point,
      point,
      this.traceLayout(),
      this.elapsed,
    );
    if (added) this.sound.play("scratch");
    this.pathPos = point;
    this.progress = this.tin.count / 25;
    if (this.tin.complete) {
      this.hits = 1;
      this.end(true, "糖饼完整脱模");
    }
  }
  cancel() {
    this.holding = false;
    this.pathPos = null;
    this.autoAge = 0;
  }
  release(inputTime) {
    if (!this.holding || this.ending) return;
    if (["run", "trace", "bonus"].includes(this.level.type)) {
      this.cancel();
      return;
    }
    const heldSeconds =
      this.holdStart === undefined
        ? this.autoHoldAge
        : (inputTime - this.holdStart) / 1000;
    if (heldSeconds > 0.2) this.fire();
    this.cancel();
  }
  fire() {
    if (
      this.cinematic ||
      this.ended ||
      this.ending ||
      this.reloading ||
      this.cool ||
      this.ammo <= 0
    )
      return;
    const w = this.world,
      cross = w.cross();
    const contact = w.contact(cross, this);
    this.shots++;
    if (this.level.type !== "bonus") this.ammo--;
    this.sound.play(this.level.type === "bonus" ? "rapid" : "shot");
    this.flash = 0.1;
    this.cool = this.level.type === "bonus" ? 0.1 : 0.48;
    w.kick = 1;
    w.fireEffect();
    if (!this.data.settings.auto && this.data.settings.vibrate && typeof navigator !== "undefined")
      navigator.vibrate?.(24);
    if (
      this.firstHead &&
      !this.world.motion?.matches &&
      contact?.zone === "head" &&
      !["hard", "bonus"].includes(this.level.type)
    ) {
      this.firstHead = false;
      this.cinematic = { contact, cross, progress: 0 };
      w.shotView.begin(w.muzzle(), contact.point);
      this.sound.play("flight");
      this.cancel();
      return;
    }
    this.resolveShot(contact, cross);
  }
  drop(p, air = false) {
    p.dead = true;
    p.dropped = air;
    p.dropY = p.g.position.y;
    this.world.target(p, false);
    this.violators.delete(p);
  }
  nextBridge() {
    this.bridgeIndex++;
    this.bridgeAge = 0;
    this.time = this.level.time;
    this.bridgeStep =
      this.bridgeIndex < this.world.people.length
        ? bridgeFrame(this.bridgePlan, this.bridgeIndex, 0)
        : null;
    this.targets();
  }
  resolveShot(contact, cross) {
    const w = this.world,
      kind = this.level.type,
      person = contact?.person;
    if (contact?.zone === "glass") {
      const tile = w.tiles[contact.tile];
      tile.visible = false;
      w.shatter(
        tile.position.x,
        tile.position.y,
        tile.position.z,
        contact.point,
      );
      this.sound.play("glass");
      const occupant = w.people.find(
        (p) =>
          !p.dead &&
          !p.escaped &&
          Math.abs(p.g.position.x - tile.position.x) < 1.07 &&
          Math.abs(p.g.position.z - tile.position.z) < 1.18 &&
          p.g.position.y < 0.42,
      );
      if (occupant) this.drop(occupant, true);
      if (!this.bridgeStep?.ready || contact.tile !== this.bridgeStep.tile) {
        this.errors++;
        this.end(false, "击碎了安全玻璃");
      } else {
        this.hits++;
        this.tag(cross, true);
        this.speak("玻璃碎裂");
        this.nextBridge();
      }
    } else if (contact?.zone === "rope") {
      for (const p of w.people)
        if (!p.dead && Math.sign(p.baseX) === this.ropeSide) this.drop(p, true);
      w.ropeDrop = 1;
      this.hits = 1;
      this.sound.play("rope");
      this.end(true, "绳索已断");
    } else if (person && person.target) {
      this.drop(person, kind === "rope");
      this.sound.play("hit");
      this.tag(cross, true);
      this.speak(
        contact.zone === "head"
          ? "爆头 · 选手 " + person.id + " 已淘汰"
          : "选手 " + person.id + " 已淘汰",
      );
      if (kind === "rope") {
        if (
          !w.people.some((p) => !p.dead && Math.sign(p.baseX) === this.ropeSide)
        ) {
          this.hits = 1;
          this.end(true, "落败一队已淘汰");
        }
      } else {
        this.hits++;
        if (kind === "bridge") this.nextBridge();
        if (
          kind === "sugar" &&
          (this.sugarCleanup || this.sugarResolved >= w.people.length) &&
          !this.violators.size
        )
          this.end(true, "糖饼判定完成");
        if (
          ["tutorial", "bonus", "hard"].includes(kind) &&
          this.hits >= this.level.goal
        )
          this.end(true, "任务完成");
      }
    } else {
      this.tag(cross, false);
      if (person) {
        this.errors++;
        this.drop(person);
        this.end(false, "误击了没有红色编号的选手");
      } else this.speak("未命中", 0.6);
    }
    if (!this.ammo && !this.ending) {
      this.reloading = this.reloadDuration;
      this.sound.play("reload", 2.08 / this.reloading);
    }
  }
  auto(dt) {
    if (!this.data.settings.auto || this.ending) return;
    const k = this.level.type;
    this.waitingStart = false;
    if (k === "run") {
      this.holding = !this.red;
      return;
    }
    if (k === "trace") {
      this.autoAge += dt;
      if (this.autoAge < 0.081) return;
      this.autoAge = 0;
      const next = this.tin.hintPoint(this.traceLayout());
      if (!this.holding) this.press(next.x, next.y);
      else this.carve(next.x, next.y);
      return;
    }
    const candidates = this.world.people.filter(
      (p) => p.target && !p.dead && !p.escaped,
    );
    const p =
      k === "rope"
        ? this.active()
        : candidates[this.autoChoice % Math.max(1, candidates.length)];
    if (!p) {
      this.cancel();
      return;
    }
    if (this.cool || this.reloading) return;
    this.autoAge += dt;
    if (this.autoAge < 0.49) return;
    if (!this.holding) this.press(this.world.w * 0.5, this.world.h * 0.85);
    const aimAtHead =
      this.firstHead && !["hard", "bonus", "rope", "bridge"].includes(k);
    const alternate =
      Math.floor(this.autoChoice / Math.max(1, candidates.length)) % 2;
    const anchor = aimAtHead !== Boolean(alternate) ? "head" : "chest";
    let aimPoint = this.world.locate(p, anchor);
    if (k === "bridge" && this.bridgeStep?.ready) {
      aimPoint = this.world.tiles[this.bridgeStep.tile].position.clone();
      aimPoint.x += 0.57;
      aimPoint.y += 0.105;
      aimPoint.z += 0.43;
    }
    this.world.angles(
      aimPoint,
      k === "bonus" ? this.world.cam.position : this.world.eye,
    );
    if (k === "bonus") return;
    if (this.autoAge > 1.08 && this.world.aim > 0.97) {
      const contact = this.world.contact(this.world.cross(), this);
      if (
        contact?.person?.target ||
        contact?.zone === "rope" ||
        (contact?.zone === "glass" && contact.tile === this.bridgeStep?.tile)
      )
        this.release();
      else if (this.autoAge > 1.56) {
        this.autoChoice++;
        this.autoAge = 0.84;
      }
    }
  }
  advanceLights(dt) {
    const duty = this.level.type === "light";
    if (duty) {
      for (const person of this.world.people) {
        if (person.escaped) this.violators.delete(person);
      }
      if (this.world.people.every((p) => p.dead || p.escaped)) {
        this.end(true, "选手均已判定");
        return;
      }
    }
    this.phase += dt;
    if (!this.red) {
      if (duty) {
        this.greenClock = Math.max(0, this.greenClock - dt);
        this.time = this.greenClock;
        if (!this.greenClock) {
          this.end(true, "执勤完成");
          return;
        }
      }
      const duration = this.level.phases?.[this.lightPhaseIndex % this.level.phases.length] ?? 4.34579 / this.lightSpeed;
      if (!this.preparingRed && this.phase >= duration - (this.level.warning??.3)) {
        this.preparingRed = true;
        for (const p of this.world.people)
          if (!p.dead && !p.escaped) prepareStop(p);
      }
      if (this.phase < duration) return;
      this.red = true;
      this.phase = 0;
      this.preparingRed = false;
      this.turnDelay = 0;
      this.redGrace = 0.2;
      this.sound.play("red");
      if (duty) {
        this.time = this.guardSeconds;
        this.chooseViolators(
          this.level.rounds?.[this.lightPhaseIndex] ?? Math.min(
            4,
            2 +
              Math.floor(
                Math.random() *
                  (1 + (this.data.completed[this.level.id]?.wins || 0)),
              ),
          ),
        );
      }
      this.targets();
      return;
    }
    this.redGrace = Math.max(0, this.redGrace - dt);
    if (duty) {
      this.time = Math.max(0, this.time - dt);
      if (this.violators.size) {
        if (!this.time) this.end(false, "红灯判定超时");
        return;
      }
      this.turnDelay += dt;
      if (this.turnDelay < (this.level.rounds?.length ? .65:1.5)) return;
      if(this.lightPhaseIndex+1===this.level.rounds?.length){
        this.end(true,"三轮判定完成");return;
      }
      this.time = this.greenClock;
    } else if (this.phase < (this.level.stops?.[this.lightPhaseIndex % this.level.stops.length]??2.1)) return;
    this.red = false;
    this.phase = 0;
    this.lightPhaseIndex++;
    this.lightSpeed = Math.min(2, this.lightSpeed * 1.08);
    if (duty) {
      for (const person of this.world.people) {
        if (!person.dead && !person.escaped) prepareGreen(person);
      }
    }
    this.sound.play("green", this.lightSpeed);
    this.targets();
  }
  update(dt) {
    if (this.ended) return;
    if (this.cinematic) {
      const flight = this.cinematic;
      const scaled = advanceFlight(flight, dt);
      if (!flight.passed && flight.progress >= 0.46) {
        flight.passed = true;
        this.sound.play("pass");
      }
      this.elapsed += scaled;
      this.world.update(scaled, this);
      if (flight.progress >= 1) {
        this.cinematic = null;
        this.world.shotView.stop();
        this.world.aim = 0;
        this.world.kick = 0.28;
        this.world.pose(0, false);
        this.world.cam.updateMatrixWorld();
        this.resolveShot(
          flight.contact,
          this.world.project(flight.contact.point),
        );
      }
      this.draw();
      this.ui();
      return;
    }
    if (this.waitingStart && this.level.startOnPress && !this.data.settings.auto) {
      this.world.update(0, this);
      this.draw();
      this.ui();
      return;
    }
    if (!this.ending || !this.level.freezeResultTime) this.elapsed += dt;
    this.noteTime -= dt;
    this.mark -= dt;
    this.flash -= dt;
    this.cool = Math.max(0, this.cool - dt);
    if (this.reloading) {
      this.reloading = Math.max(0, this.reloading - dt);
      if (!this.reloading) this.ammo = this.maxAmmo;
    }
    const l = this.level,
      k = l.type;
    if (this.ending) {
      this.ending.age += dt;
      this.ending.wait -= dt;
      if (this.ending.wait <= 0) {
        this.ended = true;
        this.finish(this.ending);
        return;
      }
    } else {
      this.auto(dt);
      if (this.cinematic) {
        this.draw();
        this.ui();
        return;
      }
      if (k === "bonus" && this.holding && !this.cool && !this.reloading)
        this.fire();
      if (k === "bridge" && this.bridgeStep) {
        this.bridgeAge += dt;
        this.bridgeStep = bridgeFrame(
          this.bridgePlan,
          this.bridgeIndex,
          this.bridgeAge,
        );
        this.targets();
        if (this.bridgeStep.escaped) {
          const p = this.world.people[this.bridgeIndex];
          p.g.position.set(this.bridgeStep.x, 0, this.bridgeStep.z);
          p.escaped = true;
          this.nextBridge();
          if (!this.bridgeStep) this.end(true, "剩余选手已过桥");
        }
      }
      if (k === "rope") {
        this.ropeAge += dt;
        if (this.ropeAge >= 10) this.targets();
      }
      if (k === "sugar" && !this.sugarCleanup) {
        this.sugarClock += dt;
        let changed = false;
        for (const p of this.world.people) {
          if (p.cookieChecked || this.sugarClock < p.cookieDue) continue;
          p.cookieChecked = true;
          this.sugarResolved++;
          if (p.cookieFails) this.violators.add(p);
          else p.cleared = true;
          changed = true;
        }
        if (changed) {
          this.targets();
          if (
            this.sugarResolved === this.world.people.length &&
            !this.violators.size
          )
            this.end(true, "糖饼判定完成");
        }
      }
      if (k === "light" || k === "run") this.advanceLights(dt);
      if (k === "trace" && this.holding && this.pathPos) {
        if (this.tin.inside(this.pathPos, this.traceLayout())) {
          this.pressure += dt;
          if (this.pressure >= 3) this.end(false, "糖饼中心受压碎裂");
        }
      }
      if (k === "hard" && this.world.people.some((p) => p.escaped))
        this.end(false, "有选手越过了绿线");
      if (k === "run" && this.holding) {
        if (this.red && !this.redGrace) this.end(false, "红灯时移动了");
        else if (!this.red) {
          this.progress = Math.min(1, this.progress + dt * 0.094 * (this.boost>0?1.6:1));
          this.stepClock -= dt;
          if (this.stepClock <= 0) {
            this.sound.play("step");
            this.stepClock = 0.32;
          }
          if (this.progress >= 1) {
            this.hits = 1;
            this.end(true, "已越过终点线");
          }
        }
      }
      if (
        l.time &&
        k !== "light" &&
        !this.ending &&
        (k !== "bridge" || this.bridgeStep?.ready) &&
        (k !== "run" || !this.red)
      ) {
        const last = Math.ceil(this.time);
        this.time = Math.max(0, this.time - dt);
        if (last !== Math.ceil(this.time) && this.time < 4 && this.time > 0)
          this.sound.play("tick");
        if (this.time <= 0) {
          if (k === "bonus") {
            const minimum = l.minimumScore ?? 0;
            this.end(this.hits >= minimum, this.hits >= minimum ? "限时扫场结束" : "未达到 " + minimum + " 分");
          }
          else if (k === "sugar" && !this.sugarCleanup && this.violators.size) {
            this.sugarCleanup = true;
            this.time = 15;
            this.speak("最后判定");
          } else if (k === "sugar")
            this.end(
              !this.violators.size,
              this.violators.size ? "有违规选手未处理" : "执勤完成",
            );
          else
            this.end(false, k === "bridge" ? "危险玻璃判定超时" : "时间已到");
        }
      }
    }
    if (this.holding && this.data.settings.auto) this.autoHoldAge += dt;
    this.world.update(dt, this);
    this.draw();
    this.ui();
  }
  ui() {
    if (this.world.simulationOnly) return;
    const k = this.level.type;
    const set = this.writeHud;
    if (this.cinematic) {
      for (const id of [
        "round-label",
        "ammo",
        "timer",
        "goal",
        "instruction",
        "callout",
      ])
        set(id, "");
      return;
    }
    set("round-label", this.level.name);
    set(
      "ammo",
      ["trace", "run", "bonus"].includes(k)
        ? ""
        : this.reloading
          ? "换弹中…"
          : "弹量  " + this.ammo + " / " + this.maxAmmo,
    );
    set(
      "timer",
      this.level.time && (k !== "bridge" || this.bridgeStep?.ready)
        ? [Math.floor(Math.ceil(this.time) / 60), Math.ceil(this.time) % 60]
            .map((v) => String(v).padStart(2, "0"))
            .join(":")
        : "",
    );
    let goal = "已完成  " + this.hits + " / " + this.level.goal;
    if (k === "bonus") goal = "得分　" + this.hits;
    if (k === "rope")
      goal = this.ropeAge < 10 ? "两队正在拔河" : "落败一队已悬空";
    if (k === "sugar" || k === "light") goal = "已判定　" + this.hits + " 人";
    if (k === "run" || k === "trace")
      goal =
        (k === "run" ? "终点进度  " : "刻痕进度  ") +
        Math.round(this.progress * 100) +
        "%";
    if (k === "light" || k === "run")
      goal =
        (this.preparingRed
          ? "准备停下"
          : this.red
            ? "红灯 · 停"
            : "绿灯 · 行") +
        "　" +
        goal;
    if (k === "bridge" && !this.bridgeStep?.ready)
      goal =
        this.hits === this.level.goal
          ? "等待幸存选手过桥"
          : "选手正在跳跃　" + this.hits + " / " + this.level.goal;
    set("goal", goal);
    set(
      "instruction",
      this.data.settings.auto
        ? ""
        : this.holding && !["trace", "run", "bonus"].includes(k)
          ? "拖动微调 · 松手开火"
          : k === "tutorial" && this.shots === 0
            ? ""
            : hints[k],
    );
    set("callout", this.noteTime > 0 ? this.note : "");
  }
  draw() {
    if (this.world.simulationOnly) return;
    const c = this.c,
      w = this.world;
    c.clearRect(0, 0, w.w, w.h);
    if (this.cinematic) return;
    if (this.level.type === "trace") {
      this.tin.draw(
        c,
        this.traceLayout(),
        this.pathPos,
        this.elapsed + (this.level.freezeResultTime ? this.ending?.age ?? 0 : 0),
        this.pressure,
        Boolean(this.level.markGrooves),
      );
      return;
    }
    const drawLabel = (p, txt) => {
      if (!p.visible || p.x < 0 || p.x > w.w || p.y < 0 || p.y > w.h) return;
      if (this.drawMarker) return this.drawMarker(p,txt);
      c.font =
        "bold " + Math.round(clamp(12 + w.aim * 3, 12, 17)) + "px sans-serif";
      c.textAlign = "center";
      c.fillStyle = "#f83730";
      c.strokeStyle = "#ffe0bb";
      c.lineWidth = 1.65;
      c.strokeText(txt, p.x, p.y - 3);
      c.fillText(txt, p.x, p.y - 3);
    };
    if (this.level.type === "rope" && w.knot.visible) {
      const q = w.project(w.locate(w.knot));
      drawLabel({ ...q, y: q.y - 11 }, "绳结");
    }
    for (const p of w.people)
      if (p.target && !p.dead && this.level.type !== "hard") {
        const q = w.screen(p);
        const header =
          this.level.type === "light"
            ? w.project(w.locate(p, 1.99))
            : { ...q, x: q.labelX, y: q.top - 5 - q.height * 0.16 };
        drawLabel(header, String(p.id));
        if (this.level.type === "bridge") {
          const tile = w.tiles[this.bridgeStep?.tile];
          if (tile) {
            c.beginPath();
            for (const [i, [x, z]] of [
              [0, [-1.065, -1.38]],
              [1, [1.065, -1.38]],
              [2, [1.065, 1.38]],
              [3, [-1.065, 1.38]],
            ]) {
              const point = tile.position.clone();
              point.x += x;
              point.y += 0.145;
              point.z += z;
              const v = w.project(point);
              if (i) c.lineTo(v.x, v.y);
              else c.moveTo(v.x, v.y);
            }
            c.closePath();
            c.strokeStyle = "#f43f51";
            c.lineWidth = 2 + w.aim;
            c.stroke();
          }
        }
      }
    if (w.aim <= 0.3 && !["trace", "run"].includes(this.level.type)) {
      const { x, y } = w.cross(),
        span = this.level.type === "bonus" ? 14 : 5.5;
      c.strokeStyle = "#fffdf0";
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(x - span, y);
      c.lineTo(x - 2, y);
      c.moveTo(x + 2, y);
      c.lineTo(x + span, y);
      c.moveTo(x, y - span);
      c.lineTo(x, y - 2);
      c.moveTo(x, y + 2);
      c.lineTo(x, y + span);
      c.stroke();
    }
    if (w.aim > 0.025) {
      const { x, y } = w.cross(),
        r = Math.min(w.w * 0.413, w.h * 0.33),
        a = w.aim;
      c.save();
      c.globalAlpha = a;
      c.fillStyle = "#10151a78";
      c.beginPath();
      c.rect(0, 0, w.w, w.h);
      c.arc(x, y, r, 0, Math.PI * 2, true);
      c.fill("evenodd");
      const ring = (radius, color, width) => {
        c.beginPath();
        c.arc(x, y, radius, 0, Math.PI * 2);
        c.strokeStyle = color;
        c.lineWidth = width;
        c.stroke();
      };
      const ink = this.data.sight ? "#b82e42" : "#110f10";
      ring(r, ink, r * 0.078);
      c.strokeStyle = ink;
      c.lineWidth = Math.max(1.3, r * 0.016);
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2,
          dx = Math.cos(a),
          dy = Math.sin(a);
        for (const [from, to] of [
          [0.066, 0.19],
          [0.29, 1.18],
        ]) {
          c.moveTo(x + dx * r * from, y + dy * r * from);
          c.lineTo(x + dx * r * to, y + dy * r * to);
        }
      }
      c.stroke();
      if (!this.data.sight)
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.arc(
            x,
            y,
            r * 0.43,
            (i * Math.PI) / 2 + 0.16,
            ((i + 1) * Math.PI) / 2 - 0.16,
          );
          c.lineWidth = r * 0.031;
          c.stroke();
        }
      c.beginPath();
      c.arc(x, y, Math.max(2, r * 0.027), 0, Math.PI * 2);
      c.fillStyle = ink;
      c.fill();
      c.restore();
    }
    if (
      this.level.type === "tutorial" &&
      !this.level.startOnPress &&
      this.shots === 0 &&
      !this.data.settings.auto
    ) {
      const x = w.w * 0.5,
        y = w.h * (this.holding ? 0.218 : 0.74);
      c.save();
      c.textAlign = "center";
      c.font =
        "bold " + Math.round(Math.min(21, w.w * 0.045)) + "px sans-serif";
      c.strokeStyle = "#30313175";
      c.lineWidth = 2.3;
      c.fillStyle = "#fff8e7";
      const text = this.holding ? "松手开火" : "按住并拖动瞄准";
      c.strokeText(text, x, y);
      c.fillText(text, x, y);
      if (!this.holding) {
        const radius = Math.min(23, w.w * 0.058),
          cy = y + radius * 1.75;
        const beat = (Math.sin(this.elapsed * 3.5) + 1) * 0.5;
        const dx = (beat - 0.5) * radius * 0.9;
        c.lineWidth = 1.8;
        c.strokeStyle = "#fff8e7ce";
        c.beginPath();
        c.arc(x, cy, radius * (0.9 + 0.12 * beat), 0, 2 * Math.PI);
        c.stroke();
        c.beginPath();
        c.moveTo(x - radius * 0.45, cy);
        c.lineTo(x + radius * 0.45, cy);
        c.stroke();
        c.fillStyle = "#fff8e7";
        c.beginPath();
        c.arc(x + dx, cy, radius * 0.21, 0, 2 * Math.PI);
        c.fill();
      }
      c.restore();
    }
    if (this.flash > 0 && !this.world.motion?.matches) {
      c.fillStyle = "rgba(255,228,163," + this.flash * 0.9 + ")";
      c.fillRect(0, 0, w.w, w.h);
    }
    if (this.mark > 0 && this.hitPoint) {
      const p = this.hitPoint;
      c.strokeStyle = this.hitGood ? "#fff2b8" : "#dee7df";
      c.lineWidth = 2.4;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = 0.785 + i * 1.571;
        c.moveTo(p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 5);
        c.lineTo(p.x + Math.cos(a) * 13, p.y + Math.sin(a) * 13);
      }
      c.stroke();
    }
  }
}
