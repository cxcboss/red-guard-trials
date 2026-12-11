import { WebWorld } from "../src/web/studio.js";
import { prepareContest } from "../src/web/contests.js";
import { Round } from "../src/round.js";
import { levels, normalizeProgress } from "../src/campaign.js";
import { SugarTin } from "../src/sugar-tin.js";

const canvas = document.querySelector("canvas");
const data = normalizeProgress(null);
const world = new WebWorld(canvas, null, data.settings);
const blank = document.createElement("canvas");
const cameras = {
  // eye, point of interest, vertical field of view, time (s)
  tutorial: [[3.85, 5.45, 9.85], [0, 1, -6], 34, 0.35],
  bridge: [[2.65, 2.1, 9.65], [0, 0.62, 2.3], 34, 0.39],
  light: [[-6.4, 2.62, -10.3], [-13.1, 2.54, -11.7], 32, 4.9],
  sugar: [[-0.1, 1.52, -1.65], [0.8, 0.67, -4.7], 28, 1.4],
  rope: [[-1.9, 1.8, -1.9], [4.1, 1, -6.1], 21, 0.38],
  run: [[0.75, 2.08, 4.1], [0, 1.36, -4.4], 41, 0.65],
  bonus: [[6.7, 8.8, 2], [0.8, 1.1, -11.9], 34, 2.3],
  hard: [[-8.4, 1.25, -8.6], [-4.4, 1, -11.4], 23, 1.65],
};
window.photograph = (id) => {
  let seed = 6745;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const level = levels[id];
  if (level.type === "trace") {
    const c = blank.getContext("2d");
    blank.width = canvas.width;
    blank.height = canvas.height;
    c.fillStyle = "#435b65";
    c.fillRect(0, 0, blank.width, blank.height);
    const tin = new SugarTin();
    c.scale(blank.width / 432, blank.height / 236);
    const layout = { x: 216, y: 117, r: 103 };
    tin.draw(c, layout, { x: 202, y: 141 }, 0, 0, true);
    return blank.toDataURL("image/webp", 0.91);
  }
  const [eye, point, fov, age] = cameras[level.type];
  world.simulationOnly = true;
  const round = new Round(
    level,
    world,
    { play() {} },
    data,
    blank,
    () => {},
    () => {},
  );
  prepareContest(round);
  if (level.type === "run") round.press(0, 0, 0);
  for (let t = 0; t < age; t += 1 / 30) {
    if (round.memory) {
      if (t < 0.1) round.memory.age = 3;
      if (round.memory.ready) round.memory.choose(round.memory.route[round.memory.step]);
      round.memory.tick(1 / 30);
      round.bridgeStep = round.memory.frame;
      world.update(1 / 30, round);
    } else round.update(1 / 30);
  }
  world.simulationOnly = false;
  for (const p of world.people) world.target(p, false);
  if (world.shoulder) world.shoulder.visible = level.type === "tutorial";
  for (const { line } of world.aimLines) line.visible = false;
  world.cam.position.set(...eye);
  world.cam.lookAt(...point);
  world.cam.fov = fov;
  world.cam.updateProjectionMatrix();
  world.render();
  return canvas.toDataURL("image/webp", 0.91);
};
