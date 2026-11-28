import assert from "node:assert/strict";
import test from "node:test";
import { isLevelAvailable, levels, load, normalizeProgress, recordStageWin, save } from "../src/campaign.js";
import { equipUniform } from "../src/progression.js";
import { uniforms } from "../src/uniforms.js";
import { bridgeFrame, bridgePanel, contestantSpawns, makeBridgePlan } from "../src/staging.js";

test("四项主线循环，额外玩法和已过关卡返回主线所在位置", () => {
  const data = normalizeProgress(null);
  assert.equal(isLevelAvailable(data, 6), false);
  assert.equal(recordStageWin(data, levels[0]), 1);
  assert.equal(isLevelAvailable(data, 6), true);
  assert.equal(recordStageWin(data, levels[6]), 1);
  assert.equal(recordStageWin(data, levels[1]), 2);
  assert.equal(recordStageWin(data, levels[1]), 2);
  assert.equal(recordStageWin(data, levels[2]), 3);
  assert.equal(isLevelAvailable(data, 8), false);
  assert.equal(recordStageWin(data, levels[3]), 4);
  assert.equal(isLevelAvailable(data, 8), true);
  assert.equal(recordStageWin(data, levels[4]), 1);
  assert.equal(data.regularRounds, 4);
  assert.equal(recordStageWin(data, levels[8]), 1);
});

test("旧15项存档合并同玩法成绩，保留选中硬核、装备和故事进度", () => {
  const state = normalizeProgress({ unlocked: 14, selected: 14, coins: 350, capacity: 2,
    completed: { 0: { time: 4, wins: 1 }, 1: { time: 23, wins: 4 }, 8: { time: 17, wins: 1 }, 14: { time: 42, wins: 3 } },
  });
  assert.deepEqual(state.completed[1], { time: 17, wins: 5 });
  assert.deepEqual(state.completed[8], { time: 42, wins: 3 });
  assert.equal(state.coins, 350);
  assert.equal(state.capacity, 2);
  assert.equal(state.selected, 8);
  assert.equal(state.resumeId, 1);
  assert.equal(state.regularRounds, 8);
  const early = normalizeProgress({ unlocked: 2, selected: 1, completed: { 1: { time: 15, wins: 7 } } });
  assert.equal(early.resumeId, 2);
  assert.equal(early.regularRounds, 1);
  assert.deepEqual(normalizeProgress(JSON.parse(JSON.stringify(state))), state);
});

test("网页新玩家直接选择九种玩法与五套免费皮肤，重开保留选择和真实成绩", () => {
  const store = new Map();
  const local = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
  const access = { freePlay: true };
  const data = load(local, access);
  assert.equal(levels.length, 9);
  assert.equal(uniforms.length, 5);
  assert.ok(levels.every(({ id }) => isLevelAvailable(data, id)));
  assert.deepEqual(data.completed, {});
  for (const id of data.owned) {
    assert.equal(equipUniform(data, id), true);
    assert.equal(data.skin, id);
    assert.equal(data.coins, 0);
  }
  assert.equal(equipUniform(data, 5), false);
  data.selected = 8;
  save(data, local);
  const reloaded = load(local, access);
  assert.equal(reloaded.selected, 8);
  assert.equal(reloaded.skin, 4);
  assert.equal(reloaded.resumeId, 0);
  assert.deepEqual(reloaded.completed, {});
  const veteran = normalizeProgress({ schema: 2, coins: 259, selected: 4, skin: 2,
    owned: [0, 2], completed: { 1: { wins: 3, time: 22 } } }, access);
  assert.deepEqual(veteran.owned, [0, 1, 2, 3, 4]);
  assert.equal(veteran.skin, 2);
  assert.equal(veteran.selected, 4);
  assert.equal(veteran.coins, 259);
  assert.deepEqual(veteran.completed, { 1: { wins: 3, time: 22 } });
});

test("桥上队列逐排跳跃，后续选手走安全一侧，最后两人到对岸", () => {
  const plan = makeBridgePlan(() => 0.72);
  assert.equal(contestantSpawns("bridge").length, 9);
  assert.equal(new Set(contestantSpawns("bridge").map((p) => p[1])).size, 9);
  for (let i = 0; i < 7; i++) {
    assert.equal(bridgeFrame(plan, i, 0).ready, false);
    const stopped = bridgeFrame(plan, i, 20);
    assert.equal(stopped.ready, true);
    assert.equal(stopped.tile, bridgePanel(plan.stops[i], 1 - plan.lanes[plan.stops[i]]).tile);
    assert.equal(stopped.y, 0);
  }
  const previousRow = plan.stops[0];
  assert.equal(bridgeFrame(plan, 1, 0.18 + (previousRow + 0.98) * (29 / 30)).tile, bridgePanel(previousRow, plan.lanes[previousRow]).tile);
  assert.equal(bridgeFrame(plan, 7, 20).escaped, true);
  assert.equal(bridgeFrame(plan, 8, 20).escaped, true);
});
