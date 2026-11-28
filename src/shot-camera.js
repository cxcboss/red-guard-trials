import * as T from "three";

const smooth = (t) => t * t * (3 - 2 * t);

// Weapon's time-scale track is sampled by the flight tween in scaled game time.
export function flightSpeed(p) {
  if (p < 0.25) return 0.05 + 0.95 * smooth(p * 4);
  if (p <= 0.75) return 1;
  const t = (p - 0.75) * 4;
  return 1 - 0.75 * smooth(t) + 0.00095 * 0.25 * t * t * (t - 1);
}

export function advanceFlight(flight, realSeconds) {
  const before = flight.progress;
  // Midpoint integration keeps a short touch display hitch from changing the flight path.
  while (realSeconds > 0 && flight.progress < 1) {
    const step = Math.min(realSeconds, 1 / 120);
    const mid = flight.progress + (step * flightSpeed(flight.progress)) / 6;
    flight.progress = Math.min(
      1,
      flight.progress + (step * flightSpeed(mid)) / 3,
    );
    realSeconds -= step;
  }
  return (flight.progress - before) * 3;
}

const up = new T.Vector3(0, 1, 0);
const tip = new T.Vector3(0, 0, 1);
const offset = new T.Vector3();
const bulletProfile = [
  [0, -0.61],
  [0.097, -0.61],
  [0.124, -0.58],
  [0.124, -0.49],
  [0.115, -0.475],
  [0.115, -0.45],
  [0.126, -0.438],
  [0.126, 0.02],
  [0.124, 0.1],
  [0.114, 0.19],
  [0.094, 0.29],
  [0.064, 0.39],
  [0.031, 0.47],
  [0, 0.52],
];
const geometry = new T.LatheGeometry(
  bulletProfile.map(([r, y]) => new T.Vector2(r, y)),
  32,
);
geometry.rotateX(Math.PI * 0.5);
const copper = new T.MeshStandardMaterial({
  color: 0xd36b2d,
  metalness: 0.28,
  roughness: 0.29,
});

export class ShotCamera {
  constructor(scene) {
    this.mesh = new T.Mesh(geometry, copper);
    this.mesh.scale.setScalar(0.085);
    this.mesh.visible = false;
    scene.add(this.mesh);
    const trailGeometry = new T.BufferGeometry();
    trailGeometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(new Float32Array(11 * 6), 3),
    );
    const colors = [];
    for (let i = 0; i < 11; i++) {
      const v = (1 - i / 12) * 0.74;
      colors.push(v, v * 0.88, v * 0.67, v * 0.8, v * 0.75, v * 0.64);
    }
    trailGeometry.setAttribute(
      "color",
      new T.Float32BufferAttribute(colors, 3),
    );
    this.trail = new T.LineSegments(
      trailGeometry,
      new T.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    scene.add(this.trail);
    this.start = new T.Vector3();
    this.end = new T.Vector3();
    this.forward = new T.Vector3();
    this.flat = new T.Quaternion();
  }
  begin(start, end) {
    this.start.copy(start);
    this.end.copy(end);
    this.forward.subVectors(end, start).normalize();
    this.mesh.quaternion.setFromUnitVectors(tip, this.forward);
    this.flat.setFromAxisAngle(up, Math.atan2(this.forward.x, this.forward.z));
    this.mesh.visible = true;
    this.trail.visible = true;
  }
  pose(camera, progress) {
    const t = Math.min(1, progress / 0.75);
    const sideT = Math.min(1, t * 10);
    const side = -3 * (1 - smooth(sideT)) + 3 * sideT * (1 - sideT) ** 2;
    const curve = smooth(Math.max(0, (t - 0.1) / 0.9));
    const bullet = this.mesh.position.lerpVectors(
      this.start,
      this.end,
      progress,
    );
    const tail = this.trail.geometry.attributes.position;
    const length = Math.min(1.95, this.start.distanceTo(bullet));
    for (let i = 0; i < 11; i++) {
      const d = (i / 11) * length + 0.035;
      const y = (0.012 * Math.sin(i * 0.72 + progress * 18) * i) / 11;
      for (let j = 0; j < 2; j++) {
        const step = d + length * j * 0.075;
        tail.setXYZ(
          i * 2 + j,
          bullet.x - this.forward.x * step,
          bullet.y - this.forward.y * step + y,
          bullet.z - this.forward.z * step,
        );
      }
    }
    tail.needsUpdate = true;
    // CamStickControl orbits a horizontal frame following the bullet, independent of its pitch.
    offset
      .set(-side, 3 * curve, 8 + 2 * curve)
      .applyAxisAngle(up, -T.MathUtils.degToRad(175) * t)
      .applyQuaternion(this.flat)
      .multiplyScalar(0.7);
    camera.position.copy(bullet).add(offset);
    camera.lookAt(bullet);
    camera.fov = 25 + 5 * curve;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  stop() {
    this.mesh.visible = false;
    this.trail.visible = false;
  }
}
