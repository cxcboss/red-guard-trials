import test from "node:test";
import assert from "node:assert/strict";
import { openProfile } from "../src/web/session.js";
import {
  Echo,
  beginNight,
  finishNight,
  rankOf,
  nightLevel,
  paths,
  normalizeNight,
} from "../src/web/night.js";
import { Crossing, Tug } from "../src/web/contests.js";
import { webLevel } from "../src/web/play.js";
import { trackFor } from "../src/web/score.js";

const profile = (extra = {}) =>
  openProfile({ getItem: () => JSON.stringify({ schema: 2, tour: [2, 1, 1], ...extra }) });
const mock = (run) => ({ data: run.profile, level: { id: run.id }, elapsed: 8.5 });
test("资格赛开启零点。旧存档和损坏的路线不会绕过主线", () => {
  const locked = profile({ tour: [2, 3], night: { seed: 777, step: 3 } });
  assert.equal(beginNight(locked), null);
  assert.equal(locked.night.step, 0);
  assert.deepEqual(
    normalizeNight({ route: 2, step: 3, seed: NaN, best: ["0.1", Infinity] }),
    normalizeNight(),
  );
  for (let i = 0; i <= 9; i++)
    assert.equal(rankOf(profile({ tour: Array(i).fill(3) })), Math.floor(i / 3));
  assert.equal(trackFor({ type: "signal" }), 4);
});
test("两条路线都要三连胜，存档可续。两次首通奖励和重玩奖励独立", () => {
  let data = profile({ settings: { auto: true } });
  for (const route of [0, 1, 1]) {
    data.night.route = route;
    for (const [step, id] of paths[route].ids.entries()) {
      const run = beginNight(data);
      assert.equal(run.id, id);
      assert.equal(run.step, step);
      assert.equal(run.profile.settings.auto, false);
      assert.equal(data.settings.auto, true);
      const again = beginNight(profile(data));
      assert.equal(again.seed, run.seed);
      const result = finishNight(data, run, mock(run), true);
      assert.equal(result.finished, step === 3);
      assert.equal(finishNight(data, run, mock(run), true), null);
      assert.equal(finishNight(data, again, mock(again), true).stale, true);
      data = profile(data);
    }
    assert.equal(data.night.step, 0);
    assert.equal(data.night.best[route], 34);
  }
  assert.equal(data.coins, 960);
  assert.deepEqual(data.records, {});
});
test("失败清空本次连胜，不撤回已获结局或金币", () => {
  const data = profile({ coins: 300, night: { best: [32, 0], step: 3, route: 0, seed: 210912 } });
  const run = beginNight(data);
  assert.equal(finishNight(data, run, mock(run), false).win, false);
  assert.deepEqual(data.night, { step: 0, elapsed: 0, seed: 0, route: 0, best: [32, 0] });
  assert.equal(data.coins, 300);
});
test("随机规则可复现，每个灯相都留有反应时间，游移金区在轨道内", () => {
  const run = { seed: 710712, id: 5 };
  const level = nightLevel(run, webLevel(5));
  assert.deepEqual(level, nightLevel(run, webLevel(5)));
  assert.notDeepEqual(level.phases, nightLevel({ ...run, seed: 90 }, webLevel(5)).phases);
  assert.ok(level.phases.every((n) => n - level.warning > 1));
  const tug = new Tug(run.seed);
  for (let i = 0; i < 500; i++) {
    tug.tick(0.05);
    assert.ok(tug.target - tug.radius > 0 && tug.target + tug.radius < 1);
    if (tug.gap < 0.05) tug.tap();
    if (tug.points === 5) break;
  }
  assert.equal(tug.points, 5);
  const memory = new Crossing(Array(9).fill(0), true);
  assert.equal(memory.cue.length, 4);
  for (let i = 0; i < 4; i++) {
    memory.tick(3);
    memory.choose(0);
    memory.tick(0.9);
  }
  assert.equal(memory.cue.length, 5);
  assert.ok(memory.preview);
});
test("回声室三轮播放可逐音复现，预览不接受乱点，首次失误重播同一组", () => {
  for (const seed of [1, 19, 770012, 0xffffffff]) {
    const echo = new Echo(seed);
    for (let w = 0; w < 3; w++) {
      const notes = [];
      while (!echo.ready) {
        assert.equal(echo.input(1), undefined);
        const note = echo.tick(1 / 30);
        if (note !== undefined) notes.push(note);
      }
      assert.deepEqual(notes, echo.waves[w]);
      if (w === 0) {
        assert.equal(echo.input((notes[0] + 1) % 3), "again");
        while (!echo.ready) echo.tick(0.06);
        assert.deepEqual(echo.waves[0], notes);
      }
      assert.equal(notes.length, w + 3);
      for (const [i, n] of notes.entries())
        assert.equal(echo.input(n), i < notes.length - 1 ? "hit" : w === 2 ? "win" : "next");
    }
    assert.equal(echo.wave, 3);
  }
  const e = new Echo(88);
  for (const expected of ["again", "loss"]) {
    while (!e.ready) e.tick(0.033);
    assert.equal(e.input((e.waves[0][0] + 1) % 3), expected);
  }
});

test("拔河随机加赛拍只生效一次，完美才额外拉一格，冷却时无连点", () => {
  const p = new Tug(1516124);
  let double = 0;
  while (p.points < 5) {
    for (let j = 0; p.cool || p.gap > 0.025; j++) {
      assert.ok(j < 300);
      p.tick(0.015);
    }
    const old = p.points,
      active = p.surge;
    assert.equal(p.tap(), 2);
    assert.equal(p.points - old, active ? 2 : 1);
    if (active) double++;
    assert.equal(p.tap(), undefined);
  }
  assert.equal(double, 1);
  assert.equal(p.points, 5);
  assert.equal(p.perfect, 4);
});
test("指挥官在回声室可以多错一次", () => {
  const e = new Echo(885, 3);
  for (const expected of ["again", "again", "loss"]) {
    while (!e.ready) e.tick(0.033);
    assert.equal(e.input((e.waves[0][0] + 1) % 3), expected);
  }
});
