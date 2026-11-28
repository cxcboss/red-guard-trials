import * as T from "three";

const material = new T.MeshStandardMaterial({
  color: 0xb3e8ef,
  roughness: 0.19,
  metalness: 0.13,
  transparent: true,
  opacity: 0.68,
  side: T.DoubleSide,
});

// Cut one pane into contiguous cells. Adjacent shards share the exact same edge
// until gravity and the impulse at the contact point pull them apart.
function cut(polygon, seed, other) {
  const nx = other[0] - seed[0],
    nz = other[1] - seed[1];
  const limit =
    (other[0] ** 2 + other[1] ** 2 - seed[0] ** 2 - seed[1] ** 2) * 0.5;
  const side = ([x, z]) => x * nx + z * nz - limit;
  const result = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length],
      da = side(a),
      db = side(b);
    if (da <= 0) result.push(a);
    if (da <= 0 !== db <= 0) {
      const t = da / (da - db);
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return result;
}
const halfX = 1.065,
  halfZ = 1.38,
  pieces = [];
function shardShapes() {
  if (pieces.length) return pieces;
  const seeds = [];
  for (let i = 0; i < 20; i++) {
    const jitter = Math.sin(i * 53.17 + 0.41);
    seeds.push([
      ((((i % 4) + 0.5 + jitter * 0.37) / 4) * 2 - 1) * halfX,
      (((Math.floor(i / 4) + 0.5 + Math.cos(37.1 * i) * 0.39) / 5) * 2 - 1) *
        halfZ,
    ]);
  }
  for (const seed of seeds) {
    let cell = [
      [-halfX, -halfZ],
      [-halfX, halfZ],
      [halfX, halfZ],
      [halfX, -halfZ],
    ];
    for (const other of seeds)
      if (seed !== other) cell = cut(cell, seed, other);
    const vertices = [];
    for (let i = 1; i < cell.length - 1; i++)
      for (const p of [cell[0], cell[i], cell[i + 1]])
        vertices.push(p[0] - seed[0], 0, p[1] - seed[1]);
    for (let i = 0; i < cell.length; i++) {
      const a = cell[i],
        b = cell[(i + 1) % cell.length];
      for (const [p, d] of [
        [a, 0],
        [b, 0],
        [a, -0.035],
        [b, 0],
        [b, -0.035],
        [a, -0.035],
      ])
        vertices.push(p[0] - seed[0], d, p[1] - seed[1]);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(vertices, 3),
    );
    geometry.computeVertexNormals();
    pieces.push({ geometry, seed });
  }
  return pieces;
}
export function breakPane(env, effects, x, y, z, hit) {
  for (const [i, { geometry, seed }] of shardShapes().entries()) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x + seed[0], y + 0.105, z + seed[1]);
    env.add(m);
    const dx = m.position.x - hit.x,
      dz = m.position.z - hit.z;
    const distance = Math.max(0.13, Math.hypot(dx, dz));
    const force = 2.05 / (0.5 + distance);
    effects.push({
      m,
      t: 0,
      vx: (dx / distance) * force,
      vy: 0.4 + force * 0.45,
      vz: (dz / distance) * force,
      spin: 3.1 * Math.sin(i * 2.6),
      roll: 4.1 * Math.cos(i * 1.9),
      life: 2.6,
    });
  }
}
