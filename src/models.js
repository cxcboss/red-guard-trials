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
function cloth(p, x, y, z, rings, depth, c, n = 20) {
  const key = "cloth" + JSON.stringify([rings, n]);
  const g = geom(
    key,
    () =>
      new T.LatheGeometry(
        rings.map(([h, r]) => new T.Vector2(r, h)),
        n,
      ),
  );
  return shape(p, g, c, x, y, z, 1, 1, depth);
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
      if (!["position", "normal", "uv"].includes(attr))
        flat.deleteAttribute(attr);
    flat.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const std =
      o.material.isMeshStandardMaterial &&
      !o.material.map &&
      !o.material.transparent &&
      !o.material.vertexColors;
    const key = std ? "paint" : o.material;
    if (std) {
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
export const suits = ["#d63153", "#513e85", "#2d7082"];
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
  const g = group(p, 0.005, 0.965, 0.38);
  g.rotation.z = 0.27;
  if (aiming) {
    g.position.set(0.195, 1.23, 0.29);
    g.rotation.set(-0.07, -1.39, 0.04);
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
}
export function guard(parent, skin = 0, mark = 0, aiming = false) {
  const g = group(parent),
    coat = suits[skin] || suits[0],
    dark = "#22212b",
    seam = "#802640";
  for (const side of [-1, 1]) {
    const x = side * 0.154;
    cloth(
      g,
      x,
      0,
      0,
      [
        [0.14, 0.084],
        [0.19, 0.1],
        [0.28, 0.106],
        [0.32, 0.093],
        [0.38, 0.115],
        [0.52, 0.11],
        [0.56, 0.123],
        [0.65, 0.116],
        [0.87, 0.143],
        [0.93, 0.12],
      ],
      0.89,
      coat,
    );
    ball(g, x, 0.115, 0.046, 0.104, 0.127, 0.171, dark);
    box(g, x, 0.039, 0.052, 0.208, 0.047, 0.31, "#151720");
    box(g, x + side * 0.085, 0.68, 0.06, 0.08, 0.18, 0.13, coat);
    box(g, x + side * 0.098, 0.758, 0.071, 0.075, 0.034, 0.133, seam);
  }
  cloth(
    g,
    0,
    0,
    0,
    [
      [0.79, 0.21],
      [0.85, 0.25],
      [0.92, 0.245],
      [1.0, 0.223],
      [1.1, 0.258],
      [1.17, 0.25],
      [1.33, 0.295],
      [1.43, 0.307],
      [1.48, 0.245],
      [1.55, 0.155],
    ],
    0.73,
    coat,
  );
  cloth(
    g,
    0,
    0,
    0,
    [
      [0.918, 0.257],
      [0.93, 0.268],
      [0.994, 0.264],
      [1.008, 0.253],
    ],
    0.77,
    dark,
  );
  box(g, 0, 0.972, 0.19, 0.089, 0.067, 0.025, "#6f7479");
  box(g, 0, 0.972, 0.209, 0.06, 0.039, 0.006, dark);
  const zip = [
    [0, 1.005, 0.198],
    [0, 1.1, 0.195],
    [0, 1.17, 0.19],
    [0, 1.33, 0.224],
    [0, 1.43, 0.232],
    [0, 1.49, 0.179],
  ];
  for (let i = 1; i < zip.length; i++)
    strap(g, zip[i - 1], zip[i], 0.014, 0.012, "#442f3a");
  box(g, 0.008, 1.405, 0.242, 0.018, 0.049, 0.012, "#9e9e95");
  const sling = [
    [-0.216, 1.45, 0.157],
    [-0.13, 1.35, 0.219],
    [0.014, 1.195, 0.211],
    [0.172, 1.012, 0.156],
  ];
  for (let i = 1; i < sling.length; i++)
    strap(g, sling[i - 1], sling[i], 0.05, 0.028, dark);
  for (const side of [-1, 1]) {
    strap(
      g,
      [side * 0.119, 1.33, 0.208],
      [side * 0.198, 1.35, 0.179],
      0.016,
      0.021,
      "#a02c46",
    );
    tube(
      g,
      [side * 0.116, 1.265, 0.194],
      [side * 0.212, 1.282, 0.128],
      0.009,
      "#652a3c",
      0.008,
      8,
    );
    tube(
      g,
      [side * 0.153, 1.074, 0.158],
      [side * 0.212, 1.102, 0.107],
      0.008,
      "#a62d49",
      0.004,
      6,
    );
    tube(
      g,
      [side * 0.154, 1.551, 0.144],
      [side * 0.123, 1.424, 0.215],
      0.009,
      "#902839",
      0.007,
      7,
    );
    ball(g, side * 0.123, 1.42, 0.216, 0.011, 0.016, 0.011, dark, 8);
  }
  box(g, -0.123, 1.343, 0.234, 0.059, 0.052, 0.03, "#59616a");
  for (const side of [-1, 1]) {
    const x = side * 0.18;
    box(g, x, 0.968, 0.17, 0.096, 0.125, 0.088, dark);
    box(g, x, 1.016, 0.184, 0.1, 0.032, 0.094, "#393841");
    const shoulder = [side * 0.257, 1.41, 0],
      elbow = [side * 0.337, 1.16, 0.12],
      hand = aiming
        ? side < 0
          ? [0.1, 1.19, 0.55]
          : [0.23, 1.16, 0.14]
        : side < 0
          ? [-0.23, 0.996, 0.36]
          : [0.17, 1.025, 0.38];
    ball(g, ...shoulder, 0.14, 0.132, 0.136, coat);
    tube(g, shoulder, elbow, 0.117, coat, 0.093);
    ball(g, ...elbow, 0.1, 0.105, 0.1, coat);
    tube(g, elbow, hand, 0.096, coat, 0.075);
    ball(g, ...hand, 0.081, 0.078, 0.089, dark);
  }
  ball(g, 0, 1.52, -0.062, 0.226, 0.15, 0.199, coat);
  // Deep hood, raised welt and perforated convex faceplate.
  cloth(
    g,
    0,
    0,
    -0.025,
    [
      [1.46, 0.126],
      [1.51, 0.202],
      [1.61, 0.245],
      [1.76, 0.258],
      [1.88, 0.237],
      [1.969, 0.172],
      [2.014, 0.079],
      [2.023, 0.004],
    ],
    0.91,
    coat,
    32,
  );
  ball(g, 0, 1.737, 0.114, 0.224, 0.246, 0.154, "#751c38", 32);
  ball(g, 0, 1.74, 0.141, 0.202, 0.221, 0.145, maskMaterial(), 32);
  tube(g, [-0.182, 1.718, 0.205], [-0.096, 1.699, 0.259], 0.005, dark);
  tube(g, [-0.096, 1.699, 0.259], [0, 1.692, 0.278], 0.005, dark);
  tube(g, [0, 1.692, 0.278], [0.096, 1.699, 0.259], 0.005, dark);
  tube(g, [0.096, 1.699, 0.259], [0.182, 1.718, 0.205], 0.005, dark);
  const white = glow("#f2ede4"),
    z = 0.283;
  if (mark === 1) hoop(g, 0, 1.801, z, 0.061, 0.009, white);
  else if (mark === 2) {
    for (const s of [-1, 1]) {
      box(g, s * 0.057, 1.797, z, 0.012, 0.126, 0.009, white);
      box(g, 0, 1.797 + s * 0.057, z, 0.12, 0.012, 0.009, white);
    }
  } else {
    const pts = [
      [0, 1.875, z],
      [-0.073, 1.751, z],
      [0.073, 1.751, z],
      [0, 1.875, z],
    ];
    for (let i = 1; i < pts.length; i++)
      tube(g, pts[i - 1], pts[i], 0.009, white);
  }
  prop(g, aiming);
  return bake(g);
}
const faces = ["#e8b58c", "#bc8967", "#dcae84", "#a97150"];
const hair = ["#292a28", "#382a24", "#272529"];
export function runner(parent, i = 0) {
  const g = group(parent),
    body = group(g),
    skin = faces[i % 4],
    cut = hair[i % 3],
    coat = i % 3 === 1 ? "#16786e" : "#148b7e";
  cloth(
    body,
    0,
    0,
    0,
    [
      [0.7, 0.165],
      [0.77, 0.2],
      [0.92, 0.184],
      [1.1, 0.221],
      [1.2, 0.218],
      [1.27, 0.12],
    ],
    0.7,
    coat,
    12,
  );
  box(body, 0, 1.004, 0.145, 0.017, 0.455, 0.012, "#d4e5d8");
  box(body, 0.091, 1.117, 0.137, 0.081, 0.047, 0.012, "#cfdacc");
  tube(body, [0, 1.24, 0], [0, 1.33, 0], 0.084, skin);
  ball(body, 0, 1.443, 0.008, 0.146, 0.175, 0.138, skin, 16);
  ball(body, 0, 1.537, -0.012, 0.15, 0.104, 0.142, cut, 16);
  ball(body, 0, 1.457, -0.08, 0.144, 0.133, 0.08, cut);
  for (const s of [-1, 1]) {
    box(body, s * 0.053, 1.46, 0.136, 0.022, 0.017, 0.009, cut);
    ball(body, s * 0.14, 1.431, 0.008, 0.024, 0.04, 0.024, skin, 8);
  }
  bake(body);
  const legs = [],
    arms = [];
  for (const s of [-1, 1]) {
    const leg = group(g, s * 0.103, 0.79, 0);
    tube(leg, [0, 0, 0], [0, -0.36, 0.01], 0.103, coat, 0.081);
    tube(leg, [0, -0.34, 0.01], [0, -0.68, 0], 0.086, coat, 0.061);
    strap(
      leg,
      [s * 0.088, -0.035, 0.022],
      [s * 0.063, -0.65, 0.028],
      0.019,
      0.018,
      "#cfddd3",
    );
    ball(leg, 0, -0.708, 0.044, 0.074, 0.064, 0.129, "#e0e2d7", 12);
    bake(leg);
    legs.push(leg);
    const arm = group(g, s * 0.217, 1.166, 0);
    tube(arm, [0, 0, 0], [s * 0.041, -0.245, 0.014], 0.082, coat, 0.064);
    tube(
      arm,
      [s * 0.041, -0.23, 0.012],
      [s * 0.04, -0.436, 0.07],
      0.067,
      coat,
      0.048,
    );
    strap(
      arm,
      [s * 0.07, -0.02, 0.026],
      [s * 0.084, -0.39, 0.079],
      0.015,
      0.02,
      "#dfdfc9",
    );
    ball(arm, s * 0.04, -0.463, 0.073, 0.052, 0.07, 0.05, skin, 10);
    bake(arm);
    arms.push(arm);
  }
  return { g, body, legs, arms };
}
export function doll(p) {
  const g = group(p);
  for (const s of [-1, 1]) {
    tube(g, [s * 0.12, 0.12, 0], [s * 0.12, 0.94, 0], 0.099, "#f2c7a0");
    ball(g, s * 0.12, 0.076, 0.05, 0.11, 0.09, 0.16, "#332b32");
    tube(g, [s * 0.23, 1.39, 0], [s * 0.29, 0.95, 0.02], 0.074, "#e6b18b");
    ball(g, s * 0.29, 0.92, 0.02, 0.079, 0.089, 0.075, "#e4af86");
  }
  cloth(
    g,
    0,
    0,
    0,
    [
      [0.77, 0.33],
      [0.85, 0.32],
      [1.17, 0.2],
      [1.39, 0.24],
      [1.47, 0.14],
    ],
    0.77,
    "#de7635",
  );
  for (const s of [-1, 1])
    ball(g, s * 0.224, 1.39, 0, 0.112, 0.105, 0.12, "#f3bf49");
  ball(g, 0, 1.68, 0, 0.24, 0.257, 0.213, "#efc49d");
  ball(g, 0, 1.824, -0.024, 0.251, 0.151, 0.215, "#352b29");
  for (const s of [-1, 1]) {
    ball(g, s * 0.232, 1.65, -0.025, 0.09, 0.16, 0.088, "#392e2c");
    ball(g, s * 0.082, 1.697, 0.197, 0.023, 0.021, 0.011, "#362c2c");
  }
  return bake(g);
}
