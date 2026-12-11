import * as T from "three";
import {
  group,
  guard,
  runner,
  floorShadow,
  disposeBaked,
  updateGuardPose,
  updateRunnerPose,
  makeCharacterOutline,
  box,
  ball,
  bake,
  glow,
  tube,
} from "./models.js";
import { field, hall, theatre, wardrobeBackdrop } from "./sets.js";

import { contestantSpawns, bridgeQueue, finishLineX, separateRunners } from "./staging.js";
import { breakPane } from "./glass.js";
import { moveOnLight } from "./light-movement.js";
import { contactAt } from "./contact.js";
import { ShotCamera } from "./shot-camera.js";

const v = new T.Vector3(),
  temp = new T.Vector3(),
  euler = new T.Euler(0, 0, 0, "YXZ");
const rim = new T.MeshBasicMaterial({ color: "#ff454c", side: T.BackSide });
rim.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace(
    "#include <begin_vertex>",
    "vec3 transformed = position + normal * 0.008;",
  );
};
const lerp = T.MathUtils.lerp;
export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(46, 1, 0.04, 135);
    this.scene.add(this.cam);
    this.env = new T.Group();
    this.scene.add(this.env);
    this.shotView = new ShotCamera(this.scene);
    this.skyLight = new T.HemisphereLight(0xfff4e7, 0x758189, 1.7);
    this.scene.add(this.skyLight);
    this.sun = new T.DirectionalLight(0xffe7cf, 2.05);
    this.sun.position.set(-6, 9, 7);
    this.scene.add(this.sun);
    this.edge = new T.DirectionalLight(0xe68a94, 1.25);
    this.edge.position.set(4, 3, -4);
    this.scene.add(this.edge);
    this.people = [];
    this.tiles = [];
    this.fx = [];
    this.aim = 0;
    this.kick = 0;
    this.time = 0;
    this.resize();
  }
  resize() {
    this.w = this.canvas.clientWidth || innerWidth;
    this.h = this.canvas.clientHeight || innerHeight;
    this.cam.aspect = this.w / this.h;
    this.renderer.setSize(this.w, this.h, false);
    this.cam.updateProjectionMatrix();
  }
  clear() {
    disposeBaked(this.env);
    this.env.clear();
    this.env.userData.sentries = [];
    this.shotView.stop();
    this.shoulder = null;
    this.sentries = [];
    this.aimLines = [];
    this.people = [];
    this.tiles = [];
    this.fx = [];
    this.hero = null;
    this.hallSet = null;
    this.previewArea = null;
    this.doll = null;
    this.knot = null;
    this.ropeEnds = [];
    this.ropeDrop = 0;
    this.fallingSide = 0;
    this.aim = 0;
    this.kick = 0;
    this.time = 0;
  }
  light(bg, fog, day) {
    this.sun.position.set(-6, 9, 7);
    this.edge.color.set("#e68a94");
    this.edge.position.set(4, 3, -4);
    this.scene.background = new T.Color(bg);
    this.scene.fog = new T.FogExp2(fog, day ? 0.012 : 0.043);
    this.skyLight.color.set(day ? "#fff7e3" : "#e4f1fc");
    this.skyLight.groundColor.set(day ? "#bca581" : "#797b91");
    this.skyLight.intensity = day ? 1.55 : 1.5;
    this.sun.color.set(day ? "#fff0d5" : "#ffded4");
    this.sun.intensity = day ? 2.0 : 2.45;
    this.edge.intensity = day ? 0.6 : 2.0;
  }
  lobbyLight() {
    this.light("#27303a", "#28343d", false);
    this.sun.position.set(-3, 3.5, 3.6);
    this.sun.color.set("#fff0da");
    this.sun.intensity = 2.85;
    this.skyLight.intensity = .88;
    this.skyLight.groundColor.set("#545d70");
    this.edge.position.set(3, 2, -1.3);
    this.edge.color.set("#a4cce2");
    this.edge.intensity = 3.4;
  }
  lobby(skin) {
    this.clear();
    this.mode = "home";
    this.lobbyLight();
    this.hallSet = group(this.env);
    hall(this.hallSet);
    this.hero = guard(this.env, skin, skin);
    this.hero.rotation.y = -0.27;
    this.plinth = group(this.env);
    const base = ball(this.plinth, 0, -0.15, 0, 1.16, 0.2, 0.79, "#495a60", 40);
    base.rotation.y = 0.15;
    bake(this.plinth);
    this.heroShadow = floorShadow(this.env, 0, 0.05, 0.06, 1.4, 0.76);
    this.homePose(0);
    this.render();
  }
  setUniformPreview(area) {
    if (area && !this.previewArea) {
      this.hallSet.visible = false;
      this.studioBackground ??= wardrobeBackdrop();
      this.scene.background = this.studioBackground;
      this.sun.color.set("#fff2e4");
      this.edge.color.set("#c0e1f0");
      this.edge.intensity = 3.5;
      this.skyLight.groundColor.set("#90a1ab");
    } else if (!area && this.previewArea) {
      this.hallSet.visible = true;
      this.lobbyLight();
    }
    this.previewArea = area;
    this.homePose(this.time);
    this.render();
  }
  homePose(t) {
    if (this.previewArea) {
      const { center, height } = this.previewArea;
      const span = (2.20 * this.h) / (2 * height);
      const y = 1.02 + (center / this.h - 0.5) * span * 2;
      this.cam.fov = 32;
      this.cam.position.set(0, y + 0.06, span / Math.tan(T.MathUtils.degToRad(16)));
      this.cam.lookAt(0, y, 0);
      this.cam.updateProjectionMatrix();
      this.hero.scale.setScalar(1);
      this.hero.position.set(0, 0.045, 0);
      this.hero.rotation.y = this.previewYaw;
      this.plinth.position.x = this.heroShadow.position.x = 0;
      return;
    }
    // Keep the head and hands in the portrait above the bottom controls.
    this.cam.fov = 32;
    const d = Math.max(3.22, 1.44 / this.cam.aspect);
    this.cam.position.set(0, 1.47, d);
    this.cam.lookAt(0, 1.32, 0);
    this.cam.updateProjectionMatrix();
    const x = .03;
    this.hero.position.set(x, .046 + Math.sin(t * 1.4) * .007, 0);
    this.hero.scale.setScalar(.985);
    this.hero.rotation.y = -0.09 + Math.sin(t * 0.32) * 0.042;
    this.plinth.position.x = x;
    this.heroShadow.position.x = x;
  }
  person(i, x, z) {
    let number = 1 + Math.floor(Math.random() * 456);
    while (this.people.some(person => person.id === number)) number = number % 456 + 1;
    const p = runner(this.env, i, number, {
      guard: this.level.type === "hard",
    });
    p.g.position.set(x, 0, z);
    p.baseX = x;
    p.baseZ = z;
    p.id = number;
    p.phase = i * 1.89;
    p.proLevel = 0.7 + Math.random() * 0.7;
    p.motionRate = 0.9 + Math.random() * 0.2;
    p.rims = makeCharacterOutline(p, rim);
    p.dead = false;
    p.fall = 0;
    p.target = false;
    p.motionTime = 0;
    p.travel = 0;
    p.shadow = floorShadow(this.env, x, 0, z, 0.98, 0.61);
    this.people.push(p);
    return p;
  }
  setup(level, skin) {
    this.clear();
    this.level = level;
    this.mode = "round";
    const kind = level.type;
    const night = ["bridge", "rope"].includes(kind);
    this.light(
      night ? "#47234e" : "#90cdef",
      night ? "#482a54" : "#c9dbce",
      !night,
    );
    if (night) this.scene.fog.density = 0.016;
    if (night) this.tiles = theatre(this.env, kind === "rope",this.stadium);
    else this.doll = field(this.env, kind, this.stadium);
    this.eye = new T.Vector3(
      night ? 3.9 : 3.1,
      night ? 4.45 : 5.05,
      night ? 9.4 : 8.4,
    );
    this.center = new T.Vector3(0, 1, kind === "bridge" ? -12 : -7);
    for (const [i, [x, z]] of contestantSpawns(
      kind,
      kind === "hard" ? level.goal : undefined,
    ).entries()) {
      if(this.stadium && kind==="bridge" && i>0) break;
      const p = this.person(i, x, z);
      if (kind === "bridge") p.g.position.y = 0.049;
      p.g.rotation.y =
        kind === "rope"
          ? (-Math.sign(x) * Math.PI) / 2
          : kind === "run"
            ? Math.PI
            : kind === "bridge"
              ? 0
              : 0.25 + Math.sin(i * 2.3) * 1.25;
      if (kind === "sugar") {
        const dish = group(p.anchors.leftHand, 0.01, -0.01, 0.008);
        dish.scale.setScalar(0.61);
        for (const sign of [-1, 1]) {
          const bit = ball(
            dish,
            sign * 0.039,
            0,
            0,
            0.068,
            0.012,
            0.083,
            "#d99943",
            16,
          );
          if (sign > 0) p.cookieBit = bit;
        }
      }
    }
    if (kind === "rope") {
      for (const sign of [-1, 1]) {
        const part = group(this.env, sign * 2, 1.02, -6);
        const end = this.stadium ? 9.45 : 6.75;
        tube(part, [-sign * 2, 0, 0], [sign * end, 0, 0], this.stadium ? .036 : .045, "#c79c62");
        this.ropeEnds.push(bake(part));
      }
      this.hangingRope = group(this.env);
      tube(this.hangingRope, [0, 0, 0], [0, -13.65, 0], 0.056, "#ec5553");
      this.hangingRope.visible = false;
      this.knot = group(this.env);
      ball(this.knot, 0, 0, 0, 0.14, 0.08, 0.08, glow("#fa544e"), 12);
      this.knot.visible = false;
    }
    this.sentries = this.env.userData.sentries;
    if (kind === "tutorial") {
      for (const person of this.people) {
        const line = tube(
          this.env,
          [0, 0, 0],
          [0, 1, 0],
          0.008,
          glow("#e73b32"),
          0.008,
          5,
        );
        line.visible = false;
        this.aimLines.push({ person, line });
      }
    }
    if (!["run", "trace"].includes(kind) && !(this.stadium && night)) {
      this.shoulder = guard(this.env, skin, skin, true);
    }
    this.angles(this.center);
    this.actorRotation = new T.Quaternion().setFromEuler(
      euler.set(this.pitch, -this.yaw, 0, "YXZ"),
    );
    this.viewRotation = this.actorRotation.clone();
    this.goalRotation = this.actorRotation.clone();
    this.sightRotation = this.actorRotation.clone();
    this.inverseView = new T.Quaternion();
    this.scopedFov =
      { tutorial: 20, bridge: 20, light: 16, hard: 16, sugar: 24 }[kind] ?? 28;
    const right = new T.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    this.overShoulder = new T.Vector3();
    if (this.shoulder) {
      this.shoulder.position.copy(this.eye).addScaledVector(right, -0.12);
      this.shoulder.position.y -= 1.64;
      this.shoulder.rotation.y = Math.PI - this.yaw - 0.48 * (1 - this.aim);
    }
    this.pose(0, false);
    this.render();
  }
  angles(point, origin = this.eye) {
    const d = v.copy(point).sub(origin).normalize();
    this.yaw = Math.atan2(d.x, -d.z);
    this.pitch = Math.asin(d.y);
  }

  target(p, on) {
    p.target = on;
    if (p.cookieBit) {
      p.cookieBit.position.x = on ? 0.083 : 0.039;
      p.cookieBit.rotation.z = on ? -0.43 : 0;
    }
    for (const r of p.rims) r.visible = on && this.level.type !== "hard";
  }
  locate(p, anchor = "chest") {
    if (p === this.knot) return this.knot.position.clone();
    if (typeof anchor === "number")
      return p.g.localToWorld(new T.Vector3(0, anchor, 0));
    return p.anchors[anchor].getWorldPosition(new T.Vector3());
  }
  contact(cross, state) {
    if (this.level.type === "rope" && this.knot.visible) {
      const mark = this.knot.position;
      const start = this.project(mark),
        end = this.project(v.copy(mark).add(new T.Vector3(0, -6.6, 0)));
      const dx = end.x - start.x,
        dy = end.y - start.y;
      const t = T.MathUtils.clamp(
        ((cross.x - start.x) * dx + (cross.y - start.y) * dy) /
          Math.max(1, dx * dx + dy * dy),
        0,
        1,
      );
      const reach = Math.max(6, this.h * (0.007 + 0.007 * this.aim));
      if (
        Math.hypot(cross.x - start.x - t * dx, cross.y - start.y - t * dy) <
          reach &&
        start.visible
      )
        return { zone: "rope", point: mark.clone() };
    }
    return contactAt(this, cross, this.level.type === "bridge");
  }
  muzzle() {
    return this.shoulder.userData.anchors.muzzle.getWorldPosition(
      new T.Vector3(),
    );
  }
  beginAim(x, y) {
    this.anchorX = x;
    this.anchorY = y;
    this.anchorYaw = this.yaw;
    this.anchorPitch = this.pitch;
  }
  dragAim(x, y, sensitivity) {
    // Player_Soldier converts the total displacement from pointer-down into Euler degrees.
    // CanvasRatio normalizes each axis independently against the 1080 x 1920 reference.
    const degrees = 0.05 * 0.75 * sensitivity;
    this.yaw =
      this.anchorYaw +
      T.MathUtils.degToRad((((x - this.anchorX) * 1080) / this.w) * degrees);
    this.pitch = T.MathUtils.clamp(
      this.anchorPitch -
        T.MathUtils.degToRad((((y - this.anchorY) * 1920) / this.h) * degrees),
      -1.48,
      1.48,
    );
  }
  project(point) {
    const p = temp.copy(point).project(this.cam);
    return {
      x: ((p.x + 1) * this.w) / 2,
      y: ((1 - p.y) * this.h) / 2,
      visible: p.z > -1 && p.z < 1,
    };
  }
  screen(p) {
    const a = this.project(this.locate(p)),
      head = this.locate(p, "head");
    head.y += 0.16;
    const b = this.project(head),
      foot = this.project(this.locate(p, 0.02));
    return {
      ...a,
      top: b.y,
      labelX: b.x,
      feet: foot.y,
      height: Math.max(1, foot.y - b.y),
    };
  }
  cross() {
    // The original sight has its own world rotation. A sudden turn moves the
    // scene first, and the sight briefly trails it before settling at the optical axis.
    v.set(0, 0, -1)
      .applyQuaternion(this.sightRotation)
      .applyQuaternion(this.inverseView.copy(this.cam.quaternion).invert())
      .applyMatrix4(this.cam.projectionMatrix);
    return { x: (v.x + 1) * this.w * 0.5, y: (1 - v.y) * this.h * 0.5 };
  }
  pose(dt, holding) {
    const k = Math.min(1, dt * 10);
    this.aim = lerp(this.aim, holding ? 1 : 0, k);
    this.kick = Math.max(0, this.kick - dt * 3.8);
    const focus = this.aim;
    this.goalRotation.setFromEuler(euler.set(this.pitch, -this.yaw, 0, "YXZ"));
    this.actorRotation.slerp(this.goalRotation, k);
    this.actorRotation.rotateTowards(
      this.goalRotation,
      T.MathUtils.degToRad(10) * dt,
    );
    this.viewRotation.slerp(this.actorRotation, Math.min(1, dt * 20));
    this.cam.quaternion.copy(this.viewRotation);
    this.cam.rotateX(this.kick * this.kick * 0.021);
    this.sightRotation.slerp(this.cam.quaternion, Math.min(1, dt * 20));
    this.sightRotation.rotateTowards(
      this.cam.quaternion,
      T.MathUtils.degToRad(5) * dt,
    );
    const cameraYaw = euler.setFromQuaternion(this.viewRotation, "YXZ").y;
    this.overShoulder
      .set(0.24, 1.04, 1.68)
      .applyAxisAngle(T.Object3D.DEFAULT_UP, cameraYaw);
    this.cam.position
      .copy(this.eye)
      .addScaledVector(this.overShoulder, 1 - focus);
    this.cam.fov = lerp(80, this.scopedFov, focus);
    this.cam.updateProjectionMatrix();
    this.cam.projectionMatrix.elements[9] = -0.284 * focus;
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    if (this.shoulder) {
      this.shoulder.visible = focus < 0.76;
      this.shoulder.rotation.y = Math.PI - this.yaw - 0.48 * (1 - this.aim);
    }
  }
  shatter(x, y, z, point) {
    breakPane(this.env, this.fx, x, y, z, point);
  }
  fireEffect() {
    if (!this.shoulder) return;
    const muzzle = this.muzzle(),
      socket = this.shoulder.userData.anchors.muzzle;
    const forward = new T.Vector3(1, 0, 0).applyQuaternion(
      socket.getWorldQuaternion(new T.Quaternion()),
    );
    if (!this.flashMaterial) {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 96;
      const ctx = cv.getContext("2d"),
        rad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
      for (const [at, col] of [
        [0, "#fffde1"],
        [0.12, "#fff8bb"],
        [0.26, "#ffcf4abb"],
        [0.48, "#ff872555"],
        [0.8, "#ffbd5211"],
        [1, "#fff0c200"],
      ])
        rad.addColorStop(at, col);
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, 96, 96);
      ctx.strokeStyle = "#ffdf86c9";
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 9; i++) {
        const angle = i * 2.4,
          radius = 15 + (i % 4) * 7;
        ctx.beginPath();
        ctx.moveTo(48 + Math.cos(angle) * 10, 48 + Math.sin(angle) * 10);
        ctx.lineTo(
          48 + Math.cos(angle) * radius,
          48 + Math.sin(angle) * radius,
        );
        ctx.stroke();
      }
      this.flashMaterial = new T.SpriteMaterial({
        map: new T.CanvasTexture(cv),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
    }
    const flash = new T.Sprite(this.flashMaterial);
    flash.scale.set(0.49, 0.49, 1);
    flash.position.copy(muzzle);
    this.env.add(flash);
    flash.position.addScaledVector(forward, 0.09);

    this.fx.push({
      m: flash,
      t: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      roll: 0,
      life: 0.065,
      flash: true,
    });
    const casing = tube(
      this.env,
      [0, -0.025, 0],
      [0, 0.025, 0],
      0.014,
      "#c90",
      0.014,
      10,
    );
    casing.position.copy(muzzle).addScaledVector(forward, -0.55);
    this.fx.push({
      m: casing,
      t: 0,
      vx: 1.35,
      vy: 1.08,
      vz: 0.36,
      spin: 15,
      roll: 6,
      life: 1.0,
    });
  }
  update(dt, state) {
    this.time += dt;
    const t = this.time;
    if (this.mode === "home") {
      this.homePose(t);
      updateGuardPose(this.hero, { dt, time: t, aim: 0, recoil: 0, reload: 0 });
      this.render();
      return;
    }
    const { level, holding, red, progress, bridgeIndex, ropeSide } = state,
      kind = level.type;
    if (this.doll)
      this.doll.userData.head.rotation.y = T.MathUtils.damp(
        this.doll.userData.head.rotation.y,
        kind === "tutorial" ? -0.15 : red || state.preparingRed ? 0 : Math.PI,
        8,
        dt,
      );
    this.people.forEach((p, i) => {
      if (state.cinematic?.contact.person === p) return;
      let side = i % 2 ? 1 : -1;
      let mode = "idle",
        speed = 0,
        jump = 0;
      p.motionTime += dt;
      if (p.dead) {
        p.fall = Math.min(1, p.fall + dt * 1.75);
        if (p.dropped) {
          p.dropTime = (p.dropTime || 0) + dt;
          p.g.position.y = p.dropY - 4.9 * p.dropTime ** 2;
          p.shadow.visible = false;
          p.g.visible = p.g.position.y > -16;
          mode = "airfall";
        } else mode = "fall";
      } else if (p.escaped) {
        mode = kind === "bridge" ? "idle" : "dance";
      } else if (kind === "bridge") {
        if (i === bridgeIndex && state.bridgeStep) {
          const frame = state.bridgeStep;
          p.g.position.set(frame.x, frame.surfaceY + frame.y + 0.009, frame.z);
          p.shadow.position.y = frame.surfaceY + 0.012;
          p.shadow.visible = frame.y < 0.35;
          jump = frame.phase;
          side = (frame.row + i) % 2 ? -1 : 1;
          const turn = frame.heading - p.g.rotation.y;
          p.g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14);
          mode = frame.ready || frame.escaped ? "idle" : "bound";
        } else if (i > bridgeIndex) {
          const [x, z] = bridgeQueue(i - bridgeIndex);
          const gap = z - p.g.position.z;
          p.g.position.z += Math.min(Math.max(gap, 0), dt * 2.1);
          mode = gap > 0.035 ? "walk" : "idle";
          speed = gap > 0.035 ? 1 : 0;
        }
      } else if (kind === "rope") {
        if(state.tug)p.rig.ropeY=(this.ropeHeight+Math.sin(t*4)*.015-.054)/p.rig.model.scale.x;
        const team = Math.sign(p.baseX);
        const drop =
          team === ropeSide ? T.MathUtils.smoothstep(state.ropeAge, 8, 10) : 0;
        const hanging = drop > 0.96;
        p.g.position.x = lerp(
          p.baseX + (state.tug?.offset ?? 0) + Math.sin(t * 4 + i * 0.05) * 0.076,
          team * (2.04 + (i % 2) * 0.09),
          drop,
        );
        p.g.position.y = (state.tug ? .054 : 0) -drop * (0.65 + (i % 8) * 1.78);
        p.g.position.z = lerp(p.baseZ, -6, drop);
        p.shadow.visible = !hanging;
        mode = hanging ? "hang" : "rope";
      } else if (kind === "run") {
        if (i === 0) p.travel = progress;
        else if (!red && !state.waitingStart)
          p.travel = Math.min(1, p.travel + dt * (0.06 + 0.012 * Math.sin(i)));
        const previousZ=p.g.position.z;
        p.g.position.z = lerp(p.baseZ, -16.7, p.travel);
        if(this.stadium)p.rig.trackSpeed=dt>0?Math.abs(p.g.position.z-previousZ)/dt:0;
        speed =
          (i === 0 ? holding : !red) && !state.waitingStart && p.travel < 1
            ? 1
            : 0;
        mode =
          p.travel >= 1 ? "dance" : speed ? "run" : red ? "freeze" : "idle";
      } else if (kind === "sugar") {
        mode = p.target
          ? i % 2
            ? "sad"
            : "cry"
          : p.cleared
            ? "dance"
            : "sugar";
      } else if (kind === "light") {
        mode = moveOnLight(p, state, dt);
        speed = mode === "run" ? 1 : 0;
        if (p.escaped) this.target(p, false);
      } else if (kind === "bonus" || kind === "hard") {
        speed = !state.waitingStart ? 1 : 0;
        if (speed) p.travel += dt;
        const gait = p.travel,
          rate = kind === "hard" ? 0.56 : 0.55 + (i % 5) * 0.04;
        const angle = gait * rate + i;
        if (kind === "hard") {
          const pace = 0.58 + (i % 3) * 0.04;
          p.g.position.x = p.baseX - gait * pace;
          p.g.position.z = p.baseZ + Math.sin(angle) * 0.5;
          p.g.rotation.y = -Math.PI / 2;
          if (p.g.position.x <= finishLineX(kind, p.g.position.z)) {
            p.escaped = true;
            this.target(p, false);
          }
        } else {
          p.g.position.x = p.baseX + 1.28 * (Math.sin(angle) - Math.sin(i));
          p.g.position.z = p.baseZ + 0.76 * (Math.cos(angle) - Math.cos(i));
          if (speed)
            p.g.rotation.y = Math.atan2(
              1.28 * Math.cos(angle),
              -0.76 * Math.sin(angle),
            );
        }
        mode = speed
          ? kind === "light"
            ? "walk"
            : "run"
          : red
            ? "freeze"
            : "idle";
      } else if (kind === "tutorial") {
        mode = this.stadium ? ["idle","idle","kneel"][i % 3] : ["walk", "idle", "kneel"][i % 3];
        if (mode === "walk") speed = 0.38;
      }
      p.canSidestep = mode === "run" || mode === "walk";
      updateRunnerPose(p, {
        dt,
        time: p.motionTime,
        rate: kind === "light" ? p.proLevel : p.motionRate,
        variant: p.stopVariant || 0,
        mode,
        speed,
        phase: p.phase,
        jump,
        fall: p.fall,
        side,
      });
      p.shadow.position.x = p.g.position.x;
      p.shadow.position.z = p.g.position.z;
    });
    if (["light", "hard", "bonus", "run"].includes(kind)) {
      separateRunners(this.people, state.cinematic?.contact.person);
      for (const person of this.people) {
        person.shadow.position.x = person.g.position.x;
        person.shadow.position.z = person.g.position.z;
      }
    }
    if (kind === "rope") {
      const drop = T.MathUtils.smoothstep(state.ropeAge, 8, 10);
      const cut = this.ropeDrop > 0;
      this.ropeEnds.forEach((part, i) => {
        const side = i ? 1 : -1;
        part.scale.x = side === ropeSide ? Math.max(0.02, 1 - drop) : 1;
        if (state.tug) part.position.x = 2 * side + state.tug.offset;
        part.position.y = (this.ropeHeight ?? 1.02) + Math.sin(t * 4) * 0.015;
      });
      this.knot.position.set(ropeSide * 2.04, this.ropeHeight ?? 1.02, -6);
      this.knot.visible = state.ropeAge >= 10 && !cut;
      this.hangingRope.position.copy(this.knot.position);
      this.hangingRope.scale.y = drop;
      this.hangingRope.visible = drop > 0 && !cut;
    }
    if (state.cinematic) this.kick = Math.max(0, this.kick - dt * 3);
    if (this.shoulder)
      updateGuardPose(this.shoulder, {
        dt,
        time: t,
        aim: holding || state.cinematic ? 1 : this.aim,
        pitch: this.pitch,
        recoil: this.kick,
        reload: state.reloading
          ? 1 - state.reloading / state.reloadDuration
          : 0,
      });
    for (const g of this.sentries)
      updateGuardPose(g, { dt, time: t, aim: 1, recoil: 0, reload: 0 });
    this.aimLines.forEach(({ person, line }, i) => {
      line.visible = person.target && !person.dead;
      if (!this.sentries.length) {
        line.visible = false;
        return;
      }
      if (!line.visible) return;
      const source =
        this.sentries[i % this.sentries.length].userData.anchors.muzzle;
      source.getWorldPosition(v);
      person.anchors.chest.getWorldPosition(temp);
      line.position.copy(v).lerp(temp, 0.5);
      temp.sub(v);
      line.scale.y = temp.length();
      line.quaternion.setFromUnitVectors(
        T.Object3D.DEFAULT_UP,
        temp.normalize(),
      );
    });
    if (state.cinematic) {
      if (this.shoulder) this.shoulder.visible = true;
      this.shotView.pose(this.cam, state.cinematic.progress);
    } else if (kind === "trace") {
      this.cam.position.set(0, 3.1, -5.8);
      this.cam.lookAt(0, 0, -5.84);
      this.cam.fov = 48;
      this.cam.updateProjectionMatrix();
    } else if (kind === "run") {
      const z = this.people[0].g.position.z;
      this.cam.position.set(0, 2.76, z + 4.1);
      this.cam.lookAt(0, 1.55, z - 3.2);
      this.cam.fov = 53;
      this.cam.updateProjectionMatrix();
    } else {
      this.pose(dt, holding && kind !== "bonus");
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      if (f.flash) f.m.scale.multiplyScalar(Math.exp(-dt * 16));
      else f.vy -= 9.8 * dt;
      f.m.position.x += f.vx * dt;
      f.m.position.y += f.vy * dt;
      f.m.position.z += f.vz * dt;
      f.m.rotation.x += dt * f.spin;
      f.m.rotation.z += dt * f.roll;
      if (f.t > f.life) {
        this.env.remove(f.m);
        this.fx.splice(i, 1);
      }
    }
    this.render();
  }
  render() {
    if (this.simulationOnly) this.cam.updateMatrixWorld();
    else this.renderer.render(this.scene, this.cam);
  }
}
