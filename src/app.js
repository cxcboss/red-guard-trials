import { rankOf, beginNight, finishNight, echoLevel } from "./web/night.js";
import { SignalRound } from "./web/signal.js";
import { archivePanel, nightResults } from "./web/ui/night.js";
import { GameAudio } from "./web/mix.js";
import { levels, isLevelAvailable, storageKey } from "./campaign.js";
import { setGuardUniform } from "./models.js";
import { wardrobe } from "./uniforms.js";
import { purchaseUpgrade, equipUniform, claimReward } from "./progression.js";
import { WebWorld } from "./web/studio.js";
import { WebRound } from "./web/play.js";
import { createClock } from "./web/clock.js";
import { beginRun, dailyState, finishRun, openProfile, save } from "./web/session.js";
import { $, icon, Dialog, balance } from "./web/ui/controls.js";
import { initLobby, levelGrid, tourGrid, refreshWallet, renderBoard } from "./web/ui/lobby.js";
import {
  gearPanel,
  missionsPanel,
  recordsPanel,
  resultsPanel,
  settingsPanel,
  skinStatus,
  uniformPanel,
} from "./web/ui/sheets.js";

import { openStage, order, nextStage } from "./web/tour.js";
const data = openProfile();
let stage = nextStage(data);
const sound = new GameAudio(data.settings);
let world, dialog, clock, round, run;
let night = false,
  daily = false,
  pointer = null,
  nextRoundDelay = 0;
let noticeTimer,
  resizeFrame,
  midnight,
  saveFailed = false;

function notify(message) {
  clearTimeout(noticeTimer);
  $("notice").textContent = message;
  $("notice").hidden = false;
  noticeTimer = setTimeout(() => {
    $("notice").hidden = true;
  }, 2500);
}
function persist() {
  const written = save(data);
  if (!written && !saveFailed) notify("无法保存，仅本次有效");
  saveFailed = !written;
}
function refreshDay() {
  clearTimeout(midnight);
  const next = new Date();
  next.setHours(24, 0, 0, 0);
  midnight = setTimeout(refreshDay, Math.max(1000, next.getTime() - Date.now() + 100));
  if (daily && !round) {
    renderBoard(data, daily, stage, night);
    if (dialog.page !== "skins") world.framePortrait();
  }
}
function refreshBoard() {
  refreshWallet(data);
  renderBoard(data, daily, stage, night);
}
function closePanel(focus = true) {
  const fitting = dialog.page === "skins";
  dialog.hide(focus);
  sound.setState(round?.waitingStart ? "waiting" : "playing");
  if (fitting) {
    $("home").removeAttribute("aria-hidden");
    setGuardUniform(world.hero, data.skin);
    world.setUniformPreview(null);
  }
  clock.reset();
  clock.arm();
}
function home() {
  if (round) {
    sound.quiet();
    sound.enter();
  }
  round = run = null;
  pointer = null;
  closePanel(false);
  $("home").hidden = false;
  $("game").hidden = true;
  refreshBoard();
  world.lobby(data.skin, rankOf(data));
  clock.reset();
  clock.arm();
}
function start(automatic = false) {
  const next = night ? beginNight(data) : beginRun(data, daily, undefined, stage);
  if (!next && night) return;
  if (!next) {
    daily = false;
    home();
    return;
  }
  if (!document.hidden) sound.unlock();
  sound.quiet();
  sound.play("tap");
  dialog.hide(false);
  $("home").hidden = true;
  $("game").hidden = false;
  const level = next.id === 9 ? echoLevel : levels[next.id];
  $("game").dataset.kind = level.type;
  $("feedback").setAttribute("aria-label", level.name + "操作区");
  pointer = null;
  run = next;
  round =
    level.type === "signal"
      ? new SignalRound(run, world, sound, result)
      : new WebRound(run, world, sound, result);
  if (night) persist();
  sound.enter(round.level, run.stage);
  sound.setState(round.waitingStart && !run.assisted ? "waiting" : "playing");
  $("game").dataset.auto = round.data.settings.auto;
  if (level.type === "light" || (level.type === "run" && round.data.settings.auto)) sound.play("green");
  if (!automatic) {
    clock.reset();
    $("feedback").focus({ preventScroll: true });
  }
  clock.arm();
}
function result({ win, reason }) {
  const outcome = run.night ? finishNight(data, run, round, win) : finishRun(data, run, round, win);
  if (!outcome) return;
  pointer = null;
  persist();
  nextRoundDelay = 3;
  sound.setState("result");
  dialog.show(
    "result",
    round.level.name,
    run.night ? nightResults(run, outcome, reason) : resultsPanel(data, run, round, outcome, reason),
  );
  updateCountdown();
}
function pause() {
  if (!round || dialog.page || round.ending || round.ended) return;
  round.cancel();
  pointer = null;
  sound.quiet();
  sound.setState("pause");
  openPanel("pause");
}
function openPanel(key) {
  switch (key) {
    case "pause":
    case "settings":
      if (key === "settings") sound.setState("settings");
      dialog.show(
        key,
        key === "pause" ? "游戏已暂停" : "设置",
        settingsPanel(data, key === "pause", daily || night || stage !== null),
      );
      break;
    case "skins":
      dialog.show(key, "守卫皮肤", uniformPanel(data));
      $("home").setAttribute("aria-hidden", "true");
      world.previewYaw = -0.22;
      world.setUniformPreview($("skin-turn"));
      wireModel($("skin-turn"));
      break;
    case "archive":
      dialog.show(key, "017 档案", archivePanel(data));
      break;
    case "schedule":
      dialog.show(key, "巡回赛程", tourGrid(data));
      break;
    case "levels":
      dialog.show(key, "选择关卡", levelGrid(data));
      break;
    case "gear":
      dialog.show(key, "装备", gearPanel(data));
      break;
    case "missions":
      dialog.show(key, "执勤任务", missionsPanel(data));
      break;
    case "records":
      dialog.show(key, "个人纪录", recordsPanel(data));
      break;
  }
  clock.arm();
}
function dismiss() {
  if (dialog.page === "result") {
    action("home");
    $("start").focus({ preventScroll: true });
    return;
  }
  closePanel();
}
function linkedPage() {
  if (round) return;
  const hash = location.hash.slice(1);
  if (hash === dialog.page) return;
  if (["skins", "levels", "records", "missions", "gear", "archive"].includes(hash)) {
    if (dialog.page) closePanel(false);
    openPanel(hash);
  } else if (dialog.page) dismiss();
}

function chooseLevel(id) {
  if (!isLevelAvailable(data, id)) return;
  const inDialog = Boolean(dialog.page);
  daily = night = false;
  stage = null;
  data.selected = id;
  persist();
  if (inDialog) closePanel(false);
  refreshBoard();
  if (inDialog) $("start").focus({ preventScroll: true });
  world.framePortrait();
}
function action(key) {
  if (key === "recall") {
    if (canPlay()) round.replay?.();
    return;
  }
  if (key.startsWith("tone-")) {
    if (canPlay()) round.select?.(Number(key.slice(5)));
    return;
  }
  if (["route-0", "route-1"].includes(key) && night && !round && !data.night.step) {
    data.night.route = Number(key.slice(-1));
    persist();
    refreshBoard();
    return;
  }
  if (key === "left" || key === "right") {
    if (canPlay() && round.memory) round.contestInput(key === "right" ? 1 : 0);
    return;
  }
  if (key === "home") {
    if (run?.tour && run.settled && round.ending.win) stage = nextStage(data);
    return home();
  }
  if (key === "improve" && run?.tour) {
    stage = nextStage(data);
    return home();
  }
  if (key === "next" && run?.tour) stage = Math.min(run.stage + 1, order.length - 1);
  if (key.startsWith("stage-")) {
    const i = Number(key.slice(6));
    if (!Number.isInteger(i) || i < 0 || i > openStage(data)) return;
    stage = i;
    daily = night = false;
    closePanel(false);
    refreshBoard();
    world.framePortrait();
    $("start").focus({ preventScroll: true });
    return;
  }
  if (key === "pause") return pause();
  if (key === "settings") return openPanel(key);
  if (key === "resume") {
    closePanel(false);
    $("feedback").focus({ preventScroll: true });
    return;
  }
  if (key === "start" || key === "next") return start();
  if (key === "retry" || key === "restart") {
    if (!night && !daily && stage === null) {
      data.selected = round.level.id;
      persist();
    }
    return start();
  }
  if (key === "stopAuto") {
    data.settings.auto = false;
    persist();
    $("countdown").remove();
    clock.arm();
    return;
  }
  if (key === "full") {
    const result = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    result.catch(() => notify("无法切换全屏"));
    return;
  }
  if (["daily", "free", "tour", "night"].includes(key)) {
    night = key === "night";
    stage = key === "tour" ? nextStage(data) : null;
    daily = key === "daily";
    refreshBoard();
    world.framePortrait();
    return;
  }
  const [type, id] = key.split("-");
  if (type === "level") return chooseLevel(Number(id));
  if (type === "skin" || type === "buy") {
    const i = Number(id);
    if (dialog.page !== "skins" || !wardrobe[i]) return;
    const option = $("sheet-body").querySelector(`[data-action="skin-${i}"]`);
    const purchase = type === "buy";
    if (purchase && (option.getAttribute("aria-pressed") !== "true" || data.owned.includes(i))) return;
    if (purchase || data.owned.includes(i)) {
      if (!equipUniform(data, i, { purchase })) return;
      if (purchase) {
        option.querySelector(".i-lock")?.remove();
        $("skin-balance").innerHTML = balance(data.coins);
        option.focus({ preventScroll: true });
        refreshWallet(data);
        sound.play("coin");
      }
      persist();
    }
    setGuardUniform(world.hero, i);
    $("skin-name").textContent = wardrobe[i].name;
    $("skin-status").innerHTML = skinStatus(data, i);
    for (const el of $("sheet-body").querySelectorAll(".skin-option"))
      el.setAttribute("aria-pressed", el === option);
    world.render();
    return;
  }
  if (type === "up") {
    if (!purchaseUpgrade(data, id)) return;
    sound.play("coin");
  } else if (type === "claim") {
    if (!claimReward(data, id)) return;
    sound.play("coin");
  } else if (type === "sight") data.sight = 1 - data.sight;
  else return;
  persist();
  refreshWallet(data);
  openPanel(dialog.page);
}

function changeSetting(el) {
  const key = el.dataset.setting;
  const on = (data.settings[key] = !data.settings[key]);
  el.setAttribute("aria-checked", on);
  if (round && key === "auto") {
    run.assisted ||= on;
    round.cancel();
    $("game").dataset.auto = on;
  }
  if ((run?.challenge || run?.tour || run?.night) && key !== "auto") run.profile.settings[key] = on;
  persist();
  sound.sync();
  if (key === "economy") resize();
  round?.ui();
  if (!round) renderBoard(data, daily, stage, night);
}
function wireModel(surface) {
  let active = null,
    last = 0;
  function rotate(angle) {
    world.previewYaw += angle;
    world.homePose(world.time);
    world.render();
  }
  surface.onpointerdown = (e) => {
    if (active !== null || e.button !== 0) return;
    active = e.pointerId;
    last = e.clientX;
    surface.setPointerCapture(active);
  };
  surface.onpointermove = (e) => {
    if (e.pointerId !== active) return;
    rotate(((e.clientX - last) * Math.PI * 2) / surface.clientWidth);
    last = e.clientX;
  };
  surface.onlostpointercapture = () => {
    active = null;
  };
  surface.onkeydown = (e) => {
    if (e.isComposing || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    rotate(((e.key === "ArrowLeft" ? -1 : 1) * Math.PI) / 9);
  };
}
function isAuto() {
  return round?.data.settings.auto && (!dialog.page || dialog.page === "result");
}
function canPlay() {
  return round && !dialog.page && !isAuto() && !round.ending && !round.ended;
}
function press(id, x, y, time) {
  if (pointer !== null || !canPlay()) return;
  if (round.waitingStart) clock.reset();
  sound.unlock();
  pointer = id;
  round.press(x, y, time);
  clock.arm();
}
function release(id, time, cancel = false) {
  if (pointer !== id) return;
  pointer = null;
  if (!canPlay()) return;
  if (cancel) round.cancel();
  else round.release(time);
}
function wireInputs() {
  const input = $("feedback");
  input.onpointerdown = (e) => {
    if (e.button !== 0 || !canPlay() || pointer !== null) return;
    e.preventDefault();
    input.setPointerCapture(e.pointerId);
    press(e.pointerId, e.offsetX, e.offsetY, e.timeStamp);
  };
  input.onpointermove = (e) => {
    if (e.pointerId === pointer && canPlay()) round.drag(e.offsetX, e.offsetY);
  };
  input.onpointerup = (e) => release(e.pointerId, e.timeStamp);
  input.onpointercancel = input.onlostpointercapture = (e) => release(e.pointerId, e.timeStamp, true);
  document.addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.keyCode === 229 ||
      dialog.page ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey
    )
      return;
    if (e.key === "Escape" && !e.repeat && round) pause();
    else if (round?.echo && canPlay() && ["1", "2", "3"].includes(e.key)) {
      e.preventDefault();
      if (!e.repeat) round.select(Number(e.key) - 1);
    } else if (round?.memory && canPlay() && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      if (!e.repeat) round.contestInput(e.key === "ArrowRight" ? 1 : 0);
    } else if (e.code === "Space" && e.target === input && ["run", "rope"].includes(round?.level.type)) {
      e.preventDefault();
      if (!e.repeat) press("space", 0, 0, e.timeStamp);
    } else if (e.key === "Enter" && !e.repeat && !round && e.target === document.body) start();
  });
  document.addEventListener("keyup", (e) => {
    if (e.code === "Space") release("space", e.timeStamp);
  });
}
function resize() {
  if (pointer !== null) release(pointer, 0, true);
  world.resize();
  if (!round) return;
  round.resize();
  world.render();
  round.draw();
  round.ui();
}
function wire() {
  document.addEventListener("click", (e) => {
    const el = e.target.closest("button:enabled");
    if (!el || !el.isConnected || el.id === "close" || el.id === "reload" || el.closest("[inert]"))
      return;
    sound.unlock();
    if (el.dataset.setting) changeSetting(el);
    if (
      !el.dataset.action?.startsWith("tone-") &&
      !["start", "retry", "restart", "next"].includes(el.dataset.action)
    )
      sound.play("tap");
    if (el.dataset.page) openPanel(el.dataset.page);
    else if (el.dataset.action) action(el.dataset.action);
  });
  $("sheet-body").addEventListener("input", (e) => {
    if (e.target.type !== "range") return;
    const id = e.target.dataset.range;
    const key = id === "gain" ? "sensitivity" : id;
    const value = Number(e.target.value) / (id === "gain" ? 100 : 1);
    data.settings[key] = value;
    if (run?.challenge || run?.tour || run?.night) run.profile.settings[key] = value;
    $(id).textContent = e.target.value + "%";
    sound.sync();
    persist();
  });
  $("sheet-body").addEventListener("change", (e) => {
    if (e.target.dataset.range === "soundVolume") sound.play("coin");
  });
  wireInputs();
  window.addEventListener("hashchange", linkedPage);
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey || !event.newValue) return;
    const remote = openProfile();
    // The active session keeps its controls and level. Bring forward progress
    // made elsewhere so the next save cannot undo a purchase or a daily win.
    for (const field of [
      "claimed",
      "completed",
      "owned",
      "coins",
      "regularRounds",
      "resumeId",
      "records",
      "daily",
      "tour",
      "night",
      "capacity",
      "reload",
      "hits",
      "shots",
    ])
      data[field] = remote[field];
    if (round) return;
    refreshBoard();
    if (["missions", "gear", "records", "schedule", "archive"].includes(dialog.page))
      openPanel(dialog.page);
  });
  document.addEventListener("fullscreenchange", () => {
    if (!$("full")) return;
    const full = !!document.fullscreenElement;
    $("full").innerHTML = icon(full ? "exit" : "full");
    $("full").setAttribute("aria-label", full ? "退出全屏" : "全屏");
  });
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(resize);
  });
  document.addEventListener("visibilitychange", syncActivity);
  window.addEventListener("blur", syncActivity);
  window.addEventListener("focus", syncActivity);
}
function syncActivity() {
  if (document.hidden || !document.hasFocus()) {
    if (!isAuto()) pause();
    if (document.hidden) {
      sound.quiet();
      sound.suspend();
    }
  }
  sound.silent = document.hidden;
  if (!document.hidden && sound.ctx) sound.unlock();
  if (!document.hidden) refreshDay();
  if (!isAuto()) clock.reset();
  clock.arm();
}
function updateCountdown() {
  const el = $("countdown");
  if (!el) return;
  const next = "停止自动玩 · " + Math.ceil(nextRoundDelay) + " 秒";
  if (el.textContent !== next) el.textContent = next;
}
function advance(dt) {
  if (dialog.page === "result" && isAuto()) {
    nextRoundDelay -= dt;
    if (nextRoundDelay <= 0) start(true);
    else updateCountdown();
  } else if (round) round.update(dt);
  else world.update(dt, null);
  if (!document.hidden)
    sound.update(
      dialog.page === "result"
        ? "result"
        : dialog.page === "pause"
          ? "pause"
          : round?.cinematic
            ? "flight"
            : round?.waitingStart && !run?.assisted
              ? "waiting"
              : "playing",
      round,
    );
}
function reportError(e) {
  console.error(e);
  sound.suspend();
  window.showFailure("场景异常，请重新加载");
}
try {
  initLobby();
  dialog = new Dialog(dismiss);
  world = new WebWorld($("world"), $("portrait"), data.settings);
  clock = createClock({
    advance,
    auto: isAuto,
    reportError,
    world,
    sound,
    sleeping: () =>
      !isAuto() &&
      Boolean(
        (dialog.page && dialog.page !== "skins") ||
        (round?.waitingStart && round.level.startOnPress && round.ready),
      ),
  });
  wire();
  home();
  refreshDay();
  linkedPage();
  $("boot").hidden = true;
  $("world").addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    pause();
    clock.stop();
    sound.suspend();
    window.showFailure("图形连接中断");
  });
  $("world").addEventListener("webglcontextrestored", () => {
    $("stage").inert = Boolean(dialog.page);
    $("overlay").inert = false;
    $("boot").hidden = true;
    resize();
    clock.resume();
  });
} catch (e) {
  console.error(e);
  window.showFailure(world ? "场景初始化失败" : "请使用支持 WebGL 2 的浏览器");
}
