import * as T from "three";
import { stadium } from "./stadium.js";
import { bake, ball, box, glow, group, tube } from "../models.js";

// Static set dressing is batched by material. Keep all geometry beyond the playable area.
const paint = {
  steel: "#2f525a",
  deep: "#182b37",
  glass: "#53818b",
  sand: "#f3cf8f",
  red: "#d14c3c",
  stripe: "#ffb344",
  paper: "#f8edce",
  shade: "#896444",
  rail: "#475562",
  night: "#222439",
  pillar: "#48425e",
  plum: "#bb5671",
};
function addRailing(root, x, y, z, length, color) {
  for (let i = 0; i < 2; i++) box(root, x, y + 0.42 * i, z, length, 0.065, 0.07, color);
  for (let i = 0; i <= 8; i++)
    box(root, x - length / 2 + (length * i) / 8, y - 0.06, z, 0.064, 1, 0.07, color);
}

function playground(g) {
  const { red, stripe, steel, paper } = paint;
  for (const s of [-1, 1]) {
    const roof = group(g, s * 12, 0, -24);
    box(roof, 0, 1, -0.4, 4, 2, 0.4, steel);
    for (let i = 0; i < 8; i++)
      box(roof, (i - 3.5) * 0.5, 2.22, 0, 0.5, 0.2, 2, i % 2 ? red : paper).rotation.x = 0.28;
    box(roof, 0, 1.02, 0.11, 3.54, 1.06, 0.1, stripe);
  }
  for (const z of [-20]) {
    const cord = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const pos = [u * 34 - 17, 10 - Math.sin(u * Math.PI) * 3, z];
      cord.push(pos);
      if (i) tube(g, cord[i - 1], pos, 0.025, steel, 0.025, 4);
      tube(g, [pos[0], pos[1] - 0.96, z], pos, 0.02, [red, paper, steel, stripe][i % 4], 0.58, 3);
    }
  }
}
function theatre(g, rope) {
  const { deep, night, pillar, plum, stripe, rail } = paint;
  const light = glow("#ffdc9e");
  const zone = rope ? 17.4 : 10.8;
  const z = rope ? -25.5 : -25.9;
  if (rope) {
    for (let i = -5; i <= 5; i++) {
      box(g, i * 4, 0, z, 0.55, 27, 0.5, rail);
      for (let j = 0; j < 10; j++) box(g, i * 4, 2.05 * j - 10.4, z + 0.26, 0.22, 0.65, 0.1, light);
    }
    for (let i = -2; i <= 1; i++) {
      const y = 3.9 * i + 3.5;
      box(g, 0, y, z + 1, 42, 0.58, 2.3, night);
      box(g, 0, y + 0.28, z + 2.2, 42, 0.09, 0.12, stripe);
      addRailing(g, 0, y + 0.82, z + 2.05, 42, pillar);
    }
    for (const s of [-1, 1]) {
      const x = 15 * s;
      for (let i = 0; i < 5; i++) {
        tube(g, [x - 2, -11 + i * 5, z + 2.5], [x + 2, -6 + i * 5, z + 2.5], 0.13, rail, 0.13, 4);
        tube(g, [x + 2, -11 + i * 5, z + 2.5], [x - 2, -6 + i * 5, z + 2.5], 0.13, rail, 0.13, 4);
      }
      box(g, s * 7, 2, z + 2.4, 4, 11, 0.22, s < 0 ? "#3f6d89" : plum);
      for (let j = 0; j < 3; j++) box(g, s * 7, j * 0.8 + 3, z + 2.55, 2.5, 0.32, 0.08, light);
    }
  } else {
    for (let j = 0; j < 5; j++) {
      const line = group(g, 0, 10, -22 + j * 7);
      box(line, 0, 0, 0, 22, 0.53, 0.5, night);
      for (const side of [-1, 1]) box(line, side * 6, -0.3, 0, 6, 0.09, 0.19, light);
    }
    for (const x of [-9, -6, 6, 9]) {
      box(g, x, 2.3, z, 0.5, 19, 0.6, night);
      box(g, x, 4.8, z + 0.34, 0.18, 8, 0.06, light);
    }
  }
  for (const side of [-1, 1]) {
    const wall = group(g, zone * side, 0, -8);
    wall.rotation.y = (side * Math.PI) / 2;
    for (const y of [-4.4, 5.2]) {
      box(wall, 0, y, 0, 36, 0.53, 0.95, night);
      box(wall, 0, y + 0.19, -0.48, 36, 0.08, 0.08, rope ? stripe : plum);
      addRailing(wall, 0, y + 0.86, -0.44, 36, pillar);
    }
    for (let i = -4; i <= 4; i++) {
      box(wall, i * 4, 0.4, 0, 0.36, 20, 0.35, deep);
      box(wall, i * 4, 2.8, -0.18, 0.083, 3.6, 0.045, light);
    }
  }
}

// The overhead scoreboard reports the same pulls and missed exchanges as
// the input strip. No sprite labels in front of the teams.
function pullBoard(world, decor) {
  const frame = group(decor, 0, 4.28, -13);
  const lamps = group(world.env, 0, 4.28, -13);
  const ink = "#101a25",
    bezel = "#596576",
    off = glow("#293449");
  const made = glow("#57ebcc"),
    lost = glow("#f55761"),
    chance = glow("#ffbc47");
  box(frame, 0, 0, 0, 5.54, 1.19, 0.23, ink);
  for (const s of [-1, 1]) {
    box(frame, 0, s * 0.56, 0.112, 5.5, 0.065, 0.085, bezel);
    box(frame, s * 2.71, 0, 0.112, 0.065, 1.12, 0.085, bezel);
    tube(frame, [s * 2.24, 0.55, 0], [s * 2.24, 9, 0], 0.032, bezel);
    for (const v of [-1, 1]) ball(frame, s * 2.54, v * 0.39, 0.133, 0.057, 0.057, 0.038, bezel, 8);
  }
  const row = (count, y, w, h) =>
    Array.from({ length: count }, (_, i) => {
      const x = (i - (count - 1) / 2) * (w + 0.094);
      box(frame, x, y, 0.122, w + 0.063, h + 0.062, 0.036, bezel);
      return box(lamps, x, y, 0.156, w, h, 0.039, off);
    });
  const steps = row(5, 0.144, 0.784, 0.413);
  const strikes = row(3, -0.289, 0.311, 0.115);
  return (tug) => {
    if (!tug) return;
    steps.forEach(
      (light, i) =>
        (light.material = i < tug.points ? made : i === tug.points && tug.surge ? chance : off),
    );
    strikes.forEach((light, i) => (light.material = i < tug.misses ? lost : off));
  };
}
let dusk;
const moon = new T.MeshBasicMaterial({ color: "#f6e3c2", fog: false });
function nightSky(world) {
  const sky = world.env.getObjectByName("sky");
  if (!sky) return;
  if (!dusk) {
    dusk = sky.material.clone();
    dusk.color.set("#2a3459");
  }
  sky.material = dusk;
  const stars = group(world.env);
  let state = 5911;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const starlight = glow("#bdccf9");
  for (let j = 0; j < 155; j++) {
    const a = (random() - 0.5) * 1.7;
    const r = 0.025 + random() * 0.042;
    box(stars, Math.sin(a) * 52, 8 + random() * 16, -Math.cos(a) * 52, r, r, 0.014, starlight);
  }
  ball(stars, 5.6, 13.3, -49, 1.65, 1.65, 1.65, moon, 36);
  bake(stars);
}
function nightLights(world, decor) {
  const kind = world.level.type;
  const indoor = kind !== "run";
  const rail = indoor ? 4.1 : 15.5;
  if (!indoor) nightSky(world);
  // Work lights are outside all playable lanes, with one depth falloff per side.
  const fixtures = [];
  for (const s of [-1, 1]) {
    const x = rail * s,
      z = kind === "rope" ? -9 : indoor ? -10 : -18;
    const y = indoor ? 5.9 : 7.4;
    const color = s < 0 ? "#77cfff" : "#ff966a";
    const housing = group(decor, x, y, z);
    housing.rotation.y = -s * 0.44;
    housing.rotation.x = -0.18;
    box(housing, 0, 0, 0, 2.22, 0.67, 0.22, "#1d2533");
    for (let i = 0; i < 6; i++)
      box(housing, (i - 2.5) * 0.349, 0, 0.132, 0.292, 0.47, 0.058, glow(color));
    for (const k of [-1, 1])
      tube(decor, [x + k * 0.78, y + 0.19, z], [x + k * 0.78, indoor ? 11 : -0.04, z], 0.042, "#343947");
    const lamp = new T.PointLight(color, indoor ? 42 : 128, indoor ? 13 : 27, 2);
    lamp.position.set(x, y - 0.5, z + 0.45);
    world.env.add(lamp);
    fixtures.push(lamp);
  }
  world.fixtures = fixtures;
}
export function dressArena(world) {
  const kind = world.level.type;
  if (kind === "trace") return;
  const decor = group(world.env);
  if (kind === "bridge" || kind === "rope") {
    theatre(decor, kind === "rope");
    world.scene.fog.color.set("#232649");
    world.scene.fog.density = 0.022;
    world.sun.color.set("#fff0ca");
    world.sun.intensity = 3.2;
    world.edge.position.set(8, 7, -15);
    world.edge.color.set("#72c8ff");
    world.edge.intensity = 3.7;
    world.skyLight.color.set("#c7eaff");
    world.skyLight.groundColor.set("#fcb1ab");
    world.skyLight.intensity = 1.68;
    if (kind === "rope") {
      const score = pullBoard(world, decor);
      const knot = group(world.env, 0, 0.995, -6);
      ball(knot, 0, 0, 0, 0.16, 0.16, 0.16, "#ee403f");
      for (const side of [-1, 1]) {
        box(knot, 0.05 * side, -0.25, 0, 0.12, 0.49, 0.04, "#ff3b34").rotation.z = side * 0.18;
        box(decor, side * 7.3, -0.39, -3.85, 10.6, 0.39, 0.12, side < 0 ? "#1fdfca" : "#fc5d55");
      }
      world.stageMotion = (state, t) => {
        score(state.tug);
        knot.position.x = state.tug?.offset ?? 0;
        knot.position.y = 0.99 + Math.sin(t * 4) * 0.015;
      };
    } else {
      // End caps, rivets and breaks in the timber landing strips.
      for (const [z, d, h] of [
        [8.4, 5.9, 0],
        [-27.67, 10.8, 0.041],
      ]) {
        const edge = z + (z > 0 ? -1 : 1) * (d / 2 - 0.16);
        box(decor, 0, h + 0.001, edge, 6.32, 0.008, 0.27, "#253e55");
        for (let i = -11; i <= 11; i++) {
          box(decor, i * 0.268, h + 0.009, edge, 0.107, 0.012, 0.24, "#efaf37").rotation.y = 0.38;
        }
        for (let i = -4; i <= 4; i++) {
          const x = 0.68 * i;
          box(decor, x, h + 0.001, z, 0.017, 0.004, d - 0.62, "#936e49");
          for (const end of [-1, 1])
            tube(
              decor,
              [x + 0.069, h, z + end * (d / 2 - 0.46)],
              [x + 0.069, h + 0.009, z + end * (d / 2 - 0.46)],
              0.036,
              "#484541",
              0.033,
              6,
            );
        }
      }
      const pads = world.tiles.map((tile, i) => {
        const a = group(world.env, tile.position.x, -0.019, tile.position.z);
        for (const side of [-1, 1]) {
          box(a, side * 0.997, 0, 0, 0.097, 0.022, 2.69, glow("#60ffe3"));
          box(a, 0, 0, side * 1.31, 2.08, 0.022, 0.084, glow("#60ffe3"));
          box(a, side * 0.25, 0.002, 0, 0.66, 0.02, 0.16, glow("#fffada")).rotation.y = -side * 0.55;
        }
        a.visible = false;
        return bake(a);
      });
      world.stageMotion = (state) => {
        const m = state.memory;
        if (!m) return;
        pads.forEach((pad, i) => {
          const row = 8 - Math.floor(i / 2);
          pad.visible = m.route[row] === i % 2 && (row < m.step || (m.preview && row < m.end));
        });
      };
    }
  } else {
    stadium(world, decor);
    if (kind === "sugar") playground(decor);
  }
  if (world.level.night) nightLights(world, decor);
  bake(decor);
  // Only large ground receivers and real meshes participate. No outline,
  // transparent glass or UI shadows. The 30 fps mode disables this pass.
  world.env.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isSkinnedMesh && o.material.isMeshStandardMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
    if (o.userData.baked && o.material.vertexColors) o.castShadow = true;
    if (o.userData.baked && o.material.isMeshStandardMaterial && !o.material.transparent)
      o.receiveShadow = true;
  });
}
