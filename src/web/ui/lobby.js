import { nightCard } from "./night.js";
import { ranks, rankOf } from "../night.js";
import { levels, missions } from "../../campaign.js";
import { dailyState, dailyReward, recordLabel, scoreToPass } from "../session.js";
import { chapters, goals, order, totalStars } from "../tour.js";
import {
  $,
  icon,
  starSet,
  objectives,
  button,
  iconButton,
  art,
  label,
  primary,
  thumb,
  fmt,
  balance,
} from "./controls.js";

export function initLobby() {
  $("home").innerHTML = `
    <header class="home-head">
      <h1><img src="${art("./play/crest.svg")}" alt="" />红衣守卫</h1>
      <div class="tools">
        <span class="wallet">${icon("coin")}<b id="coins"></b><b id="short-coins" aria-hidden="true"></b></span>
        ${document.fullscreenEnabled ? iconButton("full", "全屏") : ""}
        ${iconButton("settings", "设置")}
      </div>
    </header>
    <div id="portrait" aria-hidden="true"></div>
    <section class="board">
      <div class="tabs">
        ${button("tour", "主线", { variant: "ghost", cls: "tab", id: "tour" })}
        ${button("free", "选关", { variant: "ghost", cls: "tab", id: "free" })}
        ${button("daily", "每日", { variant: "ghost", cls: "tab", id: "daily" })}
        ${button("night", "零点", { variant: "ghost", cls: "tab", id: "night" })}
        ${button("", icon("trophy") + '<span id="total"></span>', { variant: "ghost", cls: "total", name: "个人纪录", page: "records" })}
      </div>
      <div id="selection"></div>
      ${primary("start", "开始执勤", "play", { id: "start" })}
    </section>
    <nav class="dock" aria-label="大厅菜单">
      ${[
        ["archive", "档案"],
        ["skins", "皮肤"],
        ["gear", "装备"],
        ["missions", "任务"],
      ]
        .map(([key, text]) =>
          button(
            "",
            icon(key) + label(text) + (key === "missions" ? '<i id="claim-dot" hidden></i>' : ""),
            { page: key, cls: "dock-item" },
          ),
        )
        .join("")}
    </nav>`;
  $("portrait").innerHTML =
    '<div class="rank-tag">' + icon("chevrons") + '<b id="rank"></b><i></i></div>';
  $("timer-slot").insertAdjacentHTML("afterbegin", icon("watch"));
  $("pause-slot").innerHTML = iconButton("pause", "暂停");
}

const shortBalance = new Intl.NumberFormat("zh-CN", {
  notation: "compact",
  maximumSignificantDigits: 3,
});
export function refreshWallet(data) {
  $("rank").textContent = ranks[rankOf(data)];
  $("coins").textContent = fmt(data.coins);
  $("short-coins").textContent =
    data.coins < 10000 ? String(data.coins) : shortBalance.format(data.coins);
  $("coins").parentElement.setAttribute("aria-label", fmt(data.coins) + " 金币");
  $("claim-dot").hidden = !missions.some((m) => !data.claimed.includes(m.id) && m.value(data) >= m.goal);
}

function levelCard(data, level) {
  const best = data.records[level.id];
  const passed = !!data.completed[level.id];
  const index = String(level.id + 1).padStart(2, "0");
  return button(
    "level-" + level.id,
    `
    <span class="art">${thumb(level)}<span class="no">${index}</span>
      ${passed ? '<span class="cleared">' + icon("check") + "</span>" : ""}</span>
    <span class="caption">${label(level.name)}${icon("check")}</span>`,
    {
      variant: "secondary",
      cls: "card",
      pressed: data.selected === level.id,
      name: level.name + (best ? " · 最佳 " + recordLabel(level, best) : passed ? " · 已通过" : ""),
    },
  );
}

export function levelGrid(data) {
  return `<div class="levels" role="group" aria-label="关卡">${levels.map((l) => levelCard(data, l)).join("")}</div>`;
}
function summary(data, level) {
  return button(
    "",
    thumb(level) +
      `<span class="summary-text"><strong>${level.name}</strong>
      <small>${data.records[level.id] ? "最佳 " + recordLabel(level, data.records[level.id]) : level.place}</small></span>
      <span class="swap">选关 ${icon("next")}</span>`,
    { page: "levels", cls: "summary" },
  );
}
function challenge(data) {
  const { ids, step, done } = dailyState(data);
  return `<div class="challenge">
    <div class="daily-title">${icon("calendar")}<strong>${done ? "今日已完成" : "今日三关"}</strong>
      <span>${step} / 3</span>${balance(dailyReward)}</div>
    <ol>${ids
      .map(
        (id, i) => `<li class="${i === step ? "now" : ""}">
      ${thumb(levels[id])}<div><strong>${levels[id].name}</strong>
        <small>${id === 6 ? "至少 " + scoreToPass + " 分" : levels[id].place}</small></div>
      ${icon(i < step ? "check" : i === step ? "play" : "lock")}</li>`,
      )
      .join("")}</ol>
    <small class="terms">${done ? "已领取 " + dailyReward + " 币" : "零点更新"}</small></div>`;
}
export function tourGrid(data) {
  return (
    '<div class="levels">' +
    order
      .map((id, i) =>
        button(
          "stage-" + i,
          '<span class="art">' +
            thumb(levels[id]) +
            '<span class="no">0' +
            (i + 1) +
            '</span></span><span class="caption">' +
            label(levels[id].name) +
            "</span>" +
            '<span class="stage-award">' +
            (i > data.tour.length ? icon("lock") : starSet(data.tour[i] || 0)) +
            "</span>",
          { cls: "card race-card", disabled: i > data.tour.length, name: levels[id].name },
        ),
      )
      .join("") +
    "</div>"
  );
}
function stageCard(data, i) {
  const chapter = chapters[Math.floor(i / 3)];
  const stage = levels[order[i]];
  const progress = order
    .map((_, j) => '<i class="' + (i === j ? "here" : data.tour[j] ? "won" : "") + '"></i>')
    .join("");
  const preview = button(
    "",
    thumb(stage) +
      '<span class="stage-id">' +
      chapter +
      " · 0" +
      (i + 1) +
      ' / 09</span><span class="map-symbol">' +
      icon("grid") +
      "赛程</span>",
    { cls: "poster", page: "schedule", name: "巡回赛赛程" },
  );
  const title =
    '<div class="stage-title"><h2>' + stage.name + "</h2>" + starSet(data.tour[i] || 0) + "</div>";
  return (
    '<div class="stage-summary">' +
    preview +
    '<div class="route-progress">' +
    progress +
    '</div><div class="stage-info">' +
    title +
    objectives(goals(i)) +
    "</div></div>"
  );
}
export function renderBoard(data, daily, stage = null, night = false) {
  const panel = $("selection");
  const wasFocused = panel.contains(document.activeElement);
  const count = Object.keys(data.completed).length;
  const tour = stage !== null;
  $("night").setAttribute("aria-pressed", night);
  $("tour").setAttribute("aria-pressed", tour);
  $("free").setAttribute("aria-pressed", !daily && !tour && !night);
  $("daily").setAttribute("aria-pressed", daily);
  $("total").textContent = night
    ? data.night.best.filter(Boolean).length + " / 2"
    : tour
      ? totalStars(data) + " / 27"
      : count + " / " + levels.length;
  const total = document.querySelector(".total");
  total.dataset.page = night ? "archive" : tour ? "schedule" : "records";
  total.setAttribute("aria-label", night ? "档案与结局" : tour ? "赛程与星级" : "个人纪录");
  const state = dailyState(data);
  const selected = levels[data.selected];
  panel.innerHTML = night
    ? nightCard(data)
    : tour
      ? stageCard(data, stage)
      : daily
        ? challenge(data)
        : levelGrid(data) + summary(data, selected);
  const start = $("start");
  const done = daily && state.done;
  const locked = night && !rankOf(data);
  start.disabled = locked;
  const text = night
    ? locked
      ? "主线 03 后解锁"
      : data.night.step === 3
        ? "进入回声室"
        : data.night.step
          ? "继续零点"
          : "开始零点"
    : tour
      ? data.tour[stage]
        ? "再战本场"
        : stage
          ? "继续主线"
          : "开始游戏"
      : daily
        ? done
          ? "返回自由选关"
          : state.step
            ? "继续挑战"
            : "开始挑战"
        : data.settings.auto
          ? "自动执勤"
          : data.selected === data.resumeId && data.resumeId !== 0
            ? "继续执勤"
            : "开始执勤";
  start.innerHTML = icon(locked ? "lock" : done ? "grid" : "play") + label(text);
  if (wasFocused) panel.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
}
