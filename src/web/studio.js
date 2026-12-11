import * as T from "three";
import { teamKit } from "./stadium.js";
import { detailSet, reflections } from "./finish.js";
import { dressArena } from "./arenas.js";
import { World } from "../world.js";
import { podiumPose } from "../characters/motion.js";
import { guard, setGuardUniform, floorShadow } from "../models.js";

import { gate } from "./gate.js";
export class WebWorld extends World {
  constructor(canvas, portrait, settings) {
    super(canvas);
    this.portrait = portrait;
    this.stadium = true;
    this.settings = settings;
    this.motion = matchMedia("(prefers-reduced-motion: reduce)");
    this.scene.add(this.sun.target);
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.024;
    this.sun.shadow.intensity = 0.68;
    Object.assign(this.sun.shadow.camera, {
      left: -18,
      right: 18,
      top: 18,
      bottom: -18,
      near: 1,
      far: 75,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.resize();
  }
  setup(level, skin) {
    // Setup builds the base environment before web decorations. Upload it only once.
    this.building = true;
    try {
      super.setup(level, skin);
    } finally {
      this.building = false;
    }
    if (level.type === "rope") {
      for (const p of this.people) {
        // Route the taut line beside the torso, through the same local offset on each palm.
        if (p.baseX > 0) teamKit(p, "#ed4c43", "#832846");
        p.baseX += Math.sign(p.baseX) * 1.06;
        p.rig.ropeOffset = 0.119;
        p.rig.from = null;
        p.shadow.position.y = 0.056;
        p.baseZ = -6 - Math.sign(p.baseX) * p.rig.ropeOffset * p.rig.model.scale.x;
      }
      this.ropeHeight = 0.99;
    }
    if (level.type === "bridge") {
      const p = this.people[0];
      teamKit(p, "#ffae15", "#233661");
      p.g.rotation.y = Math.PI;
    }
    const indoor = ["bridge", "rope"].includes(level.type);
    this.sun.target.position.set(0, 0, -10);
    this.sun.position.set(-17, 32, 7);
    this.skyLight.intensity = indoor ? 1.2 : 1.39;
    this.sun.intensity = indoor ? 2.65 : 2.34;
    dressArena(this);
    detailSet(this);
    if (level.night) {
      this.scene.fog.color.set("#1e253e");
      this.scene.fog.density = indoor ? 0.028 : 0.019;
      this.scene.background = new T.Color("#111729");
      this.sun.color.set("#b0cdff");
      this.sun.intensity = 1.8;
      this.skyLight.intensity = indoor ? 0.8 : 0.6;
      this.skyLight.groundColor.set("#5f6188");
      this.skyLight.color.set("#a0b7de");
      this.edge.color.set("#ff7050");
      this.edge.intensity = indoor ? 2.8 : 1.05;
    }
    this.setShadows();
  }
  render() {
    if (this.building) return;
    // Loss can precede the browser event by one frame. In that gap a new
    // shader program has no info log and cannot be initialized by Three.
    const gl = this.renderer.getContext();
    if (gl.isContextLost()) return;
    if (this.mode === "round" && this.level.type === "trace") {
      if (this.staticFrame) return;
      this.staticFrame = !this.simulationOnly;
    }
    try {
      super.render();
    } catch (error) {
      // A device reset during a draw is handled by webglcontextrestored.
      if (!gl.isContextLost()) throw error;
    }
  }
  setShadows() {
    const home = this.mode === "home";
    const on =
      !!this.settings &&
      (home || (this.mode === "round" && this.level.type !== "trace")) &&
      !this.settings.economy;
    for (const light of this.fixtures || []) light.visible = on;
    reflections(this, on);
    this.renderer.shadowMap.enabled = this.sun.castShadow = on;
    if (!on) return;
    const radius = home ? 1.35 : this.level.type === "rope" ? 13 : 18;
    const camera = this.sun.shadow.camera;
    Object.assign(camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: 0.1,
      far: home ? 12 : 75,
    });
    camera.updateProjectionMatrix();
    this.sun.shadow.bias = home ? -0.00035 : -0.00025;
    this.sun.shadow.normalBias = home ? 0.003 : 0.017;
    this.sun.shadow.intensity = home ? 0.76 : 0.8;
    if (home) this.sun.target.position.set(0, 1.05, 0);
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const budget = this.settings?.economy ? 900000 : 2600000;
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      this.settings?.economy ? 1 : 2,
      Math.sqrt(budget / (w * h)),
      4096 / Math.max(w, h),
    );
    this.overlayScale = dpr;
    if (dpr !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(dpr);
    this.staticFrame = false;
    super.resize();
    this.setShadows();
    if (this.mode === "home") this.framePortrait();
  }
  clear() {
    this.sun.target.position.set(0, 0, 0);
    this.renderer.shadowMap.enabled = this.sun.castShadow = false;
    this.cam.clearViewOffset();
    this.cam.aspect = this.w / this.h;

    this.staticFrame = false;
    this.fixtures = null;
    this.stageMotion = null;
    this.contest = null;
    super.clear();
  }
  lobby(skin, rank = 0) {
    this.clear();
    this.mode = "home";
    this.lobbyLight();
    this.sun.position.set(-3.4, 4.5, 2.6);
    this.sun.intensity = 3.16;
    this.sun.color.set("#fff3e7");
    this.skyLight.intensity = 0.42;
    this.edge.position.set(3.2, 1.6, -3.7);
    this.edge.intensity = 4.9;
    this.edge.color.set("#bde3ff");
    const rim = new T.DirectionalLight("#ff793e", 4.7);
    rim.position.set(-2, 1, -3);
    this.env.add(rim);
    this.scene.background = new T.Color("#101419");
    this.scene.fog = null;
    gate(this);
    this.hero = guard(this.env, skin, skin);
    this.hero.userData.guardRig.podium = true;
    this.hero.userData.guardRig.rank = rank;
    setGuardUniform(this.hero, skin);
    podiumPose(this.hero, 0);
    this.hero.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.setShadows();
    this.heroShadow = floorShadow(this.env, 0, 0, 0, 1.25, 0.7);
    this.framePortrait();
  }
  framePortrait() {
    const { w, h, previewArea } = this;
    const area = (previewArea || this.portrait).getBoundingClientRect();
    if (!area.width || !area.height) return;
    const x = area.left + area.width * 0.5;
    const unit = previewArea
      ? Math.min(area.height / 2.39, area.width / 1.4)
      : Math.min(area.height / 1.07, area.width / 1.06);
    const y = area.top + (previewArea ? area.height * 0.5 : area.height * 0.44);

    const distance = 3.2;
    this.cam.fov = T.MathUtils.radToDeg(2 * Math.atan(h / (2 * unit * distance)));
    this.cam.position.set(0, previewArea ? 1.37 : 1.54, distance);
    this.cam.lookAt(0, previewArea ? 1.012 : 1.62, 0);
    this.cam.setViewOffset(w, h, w * 0.5 - x, h * 0.5 - y, w, h);
    this.homePose(this.time);
    this.render();
  }
  homePose(t) {
    const yaw = this.previewArea ? this.previewYaw : 0.18 + Math.sin(t * 0.36) * 0.036;
    this.hero.rotation.y = yaw;
  }
  setUniformPreview(el) {
    this.previewArea = el;
    this.framePortrait();
  }
  update(dt, state) {
    if (this.mode !== "home") {
      if (this.level.type === "trace" && this.staticFrame) return;
      this.contest = state;
      this.stageMotion?.(state, this.motion.matches ? 0 : this.time);
      return super.update(dt, state);
    }
    this.time += this.motion.matches ? 0 : dt;
    this.homePose(this.time);
    podiumPose(this.hero, this.time);
    this.render();
  }
  // Keep the playing field prominent on wide monitors without stretching it.
  pose(dt, holding) {
    if (this.contest?.memory || this.contest?.tug) {
      const view = this.contest.memory;
      const narrow = T.MathUtils.smoothstep(this.h / this.w, 0.9, 2);
      if (view) {
        const z = view.frame.z;
        this.cam.position.set(0, 4.55 + narrow * 0.8, z + 4.55 + narrow * 1.4);
        this.cam.lookAt(0, 0.04, z - 3.25);
        this.cam.fov = 59 + narrow * 4;
      } else {
        // On a phone, run the teams diagonally across the screen so the
        // front row and the moving ribbon are readable at the same time.
        const offset = this.motion.matches ? 0 : this.contest.tug.offset;
        this.cam.position.set(-11 * narrow, 3.7 + 5.3 * narrow, 8.9 - 8.5 * narrow);
        this.cam.lookAt(offset * 0.4, 0.25, -6);
        this.cam.fov = 54 + 4 * narrow;
      }
      this.cam.updateProjectionMatrix();
      return;
    }
    super.pose(dt, holding);
    const wide = T.MathUtils.smoothstep(this.cam.aspect, 0.65, 1.55);
    if (!wide) return;
    this.cam.fov -= (this.level.type === "bridge" ? 14 : 24) * wide * (1 - this.aim);
    this.cam.updateProjectionMatrix();
    this.cam.projectionMatrix.elements[9] = -0.284 * this.aim;
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
  }
}
