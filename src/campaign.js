export const levels = [
  ["tutorial", "高台训练", "沙地靶场", 3, 0],
  ["bridge", "玻璃桥", "镜廊剧场", 7, 8],
  ["light", "一二三，木头人", "沙地操场", 4, 45],
  ["sugar", "糖饼裁判", "糖饼工场", 4, 36],
  ["rope", "拔河对决", "空中擂台", 2, 28],
  ["run", "绿灯冲刺", "参赛者视角", 1, 42],
  ["bonus", "奖励回合", "沙地操场", 7, 34],
  ["trace", "糖饼挑战", "参赛者视角", 1, 40],
  ["bridge", "玻璃桥夜班", "镜廊剧场", 8, 7],
  ["light", "最后的红灯", "沙地操场", 6, 45],
  ["rope", "悬空决胜", "空中擂台", 3, 32],
  ["sugar", "糖饼终审", "糖饼工场", 6, 41],
  ["run", "终点冲刺", "参赛者视角", 1, 40],
  ["trace", "星形糖饼", "参赛者视角", 1, 52],
  ["hard", "硬核挑战", "最终考场", 8, 38],
].map(([type, name, place, goal, time], i) => ({
  id: i,
  type,
  name,
  place,
  goal,
  time,
}));
export const hints = {
  tutorial: "按住开镜，拖动对准红色编号，松手开火",
  bridge: "选手踩上红框玻璃后，倒计时内将其淘汰",
  light: "绿灯观察，红灯淘汰仍在移动的选手",
  sugar: "找到糖饼碎裂、亮起红色编号的选手",
  rope: "瞄准落败队一侧标红的绳结，松手切断",
  run: "绿灯按住前进，红灯前松手停下",
  bonus: "在限时内连续淘汰红色编号的选手",
  trace: "从亮点起沿糖饼刻痕拖动，可以松手续刻",
  hard: "限时清除红色编号，误击即告失败",
};
const defaults = {
  unlocked: 0,
  selected: 0,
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
  settings: {
    music: true,
    sound: true,
    vibrate: true,
    sensitivity: 1,
    auto: false,
  },
};
const key = "red-guard-trials-v1";
export function load() {
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}
  const d = Object.assign(structuredCloneSafe(defaults), data);
  d.settings = { ...defaults.settings, ...data.settings };
  d.unlocked = Math.max(
    0,
    Math.min(levels.length - 1, Number(d.unlocked) || 0),
  );
  d.selected = Math.max(0, Math.min(d.unlocked, Number(d.selected) || 0));
  return d;
}
function structuredCloneSafe(v) {
  return JSON.parse(JSON.stringify(v));
}
export function save(data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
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
    detail: "完成全部 15 关",
    goal: 15,
    value: (d) => Object.keys(d.completed).length,
    reward: 400,
  },
];
