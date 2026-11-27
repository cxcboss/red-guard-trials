import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const mats = new Map(),
  geos = new Map();
export function material(color) {
  if (typeof color !== "string") return color;
  if (!mats.has(color))
    mats.set(color, new T.MeshStandardMaterial({ color, roughness: 0.8 }));
  return mats.get(color);
}
export function glow(color) {
  const key = "light" + color;
  if (!mats.has(key)) mats.set(key, new T.MeshBasicMaterial({ color }));
  return mats.get(key);
}
function geom(key, make) {
  if (!geos.has(key)) geos.set(key, make());
  return geos.get(key);
}
function shape(parent, geometry, color, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(geometry, material(color));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function box(p, x, y, z, w, h, d, c) {
  return shape(
    p,
    geom("box", () => new T.BoxGeometry()),
    c,
    x,
    y,
    z,
    w,
    h,
    d,
  );
}
export function ball(p, x, y, z, w, h, d, c, n = 16) {
  return shape(
    p,
    geom(
      "ball" + n,
      () => new T.SphereGeometry(1, n, Math.max(5, (n / 1.5) | 0)),
    ),
    c,
    x,
    y,
    z,
    w,
    h,
    d,
  );
}
export function tube(p, a, b, r, c, r2 = r, n = 12) {
  const v = new T.Vector3(...a),
    end = new T.Vector3(...b),
    dir = end.clone().sub(v);
  const m = shape(
    p,
    geom("cyl" + [r2 / r, n], () => new T.CylinderGeometry(r2 / r, 1, 1, n)),
    c,
    ...v.addScaledVector(dir, 0.5).toArray(),
    r,
    dir.length(),
    r,
  );
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  return m;
}
export function hoop(p, x, y, z, r, thick, c) {
  return shape(
    p,
    geom("ring" + thick / r, () => new T.TorusGeometry(1, thick / r, 7, 64)),
    c,
    x,
    y,
    z,
    r,
    r,
    r,
  );
}
function strap(p, a, b, width, thick, c) {
  const start = new T.Vector3(...a),
    d = new T.Vector3(...b).sub(start);
  const m = box(
    p,
    ...start.addScaledVector(d, 0.5).toArray(),
    width,
    d.length(),
    thick,
    c,
  );
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  return m;
}
// Bake decorative parts together so a detailed uniform still takes only a few draw calls.
export function bake(g) {
  g.updateWorldMatrix(true, true);
  const inv = g.matrixWorld.clone().invert(),
    buckets = new Map();
  g.traverse((o) => {
    if (!o.isMesh) return;
    const flat = o.geometry.index
      ? o.geometry.toNonIndexed()
      : o.geometry.clone();
    for (const attr of Object.keys(flat.attributes))
      if (!["position", "normal", "uv", "color"].includes(attr))
        flat.deleteAttribute(attr);
    flat.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (o.userData.transient) o.geometry.dispose();
    const std =
      o.material.isMeshStandardMaterial &&
      !o.material.map &&
      !o.material.transparent;
    const key = std ? "paint" : o.material;
    if (std && !flat.attributes.color) {
      const col = o.material.color,
        a = new Float32Array(flat.attributes.position.count * 3);
      for (let i = 0; i < a.length; i += 3) {
        a[i] = col.r;
        a[i + 1] = col.g;
        a[i + 2] = col.b;
      }
      flat.setAttribute("color", new T.BufferAttribute(a, 3));
    }
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(flat);
  });
  g.clear();
  if (!mats.has("paint"))
    mats.set(
      "paint",
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
    );
  for (const [key, parts] of buckets) {
    const geo = mergeGeometries(parts);
    parts.forEach((v) => v.dispose());
    const m = new T.Mesh(geo, key === "paint" ? mats.get("paint") : key);
    m.userData.baked = true;
    g.add(m);
  }
  return g;
}
export function disposeBaked(g) {
  g.traverse((o) => {
    if (o.userData.baked) o.geometry.dispose();
  });
}
export function floorShadow(p, x, y, z, w, d, night = false) {
  if (!mats.has("shadow")) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const ctx = cv.getContext("2d"),
      grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(0,0,0,.55)");
    grad.addColorStop(0.53, "rgba(0,0,0,.3)");
    grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    mats.set(
      "shadow",
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(cv),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
  }
  const m = shape(
    p,
    geom("plane", () => new T.PlaneGeometry()),
    mats.get("shadow"),
    x,
    y + 0.012,
    z,
    w,
    d,
    1,
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}
export const suits = ["#f50768", "#513e85", "#2d7082"];
function maskMaterial() {
  if (mats.has("meshmask")) return mats.get("meshmask");
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#292c30";
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 6)
    for (let x = 0; x < 512; x += 6) {
      ctx.fillStyle = "#0d1016";
      ctx.fillRect(x + (y % 12 ? 2 : 0), y, 3, 3);
    }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  const m = new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.57,
    metalness: 0.17,
  });
  mats.set("meshmask", m);
  return m;
}
function prop(p, aiming) {
  const g = group(p, 0.014, 1.04, 0.235);
  g.rotation.set(0.11, -0.45, -0.51);
  if (aiming) {
    g.position.set(-0.146, 1.2, 0.306);
    g.scale.x = 0.82;
    g.rotation.set(0.93, -1.64, 0.02);
  }
  const dark = "#222c36",
    steel = "#414b55",
    black = "#151c24";
  box(g, -0.15, 0, 0, 0.43, 0.12, 0.105, dark);
  box(g, -0.47, -0.014, 0, 0.27, 0.09, 0.095, steel);
  box(g, -0.62, -0.02, 0, 0.045, 0.13, 0.11, black);
  box(g, 0.14, 0.008, 0, 0.23, 0.085, 0.09, black);
  tube(g, [0.24, 0.01, 0], [0.56, 0.01, 0], 0.025, steel);
  tube(g, [0.51, 0.01, 0], [0.67, 0.01, 0], 0.039, black);
  for (let i = 0; i < 6; i++)
    box(g, 0.025 + i * 0.035, 0.044, 0.04, 0.016, 0.03, 0.015, steel);
  box(g, -0.11, -0.1, 0, 0.1, 0.14, 0.074, "#27313a").rotation.z = 0.14;
  box(g, -0.27, -0.08, 0, 0.064, 0.12, 0.075, black).rotation.z = -0.26;
  tube(g, [-0.29, 0.13, 0], [0.012, 0.13, 0], 0.041, black);
  tube(g, [-0.02, 0.13, 0], [0.06, 0.13, 0], 0.052, steel);
  box(g, -0.15, 0.08, 0, 0.12, 0.055, 0.04, dark);
  return g;
}
// Cross sections run from ankle to hip, wrist to shoulder, or chin to crown.
// Sweeping a continuous surface through the joint keeps the silhouette intact when it bends.
function garment(
  p,
  rows,
  color,
  { segments = 24, folds = 0, stripe = false, power = 1, creases = [] } = {},
) {
  if (creases.length) {
    // A finer vertical profile resolves the fabric bunching above the belt.
    rows = rows.flatMap((row, j) => {
      if (j === rows.length - 1) return [row];
      return [0, 0.25, 0.5, 0.75].map((t) =>
        row.map((v, k) => T.MathUtils.lerp(v, rows[j + 1][k], t)),
      );
    });
  }
  const pos = [],
    uv = [],
    indices = [],
    colors = [],
    base = new T.Color(color);
  const right = new T.Vector3(),
    front = new T.Vector3(),
    up = new T.Vector3(),
    pt = new T.Vector3();
  for (let j = 0; j < rows.length; j++) {
    const [x, y, z, rx, rz] = rows[j],
      lo = rows[Math.max(0, j - 1)],
      hi = rows[Math.min(rows.length - 1, j + 1)];
    up.set(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]).normalize();
    right.set(1, 0, 0).addScaledVector(up, -up.x).normalize();
    front.crossVectors(right, up).normalize();
    for (let i = 0; i < segments; i++) {
      const a = (i * Math.PI * 2) / segments,
        sn = Math.sin(a),
        cs = Math.cos(a);
      const tuck =
        1 +
        folds *
          (0.5 * Math.sin(5 * a + j * 0.82) +
            0.32 * Math.cos(3 * a - j * 0.65) +
            0.18 * Math.sin(7 * a + j * 0.31));
      const flare = (t) => Math.sign(t) * Math.pow(Math.abs(t), power);
      pt.set(x, y, z)
        .addScaledVector(right, rx * flare(sn) * tuck)
        .addScaledVector(front, rz * flare(cs) * tuck);
      let depth = 0;
      if (cs < 0) {
        for (const [height, slope, length, amplitude] of creases) {
          const across = (pt.y - height - slope * pt.x) / 0.026;
          depth +=
            amplitude *
            Math.exp(-across * across - (pt.x / length) ** 2) *
            cs *
            cs;
        }
        pt.z += depth;
      }
      pos.push(pt.x, pt.y, pt.z);
      uv.push(i / segments, j / (rows.length - 1));
      const stripeHere =
        stripe &&
        (i === Math.round(segments / 4) ||
          i === Math.round((3 * segments) / 4));
      const paint = stripeHere ? TRACK_STRIPE : base;
      const shade = 1 + 2.4 * (tuck - 1) - depth * 4;
      colors.push(paint.r * shade, paint.g * shade, paint.b * shade);
      if (j < rows.length - 1) {
        const a0 = j * segments + i,
          b0 = j * segments + ((i + 1) % segments);
        indices.push(a0, b0, a0 + segments, b0, b0 + segments, a0 + segments);
      }
    }
  }
  for (let i = 1; i < segments - 1; i++) {
    const end = (rows.length - 1) * segments;
    indices.push(0, i + 1, i, end, end + i, end + i + 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const m = new T.Mesh(geo, TAILORED);
  m.userData.transient = true;
  p.add(m);
  return m;
}
const TAILORED = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
});
const TRACK_STRIPE = new T.Color("#e7e6d5");
const profile = (p, x, z, rows, c, opts) =>
  garment(
    p,
    rows.map(([y, w, d, dx = 0, dz = 0]) => [x + dx, y, z + dz, w, d]),
    c,
    opts,
  );
function cutLine(p, points, r, color) {
  for (let i = 1; i < points.length; i++)
    tube(p, points[i - 1], points[i], r, color, r, 7);
}
function boot(p, x, z, s = 1, dark = true) {
  const shoe = group(p, x, 0, z);
  shoe.scale.setScalar(s);
  const upper = dark ? "#24222c" : "#e9e8db",
    sole = dark ? "#14151d" : "#bcc4bd";
  profile(
    shoe,
    0,
    0,
    [
      [0.014, 0.057, 0.13, 0, 0.037],
      [0.024, 0.071, 0.146, 0, 0.039],
      [0.044, 0.073, 0.149, 0, 0.041],
      [0.053, 0.069, 0.143, 0, 0.039],
    ],
    sole,
    { power: 0.73 },
  );
  profile(
    shoe,
    0,
    0,
    [
      [0.043, 0.068, 0.141, 0, 0.04],
      [0.069, 0.072, 0.143, 0, 0.04],
      [0.085, 0.069, 0.135, 0, 0.034],
      [0.099, 0.064, 0.112, 0, 0.016],
      [0.126, 0.059, 0.08, 0, -0.019],
      [0.159, 0.061, 0.063, 0, -0.036],
      [0.173, 0.055, 0.06, 0, -0.038],
    ],
    upper,
    { power: 0.8 },
  );
  for (let i = 0; i < 3; i++)
    cutLine(
      shoe,
      [
        [-0.034, 0.1 + i * 0.012, 0.084 - i * 0.021],
        [0.034, 0.103 + i * 0.012, 0.077 - i * 0.021],
      ],
      0.0045,
      dark ? "#40404a" : "#c6ccc7",
    );
}
function uniformArm(parent, side, hand, yShoulder, coat, aiming) {
  const shoulder = new T.Vector3(side * 0.213, yShoulder, -0.015),
    elbow = new T.Vector3(
      side * (aiming ? 0.307 : 0.276),
      yShoulder - 0.278,
      aiming ? 0.07 : 0.084,
    );
  const wrist = hand.clone().lerp(elbow, 0.14);
  const a = (u, r, d) => [...wrist.clone().lerp(elbow, u).toArray(), r, d];
  const b = (u, r, d) => [...elbow.clone().lerp(shoulder, u).toArray(), r, d];
  garment(
    parent,
    [
      a(0, 0.052, 0.052),
      a(0.08, 0.063, 0.057),
      a(0.14, 0.06, 0.055),
      a(0.25, 0.074, 0.068),
      a(0.54, 0.078, 0.08),
      a(0.72, 0.073, 0.081),
      a(0.89, 0.085, 0.081),
      b(0, 0.078, 0.074),
      b(0.16, 0.09, 0.083),
      b(0.28, 0.081, 0.087),
      b(0.58, 0.098, 0.095),
      b(0.84, 0.094, 0.097),
      b(1, 0.091, 0.096),
      [side * 0.194, yShoulder + 0.018, -0.017, 0.082, 0.086],
      [side * 0.153, yShoulder + 0.033, -0.019, 0.057, 0.066],
      [side * 0.092, yShoulder + 0.038, -0.021, 0.015, 0.023],
    ],
    coat,
    { folds: 0.065 },
  );
  const glove = group(parent, ...hand.toArray());
  glove.rotation.z = side * 0.26;
  ball(glove, 0, 0, 0, 0.061, 0.07, 0.061, "#25202a", 18);
  for (let i = 0; i < 4; i++)
    ball(
      glove,
      (i - 1.5) * 0.021,
      -0.032,
      0.041,
      0.017,
      0.031,
      0.021,
      "#302a33",
      12,
    );
  ball(glove, -side * 0.043, 0.018, 0.039, 0.027, 0.045, 0.026, "#322a32", 12);
}
export function guard(parent, skin = 0, mark = 0, aiming = false) {
  const g = group(parent),
    coat = suits[skin] || suits[0],
    trim = ["#a5144d", "#40325c", "#215a65"][skin] || "#a5144d",
    belt = "#28232d";
  for (const s of [-1, 1]) {
    const x = s * 0.12;
    boot(g, x, 0.007, 1.06);
    profile(
      g,
      x,
      -0.015,
      [
        [0.138, 0.06, 0.062],
        [0.163, 0.073, 0.071],
        [0.185, 0.081, 0.077, -s * 0.005, 0.004],
        [0.209, 0.076, 0.07],
        [0.235, 0.089, 0.084, s * 0.006, -0.003],
        [0.28, 0.077, 0.089],
        [0.36, 0.087, 0.096, -s * 0.003, -0.008],
        [0.43, 0.089, 0.105, -s * 0.006, 0.004],
        [0.474, 0.082, 0.091, 0, 0.013],
        [0.5, 0.095, 0.108, -s * 0.002, 0.02],
        [0.529, 0.088, 0.1],
        [0.569, 0.111, 0.109, -s * 0.001, 0.01],
        [0.687, 0.112, 0.12, -s * 0.01, 0.005],
        [0.805, 0.121, 0.125, -s * 0.012, 0.009],
        [0.925, 0.118, 0.128, -s * 0.025],
        [1.015, 0.096, 0.119, -s * 0.032],
      ],
      coat,
      { folds: 0.063 },
    );
    strap(
      g,
      [s * 0.211, 0.764, 0.034],
      [s * 0.199, 0.63, 0.05],
      0.032,
      0.013,
      trim,
    );
  }
  profile(
    g,
    0,
    0,
    [
      [0.845, 0.14, 0.108],
      [0.9, 0.192, 0.137],
      [0.99, 0.207, 0.143],
      [1.047, 0.184, 0.13],
      [1.087, 0.166, 0.121],
      [1.132, 0.177, 0.135],
      [1.18, 0.18, 0.144],
      [1.27, 0.2, 0.149, 0, -0.006],
      [1.34, 0.215, 0.153, 0, -0.011],
      [1.43, 0.221, 0.143, 0, -0.018],
      [1.51, 0.222, 0.129, 0, -0.021],
      [1.552, 0.192, 0.115, 0, -0.024],
      [1.595, 0.104, 0.086, 0, -0.027],
      [1.612, 0.079, 0.068, 0, -0.027],
    ],
    coat,
    {
      folds: 0.015,
      power: 0.91,
      segments: 36,
      creases: [
        [1.204, -0.17, 0.18, 0.022],
        [1.31, 0.31, 0.18, 0.019],
        [1.425, -0.24, 0.21, 0.014],
      ],
    },
  );
  profile(
    g,
    0,
    -0.002,
    [
      [1.038, 0.183, 0.133],
      [1.046, 0.192, 0.138],
      [1.091, 0.182, 0.135],
      [1.1, 0.174, 0.128],
    ],
    belt,
    { power: 0.89 },
  );
  box(g, 0, 1.069, 0.137, 0.065, 0.043, 0.015, "#5d525a");
  box(g, 0, 1.068, 0.146, 0.045, 0.028, 0.01, belt);
  cutLine(
    g,
    [
      [0, 1.102, 0.132],
      [0, 1.18, 0.151],
      [0, 1.3, 0.149],
      [0, 1.4, 0.141],
      [0, 1.49, 0.123],
      [0, 1.57, 0.081],
    ],
    0.005,
    "#5e253e",
  );
  for (const s of [-1, 1]) {
    cutLine(
      g,
      [
        [s * 0.145, 1.238, 0.104],
        [s * 0.094, 1.16, 0.126],
      ],
      0.006,
      trim,
    );
    cutLine(
      g,
      [
        [s * 0.092, 1.411, 0.131],
        [s * 0.171, 1.426, 0.087],
      ],
      0.0055,
      trim,
    );
    cutLine(
      g,
      [
        [s * 0.139, 1.534, 0.082],
        [s * 0.178, 1.504, 0.067],
        [s * 0.218, 1.475, 0.032],
      ],
      0.005,
      trim,
    );
  }
  // A tapered neck and a deep fabric opening leave room between hood and shoulders.
  profile(
    g,
    0,
    -0.02,
    [
      [1.51, 0.101, 0.083],
      [1.55, 0.115, 0.101],
      [1.59, 0.097, 0.085],
      [1.635, 0.092, 0.078],
    ],
    trim,
    { folds: 0.036 },
  );
  profile(
    g,
    0,
    -0.027,
    [
      [1.555, 0.089, 0.081],
      [1.574, 0.114, 0.097],
      [1.595, 0.14, 0.124, 0, -0.014],
      [1.622, 0.121, 0.115, 0, -0.009],
      [1.654, 0.129, 0.129],
      [1.702, 0.142, 0.15],
      [1.784, 0.148, 0.159],
      [1.855, 0.142, 0.151],
      [1.914, 0.125, 0.136],
      [1.961, 0.088, 0.105],
      [1.983, 0.05, 0.066],
      [1.996, 0.009, 0.014],
    ],
    coat,
    { folds: 0.028, segments: 32 },
  );
  const plate = group(g, 0, 1.784, 0.072);
  plate.rotation.x = -0.052;
  ball(plate, 0, 0.002, 0.016, 0.122, 0.17, 0.087, trim, 32);
  ball(plate, 0, 0, 0.03, 0.115, 0.156, 0.088, maskMaterial(), 32);
  cutLine(
    plate,
    [
      [-0.106, -0.015, 0.062],
      [-0.065, -0.032, 0.101],
      [0, -0.039, 0.115],
      [0.065, -0.032, 0.101],
      [0.106, -0.015, 0.062],
    ],
    0.004,
    "#16151b",
  );
  if (mark === 0)
    cutLine(
      plate,
      [
        [0, 0.102, 0.105],
        [-0.05, 0.015, 0.116],
        [0.05, 0.015, 0.116],
        [0, 0.102, 0.105],
      ],
      0.0058,
      glow("#eee9df"),
    );
  else if (mark === 1)
    hoop(plate, 0, 0.05, 0.115, 0.041, 0.0055, glow("#eee9df"));
  else
    cutLine(
      plate,
      [
        [-0.04, 0.09, 0.108],
        [0.04, 0.09, 0.108],
        [0.04, 0.012, 0.116],
        [-0.04, 0.012, 0.116],
        [-0.04, 0.09, 0.108],
      ],
      0.005,
      glow("#eee9df"),
    );
  const gear = prop(g, aiming);
  const handAt = (x, y, z) =>
    new T.Vector3(x, y, z)
      .multiply(gear.scale)
      .applyEuler(gear.rotation)
      .add(gear.position);
  uniformArm(g, -1, handAt(-0.232, -0.062, 0), 1.5, coat, aiming);
  uniformArm(g, 1, handAt(0.144, -0.045, 0.016), 1.5, coat, aiming);
  return bake(g);
}
const faces = ["#dcaa81", "#bd8c6c", "#e5b188", "#ba8769"],
  hair = ["#352b27", "#282323", "#49342b"];
function face(p, x, y, z, skin, cut, longHair) {
  const head = group(p, x, y, z);
  profile(
    head,
    0,
    0,
    [
      [-0.016, 0.047, 0.06, 0, 0.023],
      [0.008, 0.07, 0.084, 0, 0.016],
      [0.038, 0.088, 0.101, 0, 0.011],
      [0.093, 0.104, 0.108],
      [0.143, 0.109, 0.106, 0, -0.002],
      [0.193, 0.1, 0.099, 0, -0.007],
      [0.222, 0.077, 0.084, 0, -0.01],
      [0.243, 0.039, 0.052, 0, -0.01],
      [0.247, 0.009, 0.015, 0, -0.01],
    ],
    skin,
    { segments: 24, power: 0.87 },
  );
  for (const s of [-1, 1]) {
    ball(head, s * 0.105, 0.094, -0.004, 0.02, 0.036, 0.023, skin, 12);
    ball(head, s * 0.044, 0.124, 0.098, 0.02, 0.0065, 0.006, "#423027", 12);
    cutLine(
      head,
      [
        [s * 0.025, 0.143, 0.102],
        [s * 0.054, 0.147, 0.095],
        [s * 0.068, 0.143, 0.089],
      ],
      0.0044,
      cut,
    );
  }
  profile(
    head,
    0,
    0.101,
    [
      [0.065, 0.019, 0.014, 0, 0.009],
      [0.075, 0.02, 0.023, 0, 0.01],
      [0.09, 0.013, 0.02],
      [0.126, 0.01, 0.009],
    ],
    skin,
    { segments: 12 },
  );
  cutLine(
    head,
    [
      [-0.025, 0.04, 0.105],
      [0, 0.037, 0.113],
      [0.026, 0.041, 0.104],
    ],
    0.0028,
    "#9b6558",
  );
  profile(
    head,
    0,
    -0.012,
    [
      [0.157, 0.097, 0.094],
      [0.179, 0.112, 0.109],
      [0.22, 0.102, 0.103, -0.004, -0.003],
      [0.247, 0.074, 0.077, -0.008, -0.004],
      [0.257, 0.028, 0.038, -0.012],
      [0.258, 0.004, 0.008, -0.013],
    ],
    cut,
    { folds: 0.035 },
  );
  for (const s of [-1, 1]) {
    const lock = ball(
      head,
      s * 0.087,
      0.148,
      -0.036,
      0.026,
      0.065,
      0.072,
      cut,
      16,
    );
    lock.rotation.z = -s * 0.13;
    if (longHair) {
      const pigtail = ball(
        head,
        s * 0.088,
        0.081,
        -0.066,
        0.052,
        0.117,
        0.061,
        cut,
        16,
      );
      pigtail.rotation.z = s * 0.11;
    }
  }
  const fringe = ball(head, -0.03, 0.17, 0.072, 0.076, 0.026, 0.045, cut, 16);
  fringe.rotation.z = 0.26;
}
function bib(parent, number) {
  const key = "bib" + number;
  if (!mats.has(key)) {
    const cv = document.createElement("canvas");
    cv.width = 96;
    cv.height = 40;
    const c = cv.getContext("2d");
    c.fillStyle = "#e3e7d8";
    c.fillRect(0, 0, 96, 40);
    c.fillStyle = "#2c514d";
    c.font = "bold 34px sans-serif";
    c.textAlign = "center";
    c.fillText(String(number).padStart(3, "0"), 48, 32);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    mats.set(key, new T.MeshBasicMaterial({ map: tex }));
  }
  const m = new T.Mesh(
    geom("bib-plane", () => new T.PlaneGeometry(0.077, 0.034)),
    mats.get(key),
  );
  m.position.set(-0.087, 1.185, 0.108);
  m.rotation.y = -0.33;
  parent.add(m);
}
export function runner(parent, i = 0, number = 113) {
  const g = group(parent),
    body = group(g),
    skin = faces[i % 4],
    cut = hair[i % 3],
    coat = i % 3 === 1 ? "#0d8a88" : "#11968d",
    female = i % 3 === 1;
  profile(
    body,
    0,
    0,
    [
      [0.715, 0.123, 0.097],
      [0.766, 0.156, 0.108],
      [0.805, 0.148, 0.11],
      [0.845, 0.14, 0.104],
      [0.875, 0.148, 0.116],
      [0.96, 0.154, 0.116],
      [1.06, 0.161, 0.121, 0, -0.009],
      [1.16, 0.178, 0.122, 0, -0.01],
      [1.24, 0.178, 0.114, 0, -0.008],
      [1.282, 0.156, 0.095],
      [1.31, 0.078, 0.07],
    ],
    coat,
    { folds: 0.038, power: 0.87 },
  );
  cutLine(
    body,
    [
      [0, 0.855, 0.111],
      [0, 1.01, 0.12],
      [0, 1.17, 0.114],
      [0, 1.25, 0.112],
      [0, 1.294, 0.075],
    ],
    0.0048,
    "#d1ddcc",
  );
  bib(body, number);
  for (const s of [-1, 1])
    cutLine(
      body,
      [
        [s * 0.061, 1.305, 0.046],
        [s * 0.127, 1.264, 0.069],
        [s * 0.18, 1.238, 0.041],
      ],
      0.012,
      "#e0e5d6",
    );
  profile(
    body,
    0,
    0,
    [
      [1.272, 0.067, 0.061],
      [1.334, 0.059, 0.06],
      [1.381, 0.062, 0.061],
    ],
    skin,
  );
  face(body, 0, 1.367, 0.004, skin, cut, female);
  bake(body);
  const legs = [],
    arms = [],
    knees = [],
    elbows = [];
  for (const s of [-1, 1]) {
    const leg = group(g, s * 0.086, 0.79, 0);
    profile(
      leg,
      0,
      0,
      [
        [-0.39, 0.063, 0.071, 0, 0.015],
        [-0.34, 0.071, 0.078, 0, 0.018],
        [-0.25, 0.077, 0.088],
        [-0.13, 0.088, 0.1],
        [-0.02, 0.091, 0.107],
        [0.025, 0.088, 0.09],
      ],
      coat,
      { stripe: true, folds: 0.038 },
    );
    bake(leg);
    const shin = group(leg, 0, -0.35, 0.012);
    profile(
      shin,
      0,
      0,
      [
        [-0.355, 0.043, 0.049],
        [-0.334, 0.055, 0.059],
        [-0.313, 0.049, 0.058],
        [-0.256, 0.051, 0.066],
        [-0.18, 0.065, 0.071, 0, -0.017],
        [-0.085, 0.064, 0.074],
        [-0.035, 0.063, 0.073],
        [0.02, 0.064, 0.066, 0, 0.002],
      ],
      coat,
      { stripe: true, folds: 0.035 },
    );
    const shoe = group(shin, 0, -0.438, 0.021);
    boot(shoe, 0, 0, 0.8, false);
    bake(shin);
    legs.push(leg);
    knees.push(shin);
    const arm = group(g, s * 0.165, 1.245, -0.004);
    profile(
      arm,
      0,
      0,
      [
        [-0.249, 0.049, 0.053, s * 0.031],
        [-0.219, 0.056, 0.065, s * 0.034],
        [-0.19, 0.057, 0.063, s * 0.031],
        [-0.115, 0.064, 0.07, s * 0.021],
        [-0.025, 0.071, 0.075, s * 0.009],
        [0.032, 0.057, 0.059, -s * 0.001],
        [0.048, 0.031, 0.04, -s * 0.011],
      ],
      coat,
      { stripe: true, folds: 0.04 },
    );
    bake(arm);
    const fore = group(arm, s * 0.032, -0.218, 0);
    profile(
      fore,
      0,
      0,
      [
        [-0.219, 0.036, 0.037, 0, 0.023],
        [-0.211, 0.043, 0.042, 0, 0.024],
        [-0.18, 0.045, 0.046, 0, 0.023],
        [-0.112, 0.053, 0.056, 0, 0.012],
        [-0.035, 0.058, 0.061],
        [0.017, 0.051, 0.054],
      ],
      coat,
      { stripe: true, folds: 0.035 },
    );
    ball(fore, 0, -0.253, 0.029, 0.039, 0.059, 0.032, skin, 14);
    ball(fore, -s * 0.029, -0.242, 0.047, 0.015, 0.03, 0.017, skin, 10);
    bake(fore);
    arms.push(arm);
    elbows.push(fore);
  }
  return { g, body, legs, arms, knees, elbows };
}
export function doll(p) {
  const g = group(p),
    body = group(g),
    skin = "#e5b588",
    shirt = "#edbd47",
    dress = "#d78139";
  for (const side of [-1, 1]) {
    const x = side * 0.119;
    profile(
      body,
      x,
      0,
      [
        [0.096, 0.073, 0.076],
        [0.18, 0.067, 0.064],
        [0.31, 0.071, 0.068],
        [0.39, 0.083, 0.079],
        [0.47, 0.076, 0.074],
        [0.54, 0.083, 0.086],
        [0.66, 0.098, 0.094],
        [0.79, 0.119, 0.11],
        [0.88, 0.116, 0.106],
      ],
      skin,
    );
    profile(
      body,
      x,
      0,
      [
        [0.105, 0.073, 0.077],
        [0.23, 0.073, 0.073],
        [0.305, 0.075, 0.071],
        [0.323, 0.079, 0.074],
        [0.337, 0.077, 0.072],
      ],
      "#ede6ce",
    );
    boot(body, x, -0.005, 1.02, true);
    const arm = group(body, side * 0.217, 1.374, 0);
    arm.rotation.z = side * 0.1;
    profile(
      arm,
      0,
      0,
      [
        [-0.425, 0.043, 0.047],
        [-0.354, 0.055, 0.058],
        [-0.275, 0.072, 0.068],
        [-0.224, 0.067, 0.071],
        [-0.18, 0.069, 0.067],
        [-0.1, 0.079, 0.086],
        [-0.025, 0.075, 0.081],
      ],
      skin,
    );
    const hand = ball(
      arm,
      side * 0.004,
      -0.463,
      0.015,
      0.05,
      0.078,
      0.047,
      skin,
    );
    hand.rotation.x = -0.12;
    ball(arm, -side * 0.038, -0.45, 0.052, 0.023, 0.044, 0.022, skin);
    profile(
      arm,
      0,
      0,
      [
        [-0.129, 0.086, 0.084],
        [-0.116, 0.091, 0.088],
        [-0.09, 0.103, 0.092],
        [-0.03, 0.106, 0.094],
        [0.017, 0.092, 0.087],
        [0.045, 0.053, 0.061],
      ],
      shirt,
      { folds: 0.05 },
    );
  }
  profile(
    body,
    0,
    0,
    [
      [0.7, 0.325, 0.223],
      [0.717, 0.331, 0.227],
      [0.75, 0.324, 0.224],
      [0.91, 0.267, 0.192],
      [1.05, 0.194, 0.151],
      [1.16, 0.164, 0.124],
      [1.25, 0.185, 0.139],
      [1.375, 0.204, 0.134],
      [1.42, 0.145, 0.106],
    ],
    dress,
    { folds: 0.06, segments: 32 },
  );
  profile(
    body,
    0,
    0,
    [
      [1.345, 0.184, 0.131],
      [1.416, 0.188, 0.126],
      [1.462, 0.139, 0.102],
      [1.483, 0.071, 0.066],
    ],
    shirt,
  );
  for (const side of [-1, 1]) {
    strap(
      body,
      [side * 0.125, 1.32, 0.107],
      [side * 0.112, 1.459, 0.082],
      0.043,
      0.015,
      dress,
    );
    strap(
      body,
      [side * 0.126, 1.32, -0.104],
      [side * 0.112, 1.459, -0.076],
      0.042,
      0.015,
      dress,
    );
  }
  profile(
    body,
    0,
    0,
    [
      [1.448, 0.065, 0.067],
      [1.542, 0.072, 0.073],
      [1.586, 0.082, 0.085],
    ],
    skin,
  );
  bake(body);
  const head = group(g, 0, 1.518, 0.007);
  head.scale.set(1.61, 1.66, 1.58);
  face(head, 0, 0, 0, skin, "#312721", false);
  for (const side of [-1, 1]) {
    const tie = ball(
      head,
      side * 0.11,
      0.134,
      -0.045,
      0.029,
      0.032,
      0.029,
      "#b46f39",
      16,
    );
    const tail = ball(
      head,
      tie.position.x + side * 0.012,
      0.084,
      -0.047,
      0.046,
      0.067,
      0.044,
      "#332924",
      22,
    );
    tail.rotation.z = side * 0.28;
  }
  bake(head);
  g.userData.head = head;
  return g;
}
