import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { World } from "../src/world.js";
import { Round } from "../src/round.js";

// Replay the drag recorded in the Android 4.4 tutorial using the browser's actual camera math.
function tutorialCamera() {
  const world = Object.create(World.prototype);
  world.w = 540;
  world.h = 960;
  world.cam = new T.PerspectiveCamera(80, world.w / world.h, 0.04, 135);
  world.eye = new T.Vector3(3.1, 5.05, 8.4);
  world.angles(new T.Vector3(0, 1, -7));
  world.actorRotation = new T.Quaternion().setFromEuler(
    new T.Euler(world.pitch, -world.yaw, 0, "YXZ"),
  );
  world.viewRotation = world.actorRotation.clone();
  world.goalRotation = world.actorRotation.clone();
  world.sightRotation = world.actorRotation.clone();
  world.inverseView = new T.Quaternion();
  world.overShoulder = new T.Vector3();
  world.aim = 1;
  world.kick = 0;
  world.scopedFov = 20;
  return world;
}

function settle(world, fps) {
  for (let frame = 0; frame < fps; frame++) world.pose(1 / fps, true);
  world.cam.updateMatrixWorld();
}

for (const [fps, x, y] of [
  [30, 90, 230],
  [60, 270, 700],
  [120, 270, 700],
]) {
  test(`tutorial drag and return at ${fps} Hz, anchored at (${x}, ${y})`, () => {
    const world = tutorialCamera();
    settle(world, fps);
    const marker = new T.Vector3(0, 1, -7);
    const start = world.project(marker);
    world.beginAim(x, y);
    world.dragAim(x + 24, y, 1);
    settle(world, fps);
    const right = world.project(marker);
    assert.ok(Math.abs(start.x - right.x - 82) < 2);
    settle(world, fps);
    assert.ok(Math.abs(right.x - world.project(marker).x) < 0.01);
    world.dragAim(x + 24, y + 16, 1);
    settle(world, fps);
    assert.ok(Math.abs(right.y - world.project(marker).y - 57.53) < 2);
    world.dragAim(x, y, 1);
    settle(world, fps);
    const back = world.project(marker);
    assert.ok(Math.hypot(back.x - start.x, back.y - start.y) < 0.01);
  });
}

test("only a release after 200 ms fires, including on a slow frame", () => {
  const round = Object.create(Round.prototype);
  round.level = { type: "tutorial" };
  round.sound = { play() {} };
  round.world = { beginAim() {} };
  let shots = 0;
  round.fire = () => shots++;
  for (const [duration, expected] of [
    [50, 0],
    [200, 0],
    [201, 1],
  ]) {
    round.press(270, 700, 1000);
    round.release(1000 + duration);
    assert.equal(shots, expected);
  }
  round.press(270, 700, 2000);
  round.cancel();
  round.release(2600);
  assert.equal(shots, 1);
});
