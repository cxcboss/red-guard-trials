import * as T from "three";
import { bridgePanel, bridgeRows, finishLineX } from "./staging.js";
import {
  box,
  ball,
  tube,
  hoop,
  group,
  bake,
  glow,
  guard,
  doll,
  floorShadow,
} from "./models.js";

function seed(n) {
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
function lamps(p, x, y, z, length, color, alongZ = false) {
  box(
    p,
    x,
    y,
    z,
    alongZ ? 0.18 : length,
    0.08,
    alongZ ? length : 0.18,
    "#303b42",
  );
  box(
    p,
    x,
    y - 0.046,
    z,
    alongZ ? 0.081 : length * 0.96,
    0.012,
    alongZ ? length * 0.96 : 0.081,
    glow(color),
  );
}
function stripe(p, x, y, z, w, h, c, tilt = 0) {
  const s = box(p, x, y, z, w, h, 0.03, c);
  s.rotation.z = tilt;
}
function panel(p, x, z, w, h) {
  box(p, x, h / 2, z, w, h, 0.25, "#34454e");
  box(p, x, h * 0.53, z + 0.14, w - 0.12, h * 0.83, 0.03, "#43545a");
  for (const sign of [-1, 1])
    box(
      p,
      x + sign * (w / 2 - 0.13),
      h * 0.53,
      z + 0.18,
      0.035,
      h * 0.83,
      0.04,
      "#273d44",
    );
}
export function wardrobeBackdrop() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  const floor = ctx.createLinearGradient(0, 0, 0, 480);
  floor.addColorStop(0, "#24333d");
  floor.addColorStop(0.70, "#526064");
  floor.addColorStop(0.86, "#677071");
  floor.addColorStop(1, "#29363d");
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, 320, 480);
  const softbox = ctx.createRadialGradient(130, 175, 8, 130, 175, 235);
  softbox.addColorStop(0, "rgba(181,201,201,.45)");
  softbox.addColorStop(1, "rgba(181,201,201,0)");
  ctx.fillStyle = softbox;
  ctx.fillRect(0, 0, 320, 480);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
let hallFinish;
function hallWall() {
  if (hallFinish) return hallFinish;
  const surface = document.createElement("canvas");
  surface.width = 512;
  surface.height = 512;
  const ctx = surface.getContext("2d");
  const light = ctx.createRadialGradient(145, 210, 8, 145, 210, 368);
  light.addColorStop(0, "#657572");
  light.addColorStop(.55, "#465654");
  light.addColorStop(1, "#283537");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 512, 512);
  const grain = seed(7832);
  const plaster = ctx.getImageData(0, 0, 512, 512);
  for (let i = 0; i < plaster.data.length; i += 4) {
    const fleck = (grain() - .5) * 10;
    for (let c = 0; c < 3; c++) plaster.data[i+c] += fleck;
  }
  ctx.putImageData(plaster, 0, 0);
  const texture = new T.CanvasTexture(surface);
  texture.colorSpace = T.SRGBColorSpace;
  hallFinish = new T.MeshStandardMaterial({ map: texture, roughness: .95 });
  return hallFinish;
}
export function hall(p) {
  const a = group(p);
  box(a, 0, -0.2, 0, 38, 0.35, 42, "#405159");
  for (let i = -6; i < 7; i++) {
    box(a, i * 1.65, -0.018, -2, 0.016, 0.014, 20, "#27383d");
    box(a, 0, -0.018, i * 1.65, 24, 0.014, 0.016, "#27383d");
  }
  for (let i = -3; i <= 3; i++) panel(a, i * 2.56, -6, 2.53, 6);
  // Slatted steel catches the side light behind the guard. Recessed fixtures frame the portrait.
  box(a, 0, 2.7, -5.73, 5.5, 5.4, .24, hallWall());
  for (let i = 10; i <= 21; i++) {
    const blade = box(a, i * .123, 2.7, -5.55, .052, 5.35, .045, "#344344");
    blade.rotation.y = -.38;
  }
  for (const s of [-1, 1]) {
    box(a, s * 1.32, 2.0, -5.4, .10, 4.0, .12, "#111d24");
    box(a, s * 1.32, 2.4, -5.31, .026, 2.55, .025, glow("#d9b99e"));
  }
  for (let k = 0; k < 4; k++) {
    const z = -6 + k * 3.2;
    for (const s of [-1, 1]) {
      tube(a, [s * 5.1, 0, z], [s * 5.1, 4.6, z], 0.18, "#2b3a40", 0.18, 4);
      tube(a, [s * 5.1, 4.6, z], [s * 3.7, 5.9, z], 0.17, "#35434a", 0.17, 4);
      lamps(a, s * 3.7, 4.4, z, 2.4, "#dbe9e3", true);
    }
  }
  const deco = group(a, -2.4, 1.8, -5.65);
  deco.rotation.z = 0.01;
  const pts = [
    [-0.68, -0.45, 0],
    [0, 0.66, 0],
    [0.68, -0.45, 0],
    [-0.68, -0.45, 0],
  ];
  for (let i = 1; i < pts.length; i++)
    tube(deco, pts[i - 1], pts[i], 0.038, glow("#81959a"));
  for (let i = 0; i < 9; i++) {
    const x = -5.4 + i * 0.36,
      h = 0.18 + i * 0.23;
    box(a, x, h * 0.5, -3.25, 0.37, h, 1.85, "#465962");
    box(a, x, h + 0.01, -2.34, 0.36, 0.025, 0.035, "#9ca9a7");
  }
  for (const s of [-1, 1]) {
    tube(
      a,
      [s * 2.4, 0.012, 0.9],
      [s * 2.4, 0.012, -4.9],
      0.022,
      glow("#df766c"),
      0.022,
      6,
    );
    for (let i = 0; i < 5; i++) {
      box(
        a,
        s * 3.22,
        0.03,
        -2 + i * 0.45,
        0.5,
        0.012,
        0.1,
        "#b78f53",
      ).rotation.y = 0.48 * s;
    }
  }
  bake(a);
  const bg = guard(p, 0, 2);
  bg.position.set(-2.25, 0.02, -4);
  bg.rotation.y = 0.5;
  const bg2 = guard(p, 0, 1);
  bg2.position.set(2.8, 0.02, -4.65);
  bg2.rotation.y = -0.65;
  floorShadow(p, -2.25, 0, -4, 1.6, 1);
  floorShadow(p, 2.8, 0, -4.65, 1.6, 1);
}
let sand;
function sandMaterial() {
  if (sand) return sand;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d"),
    pixels = c.createImageData(256, 256),
    random = seed(73);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const coarse = noise(x / 32, y / 32, 8) - 0.5;
      const grain =
        32 * coarse +
        25 * (noise(x / 8, y / 8, 32) - 0.5) +
        15 * (noise(x / 3.2, y / 3.2, 80) - 0.5) +
        36 * (random() - 0.5);
      const index = 4 * (y * 256 + x);
      pixels.data[index] = 209 + grain;
      pixels.data[index + 1] = 164 + grain * 0.95;
      pixels.data[index + 2] = 110 + grain * 0.78;
      pixels.data[index + 3] = 255;
    }
  c.putImageData(pixels, 0, 0);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(16, 16);
  t.anisotropy = 4;
  sand = new T.MeshStandardMaterial({ map: t, roughness: 1 });
  return sand;
}
function tree(p, x, z, size) {
  const g = group(p, x, 0, z);
  g.scale.setScalar(size);
  tube(g, [0, 0, 0], [0.04, 2.4, 0], 0.27, "#75503b", 0.16, 7);
  for (const [dx, dy, dz] of [
    [-1.1, 0.45, 0.2],
    [0.83, 0.75, 0.16],
    [-0.35, 1.16, -0.38],
    [0.38, 1.2, -0.16],
  ]) {
    tube(g, [0, 1.48, 0], [dx, 2.29 + dy, dz], 0.13, "#77543a", 0.035, 6);
    tube(
      g,
      [dx * 0.78, 2.18 + dy * 0.7, dz * 0.8],
      [dx * 1.13, 2.7 + dy, dz - 0.31],
      0.062,
      "#846144",
      0.018,
      5,
    );
  }
}
// Periodic lattice noise keeps the ground tile and the sky's east/west seam continuous.
function noise(x, y, period) {
  function hash(a, b) {
    a = ((a % period) + period) % period;
    b = ((b % period) + period) % period;
    let n = Math.imul(a + 17, 374761393) + Math.imul(b + 53, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let fx = x - ix,
    fy = y - iy;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(hash(ix, iy), hash(ix + 1, iy), fx),
    T.MathUtils.lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx),
    fy,
  );
}
let skyMaterial, skyGeometry;
function sky(p) {
  if (!skyMaterial) {
    const cv = document.createElement("canvas");
    cv.width = 1024;
    cv.height = 256;
    const c = cv.getContext("2d"),
      pixels = c.createImageData(cv.width, cv.height);
    for (let y = 0; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++) {
        const h = y / 255,
          u = x / 1024,
          v = y / 256;
        const density =
          0.5 * noise(u * 24, v * 9, 24) +
          0.27 * noise(u * 48, v * 20, 48) +
          0.15 * noise(u * 96, v * 40, 96) +
          0.08 * noise(u * 192, v * 84, 192);
        const bank = Math.exp(-Math.pow((h - 0.54) / 0.18, 2));
        const cloud = T.MathUtils.smoothstep(density, 0.46, 0.69) * bank;
        const haze = T.MathUtils.smoothstep(h, 0.38, 0.66);
        const rgb = [107 + 87 * haze, 184 + 34 * haze, 238 - 7 * haze];
        const tint = [245, 237, 234];
        const i = 4 * (y * cv.width + x);
        for (let k = 0; k < 3; k++)
          pixels.data[i + k] = T.MathUtils.lerp(rgb[k], tint[k], cloud * 0.88);
        pixels.data[i + 3] = 255;
      }
    c.putImageData(pixels, 0, 0);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    skyMaterial = new T.MeshBasicMaterial({
      map: tex,
      side: T.BackSide,
      fog: false,
      depthWrite: false,
    });
    skyGeometry = new T.CylinderGeometry(64, 64, 65, 64, 1, true);
  }
  const backdrop = new T.Mesh(skyGeometry, skyMaterial);
  backdrop.name="sky";
  backdrop.position.y = 11;
  backdrop.renderOrder = -1;
  p.add(backdrop);
}
let foliage, concrete;
function distantGrove(p) {
  if (!foliage) {
    const cv = document.createElement("canvas");
    cv.width = 768;
    cv.height = 64;
    const c = cv.getContext("2d"),
      rnd = seed(268);
    for (let i = 0; i < 24; i++) {
      const x = rnd() * cv.width,
        breadth = 13 + rnd() * 64;
      for (let j = 0; j < breadth; j++) {
        const offset = (rnd() - 0.5) * breadth;
        const height =
          4 + (1 - (Math.abs(offset) * 2) / breadth) * (4 + rnd() * 26);
        c.fillStyle = ["#7e9870", "#89a17a", "#6a8d6a", "#92a980"][j % 4];
        c.beginPath();
        c.ellipse(
          x + offset,
          62 - height * 0.32,
          1 + rnd() * 3,
          height * 0.65,
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
    const map = new T.CanvasTexture(cv);
    map.colorSpace = T.SRGBColorSpace;
    foliage = new T.MeshBasicMaterial({
      map,
      transparent: true,
      alphaTest: 0.35,
      side: T.DoubleSide,
    });
  }
  const ribbon = new T.Mesh(new T.PlaneGeometry(49, 2.7), foliage);
  ribbon.position.set(0, 3.34, -30);
  ribbon.userData.baked = true;
  p.add(ribbon);
}
function platformSurface() {
  if (concrete) return concrete;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d"),
    pixels = c.createImageData(256, 256),
    rnd = seed(45);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const value =
        153 +
        26 * noise(x / 32, y / 32, 8) +
        31 * (noise(x / 8, y / 8, 32) - 0.5) +
        15 * (rnd() - 0.5);
      const i = 4 * (y * 256 + x);
      pixels.data[i] = value;
      pixels.data[i + 1] = value + 1;
      pixels.data[i + 2] = value + 3;
      pixels.data[i + 3] = 255;
    }
  c.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(5, 2);
  map.anisotropy = 4;
  concrete = new T.MeshStandardMaterial({ map, roughness: 1 });
  return concrete;
}
let paintedWall;
function playgroundWall() {
  if (paintedWall) return paintedWall;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const c = canvas.getContext("2d"), rnd = seed(425);
  const wash = c.createLinearGradient(0, 0, 0, canvas.height);
  wash.addColorStop(0, "#e4d2df");
  wash.addColorStop(0.64, "#e9dbe2");
  wash.addColorStop(1, "#c9c2dc");
  c.fillStyle = wash;
  c.fillRect(0, 0, canvas.width, canvas.height);
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 8; col++) {
      const x = (col + (row % 2) * 0.45) * 76 + rnd() * 12;
      const y = row * 53 + rnd() * 14;
      for (let j = 0; j < 24; j++) {
        c.fillStyle = j < 8 ? "rgba(112,171,217,.17)" : "rgba(111,187,230,.34)";
        c.beginPath();
        c.ellipse(x + (rnd() - 0.5) * 20, y + (rnd() - 0.5) * 10, 4 + rnd() * 8, 3 + rnd() * 7, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = 2;
  paintedWall = new T.MeshStandardMaterial({ map, roughness: 1 });
  return paintedWall;
}
function climbingFrame(parent, x, z) {
  const g = group(parent, x, 0, z);
  g.rotation.y = -0.14;
  const colors = ["#62ad4a", "#dfbd33", "#d04b43"];
  for (let index = 0; index < 4; index++) {
    const offset = index * 1.55, height = 2.6 + index * 0.68;
    const paint = colors[Math.min(2, Math.floor(index / 1.5))];
    for (const side of [-1, 1]) {
      tube(g, [offset, 0, side * 1.1], [offset, height, side * 1.1], 0.074, paint, 0.074, 8);
      if (index) {
        for (let rung = 1; rung <= Math.floor((height - 0.68) / 0.57); rung++) {
          const y = rung * 0.57;
          tube(g, [offset - 1.55, y, side * 1.1], [offset, y, side * 1.1], 0.047, paint, 0.047, 8);
        }
      }
    }
    for (let y = 0.57; y < height + 0.05; y += 0.57)
      tube(g, [offset, y, -1.1], [offset, y, 1.1], 0.047, paint, 0.047, 8);
  }
}
function roundClimber(parent, x, z) {
  const g = group(parent, x, 0, z), radius = 2.58;
  const center = 3.05;
  for (let meridian = 0; meridian < 8; meridian++) {
    const azimuth = (meridian * Math.PI) / 4;
    const point = (angle) => [
      Math.sin(angle) * Math.cos(azimuth) * radius,
      center - Math.cos(angle) * radius * 1.07,
      Math.sin(angle) * Math.sin(azimuth) * radius,
    ];
    for (let step = 0; step < 10; step++)
      tube(g, point((step * Math.PI) / 10), point(((step + 1) * Math.PI) / 10), 0.059, meridian % 2 ? "#b63933" : "#609b41", 0.059, 7);
  }
  for (const angle of [0.78, 1.57, 2.34]) {
    const ring = hoop(g, 0, center - Math.cos(angle) * radius * 1.07, 0, Math.sin(angle) * radius, 0.046, "#80a145");
    ring.rotation.x = Math.PI / 2;
  }
  tube(g, [0, 0.34, 0], [0, 5.85, 0], 0.17, "#ac4934", 0.11, 12);
  tube(g, [0, 1.03, 0], [0, 1.16, 0], 1.69, "#efcb44", 1.69, 36);
}
function playground(p, props, kind, stadium) {
  if(!stadium){
  const wall = playgroundWall();
  box(props, 0, 9.85, -28, 40, 20, 0.26, wall);
  for (const side of [-1, 1]) box(props, side * 19.6, 9.85, -8.4, 0.25, 20, 40, wall);
  }
  for (const side of [-1, 1]) {
    for (const height of [0.58, 1.24]) {
      box(props, side * 16, height, -9, 0.09, 0.12, 34, "#5e8852");
      if (side === -1) box(props, 0, height, -25.5, 32, 0.12, 0.08, "#547d46");
    }
    for (let k = 0; k < 27; k++) {
      const z = -25.5 + k * 1.28;
      box(props, side * 16, 0.83, z, 0.16, 1.68, 0.18, "#476b44");
    }
  }
  for (let k = 0; k <= 24; k++) {
    const x = -16 + (32 * k) / 24;
    box(props, x, 0.83, -25.51, 0.16, 1.68, 0.17, "#476b44");
    tube(props, [x, 1.65, -25.51], [x, 1.83, -25.51], 0.15, "#476b44", 0.012, 4);
  }
  climbingFrame(props, -11, -16.1);
  roundClimber(props, 7.2, -17.9);
  const tower = group(props, 2.3, 0, 9.6);
  tower.rotation.y = 0.36;
  box(tower, 0, 1.61, 0, 11.4, 3.22, 6, "#64ad42");
  box(tower, 0, 3.26, 0, 11.6, 0.12, 6.2, stadium ? "#278c9f" : "#91e653");
  for (const side of [-1, 1]) {
    box(tower, side * 5.45, 4.34, -1.2, 0.24, 2.2, 0.27, "#d8bd38");
    box(tower, side * 5.45, 5.39, 0, 0.22, 0.22, 4.6, "#d8bd38");
  }
  bake(props);
  if (kind === "sugar") stationGuards(p, [[-6.2, -3.8, 0.82], [2.5, -15.3, -0.66]]);
}
function stationGuards(p, positions) {
  for (const [x, z, angle] of positions) {
    const model = guard(p, 0, 1, true);
    model.position.set(x, 0.015, z);
    model.rotation.y = angle;
    p.userData.sentries.push(model);
    floorShadow(p, x, 0.01, z, 1.14, 0.78);
  }
}
export function field(p, kind, stadium = false) {
  p.userData.sentries = [];
  const a = group(p);
  if (stadium && kind === "trace") return null;
  if (!stadium) {
    box(a, 0, -0.17, -7, 74, 0.3, 76, sandMaterial());
  }
  sky(p);
  if (kind === "sugar" || kind === "trace") {
    playground(p, a, kind, stadium);
    return null;
  }
  if(!stadium){
  distantGrove(p);
  for (const side of [-1, 1]) {
    box(a, side * 17, 1.31, -9, 0.45, 2.65, 40, "#e6b866");
    box(a, side * 17, 2.65, -9, 0.48, 0.06, 40, "#edc67d");
  }
  box(a, 0, 1.34, -29, 34, 2.74, 0.4, "#edbd70");
  }
  if (kind === "run") {
    box(a, 0, 0.016, -16, 33, 0.02, 0.13, "#43c562");
    box(a, 0, 0.017, 3, 33, 0.02, 0.13, "#eee5c9");
  } else {
    if (kind === "light" || kind === "hard") {
      const firstZ = -28, lastZ = 9;
      const firstX = finishLineX(kind, firstZ), lastX = finishLineX(kind, lastZ);
      const paint = box(a, (firstX + lastX) / 2, 0.016, (firstZ + lastZ) / 2, 0.125, 0.018, Math.hypot(lastX - firstX, lastZ - firstZ), glow("#35c73e"));
      paint.rotation.y = Math.atan2(lastX - firstX, lastZ - firstZ);
    } else {
      box(a, -4.2, 0.016, -9.5, 0.13, 0.02, 40, "#29d640").rotation.y = 0.29;
    }
    const deck = group(a, 2, 0, 9.8);
    deck.rotation.y = 0.52;
    box(deck, 0, 1.64, 0, 14, 3.28, 6, "#9b9d95");
    box(deck, 0, 3.29, 0, 14.1, 0.07, 6.08, platformSurface());
  }
  const withDoll = ["tutorial", "light", "run"].includes(kind);
  const dollZ = kind === "run" ? -19.4 : -12;
  const dollX = kind === "run" ? 0 : kind === "light" ? finishLineX(kind, dollZ) - 1.16 : -6.7;
  if (withDoll && !stadium) tree(a, dollX - 0.52, dollZ - 0.7, 1.42);
  bake(a);
  if (!withDoll) return null;
  stationGuards(p, [[dollX - 2.2, dollZ - 0.1, 0.56], [dollX + 1.65, dollZ + 2.1, 0.9]]);
  const d = doll(p);
  d.position.set(dollX, 0, dollZ);
  d.scale.setScalar(2.3);
  d.rotation.y = kind === "run" ? 0 : Math.PI * 0.47;
  floorShadow(p, dollX, 0, dollZ, 2.4, 1.5);
  return d;
}
const glass = new T.MeshStandardMaterial({
  color: "#90dee6",
  transparent: true,
  opacity: 0.38,
  roughness: 0.22,
  metalness: 0.12,
  depthWrite: false,
});
function ropeHall(p, stadium) {
  const a = group(p), orange = "#e3a526", iron = "#4f606b";
  box(a, 0, -12.1, -12, 65, 0.5, 68, "#25212c");
  box(a, 0, 1, -27, 49, 28, 0.4, "#302833");
  for (const side of [-1, 1]) {
    box(a, side * 22, 0.7, -7, 0.6, 29, 44, "#302632");
    const x = side * 7.3;
    box(a, x, -0.33, -6.1, 10.7, 0.67, 4.4, orange);
    box(a, x, 0.014, -6.1, 10.52, 0.075, 4.28, "#65747c");
    for (const z of [-8.27, -3.94]) {
      box(a, x, -0.53, z, 10.78, 0.32, 0.12, "#ae741c");
      for (let i = 0; i < 5; i++) {
        const begin = 2.08 + i * 2;
        tube(a, [side * begin, -0.62, z], [side * (begin + 1.82), -2.05, z], 0.087, orange, 0.087, 4);
        tube(a, [side * (begin + 1.82), -2.05, z], [side * (begin + 2), -0.62, z], 0.074, "#825d2b", 0.074, 4);
      }
      box(a, x, -2.02, z, 8.7, 0.14, 0.14, "#825d2b");
    }
    for (const z of [-7.98, -4.18])
      box(a, x, 0.068, z, 10.52, 0.014, 0.075, "#f6ca51");
    for (let i = 0; i < 8; i++) box(a, side * (2.45 + i * 1.31), 0.067, -6.1, 0.025, 0.013, 4.13, iron);
    const railZ = -8.18;
    tube(a, [side * 4, 0.48, railZ], [side * 11.75, 0.48, railZ], 0.06, orange, 0.06, 8);
    for (let i = 0; i < 5; i++)
      tube(a, [side * (4 + i * 1.95), 0.08, railZ], [side * (4 + i * 1.95), 0.49, railZ], 0.046, orange, 0.046, 8);
    box(a, side * 10.3, 0.77, -8.6, 0.13, 1.55, 0.14, "#396178");
    box(a, side * 10.14, 1.52, -8.6, 0.43, 0.09, 0.17, "#456675");
    ball(a, side * 9.99, 1.44, -8.6, 0.11, 0.1, 0.1, glow("#f7d8c4"), 8);
    for (const z of [-20, 4]) box(a, side * 17, 0.6, z, 0.46, 22, 0.48, "#373440");
  }
  if(!stadium) {
  const platform = group(a, 2, 0, 10.2);
  platform.rotation.y = 0.16;
  box(platform, 0, 1.28, 0, 14, 2.56, 6.1, "#716574");
  box(platform, 0, 2.63, 0, 14.1, 0.13, 6.2, platformSurface());
  // The gantry lowers its pulley between the platforms as the losing team hangs below it.
  for (const x of [-0.19, 0.19]) box(a, x, 8.3, -6, 0.14, 14, 0.16, orange);
  box(a, 0, 15.16, -6, 21, 0.38, 0.42, "#a37830");
  box(a, 0, 1.46, -6, 0.52, 0.32, 0.26, "#966b2d");
  hoop(a, 0, 1.14, -6, 0.2, 0.057, orange);
  }
  bake(a);
  return [];
}
export function theatre(p, rope = false, stadium = false) {
  if (rope) return ropeHall(p,stadium);
  const a = group(p);
  box(a, 0, -8, -8, 66, 0.2, 74, "#241c38");
  for (const s of [-1, 1]) {
    box(a, s * 11.7, 2, -9, 0.4, 22, 42, "#533455");
    for (let i = 0; i < 26; i++)
      box(
        a,
        s * 11.42,
        2,
        -28 + i * 1.55,
        0.22,
        21,
        0.75,
        i % 2 ? "#71365c" : "#87466d",
      );
    box(a, s * 11, 1.15, -9, 0.7, 0.35, 42, "#2c8591");
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 9; j++)
        ball(
          a,
          s * 11.08,
          7 - j * 1.5,
          -28 + i * 5,
          0.073,
          0.073,
          0.073,
          glow("#ffdc88"),
          8,
        );
  }
  box(a, 0, 2, -28, 24, 23, 0.4, "#593760");
  for (let i = -12; i <= 12; i++)
    box(a, i * 0.95, 2, -27.7, 0.44, 22, 0.18, i % 2 ? "#9b466f" : "#844067");
  box(a, 0, 1.12, -27.2, 23.3, 0.35, 0.45, "#48a8ac");
  box(a, 0, 1.5, -26.95, 5.7, 6, 0.35, "#dda946");
  box(a, 0, 1.47, -26.7, 5, 5.55, 0.27, "#242641");
  hoop(a, 0, 1.8, -26.52, 1.55, 0.1, "#ce5276");
  for (let i = 0; i < 22; i++) {
    const x = -11 + i * 1.05;
    ball(
      a,
      x,
      6.2 - 0.72 * Math.abs(Math.sin(i * 0.46)),
      -27.2,
      0.66,
      0.91,
      0.47,
      "#315f7a",
      12,
    );
  }
  for (const side of [-1, 1]) {
    for (const x of [2.41, 0.102]) {
      box(a, side * x, -0.26, -8.55, 0.13, 0.28, 32.4, "#a64376");
      box(a, side * x, -0.43, -8.55, 0.18, 0.13, 32.4, "#528f9c");
    }
    for (let i = 0; i < 49; i++)
      ball(a, side * 2.43, -0.026, 6.75 - i * 0.63, 0.06, 0.085, 0.06, glow("#ffe3a0"), 8);
  }
  box(a, 0, -0.3, -27.67, 6.35, 0.6, 10.8, "#b78948");
  box(a, 0, 0.018, -27.67, 6.35, 0.045, 10.8, "#c1985a");
  box(a, 0, -0.29, 8.4, 7.1, 0.58, 5.9, "#b78948");
  if(!stadium) box(a, 2, 1.46, 10.2, 14, 2.92, 6, "#75537c");
  if(!stadium) box(a, 2, 2.94, 10.2, 14, 0.08, 6, "#a774a1");
  bake(a);
  const tiles = [];
  for (let row = 0; row < bridgeRows; row++) {
    for (let lane = 0; lane < 2; lane++) {
      const { x, z } = bridgePanel(row, lane);
      const g = group(p, x, -0.14, z);
      box(g, 0, 0, 0, 2.13, 0.21, 2.76, glass);
      for (const sign of [-1, 1]) {
        box(g, sign * 1.047, 0.084, 0, 0.035, 0.05, 2.76, "#83c5d3");
        box(g, 0, 0.084, sign * 1.37, 2.11, 0.05, 0.035, "#a6d7d6");
      }
      if(stadium){
        // Mountings belong to the movable tile and disappear with it.
        for(const s of [-1,1])for(const t of [-1,1]){
          box(g,s*.959,.105,t*1.232,.18,.016,.24,"#456275");
          tube(g,[s*.96,.115,t*1.233],[s*.96,.132,t*1.233],.052,"#d9ddce",.044,6);
          box(g,s*.959,.133,t*1.233,.04,.004,.012,"#273940");
        }
        for(let i=0;i<7;i++)box(g,.67-.11*i,.109,1.16,.056,.006,.11,"#bae5e4").rotation.y=-.32;
        box(g,-.72,.11,-.5,.018,.005,.66,"#eefbfc").rotation.y=-.58;
        box(g,-.61,.11,-.58,.058,.005,.45,"#acf1f1").rotation.y=-.58;
      }else box(g, -0.7, 0.112, -0.58, 0.105, 0.009, 0.56, "#b4dde1").rotation.y = -0.58;
      bake(g);
      tiles.push(g);
    }
  }
  return tiles;
}
