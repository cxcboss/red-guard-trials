import { normalizeNight } from "./night.js";
import { completeStage, normalizeTour, order, openStage } from "./tour.js";
import { levels, load, save } from "../campaign.js";
import { settleRound } from "../progression.js";

export const dailyReward = 180;
export const scoreToPass = 3;
const dayLength = 86400000;

export function localDay(date = new Date()) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayLength);
}

// Use calendar days, including across DST. Each route has a short opener,
// one timing exercise and a longer finale. No high-level upgrades required.
export function route(day) {
  return [
    [0, 7, 5],
    [4, 6],
    [1, 3, 2],
  ].map((pool, i) => {
    const offset = i === 2 ? Math.floor(day / 3) : day;
    return pool[offset % pool.length];
  });
}

export function dailyState(data, day = localDay()) {
  const current = data.daily?.day === day ? data.daily.step : 0;
  const ids = route(day);
  return { day, ids, step: current, id: ids[current], done: current === ids.length };
}

export function openProfile(storage) {
  const data = load(storage, { freePlay: true });
  data.tour = normalizeTour(data.tour);
  data.night = normalizeNight(data.night, data.tour.length >= 3);
  const records = {};
  for (const level of levels) {
    const best = data.records?.[level.id];
    if (Number.isFinite(best) && best > 0 && best < 1e8) records[level.id] = best;
  }
  data.records = records;
  const daily = data.daily;
  data.daily =
    Number.isInteger(daily?.day) && Number.isInteger(daily.step) && daily.step > 0 && daily.step <= 3
      ? { day: daily.day, step: daily.step }
      : null;
  return data;
}

export function beginRun(data, daily, day = localDay(), stage = null) {
  const tour = stage !== null;
  if (tour && (daily || !Number.isInteger(stage) || stage < 0 || stage > openStage(data))) return null;
  const challenge = daily ? dailyState(data, day) : null;
  const id = tour ? order[stage] : challenge ? challenge.id : data.selected;
  if (id == null) return null;
  const auto = !daily && !tour && data.settings.auto;
  return {
    id,
    challenge,
    tour,
    stage,
    assisted: auto,
    settled: false,
    // A daily session cannot modify the player's normal autoplay preference.
    profile: daily || tour ? { ...data, settings: { ...data.settings, auto: false } } : data,
  };
}

export function recordLabel(level, value) {
  if (!value) return "—";
  if (level.type === "hard") return value + " 人";
  if (level.type === "bonus") return value + " 分";
  return value.toFixed(2) + " 秒";
}

export function finishRun(data, run, round, win, today = localDay()) {
  if (run.settled || round.level.id !== run.id) return null;
  run.settled = true;
  const { id, challenge } = run;
  const level = round.level;
  const score = level.type === "hard" || level.type === "bonus";
  const value = score ? round.hits : Math.max(0.01, Math.round(round.elapsed * 100) / 100);
  const best = data.records[id];
  const manual = !run.assisted && !round.data.settings.auto;
  const improved = win && manual && (!best || (score ? value > best : value < best));
  const payout = settleRound(data, round, win, { advance: !challenge && !run.tour });
  if (improved) data.records[id] = value;
  const tourScore = run.tour && manual && win ? completeStage(data, run.stage, round) : null;
  let bonus = 0;
  const expired = challenge && challenge.day !== today;
  if (challenge && win && manual && !expired) {
    const current = dailyState(data, today);
    if (current.id === id && current.step === challenge.step) {
      data.daily = { day: today, step: current.step + 1 };
      if (data.daily.step === current.ids.length) {
        bonus = dailyReward;
        data.coins += bonus;
      }
    }
  }
  // Keep all web currency exactly representable, even with damaged saves.
  data.coins = Math.min(999999999, data.coins);
  return {
    win,
    payout,
    tourScore,
    bonus,
    value,
    best,
    improved,
    manual,
    expired,
    delta: improved && best ? recordLabel(level, Math.abs(best - value)) : null,
  };
}

export { save };
