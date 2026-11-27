import { hints } from "./campaign.js";
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export class Round {
  constructor(level, world, sound, data, overlay, finish) {
    Object.assign(this, { level, world, sound, data, overlay, finish });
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
    this.focusIndex = 0;
    this.note = "";
    this.noteTime = 0;
    this.autoAge = 0;
    this.ending = null;
    this.ended = false;
    this.redGrace = 0;
    this.stepClock = 0;
    this.flash = 0;
    this.mark = 0;
    this.traceStep = 0;
    this.scrapes = 0;
    this.tracing = false;
    this.path = this.makePath(level.id === 13);
    this.hitPoint = null;
    this.waitingStart = true;
    world.setup(level, data.skin);
    this.targets();
    this.resize();
    this.ui();
  }
  resize() {
    const { w, h } = this.world,
      dpr = Math.min(devicePixelRatio || 1, 2);
    this.overlay.width = Math.round(w * dpr);
    this.overlay.height = Math.round(h * dpr);
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  makePath(star) {
    const path = [],
      corners = star ? 10 : 3;
    for (let i = 0; i < corners; i++) {
      const at = (k) => {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / corners,
          r = star && k % 2 ? 0.51 : 1;
        return [Math.cos(a) * r, Math.sin(a) * r];
      };
      const a = at(i),
        b = at(i + 1);
      for (let j = 0; j < 12; j++)
        path.push([
          a[0] + ((b[0] - a[0]) * j) / 12,
          a[1] + ((b[1] - a[1]) * j) / 12,
        ]);
    }
    path.push(path[0]);
    return path;
  }
  traceLayout() {
    const { w, h } = this.world;
    return { x: w * 0.5, y: h * 0.49, r: Math.min(w * 0.31, h * 0.26) };
  }
  tracePoint(i) {
    const { x, y, r } = this.traceLayout(),
      p = this.path[Math.min(i, this.path.length - 1)];
    return { x: x + p[0] * r, y: y + p[1] * r };
  }
  speak(s, t = 1.0) {
    this.note = s;
    this.noteTime = t;
  }
  targets() {
    const { world: w, level: l } = this;
    for (const [i, p] of w.people.entries()) {
      let target = false;
      if (!p.dead) {
        if (l.type === "tutorial") target = i < 3;
        else if (l.type === "bridge")
          target = i === this.bridgeIndex && this.bridgeAge >= 1.08;
        else if (l.type === "light") target = this.red && i === this.focusIndex;
        else if (["bonus", "hard", "sugar"].includes(l.type))
          target = i === this.focusIndex;
      }
      w.target(p, target);
    }
  }
  active() {
    if (this.level.type === "rope") return this.world.knot;
    return this.world.people.find((p) => p.target && !p.dead);
  }
  nextFocus() {
    const live = this.world.people
      .map((p, i) => (p.dead ? -1 : i))
      .filter((i) => i >= 0);
    this.focusIndex =
      live[(this.hits * 3 + this.level.id) % Math.max(1, live.length)] ?? 0;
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
    this.ending = { win, reason, wait: win ? 0.85 : 0.64 };
    this.speak(win ? "任务完成" : reason, 0.64);
    this.sound.play(win ? "win" : "lose");
  }
  press(x, y) {
    if (this.ended || this.ending || this.holding) return;
    this.waitingStart = false;
    const kind = this.level.type;
    if (kind === "trace") {
      const p = this.tracePoint(this.traceStep),
        r = this.traceLayout().r;
      if (Math.hypot(x - p.x, y - p.y) > Math.max(18, r * 0.2)) {
        this.speak("从发光圆点下针");
        return;
      }
      this.holding = true;
      this.tracing = true;
      this.pathPos = { x, y };
      return;
    }
    if (kind === "run") {
      this.holding = true;
      return;
    }
    if (this.reloading > 0 || this.cool > 0) return;
    this.holding = true;
    this.holdAge = 0;
    this.sound.play("scope");
    this.world.beginAim(x, y);
    this.stick = y >= this.world.h * 0.73 ? { x, y, dx: 0, dy: 0 } : null;
  }
  drag(x, y, dx, dy) {
    if (!this.holding || this.ending) return;
    if (this.level.type === "trace") {
      this.carve(x, y);
      return;
    }
    if (this.level.type !== "run") {
      if (this.stick) {
        const r = clamp(this.world.w * 0.11, 38, 67),
          sx = x - this.stick.x,
          sy = y - this.stick.y,
          scale = 1 / Math.max(r, Math.hypot(sx, sy));
        this.stick.dx = sx * scale;
        this.stick.dy = sy * scale;
      } else this.world.pan(dx, dy, this.data.settings.sensitivity);
    }
  }
  carve(x, y) {
    if (!this.tracing || this.ending) return;
    const from = this.pathPos || { x, y },
      dist = Math.hypot(x - from.x, y - from.y);
    const steps = Math.max(1, Math.ceil(dist / 5)),
      r = this.traceLayout().r;
    for (let j = 1; j <= steps; j++) {
      const xx = from.x + ((x - from.x) * j) / steps,
        yy = from.y + ((y - from.y) * j) / steps;
      const idx = this.traceStep,
        next = this.tracePoint(idx + 1),
        cur = this.tracePoint(idx);
      if (Math.hypot(xx - next.x, yy - next.y) < Math.max(9, r * 0.08)) {
        this.traceStep++;
        if (this.traceStep % 4 === 0) this.sound.play("scratch");
        if (this.traceStep >= this.path.length - 1) {
          this.hits = 1;
          this.progress = 1;
          this.end(true, "糖饼完整脱模");
          break;
        }
      } else if (Math.hypot(xx - cur.x, yy - cur.y) > Math.max(20, r * 0.22)) {
        this.scrapes++;
        this.cancel();
        this.sound.play("scratch");
        if (this.scrapes >= 3) this.end(false, "糖饼裂开了");
        else this.speak("偏离刻痕，回到亮点继续");
        break;
      }
    }
    this.progress = this.traceStep / (this.path.length - 1);
    this.pathPos = { x, y };
  }
  cancel() {
    this.holding = false;
    this.stick = null;
    this.tracing = false;
    this.pathPos = null;
    this.autoAge = 0;
  }
  release() {
    if (!this.holding || this.ending) return;
    if (["run", "trace"].includes(this.level.type)) {
      this.cancel();
      return;
    }
    this.fire();
    this.cancel();
  }
  fire() {
    const w = this.world,
      l = this.level;
    if (w.aim < 0.5) w.pose(0.26, true);
    const cross = w.cross();
    this.shots++;
    this.ammo--;
    this.sound.play("shot");
    this.flash = 0.13;
    this.cool = 0.48;
    w.kick = 1;
    if (this.data.settings.vibrate && navigator.vibrate) navigator.vibrate(24);
    let target = null,
      wrong = false,
      precise = false;
    if (l.type === "rope") {
      const q = w.project(w.locate(w.knot)),
        size = Math.max(14, w.h * (0.012 + 0.021 * w.aim));
      if (Math.hypot(cross.x - q.x, cross.y - q.y) < size) target = w.knot;
    } else {
      const hits = [];
      for (const p of w.people) {
        if (p.dead) continue;
        const q = w.screen(p),
          wide = Math.max(8, q.height * 0.214),
          horizontal = (cross.x - q.x) / wide;
        if (
          q.visible &&
          Math.abs(horizontal) < 1 &&
          cross.y >= q.top - q.height * 0.03 &&
          cross.y <= q.feet + 3
        )
          hits.push({
            p,
            d:
              Math.abs(horizontal) + (Math.abs(cross.y - q.y) / q.height) * 0.2,
            depth: p.g.position.distanceTo(w.eye),
            precise: cross.y < q.top + q.height * 0.23,
          });
      }
      hits.sort((a, b) => a.depth - b.depth || a.d - b.d);
      if (hits.length) {
        target = hits[0].p.target ? hits[0].p : null;
        wrong = !target;
        precise = hits[0].precise;
      }
    }
    if (target) {
      this.hits++;
      this.sound.play("hit");
      this.tag(cross, true);
      if (l.type === "rope") {
        const side = this.ropeSide;
        this.ropeSide = -side;
        w.fallingSide = side;
        w.ropeDrop = 0.8;
        const p = w.people.find((p) => !p.dead && Math.sign(p.baseX) === side);
        if (p) p.dead = true;
        this.speak("绳结已断");
        this.sound.play("scratch");
      } else {
        target.dead = true;
        w.target(target, false);
        this.speak(
          (precise ? "精准命中 · " : "") + "选手 " + target.id + " 已淘汰",
        );
        if (l.type === "bridge") {
          const tile =
            w.tiles[(13 - this.bridgeIndex) * 2 + (this.bridgeIndex % 2)];
          if (tile) {
            tile.visible = false;
            w.shatter(tile.position.x, tile.position.y, tile.position.z);
          }
          this.sound.play("glass");
          this.bridgeIndex++;
          this.bridgeAge = 0;
          this.time = l.time;
        } else this.nextFocus();
      }
      if (this.hits >= l.goal) this.end(true, "任务完成");
    } else {
      this.tag(cross, false);
      if (wrong) {
        this.errors++;
        this.speak("误击 · 认准红色标记");
        if (l.type === "hard" || this.errors >= 3)
          this.end(false, "误击次数已达上限");
      } else this.speak("未命中", 0.65);
    }
    if (this.ammo <= 0 && !this.ending) {
      this.reloading = Math.max(1.05, 2.08 - this.data.reload * 0.23);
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
      const a = this.tracePoint(this.traceStep),
        b = this.tracePoint(this.traceStep + 1);
      if (!this.holding) this.press(a.x, a.y);
      this.carve(b.x, b.y);
      return;
    }
    const p = this.active();
    if (!p) {
      this.cancel();
      return;
    }
    if (this.cool || this.reloading) return;
    this.autoAge += dt;
    if (this.autoAge < 0.49) return;
    if (!this.holding) this.press(this.world.w * 0.5, this.world.h * 0.85);
    this.world.angles(this.world.locate(p));
    if (this.autoAge > 1.08 && this.world.aim > 0.97) this.release();
  }
  update(dt) {
    if (this.ended) return;
    this.elapsed += dt;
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
      this.ending.wait -= dt;
      if (this.ending.wait <= 0) {
        this.ended = true;
        this.finish(this.ending);
        return;
      }
    } else {
      this.auto(dt);
      if (k === "bridge") {
        this.bridgeAge += dt;
        if (this.bridgeAge >= 1.08) this.targets();
      }
      if (k === "light" || k === "run") {
        this.phase += dt;
        if (this.phase >= (this.red ? (k === "run" ? 2.1 : 3.6) : 4.35)) {
          this.red = !this.red;
          this.phase = 0;
          this.redGrace = this.red ? 0.29 : 0;
          this.sound.play(this.red ? "red" : "green");
          this.targets();
        }
        this.redGrace = Math.max(0, this.redGrace - dt);
      }
      if (k === "run" && this.holding) {
        if (this.red && !this.redGrace) this.end(false, "红灯时移动了");
        else if (!this.red) {
          this.progress = Math.min(
            1,
            this.progress + dt * (l.id === 12 ? 0.082 : 0.094),
          );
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
      if (l.time && (k !== "bridge" || this.bridgeAge >= 1.08)) {
        const last = Math.ceil(this.time);
        this.time = Math.max(0, this.time - dt);
        if (last !== Math.ceil(this.time) && this.time < 4 && this.time > 0)
          this.sound.play("tick");
        if (this.time <= 0)
          this.end(false, k === "bridge" ? "选手已逃过判定" : "执勤时间已到");
      }
    }
    if (this.stick && this.holding && !this.data.settings.auto) {
      const { dx, dy } = this.stick;
      this.world.pan(
        dx * dt * this.world.h * 0.72,
        dy * dt * this.world.h * 0.72,
        this.data.settings.sensitivity,
      );
    }
    this.world.update(dt, this);
    this.draw();
    this.ui();
  }
  ui() {
    const k = this.level.type;
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el.textContent !== v) el.textContent = v;
    };
    set(
      "round-label",
      String(this.level.id + 1).padStart(2, "0") + "  ·  " + this.level.name,
    );
    set(
      "ammo",
      ["trace", "run"].includes(k)
        ? ""
        : this.reloading
          ? "换弹中…"
          : "弹量  " + this.ammo + " / " + this.maxAmmo,
    );
    set(
      "timer",
      this.level.time
        ? "00:" + String(Math.ceil(this.time)).padStart(2, "0")
        : "",
    );
    let goal = "已完成  " + this.hits + " / " + this.level.goal;
    if (k === "run" || k === "trace")
      goal =
        (k === "run" ? "终点进度  " : "刻痕进度  ") +
        Math.round(this.progress * 100) +
        "%";
    if (k === "light" || k === "run")
      goal = (this.red ? "红灯 · 停" : "绿灯 · 行") + "　" + goal;
    if (k === "bridge" && !this.active() && this.hits < this.level.goal)
      goal = "选手正在跳跃　" + this.hits + " / " + this.level.goal;
    set("goal", goal);
    set(
      "instruction",
      this.data.settings.auto
        ? "自动玩已开启"
        : this.holding && !["trace", "run"].includes(k)
          ? "拖动微调 · 松手开火"
          : hints[k],
    );
    set("callout", this.noteTime > 0 ? this.note : "");
  }
  drawCookie() {
    const c = this.c,
      { w, h } = this.world,
      { x, y, r } = this.traceLayout();
    c.fillStyle = "#231a14b8";
    c.fillRect(0, 0, w, h);
    const circle = (rad, color) => {
      c.beginPath();
      c.arc(x, y, rad, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    };
    circle(r * 1.49, "#777977");
    circle(r * 1.46, "#e1ded1");
    circle(r * 1.41, "#918f82");
    circle(r * 1.37, "#92652f");
    const gold = c.createRadialGradient(
      x - r * 0.3,
      y - r * 0.4,
      r * 0.1,
      x,
      y,
      r * 1.37,
    );
    gold.addColorStop(0, "#f1c478");
    gold.addColorStop(0.73, "#dcaa59");
    gold.addColorStop(1, "#bd843f");
    circle(r * 1.34, gold);
    for (let i = 0; i < 240; i++) {
      const a = i * 2.39996,
        d = Math.sqrt((i + 0.5) / 240) * r * 1.29;
      c.fillStyle = i % 3 ? "#9c682a3a" : "#ffdc923f";
      c.beginPath();
      c.arc(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        1 + (i % 3) * 0.52,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
    const line = (end, color, width) => {
      c.beginPath();
      for (let i = 0; i <= end; i++) {
        const p = this.tracePoint(i);
        if (i) c.lineTo(p.x, p.y);
        else c.moveTo(p.x, p.y);
      }
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineJoin = "round";
      c.stroke();
    };
    line(this.path.length - 1, "#9c682a", 5);
    line(this.path.length - 1, "#edbc70", 2);
    line(this.traceStep, "#5e442e", 4);
    const q = this.tracePoint(this.traceStep);
    c.beginPath();
    c.arc(q.x, q.y, 7 + Math.sin(this.elapsed * 5), 0, Math.PI * 2);
    c.fillStyle = "#fff3c3";
    c.fill();
    c.strokeStyle = "#78562f";
    c.lineWidth = 2;
    c.stroke();
  }
  draw() {
    const c = this.c,
      w = this.world,
      { width: ww, height: hh } = this.overlay;
    c.clearRect(0, 0, ww, hh);
    if (this.level.type === "trace") {
      this.drawCookie();
      return;
    }
    const drawLabel = (p, txt) => {
      if (!p.visible || p.x < 0 || p.x > w.w || p.y < 0 || p.y > w.h) return;
      c.font =
        "bold " + Math.round(clamp(12 + w.aim * 3, 12, 17)) + "px sans-serif";
      c.textAlign = "center";
      const labelW = c.measureText(txt).width + 12;
      c.fillStyle = "#a5233bea";
      c.fillRect(p.x - labelW / 2, p.y - 19, labelW, 19);
      c.beginPath();
      c.moveTo(p.x - 4, p.y);
      c.lineTo(p.x + 4, p.y);
      c.lineTo(p.x, p.y + 4);
      c.fill();
      c.fillStyle = "white";
      c.fillText(txt, p.x, p.y - 5);
    };
    if (this.level.type === "rope") {
      const q = w.project(w.locate(w.knot));
      drawLabel({ ...q, y: q.y - 11 }, "绳结");
    }
    for (const p of w.people)
      if (p.target && !p.dead) {
        const q = w.screen(p);
        drawLabel({ ...q, y: q.top - 7 }, String(p.id));
        if (this.level.type === "bridge") {
          const tile =
            w.tiles[(13 - this.bridgeIndex) * 2 + (this.bridgeIndex % 2)];
          if (tile) {
            c.beginPath();
            for (const [i, [x, z]] of [
              [0, [-1, -0.87]],
              [1, [1, -0.87]],
              [2, [1, 0.87]],
              [3, [-1, 0.87]],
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
    if (w.aim > 0.025) {
      const { x, y } = w.cross(),
        r = Math.min(w.w * 0.435, w.h * 0.33),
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
      ring(r, "#171b20", Math.max(4, r * 0.053));
      ring(r * 0.973, "#777c75", 1);
      c.strokeStyle = this.data.sight ? "#b82e42" : "#161a1d";
      c.lineWidth = 1.35;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const dx = Math.cos((Math.PI * i) / 2),
          dy = Math.sin((Math.PI * i) / 2);
        c.moveTo(x + dx * 4, y + dy * 4);
        c.lineTo(x + dx * (r + 8), y + dy * (r + 8));
        for (let j = 1; j <= 4; j++) {
          const d = r * (0.19 + j * 0.136);
          c.moveTo(x + dx * d - dy * 3, y + dy * d + dx * 3);
          c.lineTo(x + dx * d + dy * 3, y + dy * d - dx * 3);
        }
      }
      c.stroke();
      if (!this.data.sight)
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.arc(
            x,
            y,
            r * 0.385,
            (i * Math.PI) / 2 + 0.14,
            ((i + 1) * Math.PI) / 2 - 0.14,
          );
          c.lineWidth = 2.1;
          c.stroke();
        }
      c.beginPath();
      c.arc(x, y, 2, 0, Math.PI * 2);
      c.fillStyle = "#d54850";
      c.fill();
      c.restore();
    }
    if (this.stick && this.holding && !this.data.settings.auto) {
      const s = this.stick,
        r = clamp(w.w * 0.11, 38, 67);
      c.lineWidth = 1.5;
      c.strokeStyle = "#ffffff99";
      c.beginPath();
      c.arc(s.x, s.y, r, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = "#ffffff55";
      c.beginPath();
      c.arc(
        s.x + s.dx * r * 0.7,
        s.y + s.dy * r * 0.7,
        r * 0.26,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
    if (this.flash > 0) {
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
