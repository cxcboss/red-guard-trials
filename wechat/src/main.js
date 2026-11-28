import { World } from "../../src/world.js";
import { Round } from "../../src/round.js";
import { Sound } from "../../src/audio.js";
import { levels, load, save, isLevelAvailable } from "../../src/campaign.js";
import {
  settleRound,
  purchaseUpgrade,
  equipUniform,
  claimReward,
} from "../../src/progression.js";
import { Interface } from "./interface.js";
import { screenOverlay } from "./compositor.js";
import {
  surface,
  newCanvas,
  measureWindow,
  devicePixelRatio,
  localStorage,
} from "./host.js";

function boot() {
  const data = load(localStorage);
  const sound = new Sound(data.settings);
  const world = new World(surface);
  const hudCanvas = newCanvas();
  const ui = new Interface(hudCanvas);
  const paint = screenOverlay(world.renderer, hudCanvas);
  const updateHud = (key, value) => ui.setHud(key, value);
  let round = null,
    page = "",
    contact = null,
    hidden = false,
    dirty = true,
    last,
    frame = null,
    result = null,
    reward = 0,
    interrupted = false,
    audioUnlocked = false;

  function size() {
    measureWindow();
    world.resize();
    if (round) round.resize();
    else {
      hudCanvas.width = Math.round(world.w * devicePixelRatio);
      hudCanvas.height = Math.round(world.h * devicePixelRatio);
      ui.c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      world.homePose(0);
    }
    dirty = true;
  }
  function open(next) {
    page = next;
    contact = null;
    ui.pageIndex = 0;
    dirty = true;
  }
  function lobby() {
    round = null;
    result = null;
    world.lobby(data.skin);
    open("");
  }
  function finish(outcome) {
    if (result) return;
    result = outcome;
    reward = settleRound(data, round, outcome.win);
    save(data, localStorage);
    open("result");
  }
  function start() {
    open("");
    result = null;
    ui.values = Object.create(null);
    round = new Round(
      levels[data.selected],
      world,
      sound,
      data,
      hudCanvas,
      finish,
      updateHud,
    );
    if (["light", "run"].includes(round.level.type)) sound.play("green");
  }
  function pause() {
    if (!round || round.ended || page) return;
    round.cancel();
    sound.quiet();
    open("pause");
  }
  function unlockAudio() {
    if (interrupted) return;
    sound.unlock();
    audioUnlocked = true;
  }
  function act(action) {
    unlockAudio();
    sound.play("tap");
    dirty = true;
    if (action === "start") return start();
    if (action === "home") return lobby();
    if (action === "pause") return pause();
    if (action === "close" || action === "resume") return open("");
    if (action === "retry") {
      data.selected = round.level.id;
      save(data, localStorage);
      return start();
    }
    if (["settings", "missions", "gear", "levels"].includes(action))
      return open(action);
    if (action === "previous" || action === "more") {
      ui.pageIndex += action === "more" ? 1 : -1;
      return;
    }
    const [kind, key] = action.split("-");
    if (action === "slower" || action === "faster") {
      const value =
        Math.round(data.settings.sensitivity * 100) +
        (action === "faster" ? 5 : -5);
      data.settings.sensitivity = Math.max(55, Math.min(160, value)) / 100;
    } else if (kind === "set") {
      data.settings[key] = !data.settings[key];
      if (key === "auto") round?.cancel();
      sound.sync();
    } else if (kind === "level") {
      const id = Number(key);
      if (!isLevelAvailable(data, id)) return;
      data.selected = id;
      open("");
    } else if (kind === "up") {
      if (purchaseUpgrade(data, key)) sound.play("coin");
    } else if (kind === "skin") {
      if (equipUniform(data, Number(key))) world.lobby(data.skin);
    } else if (kind === "sight") {
      data.sight = 1 - data.sight;
    } else if (kind === "claim") {
      if (claimReward(data, key)) sound.play("coin");
    }
    save(data, localStorage);
  }
  function now(event) {
    return Number.isFinite(event.timeStamp) ? event.timeStamp : Date.now();
  }
  function point(t) {
    return { x: t.clientX ?? t.pageX, y: t.clientY ?? t.pageY };
  }
  function activeTouch(list) {
    return Array.from(list || []).find((t) => t.identifier === contact?.id);
  }
  wx.onTouchStart((e) => {
    if (hidden || contact) return;
    const t = e.changedTouches?.[0] || e.touches?.[0];
    if (!t) return;
    const { x, y } = point(t),
      control = ui.hit(x, y);
    contact = { id: t.identifier, control: control?.action, game: false };
    if (!control && round && !page && !data.settings.auto) {
      unlockAudio();
      round.press(x, y, now(e));
      contact.game = true;
    }
  });
  wx.onTouchMove((e) => {
    const t = activeTouch(e.changedTouches || e.touches);
    if (!t || !contact.game || !round || page) return;
    const { x, y } = point(t);
    round.drag(x, y);
  });
  wx.onTouchEnd((e) => {
    const t = activeTouch(e.changedTouches);
    if (!t || !contact) return;
    const { x, y } = point(t);
    const finished = contact;
    contact = null;
    if (finished.control && ui.hit(x, y)?.action === finished.control)
      act(finished.control);
    else if (finished.game && !page) round?.release(now(e));
  });
  wx.onTouchCancel((e) => {
    if (
      !contact ||
      (e.changedTouches?.length && !activeTouch(e.changedTouches))
    )
      return;
    contact = null;
    round?.cancel();
  });
  function tick(time) {
    frame = null;
    if (hidden) return;
    const dt =
      last === undefined
        ? 0
        : Math.min(0.07, Math.max(0, (time - last) / 1000));
    last = time;
    const active = !page;
    if (active) {
      if (round) round.update(dt);
      else world.update(dt, null);
    }
    if (page && dirty) world.render();
    if (active || dirty) {
      const changed = dirty || (active && !!round);
      if (changed) ui.paint({ world, round, page, data, reward, result });
      paint(changed);
      dirty = false;
    }
    if (!interrupted) sound.update(page ? "pause" : round ? "round" : "home");
    frame = requestAnimationFrame(tick);
  }
  function resumeFrames() {
    last = undefined;
    dirty = true;
    if (frame === null && !hidden) frame = requestAnimationFrame(tick);
  }
  wx.onHide(() => {
    hidden = true;
    contact = null;
    round?.cancel();
    if (round && !page) pause();
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
    sound.quiet();
    sound.suspend();
    save(data, localStorage);
  });
  wx.onShow(() => {
    hidden = false;
    if (audioUnlocked && !interrupted) sound.unlock();
    resumeFrames();
  });
  wx.onAudioInterruptionBegin?.(() => {
    interrupted = true;
    sound.quiet();
    sound.suspend();
  });
  wx.onAudioInterruptionEnd?.(() => {
    interrupted = false;
    if (!hidden && audioUnlocked) sound.unlock();
  });
  wx.onWindowResize?.(() => size());
  surface.addEventListener("webglcontextlost", (e) => {
    e?.preventDefault?.();
    pause();
  });
  surface.addEventListener("webglcontextrestored", () => {
    size();
    resumeFrames();
  });
  wx.setPreferredFramesPerSecond?.(60);
  lobby();
  size();
  resumeFrames();
}

try {
  boot();
} catch (error) {
  console.error("小游戏启动失败", error);
  wx.showModal({
    title: "无法打开游戏",
    content: "请检查微信是否支持当前三维画面，重新进入再试。",
    showCancel: false,
  });
}
