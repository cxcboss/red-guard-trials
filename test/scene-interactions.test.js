import test from "node:test";
import assert from "node:assert/strict";
import { Group } from "three";
import { prepareGreen, prepareStop, markEscape, moveOnLight } from "../src/light-movement.js";
import { SugarTin } from "../src/sugar-tin.js";
import { Round } from "../src/round.js";

function person() {
  return { g: new Group(), proLevel: 1, phase: 0, runSpeed: 0 };
}
test("绿灯后每人独立起跑，再次绿灯前保留急停姿态", () => {
  const fast = person(), slow = person();
  slow.proLevel = 0.8;
  prepareGreen(fast, () => 0);
  prepareGreen(slow, () => 1);
  assert.equal(moveOnLight(fast, { red: false }, 0.24), "run");
  assert.equal(moveOnLight(slow, { red: false }, 0.24), "idle");
  assert.equal(slow.g.position.x, 0);
  prepareStop(fast, () => 0.5);
  prepareGreen(fast, () => 1);
  assert.equal(moveOnLight(fast, { red: false }, 0.5), "freeze");
  assert.equal(moveOnLight(fast, { red: false }, 0.6), "run");
});
test("逃跑选手到达目的地即换方向，剩余随机等待时间不会让人站住", () => {
  const p = person();
  markEscape(p, 8, () => 0);
  p.waypointAge = 4;
  p.waypointX = 0.01;
  p.waypointZ = 0;
  moveOnLight(p, { red: true }, 1 / 60, () => 0.75);
  assert.equal(p.waypointAge, 4.25);
  assert.ok(p.waypointX > 4);
  assert.ok(p.g.position.z < 0);
});
test("首轮红灯先制动，红标和普通人都可以在原地保持急停姿态", () => {
  const p = person();
  for (let i = 0; i < 200; i++) moveOnLight(p, { red: false }, 1 / 60);
  prepareStop(p, () => 0.8);
  for (let i = 0; i < 18; i++)
    moveOnLight(p, { red: false, preparingRed: true }, 1 / 60);
  const pos = p.g.position.clone();
  markEscape(p, 0, () => 0);
  for (let i = 0; i < 600; i++)
    assert.equal(moveOnLight(p, { red: true }, 1 / 60), "freeze");
  assert.ok(pos.equals(p.g.position));
  assert.equal(p.stopVariant, 2);
});
test("复玩时同一红灯可以同时出现跑动和原地的红标选手", () => {
  const moving = person(),
    still = person();
  const random = () => 0.1;
  prepareStop(moving, random);
  prepareStop(still, random);
  markEscape(moving, 1, random);
  markEscape(still, 1, () => 0.2);
  for (let i = 0; i < 360; i++) {
    moveOnLight(moving, { red: true }, 1 / 60, random);
    moveOnLight(still, { red: true }, 1 / 60, random);
  }
  assert.ok(moving.g.position.length() > 3);
  assert.ok(still.g.position.length() < 0.004);
});
test("糖饼五块各自累计五个不同触点，可以从任意一块开始", () => {
  const tin = new SugarTin(),
    layout = { x: 0, y: 0, r: 100 };
  for (const i of [3, 1, 4, 0, 2]) {
    for (const [x, y] of [...tin.pieces[i].points].reverse()) {
      const p = { x: 100 * x, y: 100 * y };
      tin.scratch(p, p, layout, 1);
      const count = tin.count;
      tin.scratch(p, p, layout, 2);
      assert.equal(tin.count, count);
    }
    assert.notEqual(tin.pieces[i].looseAt, null);
  }
  assert.ok(tin.complete);
  assert.ok(tin.inside({ x: 0, y: 0 }, layout));
  assert.equal(tin.inside({ x: 90, y: 90 }, layout), false);
});
test("扫场按住蓄势后连发，不消耗狙击弹匣或触发换弹", () => {
  const r = Object.assign(Object.create(Round.prototype), {
    level: { type: "bonus" },
    world: {
      w: 540,
      h: 960,
      beginAim() {},
      cross: () => ({ x: 1, y: 1 }),
      contact: () => null,
      fireEffect() {},
    },
    data: { settings: {} },
    ammo: 3,
    shots: 0,
    sound: { play() {} },
    cool: 0,
  });
  r.press(15, 20, 100);
  assert.equal(r.cool, 0.6);
  for (let i = 0; i < 9; i++) {
    r.cool = 0;
    r.fire();
  }
  assert.equal(r.shots, 9);
  assert.equal(r.ammo, 3);
  assert.equal(r.cool, 0.1);
  assert.equal(r.reloading, undefined);
});
