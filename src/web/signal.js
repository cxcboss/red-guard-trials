import { echoRoom } from "./gate.js";
import { Echo, echoLevel } from "./night.js";
import { $, icon, button, divisions } from "./ui/controls.js";

const shapes = ["ring", "noteMid", "noteHigh"];
const names = ["圆环", "菱形", "声波"];
export class SignalRound {
  constructor(run, world, sound, finish) {
    this.level = echoLevel;
    this.data = run.profile;
    this.world = world;
    this.sound = sound;
    this.finish = finish;
    this.echo = new Echo(run.seed, this.data.tour.length === 9 ? 3 : 2);
    this.time = echoLevel.time;
    this.elapsed = this.hitTime = 0;
    this.room = echoRoom(world, this.level);
    $("event-pad").innerHTML =
      '<div id="echo-progress"></div><div class="jump-keys relay">' +
      shapes
        .map((name, i) =>
          button("tone-" + i, icon(name), { id: "key-" + i, name: names[i], disabled: true }),
        )
        .join("") +
      "</div>";
    divisions(3);
    $("guide").hidden = false;
    $("round-label").textContent = echoLevel.name;
    $("mode").textContent = "零点 04";
    $("ammo").textContent = $("callout").textContent = $("instruction").textContent = "";
    this.resize();
    this.ui();
    this.draw();
  }
  // The physical pads, touch keys and number keys use the same input path.
  press(x, y) {
    const scale = Math.min(this.world.h / 2.26, this.world.w / 1.68);
    const dx = (x - this.world.w * 0.5) / scale,
      dy = (y - this.world.h * 0.5) / scale;
    const i = 1 + Math.round(dx / 0.408);
    if (Math.hypot(dx - (i - 1) * 0.408, dy) < 0.19) this.select(i);
  }
  release() {}
  cancel() {}
  drag() {}
  select(i) {
    if (this.ending || this.ended) return;
    const action = this.echo.input(i);
    if (!action) return;
    this.hitTime = 0.23;
    this.hit = i;
    if (action === "loss") this.end(false, "信号中断");
    else if (action === "again") {
      this.sound.play("warning");
      this.hit = -1;
      this.echo.age = -1.1;
    } else {
      this.sound.play("signal", i);
      if (action === "win") this.end(true, "信号接通");
      if (action === "next") this.echo.age = -0.93;
    }
    this.ui();
    this.draw();
  }
  end(win, reason) {
    this.ending = { win, reason, age: 0 };
    this.sound.play(win ? "win" : "lose");
  }
  resize() {
    $("feedback").width = this.world.w;
    $("feedback").height = this.world.h;
    this.room.resize();
    this.needsRender = true;
  }
  update(dt) {
    if (this.ended) return;
    this.hitTime = Math.max(0, this.hitTime - dt);
    if (this.ending) {
      this.ending.age += dt;
      if (this.ending.age >= 0.84) {
        this.ended = true;
        this.finish(this.ending);
        return;
      }
    } else {
      this.elapsed += dt;
      this.time = Math.max(0, this.level.time - this.elapsed);
      const note = this.echo.tick(dt);
      if (note !== undefined) this.sound.play("signal", note);
      if (!this.time) this.end(false, "信号超时");
    }
    this.ui();
    this.draw();
  }
  draw() {
    const lit = this.hitTime ? this.hit : this.echo.lit;
    const f = this.ending?.win ? Math.min(1, this.ending.age / 0.81) : 0;
    if (this.lastFrame === lit && !f && !this.needsRender) return;
    this.lastFrame = lit;
    this.needsRender = false;
    this.room.flash(lit, f * f * (3 - 2 * f));
    this.world.render();
  }
  ui() {
    const e = this.echo;
    const active = e.ready && !this.ending;
    const sec = Math.ceil(this.time);
    const key = [
      sec,
      e.wave,
      e.index,
      e.lit,
      active,
      e.misses,
      !!this.ending,
      this.hitTime ? this.hit : -1,
    ].join(",");
    if (this.key === key) return;
    this.key = key;
    $("guide").dataset.state = active ? "go" : "wait";
    $("timer").textContent = "00:" + String(sec).padStart(2, "0");
    $("timer").classList.toggle("urgent", sec <= 5);
    $("goal").textContent =
      (this.ending ? this.ending.reason : active ? "按序点亮" : "记住亮灯") +
      " · " +
      Math.min(3, e.wave + 1) +
      "/3";
    $("meter").style.setProperty("--progress", String(e.wave / 3));
    $("instruction").textContent =
      e.misses && !this.ending ? (e.lives - e.misses === 1 ? "最后一次机会" : "再听一次") : "";
    const notes = e.waves[e.wave] || [];
    $("echo-progress").innerHTML = notes
      .map((_, i) => '<i class="' + (i < e.index ? "done" : "") + '"></i>')
      .join("");
    for (let i = 0; i < 3; i++) {
      const key = $("key-" + i);
      key.disabled = !active;
      key.dataset.lit = (this.hitTime ? this.hit : e.lit) === i;
    }
  }
}
