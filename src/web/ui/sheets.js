import { fragments, rankOf, ranks } from "../night.js";
import { defaultMix } from "../mix.js";
import { levels, missions } from "../../campaign.js";
import { wardrobe } from "../../uniforms.js";
import { dailyState, recordLabel } from "../session.js";
import { order, goals, totalStars, nextStage } from "../tour.js";
import {
  objectives,
  starSet,
  balance,
  button,
  icon,
  label,
  meter,
  primary,
  row,
  slider,
  thumb,
  toggle,
} from "./controls.js";

export function settingsPanel(data, paused, daily) {
  const s = data.settings;
  const prefs = [
    ...(navigator.vibrate ? [["vibrate", "触感反馈"]] : []),
    ["economy", "省电模式"],
    ...(!daily ? [["auto", "自动玩"]] : []),
  ];
  return (
    slider("背景音乐", "musicVolume", s.musicVolume ?? defaultMix.musicVolume, 0, 100, 1, {
      key: "music",
      checked: s.music,
    }) +
    slider("游戏音效", "soundVolume", s.soundVolume ?? defaultMix.soundVolume, 0, 100, 1, {
      key: "sound",
      checked: s.sound,
    }) +
    prefs.map(([key, title]) => toggle(key, title, s[key])).join("") +
    slider("灵敏度", "gain", Math.round(s.sensitivity * 100), 55, 160, 5) +
    (paused
      ? `<div class="actions">${primary("resume", "继续游戏")}
    <div class="pair">${button("restart", icon("repeat") + "重新挑战")}${button("home", icon("home") + "返回大厅")}</div></div>`
      : "")
  );
}

export function skinStatus(data, i) {
  if (data.owned.includes(i)) return "<small>已穿戴</small>";
  const cost = wardrobe[i].cost;
  return button("buy-" + i, icon("coin") + cost + " 解锁", {
    variant: "primary",
    cls: "amount",
    name: "花费 " + cost + " 币解锁" + wardrobe[i].name,
    disabled: data.coins < cost,
  });
}
export function uniformPanel(data) {
  const options = wardrobe
    .map((u, i) =>
      button(
        "skin-" + i,
        `<span class="fabric" style="--cloth:${u.coat};--thread:${u.trim || "var(--color-surface)"}">${icon(u.emblem)}</span>
        ${label(u.short)}${data.owned.includes(i) ? "" : icon("lock")}`,
        { variant: "ghost", cls: "skin-option", name: u.name, pressed: data.skin === i },
      ),
    )
    .join("");
  return `<div id="skin-balance">${balance(data.coins)}</div><div id="skin-turn" tabindex="0" role="group" aria-label="左右拖动或按方向键旋转守卫">${icon("turn")}</div>
    <div class="skin-tray">
      <div class="skin-title"><strong id="skin-name" aria-live="polite">${wardrobe[data.skin].name}</strong>
        <div id="skin-status">${skinStatus(data, data.skin)}</div></div>
      <div class="skin-options" role="group" aria-label="选择皮肤">${options}</div>
    </div>`;
}
export function gearPanel(data) {
  const items = [
    ["capacity", "弹匣容量"],
    ["reload", "换弹速度"],
  ].map(([key, title]) => {
    const rank = data[key];
    const cost = 70 + rank * 65;
    const value = key === "capacity" ? 3 + rank + " 发" : (2.08 - 0.23 * rank).toFixed(2) + " 秒";
    const next = key === "capacity" ? 4 + rank + " 发" : (2.08 - 0.23 * (rank + 1)).toFixed(2) + " 秒";
    return row(
      title,
      value + (rank < 3 ? " → " + next : "") + meter(rank / 3),
      button("up-" + key, rank === 3 ? "已满级" : icon("coin") + cost + " 升级", {
        disabled: rank >= 3 || data.coins < cost,
        cls: "amount",
      }),
    );
  });
  return (
    `<div class="record-line"><h3>装备升级</h3>${balance(data.coins)}</div>` +
    items.join("") +
    row("准星样式", "", button("sight", icon("repeat") + (data.sight ? "红色十字" : "黑色标尺")))
  );
}
export function missionsPanel(data) {
  return missions
    .map((m) => {
      const n = Math.min(m.goal, m.value(data));
      const claimed = data.claimed.includes(m.id);
      return row(
        m.name,
        m.detail + " · " + n + " / " + m.goal + meter(n / m.goal),
        button("claim-" + m.id, claimed ? "已领取" : icon("coin") + m.reward + " 领取", {
          variant: !claimed && n === m.goal ? "primary" : "secondary",
          disabled: claimed || n < m.goal,
          cls: "amount",
        }),
      );
    })
    .join("");
}
export function recordsPanel(data) {
  return (
    `<div class="record-line"><small>累计通过</small><small>手动最佳</small></div>` +
    levels
      .map((level) =>
        row(
          level.name,
          (data.completed[level.id]?.wins || 0) + " 次",
          button("level-" + level.id, recordLabel(level, data.records[level.id]) + icon("next"), {
            variant: "ghost",
            name: "选择" + level.name,
            cls: "record-pick",
          }),
        ),
      )
      .join("")
  );
}
function stat(text, value) {
  return `<div class="stat"><small>${text}</small><b>${value}</b></div>`;
}
export function resultsPanel(data, run, round, outcome, reason) {
  const { win, payout, bonus, best, improved, delta, manual, expired } = outcome;
  const { level } = round;
  const daily = Boolean(run.challenge);
  const complete = daily && dailyState(data).done;
  const score = level.type === "bonus";
  const timed = !score && level.type !== "hard";
  const metric = round.memory
    ? stat("安全落点", round.hits + " / 9")
    : round.tug
      ? stat("完美发力", round.tug.perfect + " 次")
      : win && level.type === "run"
        ? stat("起跑加速", round.boosts + " 次")
        : win && level.type === "trace"
          ? stat("用笔", round.strokes + " 笔")
          : !win && ["trace", "run"].includes(level.type)
            ? stat("完成进度", Math.round(round.progress * 100) + "%")
            : score
              ? stat("本局得分", round.hits + " 分")
              : ["trace", "run"].includes(level.type)
                ? ""
                : stat("命中 / 尝试", round.hits + " / " + round.shots);
  const record = improved
    ? !best
      ? "首次通过"
      : "新纪录 · " + (timed ? "快 " : "+") + delta
    : !manual
      ? "自动玩"
      : "";
  const { tourScore: rank } = outcome;
  const clue = rank?.first ? fragments[run.stage] : "";
  const last = run.tour && run.stage === order.length - 1 && win;
  const full = run.tour && totalStars(data) === order.length * 3;
  const title =
    full && rank?.prize
      ? "全星冠军"
      : last
        ? "巡回赛完成"
        : rank?.chapter
          ? "赛段完成"
          : complete
            ? "每日挑战完成"
            : win
              ? "挑战成功"
              : "挑战失败";
  const next = run.tour ? order[run.stage + 1] : daily ? dailyState(data).id : data.selected;
  const final = complete || expired || last || (full && !!rank?.prize);
  const main = final
    ? primary("home", "返回大厅", "home")
    : win
      ? primary("next", "下一关 · " + levels[next].name)
      : primary("retry", "重新挑战", "repeat");
  return `<div class="result-title ${win ? "won" : "lost"}"><h3>${rank?.chapter || last || (full && rank?.prize) ? icon("trophy") : ""}${title}</h3>
      ${win ? balance(payout + bonus + (rank?.prize || 0)) : ""}</div>
    ${rank ? '<div class="podium">' + starSet(rank.count) + "<b>" + totalStars(data) + " / 27</b></div>" : ""}
    ${run.tour ? objectives(goals(run.stage), rank?.marks) : ""}
    ${rank?.chapter ? '<div class="promotion">' + icon("chevrons") + "晋升" + ranks[rankOf(data)] + (run.stage === 2 ? " · 零点已开启" : run.stage === 5 ? " · 过桥可回看" : " · 回声室多一次机会") + "</div>" : ""}
    <div class="result-detail">${expired ? "今日关卡已更新" : win ? clue || record : reason}</div>
    <div class="stats">${metric}${stat("本局用时", round.elapsed.toFixed(2) + " 秒")}
    ${manual && !improved && data.records[level.id] ? stat("最佳", recordLabel(level, data.records[level.id])) : ""}</div>
    <div class="actions">${main}
      ${
        !final
          ? `<div class="pair">${win && !daily ? button("retry", icon("repeat") + "再玩一次") : ""}
        ${button("home", icon("home") + "返回大厅")}</div>`
          : last && !full
            ? button("improve", icon("award") + label("补星 · " + levels[order[nextStage(data)]].name))
            : run.tour
              ? button("retry", icon("repeat") + "再玩一次")
              : ""
      }
      ${run.profile.settings.auto ? button("stopAuto", "停止自动玩", { variant: "ghost", id: "countdown" }) : ""}
    </div>`;
}
