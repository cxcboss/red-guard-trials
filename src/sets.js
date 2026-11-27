import * as T from "three";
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
export function hall(p) {
  const a = group(p);
  box(a, 0, -0.2, 0, 38, 0.35, 42, "#405159");
  for (let i = -6; i < 7; i++) {
    box(a, i * 1.65, -0.018, -2, 0.016, 0.014, 20, "#27383d");
    box(a, 0, -0.018, i * 1.65, 24, 0.014, 0.016, "#27383d");
  }
  for (let i = -3; i <= 3; i++) panel(a, i * 2.56, -6, 2.53, 6);
  box(a, 0.4, 2.2, -5.8, 4.1, 4.4, 0.22, "#18272f");
  for (const s of [-1, 1]) {
    box(a, 0.4 + s * 0.92, 1.65, -5.65, 1.79, 3.3, 0.19, "#35434e");
    box(a, 0.4 + s * 1.81, 1.67, -5.4, 0.077, 3.32, 0.07, glow("#ff5364"));
    for (let j = 0; j < 5; j++)
      stripe(
        a,
        0.4 + s * (1.55 - j * 0.22),
        0.35,
        -5.5,
        0.085,
        0.29,
        "#ab5f56",
        -0.5,
      );
  }
  box(a, 0.4, 3.33, -5.39, 3.72, 0.064, 0.075, glow("#ff5364"));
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
  bg.position.set(-1.5, 0.02, -4);
  bg.rotation.y = 0.5;
  const bg2 = guard(p, 0, 1);
  bg2.position.set(2.8, 0.02, -4.65);
  bg2.rotation.y = -0.65;
  floorShadow(p, -1.5, 0, -4, 1.6, 1);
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
export function field(p, kind) {
  const sugar = ["sugar", "trace"].includes(kind);
  const a = group(p);
  box(a, 0, -0.17, -7, 74, 0.3, 76, sandMaterial());
  sky(p);
  distantGrove(p);
  for (const s of [-1, 1]) {
    box(a, s * 17, 1.31, -9, 0.45, 2.65, 40, "#e6b866");
    box(a, s * 17, 2.65, -9, 0.48, 0.06, 40, "#edc67d");
  }
  box(a, 0, 1.34, -29, 34, 2.74, 0.4, "#edbd70");
  if (kind === "run") {
    box(a, 0, 0.016, -16, 33, 0.02, 0.13, "#43c562");
    box(a, 0, 0.017, 3, 33, 0.02, 0.13, "#eee5c9");
  } else {
    box(a, -4.2, 0.016, -9.5, 0.13, 0.02, 40, "#29d640").rotation.y = 0.29;
  }
  const deck = group(a, 2, 0, 9.8);
  deck.rotation.y = 0.52;
  box(deck, 0, 1.64, 0, 14, 3.28, 6, "#9b9d95");
  box(deck, 0, 3.29, 0, 14.1, 0.07, 6.08, platformSurface());
  if (sugar) tree(a, -8, -18, 1.4);
  if (sugar) {
    for (let i = 0; i < 5; i++) {
      const x = -9 + i * 4.4;
      box(a, x, 1.85, -19, 0.22, 3.7, 0.24, "#d5524b");
      box(a, x + 1.7, 1.85, -19, 0.22, 3.7, 0.24, "#e6a43e");
      box(a, x + 0.85, 3.6, -19, 1.9, 0.2, 0.22, "#55a4a7");
    }
    for (let i = 0; i < 8; i++)
      hoop(a, -11 + i * 3, 1.4, -27, 1, 0.09, "#c18066");
  }
  bake(a);
  const d = doll(p);
  d.position.set(-6.7, 0, -12);
  d.scale.setScalar(2.3);
  d.rotation.y = Math.PI * 0.47;
  floorShadow(p, -6.7, 0, -12, 2.4, 1.5);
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
export function theatre(p, rope = false) {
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
  if (!rope) {
    for (const s of [-1, 1]) {
      box(a, s * 2.52, -0.32, -8, 0.16, 0.3, 34, "#953f62");
      box(a, s * 2.52, -0.48, -8, 0.25, 0.12, 34, "#438b98");
      for (let i = 0; i < 34; i++)
        ball(
          a,
          s * 2.54,
          -0.09,
          7 - i,
          0.066,
          0.083,
          0.068,
          glow("#ffe29b"),
          8,
        );
    }
    box(a, 0, -0.3, -23.8, 7, 0.6, 4.9, "#c28550");
  } else {
    for (const s of [-1, 1]) {
      box(a, s * 4.5, -0.44, -6, 5.8, 0.85, 8, "#728896");
      for (let i = 0; i < 9; i++)
        box(a, s * 4.55, 0.012, -9.5 + i * 0.82, 5.6, 0.025, 0.05, "#bb9c6d");
    }
  }
  box(a, 2, 1.46, 10.2, 14, 2.92, 6, "#75537c");
  box(a, 2, 2.94, 10.2, 14, 0.08, 6, "#a774a1");
  bake(a);
  const tiles = [];
  if (!rope)
    for (let i = 0; i < 14; i++)
      for (let j = 0; j < 2; j++) {
        const g = group(p, j ? 1.16 : -1.16, -0.14, 5 - i * 2.0);
        box(g, 0, 0, 0, 2.13, 0.21, 1.81, glass);
        for (const sign of [-1, 1]) {
          box(g, sign * 1.046, 0.084, 0, 0.033, 0.05, 1.81, "#8dceda");
          box(g, 0, 0.084, sign * 0.89, 2.11, 0.05, 0.031, "#92d6dd");
        }
        box(g, -0.73, 0.112, -0.46, 0.13, 0.008, 0.43, "#a5d3dc").rotation.y =
          -0.58;
        bake(g);
        tiles.push(g);
      }
  return tiles;
}
