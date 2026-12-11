import * as T from "three";
import { bones, buildCharacter } from "./mesh.js";

const TAU = Math.PI * 2,
  clamp = T.MathUtils.clamp;
const ease = (t) => t * t * (3 - 2 * t);
const mix = T.MathUtils.lerp;
const wave = (t, start, end) => ease(clamp((t - start) / (end - start), 0, 1));
const bell = (t, a, b, c) => wave(t, a, b) * (1 - wave(t, b, c));
const a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3(),
  jointPoint = new T.Vector3(),
  endPoint = new T.Vector3(),
  target = new T.Vector3(),
  q = new T.Quaternion(),
  basis = new T.Matrix4(),
  angles = new T.Euler();
const restDirections = bones.map(([name, parent, x, y, z]) =>
  parent < 0
    ? new T.Vector3()
    : new T.Vector3(
        x - bones[parent][2],
        y - bones[parent][3],
        z - bones[parent][4],
      ).normalize(),
);
const length = bones.map(([name, parent, x, y, z]) =>
  parent < 0
    ? 0
    : Math.hypot(
        x - bones[parent][2],
        y - bones[parent][3],
        z - bones[parent][4],
      ),
);

function refresh(r, i) {
  const parent = bones[i][1],
    bone = r.joints[i];
  if (parent < 0) {
    r.worldRot[i].copy(bone.quaternion);
    r.worldPos[i].copy(bone.position);
    return;
  }
  r.worldRot[i].multiplyQuaternions(r.worldRot[parent], bone.quaternion);
  r.worldPos[i]
    .copy(bone.position)
    .applyQuaternion(r.worldRot[parent])
    .add(r.worldPos[parent]);
}
function orientAbsolute(r, i, absolute) {
  r.joints[i].quaternion
    .copy(r.worldRot[bones[i][1]])
    .invert()
    .multiply(absolute);
  refresh(r, i);
}
// Solve an anatomical two-link chain against a planted shoe or a specific handhold.
// The pole controls the plane of bend, including when an arm reaches across the body.
function solve(r, i, x, y, z, px, py, pz) {
  const mid = i + 1,
    end = i + 2,
    A = length[mid],
    B = length[end];
  refresh(r, i);
  const root = r.worldPos[i];
  a.set(x, y, z).sub(root);
  const dist = clamp(a.length(), Math.abs(A - B) + 0.0001, A + B - 0.0001);
  a.normalize();
  endPoint.copy(root).addScaledVector(a, dist);
  b.set(px, py, pz).sub(root);
  b.addScaledVector(a, -b.dot(a));
  if (b.lengthSq() < 0.00001) b.set(0, 0, 1).addScaledVector(a, -a.z);
  b.normalize();
  const along = clamp((A * A - B * B + dist * dist) / (2 * dist), -A, A);
  jointPoint
    .copy(root)
    .addScaledVector(a, along)
    .addScaledVector(b, Math.sqrt(Math.max(0, A * A - along * along)));
  q.setFromUnitVectors(
    restDirections[mid],
    c.copy(jointPoint).sub(root).normalize(),
  );
  orientAbsolute(r, i, q);
  refresh(r, mid);
  q.setFromUnitVectors(
    restDirections[end],
    c.copy(endPoint).sub(jointPoint).normalize(),
  );
  orientAbsolute(r, mid, q);
  r.joints[end].quaternion.identity();
  refresh(r, end);
}
function absoluteAngles(r, i, x, y, z) {
  orientAbsolute(r, i, q.setFromEuler(angles.set(x, y, z, "YXZ")));
}
function bootTarget(r, s, x, y, z, pitch = 0, roll = 0) {
  const upper = s > 0 ? 9 : 16;
  // Rotate a planted shoe about its toe or heel; the outsole must still meet the floor.
  const vertical = 0.079 * Math.cos(pitch) * Math.cos(roll);
  const toeOrHeel = Math.max(0.102 * Math.sin(pitch), -0.059 * Math.sin(pitch));
  const sole = vertical + toeOrHeel + 0.034 * Math.abs(Math.sin(roll));
  solve(r, upper, x, Math.max(y, sole), z, s * 0.083, 0.22, 0.32);
  absoluteAngles(r, upper + 2, pitch, s * 0.035, roll);
}
function armTarget(
  r,
  s,
  x,
  y,
  z,
  poleX = s * 0.23,
  poleY = 0.55,
  poleZ = -0.078,
) {
  const upper = s > 0 ? 6 : 13;
  solve(r, upper, x, y, z, poleX, poleY, poleZ);
}
// The thumb side and palm surface set hand orientation separately from the bend of the elbow.
function palm(r, s, dx, dy, dz, nx, ny, nz) {
  a.set(dx, dy, dz).normalize().multiplyScalar(s);
  b.set(nx, ny, nz);
  b.addScaledVector(a, -a.dot(b)).normalize();
  c.crossVectors(a, b);
  q.setFromRotationMatrix(basis.makeBasis(a, b, c));
  orientAbsolute(r, s > 0 ? 8 : 15, q);
}
function spine(
  r,
  {
    hipY,
    hipX = 0,
    hipZ = 0,
    roll = 0,
    pitch = 0,
    twist = 0,
    lean = 0,
    turn = 0,
    tilt = 0,
    nod = 0,
    look = 0,
  },
) {
  const j = r.joints;
  j[0].position.set(hipX, hipY, hipZ);
  j[0].rotation.set(pitch, twist, roll, "YXZ");
  j[1].rotation.set(lean * 0.47, turn * 0.41, tilt * 0.45, "YXZ");
  j[2].rotation.set(lean * 0.53, turn * 0.59, tilt * 0.55, "YXZ");
  j[3].rotation.set(nod * 0.34, look * 0.32, -tilt * 0.18, "YXZ");
  j[4].rotation.set(nod * 0.66, look * 0.68, -tilt * 0.22, "YXZ");
  for (let i = 0; i < 5; i++) refresh(r, i);
}
function clavicles(r, lift = 0, reach = 0, tilt = 0) {
  for (const s of [1, -1]) {
    const i = s > 0 ? 5 : 12;
    r.joints[i].rotation.set(0, -s * reach, s * (lift + s * tilt), "YXZ");
    refresh(r, i);
  }
}

function transition(r, mode, dt) {
  if (!r.from) {
    r.from = r.joints.map((b) => b.quaternion.clone());
    r.hipFrom = new T.Vector3();
    r.mode = mode;
    r.blend = 1;
  } else if (r.mode !== mode) {
    r.mode = mode;
    r.blend = 0;
    r.joints.forEach((bone, i) => r.from[i].copy(bone.quaternion));
    r.hipFrom.copy(r.joints[0].position);
  } else
    r.blend = Math.min(
      1,
      r.blend +
        dt /
          (mode === "freeze"
            ? 0.1
            : mode === "run"
              ? 0.2
              : mode === "fall"
                ? 0.08
                : 0.18),
    );
}
function finishBlend(r) {
  if (r.blend >= 1) return;
  const keep = 1 - ease(r.blend);
  r.joints.forEach((bone, i) => bone.quaternion.slerp(r.from[i], keep));
  r.joints[0].position.lerp(r.hipFrom, keep);
}

// Each stride has a ground-contact interval and a swing interval. The support foot
// moves backward under the pelvis while the free foot rolls heel-to-toe.
function footStep(t, run, drive, strideScale=1) {
  const stance = run ? 0.39 : 0.6,
    stride = (run ? 0.204*strideScale : 0.153) * drive;
  if (t < stance) {
    const s = t / stance;
    return {
      z: mix(stride, -stride, s),
      y:
        0.079 +
        (0.008 * (1 - wave(s, 0, 0.24)) + 0.018 * wave(s, 0.62, 1)) * drive,
      pitch: mix(-0.2, run ? 0.55 : 0.37, s) * drive,
    };
  }
  const s = (t - stance) / (1 - stance);
  return {
    z: mix(-stride, stride, ease(s)),
    y:
      0.08 +
      ((run ? 0.182 : 0.081) * Math.sin(Math.PI * s) ** 1.2 + 0.015 * (1 - s)) *
        drive,
    pitch: (0.48 * Math.sin(Math.PI * s + 0.5) - 0.23 * s) * drive,
  };
}
function locomotion(r, time, phase, mode, speed, dt) {
  const run = mode === "run",
    walk = mode === "walk";
  r.drive = T.MathUtils.damp(r.drive ?? 0, walk || run ? speed : 0, 10, dt);
  // Track the ground displacement, not wall time. Increase both stride and
  // cadence during a start boost without jumping to a different gait phase.
  const pace=run&&r.trackSpeed!==undefined ? r.trackSpeed : 0;
  const strideScale=pace ? clamp(.68+.085*pace,.65,1.12) : 1;
  if(pace)r.gait=((r.gait??(phase/TAU)) + dt*pace*.39/(.408*strideScale*r.model.scale.x))%1;
  const f = r.drive,
    t = pace?r.gait:(time / (run ? 0.633333 / 0.9 : 1.03333) + phase / TAU) % 1;
  const sway = Math.sin(TAU * t),
    breath = Math.sin((TAU * time) / 2 + phase);
  const stop =
    r.mode === "freeze"
      ? Math.sin(Math.PI * Math.min(1, r.stepAge / 0.9)) *
        (1 - Math.min(1, r.stepAge / 0.9))
      : 0;
  const hipY =
    0.478 -
    (run ? 0.035 : 0.018) * f +
    Math.cos(t * TAU * 2) * 0.012 * f -
    0.015 * stop;
  spine(r, {
    hipY,
    hipX: 0.007 * sway * f,
    hipZ: -0.011 * stop,
    twist: sway * 0.072 * f,
    roll: 0.016 * breath + 0.034 * sway * f,
    lean: 0.035 + 0.15 * (run ? 1 : 0.3) * f + 0.095 * stop,
    turn: -0.16 * sway * f + 0.024 * Math.sin(time * 1.31 + phase),
    tilt: -0.016 * breath,
    nod: -0.021 + breath * 0.014 - f * 0.025,
    look: Math.sin(time * 0.81 + phase * 1.82) * 0.14 * (1 - f),
  });
  clavicles(
    r,
    0.012 + breath * 0.018,
    (run ? 0.1 : 0.035) * f,
    -sway * 0.025 * f,
  );
  for (const s of [1, -1]) {
    const ft = footStep((t + (s < 0 ? 0.5 : 0)) % 1, run, f, strideScale);
    bootTarget(
      r,
      s,
      s * (0.06 + 0.006 * f),
      ft.y,
      ft.z - 0.013 + s * 0.013 * (1 - f),
      ft.pitch,
    );
    if (!r.prop) {
      const swing=-ft.z/(run?.204*strideScale:.153);
      armTarget(
        r,s,s * (0.143 + 0.012*f),
        .474+(run?.116:.025)*f+swing*(run?.089:.035),
        .024+s*.009+(run?.052:0)*f+swing*(run?.132:.105)+.043*stop,
        s*(.17+.037*f),.531+.012*swing,-.15+.071*swing,
      );
      if(run){
        // Let the hand follow the forearm; avoid folding the wrist down
        // when the elbow is at the back of its swing.
        const hand=s>0?8:15;
        target.subVectors(r.worldPos[hand],r.worldPos[hand-1]).normalize();
        palm(r,s,target.x,target.y-.13,target.z+.04,s,.06,.08);
      }
    }
  }
}
// A braking step lowers the pelvis as the lead shoe kicks out. Only variation zero
// exits Stop early into the two-foot idle loop; the other values hold the split stance.
function brakingStep(r, age, variant, phase, staggeredIdle = false) {
  const t = clamp(age / 0.9, 0, 1);
  const exit = variant === 0 ? wave(age, 0.33743, 0.53743) : 0;
  const active = 1 - exit,
    drop = bell(t, 0.015, 0.31, 0.86) * active;
  const reach = bell(t, 0.01, 0.19, 0.95) * active;
  const lift = bell(t, 0, 0.22, 0.78) * active;
  const planted = wave(t, 0.28, 0.92) * active;
  const steady = exit || staggeredIdle ? Math.sin(age * Math.PI + phase) : 0;
  spine(r, {
    hipY: 0.478 - 0.082 * drop - 0.006 * planted + 0.002 * steady,
    hipX: 0.014 * drop,
    hipZ: -0.018 * drop,
    roll: -0.062 * drop - 0.022 * planted,
    twist: 0.21 * reach + 0.08 * planted,
    lean: 0.038 + 0.26 * drop + 0.043 * planted,
    turn: -0.2 * reach - 0.085 * planted,
    nod: 0.012 - 0.12 * drop + 0.016 * steady,
    look: 0.042 * planted,
  });
  clavicles(r, 0.015 + 0.038 * drop, 0.08 * drop);
  bootTarget(
    r,
    1,
    0.063 + 0.033 * planted,
    0.08 + 0.106 * lift,
    0.012 + 0.234 * reach + 0.115 * planted,
    -0.31 * reach + 0.19 * planted,
  );
  bootTarget(
    r,
    -1,
    -0.066,
    0.08,
    -0.016 - 0.042 * drop - 0.06 * planted,
    0.09 * drop,
  );
  for (const s of [1, -1]) {
    armTarget(
      r,
      s,
      s * (0.142 + 0.029 * drop + 0.027 * planted),
      0.474 + 0.054 * lift + 0.018 * drop + 0.012 * s * reach,
      0.025 + s * 0.016 - s * 0.068 * reach + s * 0.036 * planted,
      s * 0.214,
      0.57,
      -0.09,
    );
  }
}
function crouchedIdle(r, time, phase) {
  const b = Math.sin(TAU * time + phase);
  spine(r, {
    hipY: 0.304 + 0.002 * b,
    hipZ: -0.027,
    lean: 0.28,
    roll: -0.029,
    twist: 0.21,
    turn: -0.07,
    nod: -0.14,
    look: -0.04,
  });
  clavicles(r, 0.022, 0.078);
  bootTarget(r, 1, 0.113, 0.08, 0.115, -0.06);
  bootTarget(r, -1, -0.07, 0.128, -0.198, 0.83);
  armTarget(r, 1, 0.146, 0.422 + 0.004 * b, 0.141, 0.213, 0.43, -0.025);
  armTarget(r, -1, -0.163, 0.343, -0.015, -0.201, 0.43, -0.132);
}
function kneel(r, time, phase, mode) {
  const sugar = mode === "sugar",
    sad = mode === "sad" || mode === "cry",
    cry = mode === "cry";
  const period = sugar ? 4.7333 : cry ? 6.2667 : sad ? 2.6667 : 2.5;
  const t = (time / period + phase / TAU) % 1,
    breath = Math.sin(t * TAU);
  const kneeling = !sad,
    hipY = kneeling ? 0.269 : 0.452;
  spine(r, {
    hipY: hipY + 0.003 * breath,
    hipZ: kneeling ? -0.043 : -0.013,
    lean: sugar ? 0.282 : cry ? 0.24 : sad ? 0.155 : 0.13,
    twist: 0.043,
    turn: breath * 0.028,
    look: sugar ? -0.12 : 0.09 * breath,
    nod: sugar ? 0.29 : cry ? 0.34 : sad ? 0.24 : 0.12,
    tilt: 0.018 * breath,
  });
  clavicles(r, sad ? -0.04 : 0.025, sugar ? 0.22 : 0.05);
  for (const s of [1, -1]) {
    if (kneeling) {
      if (s > 0) bootTarget(r, s, 0.085, 0.076, 0.127, -0.04);
      else bootTarget(r, s, -0.076, 0.043, -0.185, 0.92);
    } else bootTarget(r, s, s * 0.063, 0.079, s * 0.021, -0.03);
    if (cry)
      armTarget(
        r,
        s,
        s * 0.043,
        0.794 + 0.013 * breath,
        0.124,
        s * 0.198,
        0.58,
        0.061,
      );
    else if (sad)
      armTarget(
        r,
        s,
        s * 0.126,
        0.454,
        s * 0.017 + 0.047,
        s * 0.21,
        0.58,
        -0.068,
      );
    else if (sugar) {
      const scrape =
        s < 0
          ? 0.014 *
            Math.sin(TAU * t * 4.3) *
            (0.45 + 0.55 * Math.sin(Math.PI * t) ** 2)
          : 0;
      armTarget(
        r,
        s,
        s * 0.036 + scrape,
        0.363 + (s < 0 ? 0.031 : 0) + 0.004 * breath,
        0.151 + (s < 0 ? 0.018 : 0),
        s * 0.164,
        0.415,
        0.016,
      );
      palm(
        r,
        s,
        -s * 0.72,
        s > 0 ? 0.12 : -0.18,
        0.65,
        s * 0.14,
        s > 0 ? -0.93 : 0.94,
        0.05,
      );
    } else
      armTarget(
        r,
        s,
        s * 0.084,
        0.287 + 0.007 * breath,
        s > 0 ? 0.125 : 0.064,
        s * 0.171,
        0.4,
        0.013,
      );
  }
}
function pull(r, time, phase) {
  const t = (time / 1.083333 + phase * 0.018) % 1;
  const draw = 0.5 - 0.5 * Math.cos(TAU * t),
    bend = Math.sin(TAU * t);
  spine(r, {
    hipY: 0.391 + 0.021 * draw,
    hipZ: -0.049 - 0.043 * draw,
    roll: 0.033,
    lean: -0.19 - 0.15 * draw,
    twist: -0.16,
    turn: 0.08 * draw,
    tilt: 0.045,
    nod: 0.14 + 0.042 * bend,
    look: -0.05,
  });
  clavicles(r, 0.045, 0.2 - 0.055 * draw);
  bootTarget(r, 1, 0.078, 0.084, 0.082, 0.04);
  bootTarget(r, -1, -0.08, 0.081, -0.12, -0.06);
  if(r.ropeOffset!==undefined){
    // Align the gripping palm, compensating for the wrist-to-palm offset.
    const y=r.ropeY??.57;
    for(const side of [-1,1]){
      const lead=side===1;
      armTarget(r,side,r.ropeOffset+side*.025,y+.003,
        lead?.169-.056*draw:.079-.043*draw,
        lead?.24:-.17,.455,lead?-.013:-.047);
      palm(r,side,-side*.68,-.08,.73,side*.04,.98,.22);
    }
    return;
  }
  armTarget(
    r,
    1,
    r.ropeOffset ?? 0.023,
    0.57 + 0.012 * bend,
    0.166 - 0.062 * draw,
    0.19,
    0.448,
    0.008,
  );
  armTarget(
    r,
    -1,
    r.ropeOffset ?? -0.024,
    0.573 + 0.008 * bend,
    0.077 - 0.039 * draw,
    -0.2,
    0.46,
    -0.03,
  );
  for (const s of [-1, 1])
    palm(r, s, -s * 0.82, -0.06, 0.55, s * 0.13, 0.87, 0.23);
}
function hang(r, time, phase) {
  const swing = Math.sin(time * 2.2 + phase) * 0.035,
    breath = Math.sin(time * 4.2 + phase);
  spine(r, {
    hipY: 0.465,
    hipZ: -0.012,
    roll: swing,
    lean: -0.075,
    twist: swing * 0.7,
    tilt: swing * 0.5,
    nod: -0.2 + 0.025 * breath,
    look: 0.09 * Math.sin(time * 0.8 + phase),
  });
  clavicles(r, 0.26, 0.055);
  for (const s of [1, -1]) {
    const sway = swing + s * 0.018;
    bootTarget(
      r,
      s,
      s * 0.061 + sway,
      0.08 + (s > 0 ? 0.028 : 0),
      s * 0.024 - 0.02 * breath,
      0.13,
    );
    armTarget(
      r,
      s,
      s * 0.065,
      0.997,
      0.06 + s * 0.018,
      s * 0.185,
      0.883,
      -0.03,
    );
    palm(r, s, -s * 0.52, 0.78, 0.32, s * 0.15, 0.16, -0.92);
  }
}
// A bound starts on the rear foot and lands on the opposite one.
function bridgeBound(r, t, lead) {
  const load = bell(t, 0, 0.12, 0.26);
  const drive = bell(t, 0.04, 0.34, 0.82);
  const trail = bell(t, 0.22, 0.57, 0.99);
  const catchStep = bell(t, 0.75, 0.87, 1);
  spine(r, {
    hipY: 0.467 - 0.047 * load + 0.014 * drive - 0.065 * catchStep,
    hipX: lead * (0.024 * catchStep - 0.022 * load),
    lean: 0.09 + 0.13 * load + 0.12 * catchStep,
    twist: lead * 0.14 * drive, roll: lead * 0.04 * drive,
    nod: 0.07 * catchStep,
  });
  clavicles(r, 0.07 * drive, 0.04);
  for (const side of [-1, 1]) {
    const forward = side === lead;
    const lift = forward ? 0.183 * drive : 0.144 * trail;
    const stride = forward ? 0.171 * drive + 0.087 * catchStep : -0.182 * trail;
    bootTarget(r, side, side * 0.066, 0.081 + lift, stride,
      forward ? -0.16 * drive : 0.65 * trail);
    const swing = side === -lead ? 1 : -1;
    armTarget(r, side, side * (0.145 + 0.024 * drive),
      0.51 + (swing > 0 ? 0.19 : 0.06) * drive,
      0.038 + swing * (0.17 * drive + 0.065 * catchStep),
      side * 0.202, 0.64, -0.066);
  }
}
function leap(r, t, mode) {
  const take = bell(t, 0, 0.15, 0.28),
    apex = bell(t, 0.19, 0.51, 0.79),
    land = bell(t, 0.73, 0.855, 1);
  const fall = mode === "airfall";
  spine(r, {
    hipY: 0.474 - 0.109 * take - 0.084 * land + 0.011 * apex,
    hipZ: -0.026 * take,
    lean: fall ? -0.11 : 0.07 + 0.3 * take + 0.21 * land,
    roll: fall ? -0.2 : 0,
    twist: 0.075 * apex,
    turn: 0.13 * apex,
    nod: fall ? -0.2 : 0.03 + 0.13 * land - 0.11 * apex,
    look: fall ? 0.19 : 0,
  });
  clavicles(r, 0.06 + 0.13 * apex, 0.07);
  for (const s of [1, -1]) {
    if (fall) {
      bootTarget(
        r,
        s,
        s * 0.103,
        0.174 + (0.5 + s * 0.5) * 0.075,
        s * 0.082 + 0.02,
        0.25,
      );
      armTarget(
        r,
        s,
        s * 0.247,
        0.879,
        0.016 + s * 0.025,
        s * 0.271,
        0.72,
        -0.04,
      );
    } else {
      bootTarget(
        r,
        s,
        s * (0.063 + 0.024 * apex),
        0.081 + apex * (0.089 + s * 0.022),
        s * 0.042 * apex + 0.034 * land - s * 0.009,
        -0.1 * take + 0.26 * apex - 0.09 * land,
      );
      armTarget(
        r,
        s,
        s * (0.147 + 0.08 * apex),
        0.48 + 0.23 * apex + 0.091 * land,
        -0.041 - 0.107 * take + 0.198 * apex,
        s * 0.208,
        0.64,
        -0.049,
      );
    }
  }
}
function topple(r, t, s) {
  const buckle = wave(t, 0.04, 0.48),
    tip = wave(t, 0.15, 0.83),
    settle = wave(t, 0.75, 1),
    impact = bell(t, 0.62, 0.75, 0.96);
  spine(r, {
    hipY:
      0.473 - 0.126 * buckle - 0.178 * tip + 0.037 * settle + 0.013 * impact,
    hipX: s * (0.113 * tip + 0.077 * settle),
    hipZ: -0.107 * tip,
    pitch: -0.28 * tip,
    roll: s * (1.6 * tip + 0.11 * settle - 0.055 * impact),
    twist: s * 0.16 * buckle,
    lean: -0.18 * bell(t, 0, 0.12, 0.36) + 0.15 * buckle,
    turn: -s * 0.18 * tip,
    tilt: s * (0.2 * settle - 0.08 * impact),
    nod: -0.35 * bell(t, 0, 0.14, 0.51) + 0.16 * tip,
  });
  r.joints[3].rotateZ(s * 0.3 * settle);
  r.joints[4].rotateZ(s * 0.18 * settle);
  refresh(r, 3);
  refresh(r, 4);
  clavicles(r, 0.12 * bell(t, 0.03, 0.22, 0.54), 0.1 * tip);
  for (const hand of [1, -1]) {
    const near = hand === s;
    bootTarget(
      r,
      hand,
      hand * (0.063 + 0.083 * tip) + s * 0.063 * settle,
      0.08 + 0.079 * bell(t, 0.3, 0.57, 0.91) * (near ? 0.46 : 1),
      hand * (0.023 + 0.091 * tip) - 0.047 * settle,
      hand * 0.32 * tip,
      hand * 0.59 * tip,
    );
    const flail = bell(t, 0.03, 0.25, 0.6);
    armTarget(
      r,
      hand,
      hand * (0.146 + 0.117 * flail) - s * (near ? 0.18 : 0.28) * tip,
      0.468 + 0.155 * flail - 0.371 * tip + (near ? 0 : 0.04) * impact,
      0.05 + 0.093 * flail + (near ? -0.075 : 0.115) * tip,
      hand * 0.27 - s * 0.18 * tip,
      0.6 - 0.41 * tip,
      -0.091,
    );
  }
}
function expression(r, time, phase, mode) {
  if (mode === "dance") {
    const t = (time / 4.7667 + phase / TAU) % 1,
      w = Math.sin(t * TAU * 3);
    spine(r, {
      hipY: 0.442 + 0.022 * w * w,
      hipX: 0.022 * w,
      roll: 0.13 * w,
      lean: 0.08,
      twist: -0.18 * w,
      turn: 0.31 * w,
      look: -0.21 * w,
      nod: 0.05 * Math.cos(t * TAU * 4),
    });
    clavicles(r, 0.11, 0, 0.12 * w);
    for (const s of [1, -1]) {
      bootTarget(
        r,
        s,
        s * 0.073,
        0.08 + 0.03 * Math.max(0, s * w),
        s * 0.04 * w,
        0.17 * Math.max(0, s * w),
      );
      armTarget(
        r,
        s,
        s * (0.23 - 0.045 * s * w),
        0.67 + 0.139 * s * w,
        0.115 + 0.055 * Math.cos(t * TAU * 3),
        s * 0.26,
        0.613,
        -0.05,
      );
    }
  } else {
    const t = (time / 4.9667 + phase / TAU) % 1,
      wind = bell(t, 0.08, 0.43, 0.55),
      throwing = bell(t, 0.44, 0.58, 0.77);
    spine(r, {
      hipY: 0.456 - 0.037 * wind,
      hipZ: -0.024 * wind,
      lean: 0.092 + 0.088 * throwing,
      turn: 0.27 * wind - 0.28 * throwing,
      nod: 0.15 - 0.17 * throwing,
    });
    clavicles(r, 0.03, 0.08);
    bootTarget(r, 1, 0.063, 0.079, 0.054);
    bootTarget(r, -1, -0.063, 0.079, -0.06);
    armTarget(r, 1, 0.1, 0.543, 0.103, 0.17, 0.53, -0.08);
    armTarget(
      r,
      -1,
      -0.153 + 0.1 * throwing,
      0.51 + 0.096 * wind + 0.19 * throwing,
      -0.142 * wind + 0.202 * throwing,
      -0.24,
      0.56,
      -0.11,
    );
  }
}
function holdProp(r, time, aim, recoil, reload, pitch = 0) {
  const g = r.prop;
  g.visible = true;
  const breath = Math.sin((time * TAU) / 1.6 + r.index * 0.8);
  const changing = wave(reload, 0, 0.2) * (1 - wave(reload, 0.79, 1));
  const reach = bell(reload, 0.16, 0.42, 0.72);
  const reinsert = bell(reload, 0.53, 0.66, 0.81);
  r.magazine.morphTargetInfluences[0] = bell(reload, 0.22, 0.47, 0.77);
  const field = r.field;
  const dirY = mix(field ? -0.54 : -0.68, Math.sin(pitch), aim);
  const dirZ = mix(field ? 0.72 : 0.33, Math.cos(pitch), aim);
  a.set(
    mix(field ? 0.42 : 0.64, 0.008, aim) + 0.12 * changing,
    dirY + 0.032 * recoil - 0.16 * changing,
    dirZ,
  ).normalize();
  b.set(0, 1, 0).addScaledVector(a, -a.y).normalize();
  c.crossVectors(a, b);
  basis.makeBasis(a, b, c);
  g.quaternion.setFromRotationMatrix(basis);
  g.rotateX(-0.24 * changing);
  g.position.set(
    mix(0.023, -0.094, aim) + 0.025 * changing,
    mix(field ? 0.636 : 0.636, 0.806, aim) +
      0.0022 * breath -
      0.035 * changing +
      0.007 * recoil,
    mix(field ? 0.168 : 0.155, 0.250, aim) - 0.008 * recoil + 0.01 * changing,
  );
  g.scale.set(field ? 0.81 : 0.87, 0.79, 0.87);
  for (const s of [-1, 1]) {
    target
      .set(s < 0 ? -0.089 : 0.105, s < 0 ? -0.022 : -0.018, s * 0.008)
      .multiply(g.scale)
      .applyQuaternion(g.quaternion)
      .add(g.position);
    // The palms rest against the outside of the prop. Keep their volume clear of it in the lobby pose.
    if (!field) {
      target.z += (s > 0 ? .034 : .038) * (1 - aim);
      target.y -= (s > 0 ? .007 : .012) * (1 - aim);
    }
    if (s > 0) {
      target.x = mix(target.x, 0.101, reach);
      target.y = mix(target.y, 0.518, reach);
      target.z = mix(target.z, 0.074, reach);
      target.x -= 0.027 * reinsert;
      target.y -= 0.038 * reinsert;
    }
    const dx = s > 0 ? -0.66 : 0.55,
      dy = s > 0 ? 0.39 : 0.3,
      dz = s > 0 ? 0.64 : 0.77;
    // Contact is specified at the knuckles. Offset to the wrist before solving the arm.
    target.x -= dx * 0.047;
    target.y -= dy * 0.047;
    target.z -= dz * 0.047;
    armTarget(
      r,
      s,
      target.x,
      target.y,
      target.z,
      s * (0.182 + 0.04 * aim),
      0.552 + 0.093 * aim,
      -0.033,
    );
    palm(
      r,
      s,
      dx,
      dy,
      dz,
      s > 0 ? 0.24 : -0.84,
      s > 0 ? -0.91 : 0.27,
      s > 0 ? 0.3 : 0.05,
    );
  }
}
export function updateGuardPose(
  g,
  { dt = 0, time = 0, aim = 0, recoil = 0, reload = 0, pitch = 0 } = {},
) {
  const r = g.userData.guardRig;
  if (!r) return;
  aim = clamp(aim, 0, 1);
  recoil = clamp(recoil, 0, 1);
  reload = clamp(reload, 0, 1);
  const s = Math.sin((time * TAU) / 1.6 + r.index * 0.8),
    loading = Math.sin(Math.PI * reload);
  spine(r, {
    hipY: 0.489 + 0.0015 * s,
    hipX: -0.012,
    hipZ: -0.007,
    twist: 0.13 - 0.18 * aim,
    lean: 0.062 + 0.115 * aim - 0.065 * recoil,
    turn: -0.11 - 0.18 * aim - 0.13 * loading,
    tilt: -0.038 * aim,
    nod: 0.06 + 0.095 * aim + 0.22 * loading,
    look: 0.13 + 0.055 * Math.sin(time * 0.67) * (1 - aim) - 0.19 * aim,
  });
  clavicles(r, 0.026 + 0.072 * aim, 0.088 + 0.115 * aim);
  bootTarget(r, 1, 0.065, 0.079, 0.018, -0.012);
  bootTarget(r, -1, -0.077, 0.079, -0.067, 0.021);
  holdProp(r, time, aim, recoil, reload, clamp(pitch, -1, 1));
}
export function updateRunnerPose(
  p,
  {
    dt = 0,
    time = 0,
    mode = "idle",
    speed = 0,
    phase = 0,
    jump = 0,
    fall = 0,
    side = 1,
    variant = 0,
    rate = 1,
  } = {},
) {
  const r = p.rig;
  if (!r) return;
  const pace = clamp(rate, 0.05, 4);
  dt *= pace;
  time *= pace;
  if (r.mode !== mode) {
    r.stepAge = 0;
  } else r.stepAge = (r.stepAge || 0) + dt;
  transition(r, mode, dt);
  if (mode === "fall") topple(r, clamp(fall, 0, 1), side >= 0 ? 1 : -1);
  else if (mode === "freeze") brakingStep(r, r.stepAge, variant, phase);
  else if (mode === "idle" && variant === 1) crouchedIdle(r, time, phase);
  else if (mode === "idle" && variant === 2)
    brakingStep(r, 1 + time, 2, phase, true);
  else if (mode === "rope") pull(r, time, phase);
  else if (mode === "hang") hang(r, time, phase);
  else if (["sugar", "kneel", "cry", "sad"].includes(mode))
    kneel(r, time, phase, mode);
  else if (mode === "bound") bridgeBound(r, clamp(jump, 0, 1), side);
  else if (["jump", "airfall", "land", "roll"].includes(mode)) {
    const u =
      mode === "land"
        ? 0.74 + 0.26 * clamp(jump || r.stepAge / 0.433333, 0, 1)
        : mode === "roll"
          ? clamp(r.stepAge / 0.8, 0, 1)
          : clamp(jump, 0, 1);
    leap(r, u, mode);
    if (mode === "roll") {
      r.joints[0].rotation.x += TAU * ease(u);
      r.joints[0].position.y -= 0.174 * Math.sin(Math.PI * u);
    }
  } else if (mode === "dance" || mode === "marble")
    expression(r, time, phase, mode);
  else locomotion(r, time, phase, mode, clamp(speed, 0, 1), dt);
  if (r.prop && mode !== "fall" && mode !== "airfall")
    holdProp(r, time, 0, 0, 0);
  else if (r.prop) r.prop.visible = false;
  // Far levels omit finger morphs. On the close mesh the same hand loosens on a stop
  // and curls visibly around the biscuit or rope without an extra draw call.
  const close = r.meshes[0];
  if (close.morphTargetInfluences) {
    const grip =
      mode === "rope" || mode === "hang"
        ? 1
        : mode === "sugar"
          ? 0.74
          : mode === "run"
            ? 0.65
            : 0.14;
    close.morphTargetInfluences[0] = T.MathUtils.damp(
      close.morphTargetInfluences[0],
      grip,
      16,
      dt,
    );
  }
  finishBlend(r);
}
export function guard(parent, skin = 0, mark = 0, aiming = false) {
  const r = buildCharacter(parent, {
    guard: true,
    index: skin,
    skin,
    mark,
    field: aiming,
  });
  r.wrapper.userData.guardRig = r;
  updateGuardPose(r.wrapper, { time: skin * 0.4 });
  return r.wrapper;
}
export function runner(parent, i = 0, number = 113, options = {}) {
  const r = buildCharacter(parent, {
    guard: !!options.guard,
    index: i,
    number,
    field: !!options.guard,
    skin: options.skin || 0,
    mark: options.mark ?? i % 3,
    lowDetail: !!options.lowDetail,
  });
  if (options.guard) r.model.scale.setScalar(1.69);
  const b = r.byName;
  const p = {
    g: r.wrapper,
    rig: r,
    anchors: r.anchors,
    body: b.chest,
    arms: [b.rightArm, b.leftArm],
    elbows: [b.rightForearm, b.leftForearm],
    legs: [b.rightThigh, b.leftThigh],
    knees: [b.rightShin, b.leftShin],
  };
  updateRunnerPose(p, { mode: "idle", phase: i * 1.89 });
  return p;
}

// Relaxed referee stance used on the web podium and in the fitting room.
export function podiumPose(wrapper,time){
 const r=wrapper.userData.guardRig;
 r.prop.visible=false;
 const breath=Math.sin(time*2.1);
 spine(r,{hipY:.485+.0016*breath,hipX:-.009,hipZ:-.008,twist:.12,turn:-.04,lean:.012,nod:.035+.02*breath,look:.12+.055*Math.sin(time*.89)});
 clavicles(r,.025,.075+.015*breath);
 bootTarget(r,1,.099,.079,.03,-.006);
 bootTarget(r,-1,-.095,.079,-.052,.008);
 for(const s of [-1,1]){
   // Hands at rest. The forearm drops alongside the pelvis, with a small
   // forward angle at the elbow and enough room for the padded cuff.
   const sway=.0025*Math.sin(time*1.67+s);
   armTarget(r,s,s*.165-.006,.455+s*.005+.001*breath,.034-s*.036+sway,s*.19,.568,-.136);
   palm(r,s,-s*.10,-.98,.13+sway,s*.95,-.07,.15);
 }
}
