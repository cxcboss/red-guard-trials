// Tour order is independent of legacy level identifiers and free-play history.
export const chapters = ["资格赛", "晋级赛", "冠军赛"];
export const order = [5, 7, 4, 0, 3, 2, 1, 6, 8];
const quick = (seconds) => [seconds + " 秒内", (r) => r.elapsed <= seconds];
const few = (misses) => ["失误 ≤ " + misses + " 次", (r) => r.shots - r.hits <= misses];
const challenges = [
  ["完成三次判定", quick(16), ["零失误", (r) => r.shots === 3]],
  ["过桥", quick(23), quick(17)],
  ["判定 3 轮", quick(37), few(1)],
  ["找出九名违规者", quick(32), few(2)],
  ["拉回 5 格", ["零脱力", (r) => r.tug.misses === 0], ["完美发力 3 次", (r) => r.tug.perfect >= 3]],
  ["冲过终点", quick(19), ["起跑加速 2 次", (r) => r.boosts >= 2]],
  ["拿到 5 分", ["拿到 8 分", (r) => r.hits >= 8], ["连中 5 次", (r) => r.longest >= 5]],
  ["完整脱模", quick(14), ["一笔完成", (r) => r.strokes === 1]],
  ["拦截 6 人", quick(18), few(1)],
];
export function goals(index) {
  const [title, a, b] = challenges[order[index]];
  return [title, a[0], b[0]];
}
export function grade(round) {
  const [_, a, b] = challenges[round.level.id];
  return [true, a[1](round), b[1](round)];
}
export function normalizeTour(value) {
  const stars = [];
  if (Array.isArray(value)) {
    for (const rank of value.slice(0, order.length)) {
      if (![1, 2, 3].includes(rank)) break;
      stars.push(rank);
    }
  }
  return stars;
}
export const openStage = (data) => Math.min(data.tour.length, order.length - 1);
export function nextStage(data) {
  const pending = data.tour.findIndex((rank) => rank < 3);
  return data.tour.length === order.length && pending >= 0 ? pending : openStage(data);
}
export const totalStars = (data) => data.tour.reduce((n, v) => n + v, 0);
export function completeStage(data, index, round) {
  const marks = grade(round);
  const count = marks.filter(Boolean).length;
  const previous = data.tour[index] || 0;
  const clear = previous === 0;
  data.tour[index] = Math.max(count, previous);
  const chapter = clear && (index + 1) % 3 === 0;
  const trophy = chapter && index === order.length - 1;
  const prize = Math.max(0, count - previous) * 20 + (trophy ? 500 : chapter ? 150 : 0);
  data.coins += prize;
  return { marks, count, prize, chapter, trophy, first: clear };
}
