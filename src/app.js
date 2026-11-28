import { World } from "./world.js";
import { Round } from "./round.js";
import { Sound } from "./audio.js";
import {
  levels,
  hints,
  load,
  save,
  missions,
  isLevelAvailable,
} from "./campaign.js";
import { setGuardUniform } from "./models.js";
import { uniforms } from "./uniforms.js";
import {
  settleRound,
  purchaseUpgrade,
  equipUniform,
  claimReward,
} from "./progression.js";
const groups = {
  tutorial: "入门训练",
  regular: "常规执勤",
  bonus: "奖励挑战",
  hardcore: "硬核挑战",
};
const $ = (s) => document.getElementById(s),
  data = load(globalThis.localStorage, { freePlay: true }),
  sound = new Sound(data.settings);
let world,
  round,
  page = "",
  activePointer = null,
  previousFocus = null,
  frame = 0;
const icons = {
  emblem: "M12 1.6 L22 20 H2 Z M12 8 L16 16 H8 Z",
  arrow: "M4 12 H20 M14 6 L20 12 L14 18",
  close: "M5 5 L19 19 M19 5 L5 19",
  settings:
    "M10 2 H14 L14.8 4.7 L17 5.9 L19.8 5.3 L22 8.9 L20.1 11 V13 L22 15.1 L19.8 18.7 L17 18.1 L14.8 19.3 L14 22 H10 L9.2 19.3 L7 18.1 L4.2 18.7 L2 15.1 L3.9 13 V11 L2 8.9 L4.2 5.3 L7 5.9 L9.2 4.7 Z M15.5 12 A3.5 3.5 0 1 0 8.5 12 A3.5 3.5 0 1 0 15.5 12",
  coin: "M12 2 L21 7 V17 L12 22 L3 17 V7 Z M12 6 L17.5 9 V15 L12 18 L6.5 15 V9 Z",
  grid: "M3 3 H10 V10 H3 Z M14 3 H21 V10 H14 Z M3 14 H10 V21 H3 Z M14 14 H21 V21 H14 Z",
  case: "M3 7 H21 V20 H3 Z M8 7 V4 H16 V7 M3 12 H21 M10 12 V15 H14 V12",
  hanger: "M9 6.7 A3 3 0 1 1 13.7 9.2 L12 10.5 V12 L21 17.4 Q22 19 20 19 H4 Q2 19 3 17.4 L10 13.2",
  ring: "M19.5 12 A7.5 7.5 0 1 1 4.5 12 A7.5 7.5 0 1 1 19.5 12",
  triangle: "M12 3.5 L21 19.5 H3 Z",
  square: "M5 5 H19 V19 H5 Z",
  chevrons: "M4 12 L12 6 L20 12 M4 18 L12 12 L20 18",
  diamond: "M12 2.5 L20 12 L12 21.5 L4 12 Z M12 9 V15",
  list: "M9 5 H21 M9 12 H21 M9 19 H21 M3 5 H4 M3 12 H4 M3 19 H4",
  pause: "M8 5 V19 M16 5 V19",
};
function paintIcons() {
  document.querySelectorAll("i[data-icon]").forEach((el) => {
    if (el.firstChild) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 72;
    el.append(canvas);
    const ctx = canvas.getContext("2d");
    ctx.scale(3, 3);
    ctx.strokeStyle = getComputedStyle(el).color;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = el.dataset.icon === "emblem" ? 2.1 : 1.65;
    ctx.stroke(new Path2D(icons[el.dataset.icon]));
  });
}
function home(preserve = false) {
  resetClock();
  if (round) sound.quiet();
  round = null;
  activePointer = null;
  closeSheet(false);
  $("home").hidden = false;
  $("game").hidden = true;
  if (!preserve || world.mode !== "home") world.lobby(data.skin);
  const l = levels[data.selected];
  $("coins").textContent = data.coins;
  $("home-chapter").textContent =
    l.group === "regular"
      ? "常规执勤 · 第 " + (data.regularRounds + 1) + " 轮"
      : groups[l.group];
  $("current-name").textContent = l.name;
  $("current-place").textContent = l.place;
  $("claim-dot").hidden = !missions.some(
    (m) => !data.claimed.includes(m.id) && m.value(data) >= m.goal,
  );
}
function start(automatic = false) {
  if (automatic !== true) resetClock();
  if (!document.hidden) sound.unlock();
  sound.play("tap");
  closeSheet(false);
  $("home").hidden = true;
  $("game").hidden = false;
  activePointer = null;
  round = new Round(
    levels[data.selected],
    world,
    sound,
    data,
    $("feedback"),
    result,
  );
  if (["light", "run"].includes(round.level.type)) sound.play("green");
}
function result({ win, reason }) {
  const l = round.level;
  const payout = settleRound(data, round, win);
  save(data);
  const stat = ["run", "trace"].includes(l.type)
    ? ["完成进度", Math.round(round.progress * 100) + "%"]
    : l.type === "bonus"
      ? [
          "本场 / 最高分",
          round.hits + " / " + (data.completed[l.id]?.bestScore ?? 0),
        ]
      : ["命中 / 开火", round.hits + " / " + round.shots];
  const body =
    '<div class="score">' +
    (win ? "挑战成功" : "挑战失败") +
    '</div><p class="result-text">' +
    (win
      ? "已完成" + l.name + "，获得 " + payout + " 枚执勤币。"
      : reason + "。" + hints[l.type] + "。") +
    "</p>" +
    '<div class="statgrid"><div><span>' +
    stat[0] +
    "</span><b>" +
    stat[1] +
    "</b></div><div><span>本局用时</span><b>" +
    Math.round(round.elapsed) +
    " 秒</b></div></div>" +
    btn(win ? "next" : "retry", win ? "继续执勤" : "重新挑战", "full") +
    btn("home", "返回大厅", "secondary");
  nextRoundDelay = 3;
  show("result", l.name, body);
}
function btn(action, label, cls = "small-action", disabled = false) {
  return (
    '<button class="' +
    cls +
    '" data-action="' +
    action +
    '" ' +
    (disabled ? "disabled" : "") +
    ">" +
    label +
    "</button>"
  );
}
function row(title, detail, control) {
  return (
    '<div class="row"><div><b>' +
    title +
    "</b>" +
    (detail ? "<small>" + detail + "</small>" : "") +
    "</div>" +
    control +
    "</div>"
  );
}
function show(key, title, html) {
  if (!page) previousFocus = document.activeElement;
  page = key;
  $("overlay").dataset.page = key;
  $("stage").classList.toggle("fitting", key === "skins");
  $("sheet-title").textContent = title;
  $("sheet-body").innerHTML = html;
  $("close").hidden = key === "result";
  $("overlay").hidden = false;
  $("home").inert = true;
  $("game").inert = true;
  $("sheet-body").scrollTop = 0;
  $("sheet").focus({ preventScroll: true });
}
function closeSheet(focus = true) {
  if (page && location.hash === "#" + page) {
    history.replaceState(history.state, "", location.pathname + location.search);
  }
  if (page === "skins") {
    world.setUniformPreview(null);
    $("stage").classList.remove("fitting");
  }
  page = "";
  $("overlay").hidden = true;
  $("home").inert = false;
  $("game").inert = false;
  if (focus && previousFocus?.isConnected)
    previousFocus.focus({ preventScroll: true });
  previousFocus = null;
}
function pause() {
  if (!round || round.ending || round.ended) return;
  resetClock();
  round.cancel();
  sound.quiet();
  activePointer = null;
  showSettings(true);
}
function showSettings(inGame = false) {
  const opts = [
    ["music", "背景音乐"],
    ["sound", "游戏音效"],
    ["vibrate", "触感反馈"],
    ["auto", "自动玩"],
  ];
  let body = opts
    .map(([k, n]) =>
      row(
        n,
        "",
        '<button class="toggle" role="switch" aria-label="' +
          n +
          '" aria-checked="' +
          data.settings[k] +
          '" data-setting="' +
          k +
          '"></button>',
      ),
    )
    .join("");
  body += row(
    "瞄准灵敏度",
    "",
    '<div class="row-end"><small id="gain">' +
      Math.round(data.settings.sensitivity * 100) +
      '%</small><input aria-label="瞄准灵敏度" type="range" min="55" max="160" step="5" value="' +
      Math.round(data.settings.sensitivity * 100) +
      '"></div>',
  );
  if (inGame)
    body +=
      btn("resume", "继续游戏", "full") +
      btn("restart", "重新挑战", "secondary") +
      btn("home", "返回大厅", "secondary");
  show(inGame ? "pause" : "settings", inGame ? "游戏已暂停" : "设置", body);
}
function fitUniformPreview() {
  if (page !== "skins") return;
  const preview = $("skin-turn").getBoundingClientRect();
  const top = preview.top - $("stage").getBoundingClientRect().top;
  world.setUniformPreview({ center: top + preview.height / 2, height: Math.max(1, preview.height) });
}
function openSkins() {
  const options = uniforms.map((uniform, index) =>
    `<button class="skin-option" data-action="skin-${index}" aria-label="${uniform.name}"
        aria-pressed="${data.skin === index}" style="--cloth:${uniform.coat};--thread:${uniform.trim || "#e7e4da"}">
        <span class="fabric"><i data-icon="${uniform.emblem}"></i></span>
        <span>${uniform.short}</span>
      </button>`,
  ).join("");
  show("skins", "守卫皮肤", `
    <div id="skin-turn" tabindex="0" role="group" aria-label="守卫模型，左右拖动或按左右方向键旋转">
      <span aria-hidden="true">左右拖动旋转</span>
    </div>
    <div class="skin-tray">
      <div class="skin-selection"><strong id="skin-name" aria-live="polite">${uniforms[data.skin].name}</strong><span>已穿戴</span></div>
      <div class="skin-options" role="group" aria-label="选择皮肤">${options}</div>
    </div>`);
  world.previewYaw = -0.22;
  paintIcons();
  fitUniformPreview();
  const surface = $("skin-turn");
  let active = null, lastX = 0;
  surface.onpointerdown = (e) => {
    if (active !== null || e.button !== 0) return;
    active = e.pointerId;
    lastX = e.clientX;
    surface.setPointerCapture(active);
  };
  surface.onpointermove = (e) => {
    if (active !== e.pointerId) return;
    world.previewYaw += (e.clientX - lastX) * Math.PI * 2 / world.w;
    lastX = e.clientX;
  };
  surface.onlostpointercapture = () => { active = null; };
  surface.onkeydown = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    world.previewYaw += (e.key === "ArrowLeft" ? -1 : 1) * Math.PI / 9;
  };
}
function openPage(k) {
  if (k === "skins") return openSkins();
  if (k === "levels") {
    const items = Object.entries(groups)
      .map(
        ([key, title]) =>
          '<h3 class="section-title">' +
          title +
          "</h3>" +
          levels
            .filter((l) => l.group === key)
            .map((l) => {
              const won = data.completed[l.id];
              return (
                '<button class="list-row ' +
                (l.id === data.selected ? "selected" : "") +
                '" data-action="level-' +
                l.id +
                '"><span class="num">' +
                String(l.id + 1).padStart(2, "0") +
                "</span><strong>" +
                l.name +
                "</strong><em>" +
                (l.id === data.selected ? "已选择" : won ? "已完成" : "可挑战") +
                "</em></button>"
              );
            })
            .join(""),
      )
      .join("");
    show(
      k,
      "选择关卡",
      items,
    );
  } else if (k === "gear") {
    let body =
      '<h3 class="section-title">装备升级 · 余额 ' + data.coins + "</h3>";
    for (const [id, title] of [
      ["capacity", "弹匣容量"],
      ["reload", "换弹速度"],
    ]) {
      const n = data[id],
        price = 70 + n * 65;
      body += row(
        title,
        id === "capacity"
          ? "每匣 " + (3 + n) + " 发"
          : (2.08 - n * 0.23).toFixed(2) + " 秒",
        btn(
          "up-" + id,
          n === 3 ? "已满级" : price + " 币升级",
          undefined,
          n >= 3 || data.coins < price,
        ),
      );
    }
    body +=
      '<h3 class="section-title">瞄具</h3>' +
      row(
        "准星样式",
        "",
        btn("sight", data.sight ? "红色十字 · 切换" : "黑色标尺 · 切换"),
      );
    show(k, "装备", body);
  } else if (k === "missions") {
    show(
      k,
      "执勤任务",
      missions
        .map((m) => {
          const n = Math.min(m.goal, m.value(data)),
            claimed = data.claimed.includes(m.id);
          return row(
            m.name,
            m.detail + " · " + n + " / " + m.goal,
            btn(
              "claim-" + m.id,
              claimed ? "已领取" : "领取 " + m.reward + " 币",
              undefined,
              claimed || n < m.goal,
            ),
          );
        })
        .join(""),
    );
  }
}
function action(name) {
  sound.unlock();
  sound.play("tap");
  if (name === "home") return home();
  if (name === "resume") {
    resetClock();
    closeSheet();
    return;
  }
  if (name === "retry" || name === "restart") {
    data.selected = round.level.id;
    save(data);
    return start();
  }
  if (name === "next") return start();
  const [type, id] = name.split("-");
  if (type === "level") {
    const n = Number(id);
    if (isLevelAvailable(data, n)) {
      data.selected = n;
      save(data);
      home(true);
    }
    return;
  }
  if (type === "up") {
    if (purchaseUpgrade(data, id)) sound.play("coin");
  } else if (type === "skin") {
    if (page !== "skins" || !equipUniform(data, Number(id))) return;
    setGuardUniform(world.hero, data.skin);
    $("skin-name").textContent = uniforms[data.skin].name;
    for (const option of $("sheet-body").querySelectorAll(".skin-option"))
      option.setAttribute("aria-pressed", option.dataset.action === name);
    save(data);
    world.render();
    return;
  } else if (type === "sight") data.sight = 1 - data.sight;
  else if (type === "claim" && claimReward(data, id)) sound.play("coin");
  save(data);
  $("coins").textContent = data.coins;
  openPage(page);
}
function dismiss() {
  if (page === "result") return;
  if (
    page === "missions" ||
    page === "gear" ||
    page === "levels" ||
    page === "settings"
  )
    home(true);
  else closeSheet();
}
function openLinkedMenu() {
  if (round) return;
  const key = location.hash.slice(1);
  if (key === page) return;
  if (key === "skins" || key === "levels") {
    if (page) closeSheet(false);
    openPage(key);
  } else if (page === "skins" || page === "levels") dismiss();
}
function wire() {
  window.addEventListener("hashchange", openLinkedMenu);
  $("start").onclick = start;
  $("settings").onclick = () => {
    sound.unlock();
    sound.play("tap");
    showSettings();
  };
  $("pause").onclick = pause;
  $("close").onclick = dismiss;
  document.querySelectorAll("[data-page]").forEach(
    (b) =>
      (b.onclick = () => {
        sound.unlock();
        sound.play("tap");
        openPage(b.dataset.page);
      }),
  );
  $("overlay").addEventListener("click", (e) => {
    if (e.target === $("overlay")) dismiss();
  });
  $("sheet-body").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.action) return action(b.dataset.action);
    if (b.dataset.setting) {
      const k = b.dataset.setting;
      data.settings[k] = !data.settings[k];
      b.setAttribute("aria-checked", data.settings[k]);
      save(data);
      sound.unlock();
      sound.sync();
      sound.play("tap");
      if (k === "auto") round?.cancel();
    }
  });
  $("sheet-body").addEventListener("input", (e) => {
    if (e.target.type === "range") {
      data.settings.sensitivity = Number(e.target.value) / 100;
      $("gain").textContent = e.target.value + "%";
      save(data);
    }
  });
  const input = $("feedback");
  input.addEventListener("pointerdown", (e) => {
    if (
      !round ||
      page ||
      activePointer !== null ||
      e.button !== 0 ||
      data.settings.auto
    )
      return;
    e.preventDefault();
    sound.unlock();
    activePointer = e.pointerId;
    input.setPointerCapture(e.pointerId);
    const rect = input.getBoundingClientRect();
    round.press(e.clientX - rect.left, e.clientY - rect.top, e.timeStamp);
  });
  input.addEventListener("pointermove", (e) => {
    if (e.pointerId !== activePointer || page || !round) return;
    const rect = input.getBoundingClientRect();
    round.drag(e.clientX - rect.left, e.clientY - rect.top);
  });
  input.addEventListener("pointerup", (e) => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    if (!page) round?.release(e.timeStamp);
  });
  const cancel = (e) => {
    if (e.pointerId === activePointer) {
      activePointer = null;
      round?.cancel();
    }
  };
  input.addEventListener("pointercancel", cancel);
  input.addEventListener("lostpointercapture", cancel);
  window.addEventListener("resize", () => {
    world.resize();
    round?.resize();
    if (page === "skins") fitUniformPreview();
    else if (!round) world.homePose(0);
  });
  document.addEventListener("visibilitychange", syncActivity);
  window.addEventListener("blur", syncActivity);
  window.addEventListener("focus", syncActivity);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (page) dismiss();
      else if (round) pause();
    }
    if (e.key === "Tab" && page) {
      const focusable = Array.from(
        $("sheet").querySelectorAll('button:not([disabled]),input,[tabindex="0"]'),
      ).filter((v) => !v.hidden);
      if (!focusable.length) return;
      const first = focusable[0],
        last = focusable.at(-1);
      if (
        e.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === $("sheet"))
      ) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}
let last = performance.now(), debt = 0, timer = 0, stopped = false;
let nextRoundDelay = 0;
const catchup = new MessageChannel();
let catchupQueued = false;
catchup.port1.onmessage = () => {
  catchupQueued = false;
  schedule();
};
function resetClock() {
  last = performance.now();
  debt = 0;
}
function autoRunning() {
  return round && data.settings.auto && (!page || page === "result");
}
function advance(dt) {
  if (page === "result" && autoRunning()) {
    nextRoundDelay -= dt;
    if (nextRoundDelay <= 0) start(true);
  } else if (!page || page === "skins") {
    if (round) round.update(dt);
    else world.update(dt, null);
  }
}
function tick() {
  const now = performance.now();
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (autoRunning()) {
    debt += elapsed;
    const step = 1 / 30;
    const deadline = now + 16;
    while (debt >= step && performance.now() < deadline && autoRunning()) {
      debt -= step;
      world.simulationOnly = document.hidden || debt >= step;
      sound.silent = world.simulationOnly;
      advance(step);
    }
    world.simulationOnly = false;
    if (debt >= step && !catchupQueued) {
      catchupQueued = true;
      catchup.port2.postMessage(0);
    }
  } else {
    debt = 0;
    if (!document.hidden) advance(Math.min(0.07, elapsed));
  }
  sound.silent = document.hidden;
  if (!document.hidden) sound.update(page ? "pause" : round?.cinematic ? "flight" : round ? "round" : "home");
  armClock();
}
function armClock() {
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  if (stopped) return;
  if (document.hidden || !document.hasFocus()) {
    if (autoRunning()) timer = setTimeout(tick, document.hidden ? 250 : 33);
    else if (!document.hidden) frame = requestAnimationFrame(tick);
  } else frame = requestAnimationFrame(tick);
}
function schedule() {
  if (!stopped) tick();
}
function syncActivity() {
  if (document.hidden || !document.hasFocus()) {
    if (round && !page && !data.settings.auto) pause();
    if (document.hidden) {
      sound.quiet();
      sound.suspend();
    }
  }
  if (!document.hidden && sound.ctx) sound.unlock();
  if (!autoRunning()) resetClock();
  schedule();
}
function failed(message) {
  $("boot").hidden = false;
  $("boot").textContent = message;
  const b = document.createElement("button");
  b.textContent = "重新加载";
  b.onclick = () => location.reload();
  $("boot").append(b);
}
try {
  world = new World($("world"));
  wire();
  paintIcons();
  home();
  openLinkedMenu();
  $("boot").hidden = true;
  $("world").addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    stopped = true;
    armClock();
    sound.suspend();
    failed("图形画面已中断，进度已保存在本机。");
  });
  armClock();
} catch (e) {
  console.error(e);
  failed("无法初始化三维画面，请使用支持 WebGL 2 的浏览器。");
}
