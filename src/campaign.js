import { uniforms, wardrobe } from "./uniforms.js";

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
  settings: { music: true, sound: true, vibrate: true, sensitivity: 1, auto: false, economy: false },
};
// Keep the original storage key so installed web players retain equipment and settings.
export const storageKey = "red-guard-trials-v1";
const legacyEntries = [0, 1, 2, 3, 4, 5, 6, 7, 1, 2, 4, 3, 5, 7, 8];
const integer = (value) => {
  const n = typeof value === 'number' || typeof value === 'string' ? Number(value) : 0;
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
    if (!/^\d+$/.test(entry)) continue;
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
  const data = { ...JSON.parse(JSON.stringify(defaults)) };
  for (const key of [...Object.keys(defaults), "records", "daily","tour","night"])
    if (Object.prototype.hasOwnProperty.call(input, key)) data[key] = input[key];
  data.settings = { ...defaults.settings };
  for (const key of ["music", "sound", "vibrate", "auto", "economy"])
    if (typeof input.settings?.[key] === "boolean") data.settings[key] = input.settings[key];
  if(freePlay)for(const key of ["musicVolume","soundVolume"]){
    if(Number.isFinite(input.settings?.[key]))data.settings[key]=Math.min(100,Math.max(0,Math.round(input.settings[key])));
  }
  if (Number.isFinite(input.settings?.sensitivity))
    data.settings.sensitivity = Math.max(0.55, Math.min(1.6, input.settings.sensitivity));
  data.freePlay = freePlay;
  if (input.schema !== 2) migrateLegacy(data, input);
  data.schema = 2;
  for (const field of ["coins", "shots", "hits", "regularRounds"])
    data[field] = Math.min(999999999, integer(data[field]));
  for (const field of ["capacity", "reload"])
    data[field] = Math.min(3, integer(data[field]));
  data.sight = Number(data.sight === 1);
  data.claimed = missions.filter((m) => Array.isArray(data.claimed) && data.claimed.includes(m.id)).map((m) => m.id);
  const completed = {};
  for (const level of levels) {
    const old = data.completed?.[level.id];
    if (!old || !integer(old.wins)) continue;
    const record = { wins: Math.min(999999999, integer(old.wins)) };
    if (Number.isFinite(old.time) && old.time > 0) record.time = old.time;
    if (level.type === "bonus") record.bestScore = Math.min(level.goal, integer(old.bestScore));
    completed[level.id] = record;
  }
  data.completed = completed;
  if (![0, ...regular.map((level) => level.id)].includes(data.resumeId)) data.resumeId = 0;
  const available = freePlay ? wardrobe : uniforms;
  const owned = new Set(Array.isArray(data.owned) ? data.owned : []);
  data.owned = available.map((_,i)=>i).filter(i => i===0 || (freePlay && !available[i].cost) || owned.has(i));
  if (!data.owned.includes(data.skin)) data.skin = 0;
  syncUnlocked(data);
  if (!isLevelAvailable(data, data.selected)) data.selected = data.resumeId;
  return data;
}
export function load(storage, options) {
  let raw;
  try { raw = JSON.parse((storage ?? globalThis.localStorage).getItem(storageKey)); } catch {}
  return normalizeProgress(raw, options);
}
export function save(data, storage) {
  const { freePlay, ...progress } = data;
  try {
    (storage ?? globalThis.localStorage).setItem(storageKey, JSON.stringify(progress));
    return true;
  } catch { return false; }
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
    name: "稳定发挥",
    detail: "累计命中 30 次",
    goal: 30,
    value: (d) => d.hits,
    reward: 160,
  },
  {
    id: "tour",
    name: "全勤守卫",
    detail: "完成全部 9 种玩法",
    goal: levels.length,
    value: (d) => Object.keys(d.completed).length,
    reward: 400,
  },
];
