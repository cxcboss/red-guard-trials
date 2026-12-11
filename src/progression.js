import { missions, recordStageWin } from "./campaign.js";
import { uniforms, wardrobe } from "./uniforms.js";

export function settleRound(data, round, win, { advance = true } = {}) {
  const level = round.level;
  if (!["run", "trace"].includes(level.type)) data.hits += round.hits;
  data.shots += round.shots;
  if (!win) return 0;

  const scoreRound = level.type === "bonus";
  const reward = scoreRound
    ? round.hits * 12
    : 45 + level.goal * 9 + Math.max(0, round.hits - round.errors) * 3;
  const best = data.completed[level.id];
  data.completed[level.id] = {
    time: Math.min(best?.time ?? Infinity, round.elapsed),
    wins: (best?.wins || 0) + 1,
    ...(scoreRound && {
      bestScore: Math.max(best?.bestScore || 0, round.hits),
    }),
  };
  data.coins += reward;
  if (advance) recordStageWin(data, level);
  return reward;
}

export function purchaseUpgrade(data, key) {
  if (!["capacity", "reload"].includes(key)) return false;
  const rank = data[key];
  const cost = 70 + rank * 65;
  if (rank >= 3 || data.coins < cost) return false;
  data.coins -= cost;
  data[key]++;
  return true;
}

export function equipUniform(data, index, { purchase = false } = {}) {
  const collection = data.freePlay ? wardrobe : uniforms;
  if (!Number.isInteger(index) || !collection[index]) return false;
  if (!data.owned.includes(index)) {
    if (data.freePlay && !purchase) return false;
    const cost = collection[index].cost ?? index * 150;
    if (data.coins < cost) return false;
    data.coins -= cost;
    data.owned.push(index);
  }
  data.skin = index;
  return true;
}

export function claimReward(data, id) {
  const mission = missions.find((item) => item.id === id);
  if (
    !mission ||
    data.claimed.includes(id) ||
    mission.value(data) < mission.goal
  )
    return false;
  data.claimed.push(id);
  data.coins += mission.reward;
  return true;
}
