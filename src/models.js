import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { dollHand, dollPortrait } from "./characters/mesh.js";
export { makeCharacterOutline, setGuardUniform } from "./characters/mesh.js";
export {
  guard,
  runner,
  updateGuardPose,
  updateRunnerPose,
} from "./characters/motion.js";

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
    if (std) flat.deleteAttribute("uv");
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
    if (o.userData.baked || o.userData.disposeOwnGeometry) o.geometry.dispose();
    if (o.userData.ownsSkeleton) o.skeleton.dispose();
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
// Cross sections run from ankle to hip, wrist to shoulder, or chin to crown.
// Sweeping a continuous surface through the joint keeps the silhouette intact when it bends.
function garment(p, rows, color, { segments = 24, folds = 0, power = 1 } = {}) {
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
      pos.push(pt.x, pt.y, pt.z);
      uv.push(i / segments, j / (rows.length - 1));
      const shade = 1 + 2.4 * (tuck - 1);
      colors.push(base.r * shade, base.g * shade, base.b * shade);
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
  shoe.scale.set(s, s * 0.68, s);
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
export function doll(p) {
  const g = group(p),
    body = group(g),
    skin = "#d8a888",
    shirt = "#edbd47",
    dress = "#d78139";
  for (const side of [-1, 1]) {
    const x = side * 0.119;
    profile(
      body,
      x,
      0,
      [
        [0.314, 0.068, 0.065],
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
    const arm = group(body, side * 0.235, 1.374, 0);
    arm.rotation.z = side * 0.14;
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
    const hand = dollHand(arm, side, skin);
    hand.position.set(0, -0.414, 0.006);
    hand.rotation.set(-0.09, side * 0.1, -side * 1.56);
    hand.scale.setScalar(1.42);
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
      [1.16, 0.174, 0.133],
      [1.205, 0.176, 0.132],
    ],
    dress,
    { folds: 0.08, segments: 48 },
  );
  profile(
    body,
    0,
    0,
    [
      [1.15, 0.151, 0.11],
      [1.205, 0.167, 0.124],
      [1.27, 0.179, 0.133],
      [1.345, 0.184, 0.131],
      [1.416, 0.188, 0.126],
      [1.462, 0.139, 0.102],
      [1.483, 0.071, 0.066],
    ],
    shirt,
  );
  // Panels follow the rounded bodice. The straps share the same surface across the shoulders.
  function panel(rows, rim, reverse = false) {
    const vertex = [],
      indices = [],
      steps = 20;
    rows.forEach(([height, width, depth, curvature], j) => {
      for (let k = 0; k <= steps; k++) {
        const u = (k / steps) * 2 - 1;
        vertex.push(u * width, height, rim * (depth - curvature * u * u));
        if (j === 0 || k === 0) continue;
        const d = j * (steps + 1) + k,
          a = d - steps - 2,
          b = a + 1,
          c = d - 1;
        if (reverse) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(vertex, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, material(dress));
    m.userData.transient = true;
    body.add(m);
  }
  for (const rim of [-1, 1]) {
    panel(
      [
        [1.177, 0.154, 0.142, 0.078],
        [1.222, 0.143, 0.145, 0.06],
        [1.275, 0.116, 0.147, 0.035],
        [1.34, 0.114, 0.145, 0.028],
        [1.386, 0.123, 0.139, 0.03],
        [1.402, 0.122, 0.137, 0.03],
      ],
      rim,
      rim < 0,
    );
  }
  for (const side of [-1, 1]) {
    const x = side * 0.102;
    const strapPoints = [
      [x, 1.392, 0.115],
      [x, 1.421, 0.103],
      [x, 1.447, 0.082],
      [x, 1.458, 0.044],
      [x, 1.464, 0.003],
      [x, 1.454, -0.047],
      [x, 1.438, -0.078],
      [x, 1.395, -0.112],
    ];
    for (let j = 1; j < strapPoints.length; j++)
      strap(body, strapPoints[j - 1], strapPoints[j], 0.038, 0.008, dress);
    const button = ball(
      body,
      side * 0.102,
      1.391,
      0.118,
      0.009,
      0.009,
      0.003,
      "#ad531e",
      12,
    );
    button.rotation.y = side * 0.22;
  }
  profile(
    body,
    0,
    0,
    [
      [1.448, 0.065, 0.067],
      [1.503, 0.058, 0.054],
      [1.53, 0.046, 0.044],
    ],
    skin,
  );
  bake(body);
  const head = group(g, 0, 1.491, 0.012);
  const portrait = dollPortrait(head);
  portrait.scale.set(3.3, 3.0, 2.85);
  portrait.position.set(0, -0.84 * 3, -0.02);
  const braids = group(head);
  for (const side of [-1, 1]) {
    const tie = ball(
      braids,
      side * 0.151,
      0.269,
      -0.073,
      0.029,
      0.024,
      0.032,
      "#ba7844",
    );
    tie.rotation.z = side * 0.31;
    const tail = ball(
      braids,
      side * 0.177,
      0.204,
      -0.09,
      0.053,
      0.077,
      0.056,
      "#302821",
      24,
    );
    tail.rotation.z = side * 0.34;
    for (let strand = 0; strand < 4; strand++) {
      const x = side * (0.155 + strand * 0.009);
      cutLine(
        braids,
        [
          [x, 0.253, -0.052],
          [x + side * 0.026, 0.216, -0.043],
          [x + side * 0.018, 0.159, -0.07],
        ],
        0.0018,
        "#41332c",
      );
    }
  }
  bake(braids);
  g.userData.head = head;
  return g;
}
