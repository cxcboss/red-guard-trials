import test from "node:test";
import assert from "node:assert/strict";
import {
  openProfile,
  dailyReward,
  dailyState,
  route,
  beginRun,
  finishRun,
  localDay,
  save,
} from "../src/web/session.js";
import { webLevel, WebRound, objective } from "../src/web/play.js";
import { equipUniform, claimReward, purchaseUpgrade } from "../src/progression.js";
import { levels, normalizeProgress } from "../src/campaign.js";
import { wardrobe } from "../src/uniforms.js";
import { Round } from "../src/round.js";

function storage(initial) {
  let state = JSON.stringify(initial);
  return {
    getItem: () => state,
    setItem: (_, v) => {
      state = v;
    },
  };
}
const profile = (state) => openProfile(storage({ schema: 2, ...state }));
const mockRound = (run, elapsed = 5, hits = 3) => ({
  level: levels[run.id],
  data: run.profile,
  hits,
  elapsed,
  shots: 3,
  errors: 0,
});

test("每天三关不重复，跨月、跨年按本机日历滚动", () => {
  const day = localDay(new Date(2026, 11, 31, 23, 59));
  assert.equal(localDay(new Date(2027, 0, 1, 0, 0)), day + 1);
  for (let d = day; d < day + 365; d++) {
    assert.equal(new Set(route(d)).size, 3);
    assert.notDeepEqual(route(d), route(d + 1));
    for (const id of route(d)) assert.ok(levels[id]);
  }
});
test("每日只认手动，失败保留原位，跨刷新续关，三关奖励只结一次", () => {
  const day = 20798;
  const local = storage({
    schema: 2,
    selected: 7,
    resumeId: 3,
    regularRounds: 6,
    settings: { auto: true },
  });
  let data = openProfile(local);
  const first = beginRun(data, true, day);
  assert.equal(first.profile.settings.auto, false);
  assert.equal(data.settings.auto, true);
  const loss = finishRun(data, first, mockRound(first), false, day);
  assert.equal(loss.payout, 0);
  assert.equal(dailyState(data, day).step, 0);
  for (let i = 0; i < 3; i++) {
    const run = beginRun(data, true, day);
    assert.equal(run.id, route(day)[i]);
    const before = data.coins;
    const result = finishRun(data, run, mockRound(run), true, day);
    assert.equal(result.bonus, i === 2 ? dailyReward : 0);
    assert.equal(finishRun(data, run, mockRound(run), true, day), null);
    assert.equal(data.coins, before + result.payout + result.bonus);
    assert.equal(save(data, local), true);
    data = openProfile(local);
    assert.equal(dailyState(data, day).step, i + 1);
    assert.equal(data.selected, 7);
    assert.equal(data.resumeId, 3);
    assert.equal(data.regularRounds, 6);
    assert.equal(data.settings.auto, true);
  }
  assert.equal(beginRun(data, true, day), null);
  assert.equal(dailyState(data, day + 1).step, 0);
  assert.equal(Object.keys(data.records).length, 3);
});
test("跨零点只保留关卡成绩，昨日挑战不能占用新进度", () => {
  const data = profile({ daily: { day: 100, step: 2 } });
  const run = beginRun(data, true, 100);
  const result = finishRun(data, run, mockRound(run), true, 101);
  assert.equal(result.bonus, 0);
  assert.equal(result.expired, true);
  assert.ok(result.payout > 0);
  assert.equal(dailyState(data, 101).step, 0);
});
test("中途开过自动玩不会写手动最佳，旧纪录不冒充手动成绩", () => {
  const data = profile({ completed: { 0: { wins: 1, time: 1 } } });
  assert.deepEqual(data.records, {});
  const run = beginRun(data, false);
  run.assisted = true;
  finishRun(data, run, mockRound(run), true);
  assert.equal(data.completed[0].wins, 2);
  assert.equal(data.records[0], undefined);
  assert.equal(data.resumeId, 1);
  assert.equal(claimReward(data, "first"), true);
  assert.equal(claimReward(data, "first"), false);
});
test("计时取最短、计分取最高、失败不改纪录", () => {
  const data = profile({});
  for (const id of [7, 6, 8]) {
    for (const [time, hits, win] of [
      [12.5, 5, true],
      [11.68, 7, true],
      [20, 4, true],
      [9, 9, false],
    ]) {
      data.selected = id;
      const run = beginRun(data, false);
      const result = finishRun(data, run, mockRound(run, time, hits), win);
      if (time === 11.68) assert.equal(result.delta, id === 7 ? "0.82 秒" : id === 6 ? "2 分" : "2 人");
    }
  }
  assert.deepEqual(data.records, { 6: 7, 7: 11.68, 8: 7 });
});
test("损坏字段不会注入面板或破坏金币计算，受限存储返回失败", () => {
  const data = profile({
    coins: "<img>",
    hits: -4,
    shots: "8",
    capacity: 40,
    reload: "bad",
    claimed: {},
    records: { 1: "42", 6: NaN },
    daily: { day: 1, step: 99 },
    settings: { auto: "yes", sensitivity: 55 },
    completed: { 0: { wins: "<svg>" }, 2: { time: {}, wins: 2 }, 20: { wins: 10 } },
  });
  assert.equal(data.coins, 0);
  assert.equal(data.capacity, 3);
  assert.equal(data.reload, 0);
  assert.equal(data.hits, 0);
  assert.equal(data.shots, 8);
  assert.deepEqual(data.claimed, []);
  assert.deepEqual(data.completed, { 2: { wins: 2 } });
  assert.deepEqual(data.records, {});
  assert.equal(data.daily, null);
  assert.equal(data.settings.auto, false);
  assert.equal(data.settings.sensitivity, 1.6);
  assert.equal(
    save(data, {
      setItem() {
        throw Error("quota");
      },
    }),
    false,
  );
  assert.equal(
    openProfile({
      getItem() {
        throw Error("denied");
      },
    }).skin,
    0,
  );
});
test("试穿不扣币，余额不足无法购买，解锁只扣一次且重开保留", () => {
  const local = storage(null),
    data = openProfile(local);
  const index = wardrobe.length - 1,
    cost = wardrobe[index].cost;
  assert.equal(equipUniform(data, index, { purchase: true }), false);
  data.coins = cost;
  assert.equal(equipUniform(data, index), false);
  assert.equal(data.coins, cost);
  assert.equal(equipUniform(data, index, { purchase: true }), true);
  assert.equal(equipUniform(data, index), true);
  assert.equal(data.coins, 0);
  assert.equal(purchaseUpgrade(data, "reload"), false);
  save(data, local);
  assert.equal(openProfile(local).skin, index);
  assert.deepEqual(openProfile(local).owned, [0, 1, 2, 3, 4, index]);
  assert.equal(equipUniform(normalizeProgress({ coins: 4000 }), index, { purchase: true }), false);
});
test("首触前不扣时，零分无法过关，结算动画不进入成绩", () => {
  for (const hits of [0, 2, 3]) {
    let outcome;
    const round = Object.assign(Object.create(Round.prototype), {
      level: webLevel(6),
      data: { settings: { auto: false } },
      sound: { play() {} },
      world: { update() {} },
      time: 0.04,
      elapsed: 0,
      waitingStart: true,
      hits,
      cool: 0,
      flash: 0,
      noteTime: 0,
      mark: 0,
      draw() {},
      ui() {},
      finish(r) {
        outcome = r;
      },
    });
    round.update(0.1);
    assert.equal(round.time, 0.04);
    assert.equal(round.elapsed, 0);
    round.waitingStart = false;
    round.update(0.05);
    for (let i = 0; i < 25; i++) round.update(0.05);
    assert.equal(round.elapsed, 0.05);
    assert.equal(outcome.win, hits >= 3);
  }
});
test("冲刺状态不用颜色也能辨认，糖饼提示对应真实进度", () => {
  const r = { level: webLevel(5), data: { settings: {} }, progress: 0.72 };
  assert.match(objective(r).goal, /按住前进/);
  assert.match(objective({ ...r, red: true }).goal, /松手停下/);
  assert.equal(objective({ ...r, level: webLevel(7), tin: { count: 18 } }).goal, "刻痕 18 / 25");
});
