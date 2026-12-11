import * as T from "three";
import { bake, ball, box, glow, group, hoop, tube } from "../models.js";

// Painted wood, enamel and sun-bleached canvas. All dimensions in world units.
const cream = "#fff4d8",
  navy = "#203658",
  teal = "#069fa8",
  red = "#eb464e",
  gold = "#ffae32",
  snow = "#fffff5";
const arenas = {
  run: ["#eb7552", "#f88d60", teal],
  sugar: ["#ffcb85", "#ffda9f", "#ed6e89"],
  light: ["#53b5b5", "#64c2bd", red],
  tutorial: ["#f6c06b", "#ffcb79", teal],
  hard: ["#6987a7", "#7594b1", "#f9952d"],
  bonus: ["#de8f81", "#ec9d8c", "#6959b0"],
};
const floors = new Map();
function surface(kind) {
  if (floors.has(kind)) return floors.get(kind);
  const [a, b, rim] = arenas[kind];
  const canvas = document.createElement("canvas");
  const size = 1536;
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  c.translate(size / 2, size / 2);
  c.scale(size / 40, size / 40);
  c.fillStyle = rim;
  c.fillRect(-20, -20, 40, 40);
  const rect = (x, z, w, d, tint) => {
    c.fillStyle = tint;
    c.fillRect(x, z, w, d);
  };
  const ring = (x, z, r, width, tint) => {
    c.strokeStyle = tint;
    c.lineWidth = width;
    c.beginPath();
    c.arc(x, z, r, 0, Math.PI * 2);
    c.stroke();
  };
  c.fillStyle = a;
  c.beginPath();
  c.roundRect(-15, -16, 30, 32, 3);
  c.fill();
  c.save();
  c.clip();
  if (kind === "run") {
    for (let i = -7; i <= 7; i++) {
      const x = i * 2;
      rect(x - 1, -17, 2, 34, i % 2 ? a : b);
      rect(x - 0.99, -17, 0.065, 34, cream);
      for (let n = -6; n <= 12; n += 2) rect(x - 0.99, n, 0.25, 0.074, cream);
      for (const z of [-3, 2, 7]) {
        for (const side of [-1, 1]) {
          c.save();
          c.translate(x, z);
          c.rotate(side * 0.56);
          rect(side === 1 ? 0 : -0.57, 0, 0.57, 0.16, "#fff2c4a0");
          c.restore();
        }
      }
    }
    // Screen-printed lane markings, staggered registration and drainage strips.
    c.font = "900 1.08px Arial";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let i = -7; i <= 7; i++) {
      c.fillStyle = cream;
      c.fillText(String(i + 8), 2 * i, -5.9);
      c.fillText(String(i + 8), 2 * i, 11.08);
      for (let n = 0; n < 5; n++) rect(i * 2 + 0.44, 9.8 + n * 0.11, 0.35, 0.045, cream);
      rect(2 * i - 0.91, -6.69, 1.82, 0.065, cream);
    }
    for (let i = 0; i < 60; i++) {
      rect(-15 + i * 0.5, -7, 0.5, 0.5, i % 2 ? navy : cream);
      rect(-15 + i * 0.5, -7.5, 0.5, 0.5, i % 2 ? cream : navy);
    }
  } else if (kind === "sugar") {
    for (let i = 0; i < 6; i++) ring(0, 0, 4.8 + i * 0.7, 0.69, [b, "#fbba71", a][i % 3]);
    for (let n = 0; n < 38; n++) {
      const t = (Math.PI * n) / 19;
      ring(Math.cos(t) * 9, Math.sin(t) * 9, 0.13, 0.2, cream);
    }
  } else {
    for (let i = -7; i <= 7; i++) if (i % 2) rect(-15, i * 2 - 1, 30, 2, b);
    for (const s of [-1, 1]) {
      ring(s * 14.7, 0, 6.9, 0.085, cream);
      for (let z = -14; z <= 14; z++) rect(s * 13.7, z, 0.37, 0.085, cream);
    }
    ring(0, 0, 4, 0.1, cream);
    ring(0, 0, 4.35, 0.07, cream);
    rect(-0.038, -16, 0.076, 32, cream);
    for (let i = -4; i <= 4; i++) {
      rect(i * 3, -14.8, 0.1, 0.63, cream);
      rect(i * 3, 14.2, 0.1, 0.63, cream);
    }
  }
  c.restore();
  c.strokeStyle = cream;
  c.lineWidth = 0.12;
  c.beginPath();
  c.roundRect(-14.9, -15.9, 29.8, 31.8, 3);
  c.stroke();
  let seed = 8745;
  let state = 17366;
  const rnd = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  c.save();
  c.lineCap = "round";
  for (let i = 0; i < 860; i++) {
    const x = rnd() * 30 - 15,
      z = rnd() * 31 - 15;
    c.strokeStyle = i % 3 ? "#6939341c" : "#fffcec25";
    c.lineWidth = 0.015 + 0.055 * rnd();
    c.beginPath();
    c.moveTo(x, z);
    c.lineTo(x + 0.25 * (rnd() - 0.5), z + 0.45 * rnd());
    c.stroke();
  }
  for (let i = 0; i < 350; i++) {
    const x = rnd() * 30 - 15,
      z = rnd() * 30 - 15;
    c.strokeStyle = "#6e3d3021";
    c.lineWidth = 0.022;
    c.beginPath();
    c.arc(x, z, 0.18 + 0.6 * rnd(), i, i + 0.18 + 0.33 * rnd());
    c.stroke();
  }
  c.restore();
  const pixels = c.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const d = (seed >>> 28) - 8;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += d * 0.7;
  }
  c.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const floor = new T.MeshStandardMaterial({ map, roughness: 0.79 });
  floors.set(kind, floor);
  return floor;
}

function seats(parent, width, accent) {
  box(parent, 0, 0.63, -0.2, width, 1.26, 0.49, navy);
  box(parent, 0, 0.78, 0.06, width, 0.87, 0.14, accent);
  box(parent, 0, 1.31, 0.01, width, 0.12, 0.22, cream);
  for (let j = 0; j < 4; j++) {
    const z = -0.74 - j * 0.89;
    const y = 1.15 + j * 0.56;
    box(parent, 0, y * 0.5 - 0.01, z, width, y, 0.96, "#395778");
    for (let i = 0; i < width; i++) {
      const x = i - width * 0.5 + 0.5;
      if (i % 9 === 4) {
        box(parent, x, y, z, 0.99, 0.08, 0.94, gold);
        continue;
      }
      const col = (Math.floor(i / 5) + j) % 6 === 0 ? cream : accent;
      box(parent, x, y + 0.32, z - 0.14, 0.88, 0.62, 0.2, col).rotation.x = -0.14;
      box(parent, x, y + 0.13, z + 0.09, 0.88, 0.17, 0.56, col);
    }
  }
  for (let i = -width / 2; i <= width / 2; i += 4) {
    tube(parent, [i, 1, -3.95], [i, 5.58, -3.95], 0.103, navy);
    tube(parent, [i, 3.5, -3.95], [i, 5.55, -1.42], 0.071, navy);
    tube(parent, [i, 1.15, 0], [i, 1.86, 0], 0.049, cream);
    if (i < width / 2) {
      for (let k = 0; k < 2; k++) {
        const x = i + 1 + 2 * k;
        const col = k ? cream : accent;
        box(parent, x, 5.48, -2.48, 2, 0.19, 4.15, col).rotation.x = -0.08;
        box(parent, x, 5.45, -0.42, 2, 0.41, 0.18, col);
      }
    }
  }
  box(parent, 0, 1.85, 0.02, width, 0.089, 0.088, cream);
  for (let i = -width / 2 + 1; i < width / 2; i += 2) {
    for (const s of [-1, 1])
      box(parent, i + s * 0.18, 0.77, 0.149, 0.48, 0.11, 0.02, cream).rotation.z = -s * 0.53;
  }
}
function skyline(g, sweet, night) {
  for (let i = 0; i < 23; i++) {
    const t = i * 0.244 - 1.2,
      x = Math.sin(t),
      z = -Math.cos(t);
    ball(g, x * 51, -1, z * 51, 10, 9 + 3 * Math.cos(i * 7.3), 10, sweet ? "#e599ac" : "#77bbca", 12);
    ball(g, x * 39, -1, z * 39, 7, 6.4 + 2.6 * Math.cos(i * 8.3), 8, sweet ? "#ffb294" : "#4fb5a7", 12);
    if (night || i % 3 !== 1) continue;
    const cloud = group(g, x * 44, 11 + Math.cos(i * 7) * 2, z * 44);
    cloud.rotation.y = -t;
    for (const [dx, dy, r] of [
      [0, 1, 2.8],
      [-3, 0, 1.9],
      [3, -0.35, 1.55],
      [5, -0.63, 0.94],
    ]) {
      ball(cloud, dx, dy, 0, r * 1.18, r, r, "#fffdf6", 12);
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = s * (5 + i * 1.62);
      const y = 4.4 + 1.3 * Math.sin(i * 13.43);
      tube(g, [x, 0, -30], [x, y, -30], 0.24, navy);
      ball(g, x, y, -30, 1.23, 2.61, 1.2, i % 2 ? "#5bcb87" : "#27b693", 10);
    }
    const post = group(g, 12.5 * s, 0, -27.4);
    for (let j = 0; j < 12; j++) {
      box(post, 0, j * 0.66 + 0.37, 0.19, 0.57, 0.045, 0.075, cream);
      if (j % 3 === 0) box(post, 0, j * 0.66 + 0.37, 0, 0.8, 0.062, 0.62, navy);
    }
    for (const a of [-1, 1]) box(post, 0.31 * a, 4, 0.21, 0.043, 8, 0.05, navy);
    box(post, 0, 8.18, 0, 3.54, 0.14, 1.01, "#485d68");
    box(post, 0, 9.86, 0, 3.65, 0.12, 0.86, navy);
    for (let i = -2; i <= 2; i++)
      for (const j of [-1, 1])
        ball(post, i * 0.625, 9 + j * 0.36, 0.21, 0.298, 0.298, 0.039, "#556374", 12);
    box(post, 0, 4.55, 0, 0.28, 9, 0.28, navy);
    box(post, 0, 9, 0, 3.32, 1.63, 0.4, navy);
    for (let i = -2; i <= 2; i++)
      for (const j of [-1, 1])
        ball(post, i * 0.625, 9 + j * 0.36, 0.21, 0.26, 0.26, 0.084, glow("#fff2b9"), 8);
  }
}
function balloon(g, x, y, z, color) {
  const air = group(g, x, y, z);
  ball(air, 0, 0, 0, 1.87, 2.06, 1.87, cream);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3;
    const gore = ball(air, 0.97 * Math.sin(a), 0, 0.97 * Math.cos(a), 0.55, 2.02, 1.05, color, 12);
    gore.rotation.y = a;
  }
  tube(air, [0, -2.25, 0], [0, -1.4, 0], 0.52, color, 1.37, 18);
  for (const s of [-1, 1]) tube(air, [s * 0.35, -2.85, 0], [s * 0.46, -2.2, 0], 0.036, navy);
  box(air, 0, -3, 0, 0.85, 0.63, 0.86, "#ad6346");
  return bake(air);
}
function finish(g, accent, track) {
  const arch = group(g, 0, 0, -24.5);
  for (let n = 0; n < 15; n++) {
    box(arch, 0, 0.13 + n * 0.246, 0.42, 9.2, 0.046, 0.13, "#415067");
  }
  for (let n = -3; n <= 3; n++) {
    box(arch, n * 1.28, 2, 0.52, 0.055, 4, 0.09, "#506575");
  }
  for (const s of [-1, 1]) {
    for (let n = 0; n < 3; n++) box(arch, s * 4.78, 0.17 + n * 0.17, 1.586, 1.34, 0.06, 0.16, navy);
    for (const x of [-0.41, 0.41])
      for (const y of [0.73, 4.46]) {
        ball(arch, s * 4.81 + x, y, 1.583, 0.059, 0.059, 0.033, "#4a6275", 8);
      }
    box(arch, 4.81 * s, 0.21, 0, 1.78, 0.4, 3.07, navy);
    for (let n = 0; n < 6; n++) box(arch, 4.81 * s, 3.77 + n * 0.096, 1.58, 0.7, 0.035, 0.042, navy);
    ball(arch, s * 4.81, 8.08, 0, 0.104, 0.104, 0.104, gold, 8);
  }
  box(arch, 0, 2, -0.65, 10, 4, 2, navy);
  for (const s of [-1, 1]) {
    box(arch, s * 4.81, 3.04, 0, 1.55, 6.08, 2.9, accent);
    box(arch, s * 4.81, 3.04, 1.48, 1.07, 5.67, 0.18, cream);
    for (let i = 0; i < 3; i++)
      for (const k of [-1, 1])
        box(arch, s * 4.81 + k * 0.18, i * 0.72 + 2.02, 1.61, 0.56, 0.15, 0.16, accent).rotation.z =
          -k * 0.54;
    tube(arch, [s * 4.81, 6, 0], [s * 4.81, 8, 0], 0.053, navy);
    box(arch, s * 4.81 + 0.65, 7.6, 0, 1.26, 0.69, 0.06, s === 1 ? red : gold);
  }
  box(arch, 0, 5.63, 0, 11.8, 1.72, 3.3, accent);
  box(arch, 0, 6.51, 0, 12, 0.18, 3.48, cream);
  box(arch, 0, 5.68, 1.64, 8.33, 1.31, 0.2, navy);
  for (let i = -8; i < 8; i++)
    for (let k = 0; k < 2; k++) {
      if (track && i >= -4 && i < 4) continue;
      box(arch, 0.5 * i + 0.25, 5.41 + k * 0.49, 1.765, 0.5, 0.49, 0.049, (i + k) % 2 ? cream : navy);
    }
}
const kits = new WeakMap();
export function teamKit(person, shirt, trousers) {
  for (const mesh of person.rig.meshes) {
    const base = mesh.geometry;
    if (!kits.has(base)) kits.set(base, new Map());
    const versions = kits.get(base),
      key = shirt + trousers;
    if (!versions.has(key)) {
      const geo = base.clone();
      const { color, region } = geo.attributes;
      const colors = [new T.Color(shirt), new T.Color(trousers)];
      for (let i = 0; i < region.count; i++) {
        const r = region.getX(i);
        if (![1, 2, 15, 16, 17].includes(r)) continue;

        const c = colors[r === 2 ? 1 : 0];
        color.setXYZ(i, c.r, c.g, c.b);
      }
      versions.set(key, geo);
    }
    mesh.geometry = versions.get(key);
  }
}
export function stadium(world, g) {
  const kind = world.level.type,
    track = kind === "run",
    sweet = kind === "sugar";
  const accent = arenas[kind][2];
  world.scene.background = new T.Color(sweet ? "#83d6e8" : "#62c4f5");
  world.scene.fog = new T.FogExp2(sweet ? "#ffebcc" : "#c0eefb", 0.014);
  world.sun.position.set(-18, 21, -18);
  world.sun.color.set("#fff0ce");
  world.sun.intensity = 2.95;
  world.skyLight.color.set("#cfeeff");
  world.skyLight.groundColor.set("#ffe1d2");
  world.skyLight.intensity = 1.08;
  world.edge.position.set(6, 4, 6);
  world.edge.color.set("#fffbeb");
  world.edge.intensity = 0.56;
  box(g, 0, -0.11, -9, 40, 0.2, 40, surface(kind));
  skyline(g, sweet, world.level.night);
  if (!sweet) {
    for (const side of [-1, 1]) {
      const stand = group(g, side * 16.62, 0, -9);
      stand.rotation.y = (-side * Math.PI) / 2;
      seats(stand, 36, accent);
      seats(group(g, side * 11.65, 0, -25.6), 12, side === 1 ? accent : red);
    }
    finish(g, accent, track);
  }
  const lamps = [],
    lanes = [];
  if (track)
    for (let i = -1; i <= 1; i++) {
      const hood = group(g, 1.28 * i, 5.65, -22.62);
      hoop(hood, 0, 0, 0.13, 0.445, 0.039, "#657681");
      box(hood, 0, 0.48, 0.16, 0.88, 0.075, 0.42, navy);
      for (let j = -3; j <= 3; j++) box(hood, j * 0.11, -0.497, 0.08, 0.047, 0.071, 0.1, navy);
    }
  if (track) {
    // Give the racer a clear lane and keep its neighbors out of the finish post.
    world.people.forEach((p, i) => {
      if (!i) return;
      const lane = ((i - 1) % 14) - 7;
      p.baseX = (lane >= 0 ? lane + 1 : lane) * 1.96;
      p.baseZ = 2.45 - Math.floor((i - 1) / 14) * 2.6 - Math.sin(4 * i) * 0.55;
      p.g.position.set(p.baseX, 0, p.baseZ);
    });
    teamKit(world.people[0], "#ffae15", "#24335c");
    for (let i = -1; i <= 1; i++) {
      ball(g, i * 1.28, 5.65, -22.62, 0.53, 0.53, 0.15, "#0e2032");
      lamps.push(ball(world.env, i * 1.28, 5.65, -22.49, 0.416, 0.416, 0.14, glow(cream)));
    }
    for (let j = 0; j < 7; j++)
      for (const s of [-1, 1]) {
        const z = 1 - j * 2.62;
        const edge = box(world.env, s * 0.94, 0.002, z, 0.095, 0.01, 2.42, glow(cream));
        lanes.push(edge);
      }
  }
  if (!track) {
    const deck = group(g, sweet ? 2.3 : 2, sweet ? 3.33 : 3.335, sweet ? 9.6 : 9.8);
    deck.rotation.y = sweet ? 0.36 : 0.52;
    const w = sweet ? 11.6 : 14;
    box(deck, 0, 0, -2.91, w, 0.015, 0.28, navy);
    for (let i = -14; i <= 14; i++)
      box(deck, (w * i) / 30, 0.012, -2.91, 0.17, 0.012, 0.27, gold).rotation.y = 0.34;
  }
  const floats = world.level.night
    ? []
    : [balloon(world.env, -9, 11.4, -35, red), balloon(world.env, 9, 12.4, -34, gold)];
  const signal = [glow("#46ffb7"), glow("#ffdb32"), glow("#ff253d")],
    off = glow("#435168");
  world.stageMotion = (state, t) => {
    floats.forEach((f, i) => (f.position.y = (i ? 12.4 : 11.4) + Math.sin(t * 0.65 + i) * 0.36));
    const phase = state.red ? 2 : state.preparingRed ? 1 : 0;
    lamps.forEach((l, i) => (l.material = i === phase ? signal[i] : off));
    lanes.forEach(
      (l, i) => (l.material = phase === 0 && i / 2 > state.progress * 7 + 1.5 ? off : signal[phase]),
    );
  };
}
