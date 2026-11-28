import { finishLineX } from "./staging.js";

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const turn = (angle, goal, limit) => {
  const difference = Math.atan2(Math.sin(goal - angle), Math.cos(goal - angle));
  return angle + clamp(difference, -limit, limit);
};

export function prepareGreen(person, random = Math.random) {
  person.startDelay = (0.1 + 0.9 * random()) / person.proLevel;
  person.runSpeed = 0;
  person.runAway = false;
}
export function prepareStop(person, random = Math.random) {
  person.stopDelay = (random() * 0.1) / person.proLevel;
  person.stopVariant = Math.floor(random() * 3);
  person.runAway = false;
}
export function markEscape(person, wins, random = Math.random) {
  const odds = 1 / clamp(4 / Math.log10(wins + 3), 2, 10);
  person.runAway = wins >= 1 && random() < odds;
  person.waypointAge = 0;
}
export function moveOnLight(person, round, dt, random = Math.random) {
  const pos = person.g.position;
  if (round.red || round.preparingRed) {
    if (!person.runAway) {
      person.stopDelay = Math.max(0, (person.stopDelay || 0) - dt);
      if (person.stopDelay === 0) {
        person.runSpeed = 0;
        return "freeze";
      }
    }
  } else if (person.startDelay > 0) {
    const step = Math.min(dt, person.startDelay);
    person.startDelay -= step;
    dt -= step;
    if (dt === 0) return person.stopVariant === undefined ? "idle" : "freeze";
  }
  let dx = -1,
    dz = 0.04 * Math.sin(person.phase);
  if (person.runAway) {
    person.waypointAge -= dt;
    const atDestination =
      Math.hypot(person.waypointX - pos.x, person.waypointZ - pos.z) <= 0.04;
    if (person.waypointAge <= 0 || atDestination) {
      // The Android NavMesh picks a new destination every 2–5 s. These bounds
      // map its random X/Z range to the authored portrait court.
      person.waypointAge = 2 + 3 * random();
      person.waypointX = (random() * 2 - 1) * 10.9;
      person.waypointZ = -12 + (random() * 2 - 1) * 7.8;
    }
    dx = person.waypointX - pos.x;
    dz = person.waypointZ - pos.z;
  }
  const distance = Math.hypot(dx, dz);
  const speed = 3.5 * person.proLevel * 0.4;
  const targetSpeed = person.runAway ? Math.min(speed, distance * 2.4) : speed;
  person.runSpeed = Math.min(
    targetSpeed,
    (person.runSpeed || 0) + 8 * 0.4 * dt,
  );
  if (distance > 0.04) {
    const travel = Math.min(
      person.runSpeed * dt,
      person.runAway ? distance : Infinity,
    );
    pos.x += (dx / distance) * travel;
    pos.z += (dz / distance) * travel;
    person.g.rotation.y = turn(
      person.g.rotation.y,
      Math.atan2(dx, dz),
      (dt * 2 * Math.PI) / 3,
    );
  }
  if (!person.runAway && pos.x <= finishLineX("light", pos.z))
    person.escaped = true;
  return person.runSpeed < 0.04 ? "idle" : "run";
}
