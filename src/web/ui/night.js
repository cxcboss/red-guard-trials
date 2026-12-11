import { levels } from "../../campaign.js";
import { rankOf, ranks, fragments, paths, modifiers } from "../night.js";
import { primary, button, balance, thumb, icon } from "./controls.js";

export function archivePanel(data) {
  const rank = rankOf(data);
  const next = fragments.slice(0, data.tour.length + 1);
  const cards = next
    .map((line, i) => {
      const found = i < data.tour.length;
      return (
        "<li><small>0" +
        (i + 1) +
        "</small><span>" +
        (found ? line : "未解锁") +
        "</span>" +
        icon(found ? "check" : "lock") +
        "</li>"
      );
    })
    .join("");
  const promotions = ["主线 03 晋升", "起跑加速延长", "过桥可回看一次", "回声室多一次机会"];
  const ends = paths
    .map((p, i) =>
      data.night.best[i] ? "<li>" + icon("door") + "<span>" + p.ending + "</span></li>" : "",
    )
    .join("");
  return (
    '<div class="promotion">' +
    icon("chevrons") +
    "<h3>" +
    ranks[rank] +
    "</h3><small>" +
    promotions[rank] +
    '</small></div><ol class="fragments">' +
    cards +
    ends +
    "</ol>"
  );
}
export function nightCard(data) {
  const { route, step, best } = data.night;
  const path = paths[route];
  const options = paths
    .map((p, i) =>
      button("route-" + i, icon(i ? "chevrons" : "signal") + p.name, {
        pressed: i === route,
        disabled: !!step,
      }),
    )
    .join("");
  const routeList = path.ids
    .map((id, i) => {
      const secret = id === 9;
      const text = secret && !best[route] && step < 3 ? "隐藏关" : modifiers[id];
      return (
        '<li class="' +
        (i < step ? "passed" : i === step ? "current" : "") +
        '">' +
        (secret ? icon(i <= step || best[route] ? "door" : "lock") : thumb(levels[id])) +
        "<span>" +
        text +
        "</span></li>"
      );
    })
    .join("");
  return (
    '<div class="night-card"><div class="pair">' +
    options +
    '</div><ol class="night-track">' +
    routeList +
    '</ol><div class="night-meta">' +
    icon("trophy") +
    "<b>" +
    (step ? step + " 连胜" : "三连胜开门") +
    "</b><small>" +
    (best[route] ? best[route].toFixed(2) + " 秒" : "") +
    "</small>" +
    balance(best[route] ? 160 : 400) +
    "</div></div>"
  );
}
export function nightResults(run, outcome, reason) {
  const { stale, win, finished, prize, elapsed } = outcome;
  const text = stale
    ? "进度已更新"
    : finished
      ? "零点通关"
      : !win
        ? "连胜中断"
        : run.step === 2
          ? "回声室已开启"
          : run.step + 1 + " 连胜";
  const detail = stale ? "" : finished ? paths[run.route].ending : win ? "" : reason;
  return (
    '<div class="result-title ' +
    (win ? "won" : "lost") +
    '"><h3>' +
    icon(win ? "trophy" : "signal") +
    text +
    "</h3>" +
    (prize ? balance(prize) : "") +
    '</div><div class="result-detail">' +
    detail +
    "</div>" +
    (elapsed
      ? '<div class="night-meta">' +
        paths[run.route].name +
        "<small>" +
        elapsed.toFixed(2) +
        " 秒</small></div>"
      : "") +
    '<div class="actions">' +
    (stale || finished
      ? primary("home", "返回大厅", "home")
      : (win
          ? primary("next", run.step === 2 ? "进入回声室" : "下一关")
          : primary("retry", "从头挑战", "repeat")) + button("home", icon("home") + "返回大厅")) +
    "</div>"
  );
}
