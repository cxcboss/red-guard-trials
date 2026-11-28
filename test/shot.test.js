import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { Round } from "../src/round.js";
import { advanceFlight, flightSpeed } from "../src/shot-camera.js";
import { contactAt } from "../src/contact.js";
import { breakPane } from "../src/glass.js";

test("the original three scaled seconds of flight last the same time on different displays", () => {
  assert.deepEqual([0, 0.25, 0.75, 1].map(flightSpeed), [0.05, 1, 1, 0.25]);
  for (const hz of [30, 60, 120]) {
    const flight = { progress: 0 };
    let wall = 0,
      game = 0;
    while (flight.progress < 1) {
      game += advanceFlight(flight, 1 / hz);
      wall += 1 / hz;
    }
    assert.ok(Math.abs(game - 3) < 1e-8);
    assert.ok(Math.abs(wall - 6.25) < 0.04);
  }
});

function shotRound(type = "tutorial") {
  const p = { target: true, dead: false, id: 147, g: new T.Group() };
  const sounds = [];
  const world = {
    people: [p],
    w: 540,
    h: 960,
    level: { type },
    aim: 1,
    cam: new T.PerspectiveCamera(),
    cross: () => ({ x: 270, y: 344 }),
    muzzle: () => new T.Vector3(0, 2, 4),
    contact: () => ({ zone: "head", person: p, point: new T.Vector3() }),
    target: (p, on) => {
      p.target = on;
    },
    project: () => ({ x: 270, y: 344 }),
    shotView: { begin() {}, stop() {} },
    pose() {},
    fireEffect() {},
    update() {},
  };
  const r = Object.assign(Object.create(Round.prototype), {
    world,
    level: { type, goal: 3, time: 0 },
    sound: { play: (s) => sounds.push(s) },
    data: { settings: { vibrate: false } },
    ammo: 3,
    maxAmmo: 3,
    firstHead: true,
    shots: 0,
    hits: 0,
    errors: 0,
    elapsed: 0,
    cool: 0,
    violators: new Set(),
    reloadDuration: 2.08,
    draw() {},
    ui() {},
  });
  return { r, p, w: world, sounds };
}
test("body hits preserve the first headshot and the shot settles once at impact", () => {
  const { r, p, w } = shotRound();
  const second = { ...p, id: 201, g: new T.Group() },
    third = { ...p, id: 310, g: new T.Group() };
  w.people.push(second, third);
  w.contact = () => ({ person: p, zone: "body", point: new T.Vector3() });
  r.fire();
  assert.equal(r.hits, 1);
  assert.equal(r.firstHead, true);
  r.cool = 0;
  w.contact = () => ({ person: second, zone: "head", point: new T.Vector3() });
  r.fire();
  assert.ok(r.cinematic);
  r.fire();
  assert.equal(r.shots, 2);
  assert.equal(r.hits, 1);
  assert.equal(second.dead, false);
  const before = r.cinematic.progress;
  r.cancel();
  assert.equal(r.cinematic.progress, before);
  for (let i = 0; i < 380 && r.cinematic; i++) r.update(1 / 60);
  assert.equal(r.cinematic, null);
  assert.equal(r.hits, 2);
  assert.equal(second.dead, true);
  r.cool = 0;
  w.contact = () => ({ person: third, zone: "head", point: new T.Vector3() });
  r.fire();
  assert.equal(r.cinematic, null);
  assert.equal(r.hits, 3);
  assert.ok(r.ending.win);
  assert.equal(shotRound().r.firstHead, true);
});
test("the hardcore and automatic-fire modes resolve head hits without a sniper camera", () => {
  for (const kind of ["hard", "bonus"]) {
    const { r } = shotRound(kind);
    r.fire();
    assert.equal(r.hits, 1);
    assert.ok(!r.cinematic);
  }
});

test("a real camera ray distinguishes a pane, its neighbour and the gap", () => {
  const cam = new T.PerspectiveCamera(35, 540 / 960, 0.04, 130);
  cam.position.set(3, 5, 8);
  cam.lookAt(0, 0, -4);
  cam.updateMatrixWorld();
  const panels = [-1.16, 1.16].map((x) => {
    const g = new T.Group();
    g.position.set(x, -0.14, -4);
    return g;
  });
  const w = { cam, w: 540, h: 960, tiles: panels, people: [] };
  function aim(x) {
    const point = new T.Vector3(x, -0.035, -4).project(cam);
    return contactAt(
      w,
      { x: (point.x + 1) * 270, y: (1 - point.y) * 480 },
      true,
    );
  }
  assert.equal(aim(-1.16).tile, 0);
  assert.equal(aim(1.16).tile, 1);
  assert.equal(aim(0), null);
  panels[0].visible = false;
  assert.equal(aim(-1.16), null);
});
test("shooting the weak pane drops its occupant, shooting the safe one ends the round", () => {
  for (const [tile, success] of [
    [0, true],
    [1, false],
  ]) {
    const { r, p, w } = shotRound("bridge");
    p.g.position.set(-1.16, 0, -4);
    w.tiles = [-1.16, 1.16].map((x) => {
      const g = new T.Group();
      g.position.set(x, -0.14, -4);
      return g;
    });
    w.shatter = () => {};
    r.bridgeStep = { ready: true, tile: 0 };
    let advanced = 0;
    r.nextBridge = () => advanced++;
    r.resolveShot(
      { zone: "glass", tile, point: w.tiles[tile].position.clone() },
      { x: 10, y: 20 },
    );
    assert.equal(w.tiles[tile].visible, false);
    assert.equal(Boolean(p.dropped), success);
    assert.equal(advanced, Number(success));
    if (!success) assert.equal(r.ending.win, false);
  }
});
test("each glass shard has a distinct mesh, outline, and velocity away from impact", () => {
  const group = new T.Group(),
    fx = [];
  breakPane(group, fx, 0, -0.14, 0, new T.Vector3(0.6, -0.035, 0.3));
  assert.equal(fx.length, 20);
  assert.equal(new Set(fx.map((f) => f.m.geometry)).size, 20);
  for (const f of fx)
    assert.ok(
      (f.m.position.x - 0.6) * f.vx + (f.m.position.z - 0.3) * f.vz > 0,
    );
});
