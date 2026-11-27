import * as T from "three";
import {
  group,
  guard,
  runner,
  floorShadow,
  disposeBaked,
  box,
  ball,
  bake,
  glow,
  tube,
} from "./models.js";
import { field, hall, theatre } from "./sets.js";

const v = new T.Vector3(),
  temp = new T.Vector3(),
  euler = new T.Euler(0, 0, 0, "YXZ");
const rim = new T.MeshBasicMaterial({ color: "#ff454c", side: T.BackSide });
rim.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace(
    "#include <begin_vertex>",
    "vec3 transformed = position + normal * 0.018;",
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
    this.tmp = new T.Vector3();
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
    if (this.shoulder) {
      disposeBaked(this.shoulder);
      this.cam.remove(this.shoulder);
      this.shoulder = null;
    }
    this.people = [];
    this.tiles = [];
    this.fx = [];
    this.hero = null;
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
    this.scene.background = new T.Color(bg);
    this.scene.fog = new T.FogExp2(fog, day ? 0.012 : 0.043);
    this.skyLight.color.set(day ? "#fff7e3" : "#e4f1fc");
    this.skyLight.groundColor.set(day ? "#bca581" : "#797b91");
    this.skyLight.intensity = day ? 1.55 : 1.5;
    this.sun.color.set(day ? "#fff0d5" : "#ffded4");
    this.sun.intensity = day ? 2.0 : 2.45;
    this.edge.intensity = day ? 0.6 : 2.0;
  }
  lobby(skin) {
    this.clear();
    this.mode = "home";
    this.light("#27353d", "#32424a", false);
    hall(this.env);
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
  homePose(t) {
    const ar = this.w / this.h,
      small = ar < 0.87;
    this.cam.fov = small ? 36 : 33;
    const d = small ? 3.85 : 3.99;
    const span = Math.tan(T.MathUtils.degToRad(this.cam.fov / 2)) * d;
    this.cam.position.set(0, small ? 1.36 : 1.49, d);
    this.cam.lookAt(0, small ? 1.23 : 1.14, 0);
    this.cam.updateProjectionMatrix();
    const x = span * ar * (small ? 0.4 : 0.42);
    this.hero.position.set(x, 0.046 + Math.sin(t * 1.4) * 0.007, 0);
    this.hero.scale.setScalar(small ? 0.975 : 1.01);
    this.hero.rotation.y = -0.29 + Math.sin(t * 0.32) * 0.042;
    this.plinth.position.x = x;
    this.heroShadow.position.x = x;
  }
  person(i, x, z) {
    const p = runner(this.env, i);
    p.g.position.set(x, 0, z);
    p.baseX = x;
    p.baseZ = z;
    p.id = 100 + ((i * 67 + this.level.id * 31 + 13) % 356);
    p.phase = i * 1.89;
    p.rims = [];
    p.dead = false;
    p.fall = 0;
    p.target = false;
    p.g.traverse((o) => {
      if (o.isMesh && o.userData.baked)
        p.rims.push(new T.Mesh(o.geometry, rim));
    });
    const meshes = [];
    p.g.traverse((o) => {
      if (o.isMesh && o.userData.baked) meshes.push(o);
    });
    meshes.forEach((m, k) => {
      m.add(p.rims[k]);
      p.rims[k].visible = false;
    });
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
    if (night) this.tiles = theatre(this.env, kind === "rope");
    else this.doll = field(this.env, ["sugar", "trace"].includes(kind));
    this.eye = new T.Vector3(
      night ? 3.9 : 3.1,
      night ? 4.45 : 5.05,
      night ? 9.4 : 8.4,
    );
    this.center = new T.Vector3(0, 1, kind === "bridge" ? -12 : -7);
    if (kind === "rope") {
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const p = this.person(
            this.people.length,
            side * (2.2 + i * 1.12),
            -6 + (i % 2 ? 0.17 : -0.13),
          );
          p.g.rotation.y = -side * 1.56;
        }
      for (const sign of [-1, 1]) {
        const half = group(this.env, sign * 1.83, 1.01, -6);
        tube(half, [0, 0, 0], [sign * 4.25, 0, 0], 0.06, "#ceaa74", 0.06, 10);
        tube(half, [0, 0, 0], [-sign * 1.83, 0, 0], 0.06, "#bd9969", 0.06, 10);
        this.ropeEnds.push(bake(half));
      }
      this.knot = group(this.env);
      ball(this.knot, 0, 0, 0, 0.24, 0.17, 0.17, glow("#fd424d"), 12);
      bake(this.knot);
      this.knot.position.set(-2, 1.06, -6);
    } else if (kind === "bridge") {
      for (let i = 0; i < level.goal; i++) {
        const p = this.person(
          i,
          ((i % 3) - 1) * 1.14,
          -22 - Math.floor(i / 3) * 0.72,
        );
        p.g.rotation.y = 0.09;
      }
    } else if (kind === "run") {
      for (let i = 0; i < 7; i++) {
        const p = this.person(
          i,
          i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.6,
          2 + Math.sin(i) * 0.52,
        );
        p.g.rotation.y = Math.PI;
      }
    } else {
      const pos = [
        [-0.65, -7],
        [1.75, -8.6],
        [-1.85, -5.3],
        [0.4, -10.3],
        [4.5, -5.5],
        [-4.8, -11.8],
        [3.9, -12.6],
        [0.5, -3.4],
        [-6, -6.8],
        [6, -9.8],
        [-2, -13.2],
        [0.8, -15],
      ];
      const n =
        kind === "tutorial" ? 6 : Math.min(12, Math.max(8, level.goal + 3));
      for (let i = 0; i < n; i++) {
        const p = this.person(i, ...pos[i]);
        p.g.rotation.y = 0.19 + Math.sin(i) * 0.85;
        if (kind === "sugar") {
          const dish = group(p.g, 0, 0.9, 0.26);
          dish.rotation.x = 1.12;
          for (const s of [-1, 1]) {
            const bit = ball(
              dish,
              s * 0.053,
              0,
              0,
              0.084,
              0.029,
              0.121,
              "#dfa34e",
              12,
            );
            if (s > 0) p.cookieBit = bit;
          }
          p.arms.forEach((arm, j) => {
            arm.rotation.z = j ? 0.22 : -0.22;
          });
        }
      }
    }
    if (!["run", "trace"].includes(kind)) {
      this.shoulder = guard(this.cam, skin, skin, true);
      this.shoulder.scale.setScalar(0.49);
    }
    this.angles(this.center);
    this.restYaw = this.yaw;
    this.restPitch = this.pitch;
    this.pose(0, false);
    this.render();
  }
  angles(point) {
    const d = v.copy(point).sub(this.eye).normalize();
    this.yaw = Math.atan2(d.x, -d.z);
    this.pitch = Math.asin(d.y);
  }
  orient(yaw, pitch) {
    this.cam.quaternion.setFromEuler(euler.set(pitch, -yaw, 0, "YXZ"));
  }
  target(p, on) {
    p.target = on;
    if (p.cookieBit) {
      p.cookieBit.position.x = on ? 0.105 : 0.053;
      p.cookieBit.rotation.z = on ? -0.43 : 0;
    }
    for (const r of p.rims) r.visible = on;
  }
  locate(p, height = 1.02) {
    if (p === this.knot) return this.knot.position.clone();
    return p.g.localToWorld(new T.Vector3(0, height, 0));
  }
  pan(dx, dy, sens) {
    const gain = ((this.w / this.h < 0.9 ? 1.2 : 1.0) * sens) / this.h;
    this.yaw = T.MathUtils.clamp(
      this.yaw + dx * gain,
      this.restYaw - 1.03,
      this.restYaw + 1.03,
    );
    this.pitch = T.MathUtils.clamp(this.pitch - dy * gain, -1.03, 0.35);
  }
  beginAim(x, y) {
    if (y < this.h * 0.73) {
      const ndc = new T.Vector3(
        (x / this.w) * 2 - 1,
        1 - (y / this.h) * 2,
        0.4,
      ).unproject(this.cam);
      const d = ndc.sub(this.cam.position).normalize();
      this.yaw = Math.atan2(d.x, -d.z);
      this.pitch = Math.asin(d.y);
    } else {
      this.yaw = this.restYaw;
      this.pitch = this.restPitch;
    }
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
      b = this.project(this.locate(p, 1.65)),
      foot = this.project(this.locate(p, 0.02));
    return { ...a, top: b.y, feet: foot.y, height: Math.max(1, foot.y - b.y) };
  }
  cross() {
    return { x: this.w * 0.5, y: this.h * (0.5 - 0.14 * this.aim) };
  }
  pose(dt, holding) {
    const k = 1 - Math.exp(-dt * 17);
    this.aim = lerp(this.aim, holding ? 1 : 0, k);
    this.kick = Math.max(0, this.kick - dt * 3.8);
    const focus = this.aim,
      night = this.level.type === "bridge",
      wide = this.w / this.h > 1.1;
    this.cam.position.copy(this.eye);
    this.cam.fov = lerp(wide ? 44 : 53, night ? 13.0 : 18.0, focus);
    this.orient(
      lerp(this.restYaw, this.yaw, focus),
      lerp(this.restPitch, this.pitch, focus) + this.kick * this.kick * 0.038,
    );
    this.cam.updateProjectionMatrix();
    this.cam.projectionMatrix.elements[9] = -0.28 * focus;
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    if (this.shoulder) {
      this.shoulder.visible = focus < 0.46;
      this.shoulder.position.set(
        -Math.min(0.65, (0.42 * this.w) / this.h),
        -1.28,
        -2.35,
      );
      this.shoulder.rotation.set(
        0.08,
        Math.PI - 0.38,
        0.025 + this.kick * 0.04,
      );
    }
  }
  shatter(x, y, z) {
    for (let j = 0; j < 12; j++) {
      const m = box(
        this.env,
        x + Math.sin(j) * 0.68,
        y + 0.05,
        z + Math.cos(j) * 0.55,
        0.18 + (j % 3) * 0.12,
        0.065,
        0.22,
        "#c4f0f2",
      );
      this.fx.push({
        m,
        vx: Math.sin(j * 3) * 1.7,
        vy: 0.5 + (j % 4) * 0.6,
        vz: Math.cos(j * 1.3) * 1.3,
        t: 0,
      });
    }
  }
  update(dt, state) {
    this.time += dt;
    const t = this.time;
    if (this.mode === "home") {
      this.homePose(t);
      this.render();
      return;
    }
    const { level, holding, red, progress, bridgeAge, bridgeIndex, ropeSide } =
        state,
      kind = level.type;
    if (this.doll)
      this.doll.rotation.y = T.MathUtils.damp(
        this.doll.rotation.y,
        red ? 0 : Math.PI,
        8,
        dt,
      );
    this.people.forEach((p, i) => {
      if (p.dead) {
        p.fall = Math.min(1, p.fall + dt * 3);
        p.g.rotation.z = p.fall * (i % 2 ? 1.43 : -1.43);
        p.g.position.y = kind === "bridge" ? -p.fall * p.fall * 5 : -0.02;
        p.shadow.visible = kind !== "bridge";
        return;
      }
      let walk = 0;
      if (kind === "run") {
        p.g.position.z =
          p.baseZ -
          (i === 0
            ? progress
            : Math.min(1, progress * 0.84 + 0.045 * Math.sin(i) + t * 0.003)) *
            18;
        walk = (i === 0 ? holding : !red) ? 1 : 0;
      } else if (kind === "bridge" && i === bridgeIndex) {
        const s = Math.min(1, bridgeAge / 1.08),
          step = Math.min(i + 1, 9);
        const tile = this.tiles[(14 - step) * 2 + (i % 2)];
        p.g.position.x = lerp(p.baseX, tile.position.x, s);
        p.g.position.z = lerp(p.baseZ, tile.position.z, s);
        p.g.position.y = Math.sin(s * Math.PI) * 1.65;
        walk = s < 1 ? 0.75 : 0.08;
      } else if (kind === "rope") {
        p.g.position.x = p.baseX + Math.sin(t * 3) * 0.12;
        p.g.rotation.z = Math.sin(t * 3 + i * 0.12) * 0.07;
      } else if (kind === "light" || kind === "bonus" || kind === "hard") {
        walk = kind === "light" && red && !p.target ? 0 : 0.62;
        if (walk) {
          p.g.position.x = p.baseX + Math.sin(t * 0.72 + i) * 0.66;
          p.g.position.z = p.baseZ + Math.sin(t * 0.43 + i) * 0.48;
        }
      }
      const phase = t * (kind === "run" ? 10 : 5) + p.phase,
        swing = Math.sin(phase) * walk;
      p.legs[0].rotation.x = swing * 0.69;
      p.legs[1].rotation.x = -swing * 0.69;
      const armLift = kind === "rope" ? 0.97 : kind === "sugar" ? 0.6 : 0.07;
      p.arms[0].rotation.x = -swing * 0.58 - armLift;
      p.arms[1].rotation.x = swing * 0.58 - armLift;
      p.body.position.y =
        Math.sin(phase * 2) * 0.014 * walk + Math.sin(t * 1.8 + i) * 0.005;
      p.shadow.position.x = p.g.position.x;
      p.shadow.position.z = p.g.position.z;
    });
    if (kind === "rope") {
      this.ropeDrop = Math.max(0, this.ropeDrop - dt);
      this.ropeEnds.forEach((part, i) => {
        const side = i ? 1 : -1;
        const sag =
          side === this.fallingSide
            ? Math.sin((Math.PI * this.ropeDrop) / 0.8)
            : 0;
        part.rotation.z = side * sag * 0.21;
        part.position.y = 1.01 - sag * 0.32;
      });
      this.knot.position.set(ropeSide * 1.83 + Math.sin(t * 3) * 0.1, 1.01, -6);
      this.knot.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
    }
    if (kind === "run") {
      const z = this.people[0].g.position.z;
      this.cam.position.set(0, 2.76, z + 4.1);
      this.cam.lookAt(0, 1.55, z - 3.2);
      this.cam.fov = 53;
      this.cam.updateProjectionMatrix();
    } else {
      if (!holding && this.aim < 0.12 && kind !== "tutorial") {
        const subject = state.active();
        if (subject) {
          const delta = this.locate(subject).sub(this.eye).normalize();
          const targetYaw = Math.atan2(delta.x, -delta.z);
          const margin = Math.min(0.2, (0.25 * this.w) / this.h);
          const offset = targetYaw - this.restYaw;
          if (Math.abs(offset) > margin)
            this.restYaw +=
              Math.sign(offset) *
              (Math.abs(offset) - margin) *
              (1 - Math.exp(-dt * 4.2));
        }
      }
      this.pose(dt, holding);
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      f.vy -= 9.8 * dt;
      f.m.position.x += f.vx * dt;
      f.m.position.y += f.vy * dt;
      f.m.position.z += f.vz * dt;
      f.m.rotation.x += dt * 3.2;
      if (f.t > 1.45) {
        this.env.remove(f.m);
        this.fx.splice(i, 1);
      }
    }
    this.render();
  }
  render() {
    this.renderer.render(this.scene, this.cam);
  }
}
