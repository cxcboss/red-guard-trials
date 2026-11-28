import * as T from "three";

const raycaster = new T.Raycaster(),
  ndc = new T.Vector2();
const a = new T.Vector3(),
  b = new T.Vector3(),
  middle = new T.Vector3();
const inv = new T.Matrix4(),
  rotation = new T.Quaternion(),
  scale = new T.Vector3();
const localRay = new T.Ray(),
  hit = new T.Vector3(),
  dir = new T.Vector3();
const sphere = new T.Sphere(new T.Vector3(), 1),
  up = new T.Vector3(0, 1, 0);

// Intersect the animated volumes in their own unit-sphere space. All candidates
// share the same camera ray, so an arm in front of a face can intercept the shot.
export function contactAt(world, screen, panel = null) {
  ndc.set((2 * screen.x) / world.w - 1, 1 - (2 * screen.y) / world.h);
  world.cam.updateMatrixWorld();
  raycaster.setFromCamera(ndc, world.cam);
  const ray = raycaster.ray;
  let nearest = Infinity,
    contact = null;
  function ellipsoid(
    person,
    zone,
    center,
    rx,
    ry,
    rz,
    orientation = rotation.identity(),
  ) {
    inv.compose(center, orientation, scale.set(rx, ry, rz)).invert();
    localRay.copy(ray).applyMatrix4(inv);
    if (!localRay.intersectSphere(sphere, hit)) return;
    hit.applyMatrix4(inv.invert());
    const distance = hit.distanceTo(ray.origin);
    if (distance < nearest) {
      nearest = distance;
      contact = { person, zone, point: hit.clone() };
    }
  }
  function limb(person, bone, end, radius, breadth = radius) {
    if (!bone || !end) return;
    bone.getWorldPosition(a);
    end.getWorldPosition(b);
    const length = a.distanceTo(b);
    middle.addVectors(a, b).multiplyScalar(0.5);
    rotation.setFromUnitVectors(up, dir.subVectors(b, a).normalize());
    ellipsoid(
      person,
      "body",
      middle,
      breadth,
      length * 0.5 + radius * 0.6,
      radius,
      rotation,
    );
  }
  for (const p of world.people) {
    if (p.dead || p.escaped || !p.g.visible) continue;
    const joints = p.rig.byName;
    p.anchors.head.getWorldPosition(a);
    // The radius uses adult proportions of the authored rig. Keep the neck/shoulder separate.
    p.g.getWorldScale(scale);
    const size = scale.y;
    ellipsoid(p, "head", a, 0.114 * size, 0.142 * size, 0.115 * size);
    limb(p, p.anchors.pelvis, p.anchors.chest, 0.144 * size, 0.195 * size);
    for (const side of ["left", "right"]) {
      limb(p, joints[side + "Arm"], joints[side + "Forearm"], 0.074 * size);
      limb(p, joints[side + "Forearm"], p.anchors[side + "Hand"], 0.059 * size);
      limb(p, joints[side + "Thigh"], joints[side + "Shin"], 0.098 * size);
      limb(p, joints[side + "Shin"], joints[side + "Foot"], 0.079 * size);
    }
  }
  if (panel) {
    const y = -0.035;
    if (Math.abs(ray.direction.y) > 1e-5) {
      const distance = (y - ray.origin.y) / ray.direction.y;
      if (distance > 0 && distance < nearest) {
        ray.at(distance, hit);
        for (const [i, tile] of world.tiles.entries()) {
          if (
            tile.visible &&
            Math.abs(hit.x - tile.position.x) < 1.065 &&
            Math.abs(hit.z - tile.position.z) < 1.38
          ) {
            return { person: null, zone: "glass", tile: i, point: hit.clone() };
          }
        }
      }
    }
  }
  return contact;
}
