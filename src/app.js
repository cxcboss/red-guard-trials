import { World } from "./world.js";
import { Round } from "./round.js";
import { Sound } from "./audio.js";
import { levels, hints, load, save, missions } from "./campaign.js";
import { suits } from "./models.js";
const $ = (s) => document.getElementById(s),
  data = load(),
  sound = new Sound(data.settings);
let world,
  round,
  page = "",
  activePointer = null,
  lastPos = null,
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
  round = null;
  activePointer = null;
  closeSheet(false);
  $("home").hidden = false;
  $("game").hidden = true;
  if (!preserve || world.mode !== "home") world.lobby(data.skin);
  const l = levels[data.selected];
  $("coins").textContent = data.coins;
  $("home-chapter").textContent =
    "第 " + String(l.id + 1).padStart(2, "0") + " / 15 关";
  $("current-name").textContent = l.name;
  $("current-place").textContent = l.place;
  $("claim-dot").hidden = !missions.some(
    (m) => !data.claimed.includes(m.id) && m.value(data) >= m.goal,
  );
}
function start() {
  sound.unlock();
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
  if (!["run", "trace"].includes(l.type)) data.hits += round.hits;
  data.shots += round.shots;
  const payout = win
    ? 45 + l.goal * 9 + Math.max(0, round.hits - round.errors) * 3
    : 0;
  if (win) {
    const best = data.completed[l.id];
    data.completed[l.id] = {
      time: Math.min(best?.time ?? Infinity, round.elapsed),
      wins: (best?.wins || 0) + 1,
    };
    data.coins += payout;
    data.unlocked = Math.max(
      data.unlocked,
      Math.min(levels.length - 1, l.id + 1),
    );
    data.selected = Math.min(levels.length - 1, l.id + 1);
  }
  save(data);
  const stat = ["run", "trace"].includes(l.type)
    ? ["完成进度", Math.round(round.progress * 100) + "%"]
    : ["命中 / 开火", round.hits + " / " + round.shots];
  const body =
    '<div class="score">' +
    (win ? "挑战成功" : "挑战失败") +
    '</div><p class="result-text">' +
    (win
      ? l.id === 14
        ? "你已完成全部 15 关。"
        : "已完成" + l.name + "，获得 " + payout + " 枚执勤币。"
      : reason + "。" + hints[l.type] + "。") +
    "</p>" +
    '<div class="statgrid"><div><span>' +
    stat[0] +
    "</span><b>" +
    stat[1] +
    "</b></div><div><span>本局用时</span><b>" +
    Math.round(round.elapsed) +
    " 秒</b></div></div>" +
    (win && l.id === 14
      ? btn("home", "返回大厅", "full") + btn("retry", "重玩本关", "secondary")
      : btn(win ? "next" : "retry", win ? "下一关" : "重新挑战", "full") +
        btn("home", "返回大厅", "secondary"));
  show(
    "result",
    "第 " + String(l.id + 1).padStart(2, "0") + " 关 · " + l.name,
    body,
  );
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
function openPage(k) {
  if (k === "levels") {
    const items = levels
      .map((l) => {
        const locked = l.id > data.unlocked,
          won = data.completed[l.id];
        return (
          '<button class="list-row ' +
          (l.id === data.selected ? "selected" : "") +
          '" data-action="level-' +
          l.id +
          '" ' +
          (locked ? "disabled" : "") +
          '><span class="num">' +
          String(l.id + 1).padStart(2, "0") +
          "</span><strong>" +
          l.name +
          "</strong><em>" +
          (locked
            ? "未解锁"
            : l.id === data.selected
              ? "已选择"
              : won
                ? "已完成"
                : "可挑战") +
          "</em></button>"
        );
      })
      .join("");
    show(k, "关卡　" + Object.keys(data.completed).length + " / 15", items);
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
    body += '<h3 class="section-title">制服</h3>';
    ["绯红三角", "暮紫圆环", "深海方块"].forEach((name, i) => {
      const owned = data.owned.includes(i),
        price = i * 150;
      body += row(
        '<span class="swatch" style="background:' +
          suits[i] +
          '"></span>' +
          name,
        "",
        btn(
          "skin-" + i,
          data.skin === i ? "已装备" : owned ? "穿戴" : price + " 币",
          undefined,
          data.skin === i || (!owned && data.coins < price),
        ),
      );
    });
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
    if (n <= data.unlocked) {
      data.selected = n;
      save(data);
      home(true);
    }
    return;
  }
  if (type === "up") {
    const cost = 70 + data[id] * 65;
    if (data[id] < 3 && data.coins >= cost) {
      data[id]++;
      data.coins -= cost;
      sound.play("coin");
    }
  } else if (type === "skin") {
    const n = Number(id);
    if (!data.owned.includes(n)) {
      if (data.coins < n * 150) return;
      data.coins -= n * 150;
      data.owned.push(n);
    }
    data.skin = n;
    world.lobby(n);
  } else if (type === "sight") data.sight = 1 - data.sight;
  else if (type === "claim") {
    const m = missions.find((v) => v.id === id);
    if (m && !data.claimed.includes(id) && m.value(data) >= m.goal) {
      data.claimed.push(id);
      data.coins += m.reward;
      sound.play("coin");
    }
  }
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
function wire() {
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
    lastPos = [e.clientX, e.clientY];
    input.setPointerCapture(e.pointerId);
    round.press(...lastPos);
  });
  input.addEventListener("pointermove", (e) => {
    if (e.pointerId !== activePointer || page || !round) return;
    const next = [e.clientX, e.clientY];
    round.drag(...next, next[0] - lastPos[0], next[1] - lastPos[1]);
    lastPos = next;
  });
  input.addEventListener("pointerup", (e) => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    if (!page) round?.release();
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
    if (!round) world.homePose(0);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (round && !page) pause();
      sound.suspend();
    } else {
      last = performance.now();
      if (sound.ctx) sound.unlock();
    }
  });
  window.addEventListener("blur", () => {
    if (round && !page) pause();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (page) dismiss();
      else if (round) pause();
    }
    if (e.key === "Tab" && page) {
      const focusable = Array.from(
        $("sheet").querySelectorAll("button:not([disabled]),input"),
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
let last = performance.now();
function tick(t) {
  const dt = Math.max(0, Math.min(0.07, (t - last) / 1000));
  last = t;
  if (!document.hidden) {
    if (!page) {
      if (round) round.update(dt);
      else world.update(dt, null);
    }
    sound.update(page ? "pause" : round ? "round" : "home");
  }
  frame = requestAnimationFrame(tick);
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
  $("boot").hidden = true;
  $("world").addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    cancelAnimationFrame(frame);
    sound.suspend();
    failed("图形画面已中断，进度已保存在本机。");
  });
  frame = requestAnimationFrame(tick);
} catch (e) {
  console.error(e);
  failed("无法初始化三维画面，请使用支持 WebGL 2 的浏览器。");
}
