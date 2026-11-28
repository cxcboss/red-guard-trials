import { uniforms } from "./uniforms.js";

const definitions = [
  ["tutorial", "高台训练", "沙地操场", "tutorial", 3, 0],
  ["bridge", "玻璃桥", "镜廊剧场", "regular", 7, 10],
  ["light", "一二三，木头人", "沙地操场", "regular", 5, 35],
  ["sugar", "糖饼裁判", "露天游乐场", "regular", 6, 80],
  ["rope", "拔河对决", "高空吊台", "regular", 1, 0],
  ["run", "木头人冲刺", "参赛者视角", "bonus", 1, 35],
  ["bonus", "限时扫场", "沙地操场", "bonus", 23, 20],
  ["trace", "糖饼挑战", "参赛者视角", "bonus", 1, 30],
  ["hard", "硬核挑战", "沙地操场", "hardcore", 5, 0],
];
export const levels = definitions.map(([type, name, place, group, goal, time], id) => ({
  id, type, name, place, group, goal, time,
}));
const regular = levels.filter((level) => level.group === "regular");
export const hints = {
  tutorial: "按住开镜，拖动对准红色编号，松手开火",
  bridge: "选手走上危险玻璃时，瞄准红框玻璃或红色编号，松手开火",
  light: "红灯时按红色编号射击，留意跑动的选手",
  sugar: "观察选手手中的糖饼，淘汰出现红色编号的选手",
  rope: "等待两队分出胜负，对准落败一侧标红的绳结开火",
  run: "绿灯按住前进，听到红灯立即松手停下",
  bonus: "按住连续开火，拖动准星，在倒计时结束前得分",
  trace: "沿五星刻痕移动针尖，逐块剥下外圈",
  hard: "在任一对手越过绿线前，淘汰全部粉衣对手",
};
const defaults = {
  schema: 2,
  unlocked: 0,
  selected: 0,
  resumeId: 0,
  regularRounds: 0,
  coins: 0,
  completed: {},
  hits: 0,
  shots: 0,
  skin: 0,
  owned: [0],
  capacity: 0,
  reload: 0,
  sight: 0,
  claimed: [],
  settings: { music: true, sound: true, vibrate: true, sensitivity: 1, auto: false },
};
// Keep the original storage key so installed web players retain equipment and settings.
const key = "red-guard-trials-v1";
const legacyEntries = [0, 1, 2, 3, 4, 5, 6, 7, 1, 2, 4, 3, 5, 7, 8];
const integer = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
};

export function levelForRun(data, id = data.selected) {
  const level = levels[id] || levels[0];
  if (level.type !== "hard") return level;
  const wins = integer(data.completed?.[level.id]?.wins);
  return { ...level, goal: Math.min(33, level.goal + wins) };
}
export function isLevelAvailable(data, id) {
  if (!Number.isInteger(id)) return false;
  const level = levels[id];
  if (!level) return false;
  if (data.freePlay) return true;
  if (id === 0 || id === data.resumeId || data.completed[id]) return true;
  if (level.group === "regular") return id <= Math.min(4, data.regularRounds + 1) && data.resumeId > 0;
  if (level.group === "hardcore") return data.regularRounds >= 3 || data.unlocked === level.id;
  return data.resumeId > 0;
}
function syncUnlocked(data) {
  data.unlocked = Math.max(...levels.filter((level) => isLevelAvailable(data, level.id)).map((level) => level.id));
}
export function nextLevelId(data, id) {
  if (id !== data.resumeId) return data.resumeId;
  if (id === 0) return regular[0].id;
  const i = regular.findIndex((level) => level.id === id);
  return i < 0 ? data.resumeId : regular[(i + 1) % regular.length].id;
}
export function recordStageWin(data, level) {
  const next = nextLevelId(data, level.id);
  if (level.id === data.resumeId && level.group === "regular") data.regularRounds++;
  data.resumeId = next;
  data.selected = next;
  syncUnlocked(data);
  return next;
}
function migrateLegacy(data, old) {
  data.completed = {};
  let highestCompleted = -1;
  for (const [entry, record] of Object.entries(old.completed || {})) {
    const id = legacyEntries[entry];
    if (id === undefined || !record || typeof record !== "object") continue;
    const previous = data.completed[id];
    const wins = Math.max(1, integer(record.wins));
    const fast = [previous?.time, record.time].filter((time) => Number.isFinite(time));
    data.completed[id] = { ...record, wins: wins + (previous?.wins || 0) };
    if (fast.length) data.completed[id].time = Math.min(...fast);
    highestCompleted = Math.max(highestCompleted, Number(entry));
  }
  const reached = Math.min(Math.max(integer(old.unlocked), highestCompleted + 1), legacyEntries.length - 1);
  // Completing an old entry advanced the linear story once, even after several replays.
  data.regularRounds = legacyEntries.slice(1, reached).filter((id) => levels[id].group === "regular").length;
  data.resumeId = reached > 0 ? regular[data.regularRounds % regular.length].id : 0;
  data.unlocked = reached >= 14 ? 8 : 0;
  data.selected = legacyEntries[integer(old.selected)] ?? data.resumeId;
}
export function normalizeProgress(raw, { freePlay = false } = {}) {
  const input = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const data = Object.assign(JSON.parse(JSON.stringify(defaults)), input);
  data.settings = { ...defaults.settings, ...input.settings };
  data.freePlay = freePlay;
  if (input.schema !== 2) migrateLegacy(data, input);
  data.schema = 2;
  data.regularRounds = integer(data.regularRounds);
  if (!data.completed || typeof data.completed !== "object" || Array.isArray(data.completed)) data.completed = {};
  if (![0, ...regular.map((level) => level.id)].includes(data.resumeId)) data.resumeId = 0;
  if (freePlay) data.owned = uniforms.map((_, index) => index);
  if (!Array.isArray(data.owned)) data.owned = [0];
  if (!Number.isInteger(data.skin) || !uniforms[data.skin] || !data.owned.includes(data.skin)) data.skin = 0;
  syncUnlocked(data);
  if (!isLevelAvailable(data, data.selected)) data.selected = data.resumeId;
  return data;
}
export function load(storage = globalThis.localStorage, options) {
  let raw;
  try { raw = JSON.parse(storage.getItem(key)); } catch {}
  return normalizeProgress(raw, options);
}
export function save(data, storage = globalThis.localStorage) {
  const { freePlay, ...progress } = data;
  try { storage.setItem(key, JSON.stringify(progress)); } catch {}
}
export const missions = [
  {
    id: "first",
    name: "初次执勤",
    detail: "通过高台训练",
    goal: 1,
    value: (d) => Number(!!d.completed[0]),
    reward: 80,
  },
  {
    id: "targets",
    name: "百发百中",
    detail: "累计命中 30 次",
    goal: 30,
    value: (d) => d.hits,
    reward: 160,
  },
  {
    id: "tour",
    name: "全勤守卫",
    detail: "体验全部 9 种任务",
    goal: levels.length,
    value: (d) => Object.keys(d.completed).length,
    reward: 400,
  },
];
