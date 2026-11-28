import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  guard,
  runner,
  updateGuardPose,
  updateRunnerPose,
} from "../src/models.js";

const point = (object) => object.getWorldPosition(new T.Vector3());
function advance(person, mode, seconds, options = {}) {
  const frames = Math.round(seconds * 120);
  for (let i = 0; i <= frames; i++) {
    updateRunnerPose(person, { mode, dt: 1 / 120, time: i / 120, ...options });
  }
  person.g.updateMatrixWorld(true);
}

test("红灯先抬脚制动，只有 variation 0 提前收回为直立", () => {
  for (const variant of [0, 1, 2]) {
    const p = runner(new T.Group(), 2, 421, { lowDetail: true });
    const start = point(p.anchors.head).y;
    advance(p, "freeze", 0.24, { variant });
    const left = point(p.rig.byName.leftFoot),
      right = point(p.rig.byName.rightFoot);
    assert.ok(point(p.anchors.head).y < start - 0.07);
    assert.ok(left.y > right.y + 0.065 && left.z > right.z + 0.22);
    advance(p, "freeze", 0.88, { variant });
    const separation =
      point(p.rig.byName.leftFoot).z - point(p.rig.byName.rightFoot).z;
    if (variant === 0) assert.ok(separation < 0.08);
    else assert.ok(separation > 0.24);
  }
});

test("开镜时道具跟随俯仰，两个手掌始终贴在各自持握处", () => {
  const g = guard(new T.Group()),
    rig = g.userData.guardRig;
  for (const pitch of [-0.31, 0, 0.21]) {
    updateGuardPose(g, { aim: 1, pitch });
    g.updateMatrixWorld(true);
    const axis = new T.Vector3(1, 0, 0).transformDirection(
      rig.prop.matrixWorld,
    );
    assert.ok(Math.abs(Math.asin(axis.y) - pitch) < 0.001);
    for (const [hand, coords] of [
      ["leftHand", [0.105, -0.018, 0.008]],
      ["rightHand", [-0.089, -0.022, -0.008]],
    ]) {
      const contact = rig.prop.localToWorld(new T.Vector3(...coords));
      assert.ok(point(rig.anchors[hand]).distanceTo(contact) < 0.025);
    }
  }
});

test("跪姿后脚与倒地肩部接地，悬挂时双手在头顶", () => {
  const p = runner(new T.Group(), 1, 421, { lowDetail: true });
  for (const mode of ["sugar", "fall"]) {
    advance(p, mode, 1, { fall: 1 });
    const mesh = p.rig.meshes[0],
      position = new T.Vector3();
    let minimum = Infinity;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, position).applyMatrix4(mesh.matrixWorld);
      assert.ok(Number.isFinite(position.y));
      minimum = Math.min(minimum, position.y);
    }
    assert.ok(minimum > -0.01 && minimum < 0.02);
  }
  advance(p, "hang", 1);
  const head = point(p.anchors.head).y;
  assert.ok(
    point(p.anchors.leftHand).y > head + 0.12 &&
      point(p.anchors.rightHand).y > head + 0.12,
  );
});
