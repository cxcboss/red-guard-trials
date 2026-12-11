// Formation coordinates are in the web arena. Each pair is a foot position in X/Z.
const formations = {
  tutorial: [[-1.66, -7.02], [0.73, -7.71], [2.33, -6.26]],
  light: [
    [4.21, -8.83], [-9.17, -11.55], [0.84, -12.95], [8.75, -10.70], [10.67, -17.45],
    [5.25, -10.83], [-1.05, -16.14], [3.11, -15.33], [-4.44, -13.43], [1.12, -6.46],
    [-3.71, -8.94], [1.52, -9.27], [-5.11, -16.51], [-2.34, -12.63], [4.44, -17.13],
    [-7.24, -12.77], [-4.80, -11.03], [-1.99, -18.03], [6.54, -15.65], [-8.68, -13.89],
    [-1.78, -10.60], [11.10, -12.19], [7.52, -12.40], [0.14, -10.70], [-3.51, -14.51],
    [-0.21, -13.71], [7.66, -8.89], [-6.69, -15.02], [4.68, -13.44], [-7.11, -10.41],
    [4.18, -18.62], [9.83, -14.70], [1.47, -17.40],
  ],
  sugar: [
    [5.48, -8.27], [5.77, -5.99], [1.06, -4.44], [-4.82, -4.67], [-0.07, -5.98],
    [6.33, -11.57], [-1.44, -9.56], [-2.00, -5.49], [0.90, -7.26], [-5.68, -14.52],
    [-2.85, -8.35], [4.44, -4.89], [-3.34, -11.61], [-1.69, -11.71], [-2.38, -14.96],
    [-4.31, -9.39], [-0.20, -14.21], [3.39, -6.32],
  ],
  run: [
    [0.00, 2.00], [1.81, -6.69], [11.06, -5.89], [7.87, -4.51], [-10.06, -4.46],
    [-2.52, -3.58], [6.36, -6.10], [-2.96, -6.31], [1.06, 2.11], [2.63, -8.03],
    [-1.04, -2.47], [1.08, -1.73], [-10.85, -3.99], [9.55, -7.48], [-7.97, -1.44],
    [3.18, -0.86], [-3.90, -8.54], [-2.84, -1.44], [-4.03, -5.17], [9.87, -4.59],
    [-1.58, -0.34], [-0.36, -9.01], [-12.81, -7.62], [-6.87, -6.12], [-3.35, 1.07],
    [-3.06, -8.07], [-14.76, -2.87], [-5.14, -7.26], [-0.05, -4.02], [-9.68, -1.39],
    [7.91, -0.55], [-7.29, -8.07], [-7.95, -7.64], [6.70, -5.01], [-5.45, 0.33],
    [2.83, -4.43], [4.60, -2.57], [6.21, 0.76], [-0.41, -6.75], [3.78, -3.55],
    [4.72, -0.39], [-1.13, -5.69], [-3.25, -2.59], [-1.16, 1.30], [1.62, -0.59],
    [4.47, -5.51], [-7.41, -4.12], [1.59, -3.30], [-11.19, -2.98], [1.77, 0.70],
    [9.04, -2.26], [1.09, -5.16], [-2.32, -10.17], [-11.71, -1.13], [-5.90, -2.53],
  ],
  bonus: [
    [-2.05, -8.24], [-5.95, -13.96], [-5.63, -19.52], [8.66, -12.88], [-0.57, -19.48],
    [3.71, -12.72], [1.05, -8.60], [-8.54, -11.24], [6.43, -9.25], [0.17, -6.84],
    [-4.02, -8.00], [2.87, -15.80], [-3.15, -6.20], [-7.35, -7.36], [-3.40, -12.30],
    [6.69, -12.64], [-5.77, -12.28], [1.10, -11.29], [-1.32, -10.10], [-3.52, -15.00],
    [-0.73, -16.24], [2.48, -11.56], [4.54, -7.61],
  ],
  hard: [
    [-3.18, -11.91], [10.32, -17.94], [6.51, -9.97], [1.52, -18.43], [-4.66, -17.85],
    [10.75, -12.68], [1.17, -9.76], [4.33, -13.93], [-6.96, -14.65], [0.45, -15.15],
    [7.17, -14.52], [9.31, -9.88], [-4.20, -14.93], [4.09, -17.62], [-1.19, -17.22],
    [-4.06, -9.44], [9.38, -15.24], [7.35, -12.22], [2.62, -12.40], [-1.08, -9.57],
    [4.90, -11.32], [-5.67, -13.17], [3.64, -15.78], [6.19, -16.14], [-2.42, -14.43],
    [-0.21, -11.19], [1.89, -14.16], [-5.53, -15.92], [-0.35, -13.71], [-1.82, -12.77],
    [3.11, -10.88], [-3.11, -15.78], [-4.44, -12.22],
  ],
};

// The two elevated guard views face across the yard. Lower X is on the finish side.
export function finishLineX(kind, z) {
  return kind === "hard" ? -12.35 + 0.09 * (z + 11) : -12.05 + 0.075 * (z + 11);
}

export const bridgeRows = 9;
const bridgeStartZ = -20.6;
const bridgeStride = 3.08;

export function bridgePanel(row, lane) {
  return { x: lane ? 1.16 : -1.16, z: bridgeStartZ + row * bridgeStride, tile: row * 2 + lane };
}
export function bridgeQueue(position = 0) {
  return [0, bridgeStartZ - 2.9 - Math.max(0, position) * 0.98];
}
export function contestantSpawns(kind, count) {
  if (kind === "bridge") return Array.from({ length: bridgeRows }, (_, i) => bridgeQueue(i));
  if (kind === "rope") {
    const positions = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) positions.push([side * (2.35 + i * 0.89), -6 + side * (i % 2 ? 0.35 : -0.35)]);
    }
    return positions;
  }
  const positions = formations[kind] || [];
  const length = count ?? (kind === "hard" ? 5 : positions.length);
  return positions.slice(0, length);
}
export function makeBridgePlan(random = Math.random) {
  const lanes = Array.from({ length: bridgeRows }, () => random() < 0.5 ? 0 : 1);
  // Two safe discoveries precede the seven weak panes in the observed first bridge.
  // Survivors cross the safe partner of each pane the previous contestants broke.
  const stops = [2, 3, 4, 5, 6, 7, 8, null, null];
  return { lanes, stops };
}
export function bridgeFrame(plan, contestant, age) {
  const stop = plan.stops[contestant];
  const escapes = stop == null;
  const finalRow = escapes ? bridgeRows : stop;
  const hopTime = 29 / 30;
  const elapsed = Math.max(0, age - 0.18);
  const row = Math.min(finalRow, Math.floor(elapsed / hopTime));
  const fraction = Math.min(1, Math.max(0, elapsed / hopTime - row));
  const landed = elapsed >= (finalRow + 1) * hopTime;
  const active = !escapes && row === stop;
  const destination = row === bridgeRows
    ? { x: (contestant % 2 ? 1 : -1) * 0.65, z: bridgeStartZ + bridgeRows * bridgeStride - 0.65, tile: -1 }
    : bridgePanel(row, active ? 1 - plan.lanes[row] : plan.lanes[row]);
  const from = row ? bridgePanel(row - 1, plan.lanes[row - 1]) : { x: 0, z: bridgeQueue()[1] };
  // Compress the knees before takeoff and hold the landing briefly before the next hop.
  const jump = Math.min(1, Math.max(0, (fraction - 0.21) / 0.59));
  const travel = jump * jump * (3 - 2 * jump);
  const fromHeight = row === 0 ? 0.0405 : -0.035;
  const toHeight = row === bridgeRows ? 0 : -0.035;
  return {
    x: from.x + (destination.x - from.x) * travel,
    z: from.z + (destination.z - from.z) * travel,
    y: 4 * 0.79 * jump * (1 - jump),
    surfaceY: fromHeight + (toHeight - fromHeight) * travel,
    phase: fraction,
    heading: Math.atan2(destination.x - from.x, destination.z - from.z),
    tile: destination.tile,
    row,
    jump,
    ready: active && landed,
    escaped: escapes && landed,
  };
}

// In the Android build the playable tin contains a five-pointed star with rounded tips.
export function cookiePath(pattern=0) {
  if(pattern===1 || pattern===2) {
    const path=Array.from({length:100},(_,i)=>{
      const t=i*Math.PI/50;
      const r=pattern===1 ? .73+.145*Math.cos(6*t):.84/Math.pow(Math.abs(Math.cos(t))**5+Math.abs(Math.sin(t))**5,.2);
      const angle=t-Math.PI/2;
      return [r*Math.cos(angle),r*Math.sin(angle)];
    });
    path.push(path[0]);return path;
  }
  const corners = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? 0.58 : 1;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const round = corners.map((point, i) => ({
    point,
    before: between(point, corners[(i + 9) % 10], 0.24),
    after: between(point, corners[(i + 1) % 10], 0.24),
  }));
  const path = [];
  for (let i = 0; i < round.length; i++) {
    const { point, before, after } = round[i];
    for (let j = 0; j < 4; j++) {
      const t = j / 4;
      path.push(between(between(before, point, t), between(point, after, t), t));
    }
    for (let j = 0; j < 6; j++) path.push(between(after, round[(i + 1) % 10].before, j / 6));
  }
  // Start at the center of the first rounded point, independent of the touch anchor.
  const fromTip = path.slice(2).concat(path.slice(0, 2));
  fromTip.push(fromTip[0]);
  return fromTip;
}

// Resolve overlapping body footprints after navigation. Stopped contestants keep their mark.
export function separateRunners(people, fixed) {
  const clearance = 0.57;
  for (let pass = 0; pass < 3; pass++) {
    let adjusted = false;
    for (let i = 0; i < people.length; i++) {
      const a = people[i];
      if (a.dropped) continue;
      for (let j = i + 1; j < people.length; j++) {
        const b = people[j];
        if (b.dropped) continue;
        const pa = a.g.position, pb = b.g.position;
        const dx = pa.x - pb.x, dz = pa.z - pb.z;
        const squared = dx * dx + dz * dz;
        if (squared >= clearance * clearance) continue;
        const moveA = a.canSidestep && !a.dead && a !== fixed;
        const moveB = b.canSidestep && !b.dead && b !== fixed;
        if (!moveA && !moveB) continue;
        const distance = Math.sqrt(squared);
        const shift = (clearance - distance) / (moveA && moveB ? 2 : 1);
        const x = distance ? dx / distance : 1;
        const z = distance ? dz / distance : 0;
        if (moveA) { pa.x += x * shift; pa.z += z * shift; }
        if (moveB) { pb.x -= x * shift; pb.z -= z * shift; }
        adjusted = true;
      }
    }
    if (!adjusted) break;
  }
}
