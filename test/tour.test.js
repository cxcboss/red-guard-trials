import { resultsPanel } from "../src/web/ui/sheets.js";
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { runner, updateRunnerPose } from "../src/models.js";
import { Crossing, Tug, act } from "../src/web/contests.js";
import { normalizeTour, order, totalStars, goals, openStage, nextStage } from "../src/web/tour.js";
import { openProfile, beginRun, finishRun } from "../src/web/session.js";
import { webLevel } from "../src/web/play.js";
import { cookiePath, bridgePanel } from "../src/staging.js";
import { SugarTin } from "../src/sugar-tin.js";
import { trackFor } from "../src/web/score.js";
import { gainFor } from "../src/web/mix.js";

const profile = (data = {}) => openProfile({ getItem: () => JSON.stringify({ schema: 2, ...data }) });
const runAt = (data, index) => beginRun(data, false, 1, index);
const mock = (run) => ({
  data: run.profile,
  level: webLevel(run.id, true),
  boosts: 2,
  strokes: 1,
  elapsed: 10,
  shots: 3,
  hits: 3,
  errors: 0,
  longest: 5,
  tug: { misses: 0, perfect: 4 },
});

test("只接受连续有效的巡回赛星级，阻止跳关和自动记分", () => {
  assert.deepEqual(normalizeTour([3, 2, 0, 3]), [3, 2]);
  assert.deepEqual(normalizeTour([1, "2", 1]), [1]);
  assert.equal(normalizeTour(Array(15).fill(2)).length, 9);
  const p = profile({ tour: [3, 3], settings: { auto: true } });
  assert.equal(runAt(p, 3), null);
  assert.equal(runAt(p, -1), null);
  assert.equal(runAt(p, 1.5), null);
  assert.equal(beginRun(p, true, 1, 1), null);
  const run = runAt(p, 2);
  assert.equal(run.profile.settings.auto, false);
  assert.equal(p.settings.auto, true);
  run.assisted = true;
  assert.equal(finishRun(p, run, mock(run), true).tourScore, null);
  assert.deepEqual(p.tour, [3, 3]);
});

test("失败保留进度，补星只奖励差额，重试不降级或重复发奖", () => {
  const p = profile();
  const play = (pass, fields) => {
    const run = runAt(p, 0),
      r = { ...mock(run), ...fields };
    const outcome = finishRun(p, run, r, pass);
    assert.equal(finishRun(p, run, r, pass), null);
    return outcome.tourScore;
  };
  assert.equal(play(false, {}), null);
  assert.equal(openStage(p), 0);
  assert.equal(play(true, { elapsed: 23, boosts: 1 }).prize, 20);
  assert.equal(play(true, {}).prize, 40);
  assert.equal(play(true, { elapsed: 20 }).prize, 0);
  assert.deepEqual(p.tour, [3]);
});

test("完成九场得到 27 星，三笔赛段奖和自由选关相互独立", () => {
  const data = profile({ selected: 7 });
  const rewards = [];
  for (let i = 0; i < order.length; i++) {
    const run = runAt(data, i);
    assert.equal(run.id, order[i]);
    assert.equal(trackFor(webLevel(run.id), i), Math.floor(i / 3) + 1);
    assert.equal(goals(i).length, 3);
    const r = mock(run);
    if (run.id === 6) r.hits = 8;
    const prior = data.coins,
      out = finishRun(data, run, r, true);
    const rank = out.tourScore;
    assert.equal(rank.count, 3);
    assert.equal(data.coins - prior, out.payout + rank.prize);
    if (rank.chapter) rewards.push(rank.prize - 60);
    assert.equal(data.selected, 7);
  }
  assert.deepEqual(rewards, [150, 150, 500]);
  assert.equal(totalStars(data), 27);
  const replay = runAt(data, 8);
  assert.equal(finishRun(data, replay, mock(replay), true).tourScore.prize, 0);
  assert.equal(runAt(data, 9), null);
});

test("拔河有恢复时间，命中区逐步缩小，脱力三次结束", () => {
  const t = new Tug(),
    start = t.radius;
  for (let i = 0; i < 5; i++) {
    for (let n = 0; n < 400 && (t.gap > 0.028 || t.cool > 0); n++) t.tick(1 / 120);
    assert.equal(t.tap(), 2);
    assert.equal(t.tap(), undefined);
  }
  assert.equal(t.perfect, 5);
  assert.ok(t.radius < start);
  const round = {
    tug: new Tug(),
    sound: { play() {} },
    speak() {},
    end(win) {
      this.win = win;
    },
  };
  for (let i = 0; i < 3; i++) {
    round.tug.tick(0.35);
    while (round.tug.gap <= round.tug.radius) round.tug.tick(0.01);
    act(round);
  }
  assert.equal(round.win, false);
});

test("玻璃桥分段预览，飞行期间不能改落点，最后一格着陆即完成", () => {
  const route = [1, 0, 0, 1, 0, 1, 0, 0, 1];
  const m = new Crossing(route);
  for (const size of [2, 3, 4]) {
    assert.equal(m.cue.length, size);
    m.choose(1);
    assert.equal(m.flight, null);
    m.tick(m.duration);
    for (const lane of m.cue) {
      const i = m.step;
      m.choose(lane);
      m.choose(1 - lane);
      m.tick(0.39);
      assert.ok(m.frame.y > 0.35 && m.frame.y < 0.45);
      assert.equal(m.tick(0.42), i === 8 ? "finish" : "land");
      assert.equal(m.frame.x, bridgePanel(8 - i, lane).x);
      assert.equal(m.step, i + 1);
    }
  }
  assert.equal(m.ready, false);
  const bad = new Crossing(route);
  bad.tick(3);
  bad.choose(0);
  assert.equal(bad.tick(0.81), "crack");
  assert.equal(bad.step, 0);
});

test("每种糖饼路径均能连续划满 25 个判定点", () => {
  const tin = new SugarTin();
  for (const i of [0, 1, 2]) {
    tin.setPattern(i);
    assert.equal(tin.count, 0);
    let prev;
    for (const [x, y] of cookiePath(i)) {
      const point = { x, y };
      tin.scratch(prev || point, point, { x: 0, y: 0, r: 1 }, 0);
      prev = point;
    }
    assert.equal(tin.count, 25);
  }
});
test("两只手掌从首帧到发力回收都贴合绳子，左右脚始终分开", () => {
  const p = runner(new T.Group(), 0, 5, { lowDetail: true });
  p.rig.ropeOffset = 0.119;
  p.rig.from = null;
  for (let i = 0; i < 150; i++) {
    const time = i / 60;
    p.rig.ropeY = (0.99 + Math.sin(time * 4) * 0.015 - 0.054) / 1.64;
    updateRunnerPose(p, { mode: "rope", time, dt: 1 / 60, phase: 0 });
    for (const hand of [p.anchors.leftHand, p.anchors.rightHand]) {
      const v = hand.getWorldPosition(new T.Vector3());
      assert.ok(Math.hypot(v.x - 0.119 * 1.64, v.y - p.rig.ropeY * 1.64) < 0.012);
    }
    assert.ok(p.rig.worldPos[11].x - p.rig.worldPos[18].x > 0.12);
  }
});
test("音量能静音，损坏存档数值归一化，闯关与自由场使用匹配的乐曲", () => {
  const p = profile({ settings: { musicVolume: -9, soundVolume: 650 } });
  assert.equal(p.settings.musicVolume, 0);
  assert.equal(p.settings.soundVolume, 100);
  assert.equal(gainFor(0), 0);
  assert.equal(gainFor(100), 1);
  assert.equal(gainFor(50), 0.25);
  assert.equal(trackFor(null, null), 0);
  order.forEach((id, i) => assert.equal(trackFor(webLevel(id), null), 1 + Math.floor(i / 3)));
});

test("冠军赛结束回到未满星的首场，补满后展示全星冠军", () => {
  const data = profile({ tour: [1, 3, 3, 3, 3, 3, 3, 3] });
  const play = (index) => {
    const run = runAt(data, index);
    const round = { ...mock(run), shots: 6, hits: 6, tug: null };
    const outcome = finishRun(data, run, round, true);
    return resultsPanel(data, run, round, outcome, "");
  };
  const end = play(8);
  assert.match(end, /巡回赛完成/);
  assert.match(end, /补星 · 木头人冲刺/);
  assert.equal(nextStage(data), 0);
  assert.match(play(0), /全星冠军/);
  assert.equal(totalStars(data), 27);
});

test("冲刺全周期检查鞋底高度、左右脚间距与手腕偏转", () => {
  const worldPoint = (node) => node.getWorldPosition(new T.Vector3());
  for (const speed of [1.95, 3.16]) {
    const p = runner(new T.Group(), 0, 1, { lowDetail: true });
    const r = p.rig,
      mesh = r.meshes[0],
      vertex = new T.Vector3();
    r.from = null;
    r.trackSpeed = speed;
    const shoes = [];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
      if (mesh.geometry.attributes.region.getX(i) === 3) shoes.push(i);
    assert.ok(shoes.length);
    for (let i = 0; i < 100; i++) {
      updateRunnerPose(p, { mode: "run", time: i / 60, dt: 1 / 60, phase: 0, speed: 1 });
      p.g.updateMatrixWorld(true);
      let y = Infinity;
      for (const k of shoes) {
        mesh.getVertexPosition(k, vertex).applyMatrix4(mesh.matrixWorld);
        y = Math.min(y, vertex.y);
      }
      assert.ok(y >= -0.01 && y < 0.09, "鞋底高度 " + y);
      assert.ok(worldPoint(r.byName.leftFoot).distanceTo(worldPoint(r.byName.rightFoot)) > 0.16);
      for (const side of ["left", "right"]) {
        const hand = worldPoint(r.byName[side + "Hand"]);
        const axis = worldPoint(r.anchors[side + "Hand"]).sub(hand);
        const forearm = hand.sub(worldPoint(r.byName[side + "Forearm"]));
        assert.ok(axis.angleTo(forearm) < Math.PI / 9);
      }
    }
  }
});

test("大厅八套衣装在待机周期内双手留在髋部外侧，手腕与前臂角度在二十度内", async () => {
  const { guard, setGuardUniform } = await import("../src/models.js");
  const { podiumPose } = await import("../src/characters/motion.js");
  const g = guard(new T.Group());
  const rig = g.userData.guardRig;
  rig.podium = true;
  const point = (o) => o.getWorldPosition(new T.Vector3());
  for (let suit = 0; suit < 8; suit++) {
    setGuardUniform(g, suit);
    for (let frame = 0; frame < 40; frame++) {
      podiumPose(g, frame * 0.17);
      g.updateMatrixWorld(true);
      for (const side of ["left", "right"]) {
        const wrist = point(rig.byName[side + "Hand"]);
        const finger = point(rig.anchors[side + "Hand"]);
        assert.ok(Math.abs(wrist.x) > 0.29 && Math.abs(finger.x) > 0.27);
        const forearm = wrist.clone().sub(point(rig.byName[side + "Forearm"]));
        assert.ok(finger.sub(wrist).angleTo(forearm) < Math.PI / 9);
      }
    }
  }
});
