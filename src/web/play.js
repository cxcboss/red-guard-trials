import { nightLevel } from "./night.js";
import { Round } from "../round.js";
import { levels } from "../campaign.js";
import { scoreToPass } from "./session.js";
import { prepareContest, act, advanceContest } from "./contests.js";
import { $, button, icon, divisions } from "./ui/controls.js";

export function webLevel(id, tour = false) {
  const level = levels[id];
  return {
    ...level,
    freezeResultTime: true,
    ...(["bridge", "light", "sugar"].includes(level.type) ? { goal: 9 } : {}),
    ...(level.type === "light" ? { rounds: [2, 3, 4], phases: [3.2, 2.85, 2.55] } : {}),
    ...(level.type === "run"
      ? { phases: [3.2, 2.45, 2.85, 1.92, 2.4], stops: [1.55, 1.15, 1.86, 1.35], warning: 0.46 }
      : {}),
    ...(level.type === "hard" && tour ? { fixedGoal: true, goal: 6 } : {}),
    time: level.type === "bridge" ? 32 : level.type === "rope" ? 22 : level.time,
    startOnPress: ["tutorial", "run", "bonus", "trace", "hard"].includes(level.type),
    minimumScore: level.type === "bonus" ? (tour ? 5 : scoreToPass) : 0,
    markGrooves: level.type === "trace",
  };
}

function text(id, next) {
  const el = $(id);
  if (el.textContent !== next) el.textContent = next;
}
function clock(seconds) {
  const n = Math.ceil(seconds);
  return [Math.floor(n / 60), n % 60].map((v) => String(v).padStart(2, "0")).join(":");
}

export function objective(r) {
  const { level: l, hits, holding, waitingStart, reloading, red, preparingRed } = r;
  let goal = hits + " / " + l.goal,
    cue = "",
    ratio = hits / l.goal;
  let state = "";
  const kind = l.type;
  const lights = preparingRed ? "准备停下" : red ? "红灯" : "绿灯";
  switch (kind) {
    case "tutorial":
      goal = "判定 " + goal;
      if (waitingStart || !r.shots) cue = "按住对准红标";
      break;
    case "bridge":
      ratio = hits / 9;
      goal = (r.memory?.preview ? "记住路线" : "选择落点") + " · " + hits + " / 9";

      break;
    case "light":
      state = preparingRed ? "wait" : red ? "stop" : "go";
      if (red && r.violators.size) cue = "选红标";
      ratio = Math.min(1, (r.lightPhaseIndex + (red && !r.violators.size ? 1 : 0)) / 3);
      goal = lights + " · " + (r.lightPhaseIndex + 1) + "/3";
      break;
    case "sugar":
      goal = "判定 " + hits + " / " + r.required;
      ratio = hits / r.required;
      cue = r.violators.size && !hits ? "选红标" : "";
      break;
    case "rope":
      ratio = (r.tug?.points || 0) / 5;
      goal = "拉回 " + (r.tug?.points || 0) + "/5";
      if (r.tug?.misses) goal += " · 失误 " + r.tug.misses + "/3";
      cue = r.tug?.surge ? "完美拉两格" : !r.tug?.points ? "点中金区" : "";
      break;
    case "run":
      state = preparingRed ? "wait" : red ? "stop" : "go";
      goal =
        (red || preparingRed ? "松手停下" : holding ? "前进" : "按住前进") +
        " · " +
        Math.round(r.progress * 100) +
        "%";

      ratio = r.progress;
      break;
    case "bonus":
      goal = "得分 " + hits + (hits >= l.minimumScore ? "" : " / " + l.minimumScore);
      cue = !holding && !hits ? "按住并拖动" : "";
      ratio = hits / l.minimumScore;
      if (r.combo > 1) cue = "连中 " + r.combo;
      break;
    case "trace":
      goal = "刻痕 " + r.tin.count + " / 25";
      ratio = r.progress;
      if (r.pressure > 0.15) {
        state = "stop";
        cue = "受压，松手";
      } else if (waitingStart || !r.tin.count) cue = "沿" + (r.tin.name || "星形") + "刻痕滑动";
      break;
    case "hard":
      goal = "拦截 " + goal;
      cue = hits ? "" : "守住绿线";
      break;
  }
  if (!["run", "trace", "bonus"].includes(kind)) {
    if (reloading) cue = "";
    else if (holding && !r.shots) cue = "松手确认";
  }
  return {
    goal,
    cue: r.data.settings.auto || r.ending ? "" : cue,
    state,
    ratio: Math.min(1, Math.max(0, ratio)),
  };
}

export class WebRound extends Round {
  constructor(run, world, sound, finish) {
    const base = webLevel(run.id, run.tour);
    super(run.night ? nightLevel(run, base) : base, world, sound, run.profile, $("feedback"), finish);
    this.challenge = run.challenge;
    this.night = run.night;
    this.step = run.step;
    this.tour = run.tour;
    this.stage = run.stage;
    this.boosts = this.boost = this.strokes = this.combo = this.longest = 0;
    this.lastPoint = -10;
    if (this.level.type === "light") this.guardSeconds = 14;
    if (this.tin)
      this.tin.setPattern(
        run.night
          ? this.level.pattern
          : run.tour
            ? 0
            : run.challenge
              ? run.challenge.day % 3
              : (run.profile.completed[7]?.wins || 0) % 3,
      );
    prepareContest(this);
    divisions(
      { run: 10, rope: 5, light: 3, sugar: 9, trace: 5, bonus: this.level.minimumScore }[
        this.level.type
      ] ?? this.level.goal,
    );
    const pad = $("event-pad");
    pad.innerHTML = this.tug
      ? '<div class="tug-track"><span id="zone"></span><i id="needle"></i></div>'
      : this.memory
        ? '<div id="steps"></div><div class="jump-keys">' +
          button("left", icon("next") + "左跳", { id: "left", name: "左跳" }) +
          (this.recall
            ? button("recall", icon("eye"), { id: "recall", name: "回看一次", cls: "icon-button" })
            : "") +
          button("right", "右跳" + icon("next"), { id: "right", name: "右跳" }) +
          "</div>"
        : "";
    this.required = this.world.people.filter((p) => p.cookieFails).length;
    if (this.level.type === "sugar") {
      // Three waves of three, each with a shorter interval. The last
      // reveal is always a judged player, so nobody waits after the last input.
      const order = [...world.people].sort((a, b) => a.cookieDue - b.cookieDue);
      const waves = [1.2, 4.3, 7.4, 11.3, 13.9, 16.5, 20, 22, 24];
      order.forEach((p, i) => {
        p.cookieFails = i % 2 === 1;
        p.cookieDue = waves[Math.floor(i / 2)] - (p.cookieFails ? 0 : 0.35);
      });
      this.required = waves.length;
      this.time = 38;
    }
    this.ui();
  }
  replay() {
    if (!this.recall || !this.memory?.ready) return;
    this.recall = false;
    this.memory.age = this.memory.duration - 1.35;
    this.sound.play("tap");
    this.ui();
  }
  contestInput(lane) {
    act(this, lane);
    this.ui();
  }
  press(x, y, t) {
    if (this.memory || this.tug) {
      this.contestInput(x < this.world.w / 2 ? 0 : 1);
      return;
    }
    if (this.tin && !this.holding) this.strokes++;
    if (this.level.type === "run") {
      if (this.waitingStart) this.sound.play("green");
      else if (
        !this.red &&
        this.phase < (this.data.tour?.length >= 3 ? 0.56 : 0.42) &&
        this.startedPhase !== this.lightPhaseIndex
      ) {
        this.boosts++;
        this.boost = 1.15;
        this.speak("加速 × " + this.boosts, 0.65);
        this.sound.play("boost");
      }
      if (!this.red) this.startedPhase = this.lightPhaseIndex;
    }
    super.press(x, y, t);
  }
  resolveShot(contact, cross) {
    const previous = this.hits;
    super.resolveShot(contact, cross);
    if (this.level.type === "bonus" && this.hits === previous) this.combo = 0;
    if (this.level.type === "bonus" && this.hits > previous) {
      this.combo = this.elapsed - this.lastPoint < 1.85 ? this.combo + 1 : 1;
      this.lastPoint = this.elapsed;
      this.longest = Math.max(this.longest, this.combo);
      this.speak(this.combo > 1 ? this.combo + " 连中" : "+1", 0.52);
    }
  }
  release(t) {
    if (
      this.holding &&
      !["run", "trace", "bonus"].includes(this.level.type) &&
      t - this.holdStart <= 200 &&
      !this.shots
    )
      this.speak("按住稍久再松手", 0.85);
    super.release(t);
  }
  draw() {
    if (this.memory || this.tug) {
      if (!this.world.simulationOnly) this.c.clearRect(0, 0, this.world.w, this.world.h);
      return;
    }
    super.draw();
  }
  update(dt) {
    if (this.memory || this.tug) {
      if (!this.ended) advanceContest(this, dt);
      return;
    }
    if (
      this.level.type === "trace" &&
      (!this.pathPos || !this.tin.inside(this.pathPos, this.traceLayout()))
    )
      this.pressure = Math.max(0, this.pressure - dt * 1.8);
    if (this.combo && this.elapsed - this.lastPoint >= 1.85) this.combo = 0;
    this.boost = Math.max(0, this.boost - dt);
    const warning = this.preparingRed;
    super.update(dt);
    if (!warning && this.preparingRed) this.sound.play("warning");
    this.ready = true;
  }
  drawMarker(p, txt) {
    const c = this.c;
    const x = Math.round(p.x),
      y = Math.round(p.y);
    const compact = this.level.type === "bonus" || (this.level.type === "rope" && txt !== "绳结");
    c.save();
    c.fillStyle = "#a42233";
    c.strokeStyle = "#fff3dc";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x - 5, y - 7);
    c.lineTo(x + 5, y - 7);
    c.lineTo(x, y);
    c.closePath();
    c.fill();
    if (compact) c.stroke();
    else {
      c.font = "600 12px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const width = Math.ceil(c.measureText(txt).width) + 12;
      c.beginPath();
      if (c.roundRect) c.roundRect(x - width / 2, y - 26, width, 20, 6);
      else c.rect(x - width / 2, y - 26, width, 20);
      c.fill();
      c.fillStyle = "#ffffff";
      c.fillText(txt, x, y - 15);
    }
    c.restore();
  }
  ui() {
    if (this.world.simulationOnly) return;
    const { level: l, challenge, cinematic, data } = this;
    const k = l.type;
    if (k === "sugar" && !this.required) return;
    const { goal, cue, ratio, state } = objective(this);
    const timed = l.time;
    if (this.tug) {
      const t = this.tug;
      if (this.band !== t.target || this.zoneSize !== t.radius) {
        this.band = t.target;
        this.zoneSize = t.radius;
        $("zone").style.left = 100 * (t.target - t.radius) + "%";
        $("zone").style.width = 200 * t.radius + "%";
        // Keep the center stripe aligned with the exact perfect interval as
        // the outer tolerance shrinks from one exchange to the next.
        $("zone").style.setProperty("--center", 5.5 / t.radius + "%");
        $("zone").classList.toggle("surge", t.surge);
      }
      $("needle").style.transform = "translateX(" + t.cursor * 100 + "%)";
      const rest = String(t.cool > 0 || !!this.ending);
      if ($("event-pad").dataset.rest !== rest) $("event-pad").dataset.rest = rest;
    }
    if (this.memory) {
      const m = this.memory;
      const key = [m.preview, m.start, m.step, m.ready, !!this.ending, data.settings.auto].join();
      if (this.stepKey !== key) {
        this.stepKey = key;
        $("steps").innerHTML = m.cue
          .map(
            (l, i) =>
              '<span class="' +
              (m.start + i < m.step ? "passed" : m.start + i === m.step ? "current" : "") +
              '">' +
              (m.start + i < m.step ? icon("check") : m.preview ? (l ? "→" : "←") : "·") +
              "</span>",
          )
          .join("");
        if ($("recall"))
          $("recall").disabled = !this.recall || !m.ready || !!this.ending || data.settings.auto;
        $("left").disabled = $("right").disabled = !m.ready || !!this.ending || data.settings.auto;
      }
    }
    text("round-label", cinematic ? "" : l.name);
    text(
      "mode",
      cinematic
        ? ""
        : this.night
          ? "零点 0" + (this.step + 1)
          : this.tour
            ? "0" + (this.stage + 1)
            : challenge
              ? "每日 " + (challenge.step + 1) + "/3"
              : data.settings.auto
                ? "自动玩"
                : "",
    );
    text(
      "ammo",
      cinematic || ["trace", "run", "bonus", "rope", "bridge"].includes(k)
        ? ""
        : this.reloading
          ? "补充中 " + this.reloading.toFixed(1) + "s"
          : "剩余 " + this.ammo + " / " + this.maxAmmo,
    );
    const secs =
      k === "light" && !this.red ? Math.max(0, l.phases[this.lightPhaseIndex] - this.phase) : this.time;
    text("timer", !cinematic && timed ? clock(secs) : "");
    text("goal", goal);
    text("instruction", !cinematic && (this.noteTime <= 0 || this.tug?.surge) ? cue : "");
    text("callout", cinematic || this.noteTime <= 0 ? "" : this.note);
    const node = $("guide");
    if (node.hidden !== Boolean(cinematic)) node.hidden = Boolean(cinematic);
    if (node.dataset.state !== state) node.dataset.state = state;
    const urgent = Boolean(timed && this.time <= 4 && (k !== "light" || this.red));
    if (urgent !== this.urgent) {
      $("timer").classList.toggle("urgent", urgent);
      this.urgent = urgent;
    }
    const progress = Math.round(ratio * 100);
    if (progress !== this.displayProgress) {
      $("meter").style.setProperty("--progress", String(progress / 100));
      this.displayProgress = progress;
    }
  }
}
