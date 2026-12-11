import * as T from "three";
import { group, box, hoop, glow, tube, bake } from "../models.js";
import { coating } from "./finish.js";

const black = "#0b1015",
  iron = "#252e36",
  steel = "#5c6670",
  edge = "#88929b",
  red = "#922432",
  paint = "#e6a044";
const pi = Math.PI;
const disc = (p, x, y, z, r, d, c, n = 72) => tube(p, [x, y, z - d], [x, y, z], r, c, r, n);
function polar(p, i, n, r) {
  const a = (i * pi * 2) / n;
  const part = group(p, -Math.sin(a) * r, Math.cos(a) * r);
  part.rotation.z = a;
  return part;
}
function merge(p, kind) {
  bake(p);
  for (const mesh of p.children)
    if (mesh.material.isMeshStandardMaterial) {
      mesh.material = coating(mesh.material, kind);
      mesh.receiveShadow = true;
    }
}
function bolt(p, x, y, z, s = 0.012) {
  disc(p, x, y, z, s * 1.4, 0.005, black, 12);
  disc(p, x, y, z + 0.005, s, 0.006, steel, 6);
  box(p, x, y, z + 0.008, s * 1.15, s * 0.22, 0.002, iron).rotation.z = 0.68;
}
// A shared physical door. Its frame stays fixed while the relay moves forward
// on the last shift. Group static parts by finish, not by individual bolt.
export function gate(world, live = false) {
  const root = group(world.env, 0, 1.65, -1.38);
  const wall = group(root),
    dial = group(root);
  box(wall, 0, 0, -0.17, 42, 24, 0.18, black);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = s * (0.34 + i * 0.685);
      box(wall, x, 0, -0.056, 0.676, 6, 0.041, i % 2 ? "#171d24" : "#141a20");
      for (const y of [-1.18, 1.18]) {
        box(wall, x, y, -0.025, 0.676, 0.035, 0.024, iron);
        for (const side of [-1, 1]) bolt(wall, x + side * 0.295, y, -0.009, 0.009);
      }
      if (i > 1)
        for (const z of [-1, 1])
          for (let j = 0; j < 9; j++)
            box(wall, x, z * (0.77 + j * 0.032), -0.028, 0.5, 0.02, 0.012, black);
    }
    const x = s * 0.965;
    box(wall, x, 0, -0.008, 0.155, 5, 0.047, black);
    box(wall, x, 0, 0.018, 0.108, 5, 0.036, iron);
    box(wall, x, 0, 0.046, 0.078, 2.23, 0.021, black);
    for (let j = -4; j <= 4; j++) {
      box(
        wall,
        x,
        j * 0.239,
        0.059,
        0.041,
        0.208,
        0.01,
        glow(j === 0 || j === 1 ? "#f49260" : "#4d3333"),
      );
    }
    for (const y of [-0.39, 0.39]) {
      box(wall, s * 0.788, y, 0.056, 0.152, 0.119, 0.038, black);
      box(wall, s * 0.788, y, 0.082, 0.117, 0.078, 0.019, steel);
      bolt(wall, s * 0.791, y, 0.094, 0.018);
    }
  }
  for (const [r, z, c] of [
    [0.889, 0.011, black],
    [0.871, 0.034, iron],
    [0.836, 0.061, black],
    [0.815, 0.069, steel],
    [0.804, 0.082, iron],
    [0.762, 0.095, black],
    [0.741, 0.116, "#501622"],
  ])
    disc(wall, 0, 0, z, r, 0.03, c, 128);
  hoop(wall, 0, 0, 0.111, 0.745, 0.009, edge);
  disc(dial, 0, 0, 0.122, 0.718, 0.02, live ? "#40212b" : red, 128);
  disc(dial, 0, 0, 0.129, 0.635, 0.01, live ? "#19232b" : "#701e2c", 128);
  hoop(dial, 0, 0, 0.134, 0.63, 0.007, black);
  hoop(dial, 0, 0, 0.14, 0.61, 0.0025, "#ca6540");
  box(dial, 0, 0, 0.135, 0.012, 1.421, 0.01, black);
  for (let j = 0; j < 24; j++) bolt(polar(wall, j + 0.5, 24, 0.783), 0, 0, 0.091, 0.012);
  for (let j = 0; j < 96; j++) {
    const a = polar(dial, j, 96, 0.681);
    if (j % 8 === 0) {
      box(a, 0, 0, 0.134, 0.043, 0.054, 0.012, black);
      box(a, 0, 0, 0.141, 0.022, 0.039, 0.005, glow(j % 24 ? "#ce7546" : "#ffd497"));
    } else box(a, 0, 0.014, 0.128, 0.005, j % 2 ? 0.015 : 0.027, 0.005, "#d78b6a");
  }
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) {
      const joint = group(dial, s * 0.356, v * 0.33, 0.147);
      joint.rotation.z = -s * v * 0.8;
      box(joint, 0, 0, 0, 0.13, 0.234, 0.037, "#471724");
      box(joint, 0, 0, 0.024, 0.102, 0.207, 0.02, "#852939");
      for (const y of [-0.072, 0.072]) bolt(joint, 0, y, 0.036);
      for (let i = -1; i <= 1; i++)
        box(joint, 0, i * 0.026, 0.035, 0.072, 0.014, 0.004, paint).rotation.z = -0.17;
    }
    for (let i = 0; i < 5; i++)
      box(dial, s * 0.45, 0.024 * i - 0.05, 0.141, 0.18, 0.011, 0.006, "#310f18");
  }
  // Keep the floor matte: metal highlights at grazing angles would obscure
  // the shoe contact shadow in the fitting room.
  const floor = group(root);
  box(floor, 0, -1.687, 1, 32, 0.068, 9, "#20262e");
  for (let i = -8; i <= 8; i++) box(floor, i * 0.82, -1.652, 1, 0.008, 0.004, 9, black);
  for (const z of [0.22, 0.95, 1.77, 2.59, 3.41]) box(floor, 0, -1.652, z, 32, 0.004, 0.008, black);
  merge(floor, "track");
  merge(wall, "steel");
  merge(dial, "enamel");
  const spill = new T.PointLight(live ? "#ff682f" : "#ff5030", 0.54, 1.65, 1.75);
  spill.position.set(-0.52, 0.41, 0.59);
  root.add(spill);
  if (!live) return;
  const rack = group(root, 0, 0, 0.24);
  const frame = group(rack);
  box(frame, 0, 0, 0, 1.38, 0.49, 0.106, black);
  box(frame, 0, 0, 0.063, 1.347, 0.456, 0.029, steel);
  box(frame, 0, 0, 0.086, 1.296, 0.412, 0.024, iron);
  for (const s of [-1, 1]) for (const t of [-1, 1]) bolt(frame, s * 0.626, t * 0.18, 0.099);
  const lamps = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.408;
    disc(frame, x, 0, 0.12, 0.188, 0.025, black);
    disc(frame, x, 0, 0.14, 0.17, 0.025, edge);
    disc(frame, x, 0, 0.151, 0.16, 0.016, black);
    const button = group(rack, x, 0, 0.172);
    disc(button, 0, 0, 0, 0.143, 0.018, "#26323a");
    const lines = group(button);
    hoop(lines, 0, 0, 0.002, 0.14, 0.005, steel);
    if (i === 0) hoop(lines, 0, 0, 0.008, 0.067, 0.011, edge);
    if (i === 1)
      for (let k = 0; k < 4; k++)
        box(polar(lines, k + 0.5, 4, 0.067), 0, 0, 0.008, 0.148, 0.02, 0.01, edge);
    if (i === 2)
      for (let k = -1; k <= 1; k++)
        box(lines, k * 0.048, 0, 0.008, 0.021, k ? 0.098 : 0.157, 0.012, edge);
    bake(lines);
    lamps.push({ button, line: lines.children[0], on: glow(["#64eece", "#ffbc45", "#ff5964"][i]) });
  }
  merge(frame, "steel");
  return (lit, release) => {
    for (const [i, l] of lamps.entries()) {
      l.line.material = i === lit ? l.on : glow("#8598a7");
      l.button.position.z = i === lit ? 0.159 : 0.172;
    }
    rack.position.z = 0.24 + release * 0.14;
    dial.rotation.z = (release * pi) / 6;
  };
}
export function echoRoom(world, level) {
  world.clear();
  world.mode = "signal";
  world.level = level;
  world.lobbyLight();
  world.skyLight.intensity = 0.52;
  world.sun.intensity = 2.1;
  world.sun.position.set(-2, 4, 3);
  const flash = gate(world, true);
  world.setShadows();
  const resize = () => {
    const cam = world.cam;
    cam.position.set(0, 1.65, 2.2);
    cam.lookAt(0, 1.65, -1);
    cam.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(1.13, 0.84 / cam.aspect) / 3.12));
    cam.updateProjectionMatrix();
  };
  resize();
  return { flash, resize };
}
