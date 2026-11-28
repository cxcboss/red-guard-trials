import { cookiePath } from "./staging.js";
import { drawCookieHand } from "./cookie-hand.js";

const outline = cookiePath(),
  pointsPerPiece = (outline.length - 1) / 5;
const checkpointIndices = [3, 6, 10, 14, 17];
const tau = 2 * Math.PI;
let baked;

function trace(ctx, points, from = 0, to = points.length - 1) {
  ctx.beginPath();
  ctx.moveTo(...points[from]);
  for (let i = from + 1; i <= to; i++) ctx.lineTo(...points[i]);
}
function edge(ctx, part, radius) {
  const first = part * pointsPerPiece,
    last = first + pointsPerPiece;
  trace(ctx, outline, first, last);
  const end = -Math.PI / 2 + ((part + 1) * tau) / 5;
  ctx.arc(0, 0, radius, end, end - tau / 5, true);
  ctx.closePath();
}
function toastedSugar() {
  if (baked) return baked;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 384;
  const c = cv.getContext("2d"),
    data = c.createImageData(384, 384);
  let seed = 4193;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const lattice = Array.from({ length: 64 * 64 }, random);
  const noise = (x, y) => {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    const u = x - ix,
      v = y - iy,
      at = (i, j) => lattice[((j + 64) % 64) * 64 + ((i + 64) % 64)];
    return (
      (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) +
      (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v
    );
  };
  for (let y = 0; y < 384; y++)
    for (let x = 0; x < 384; x++) {
      const i = (y * 384 + x) * 4,
        rad = Math.hypot(x - 192, y - 192) / 190;
      const grain = random(),
        marbling = noise(x / 28, y / 28) + 0.56 * noise(x / 6, y / 6) - 0.78;
      const toast = Math.max(0, rad - 0.76) * 120;
      const glow = marbling * 43 + grain * 13 - toast + (192 - y) * 0.039;
      data.data[i] = 239 + glow * 0.54;
      data.data[i + 1] = 177 + glow;
      data.data[i + 2] = 91 + glow * 0.94;
      data.data[i + 3] = rad < 1 ? 255 : 0;
    }
  c.putImageData(data, 0, 0);
  for (let i = 0; i < 1150; i++) {
    const a = random() * tau,
      d = 185 * Math.sqrt(random()),
      radius = 0.36 + random() ** 3 * 1.8;
    const x = 192 + Math.cos(a) * d,
      y = 192 + Math.sin(a) * d;
    c.fillStyle = "rgba(137,73,29,0.26)";
    c.beginPath();
    c.ellipse(x, y, radius * 1.28, radius * 0.74, a, 0, tau);
    c.fill();
    c.fillStyle = "rgba(255,224,147,0.6)";
    c.fillRect(x - radius * 0.48, y + radius * 0.44, radius, 0.65);
  }
  baked = cv;
  return cv;
}
export class SugarTin {
  constructor() {
    this.pieces = Array.from({ length: 5 }, (_, i) => ({
      points: checkpointIndices.map((n) => outline[i * pointsPerPiece + n]),
      touched: new Set(),
      looseAt: null,
    }));
    this.count = 0;
  }
  get complete() {
    return this.count === 25;
  }
  scratch(from, to, layout, time) {
    const normal = (p) => [
      (p.x - layout.x) / layout.r,
      (p.y - layout.y) / layout.r,
    ];
    const [ax, ay] = normal(from),
      [bx, by] = normal(to),
      dx = bx - ax,
      dy = by - ay;
    const length = dx * dx + dy * dy;
    const before = this.count;
    for (const part of this.pieces) {
      if (part.looseAt !== null) continue;
      part.points.forEach(([x, y], i) => {
        if (part.touched.has(i)) return;
        const t = length
          ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length))
          : 0;
        if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < 0.115) {
          part.touched.add(i);
          this.count++;
        }
      });
      if (part.touched.size === 5) part.looseAt = time;
    }
    return this.count - before;
  }
  inside(point, layout) {
    const x = (point.x - layout.x) / layout.r,
      y = (point.y - layout.y) / layout.r;
    // Use the star's actual boundary. Leave the scored groove outside the contact area.
    let inside = false;
    for (let i = 0, j = outline.length - 2; i < outline.length - 1; j = i++) {
      const [xi, yi] = outline[i],
        [xj, yj] = outline[j];
      if (
        yi > y / 0.85 !== yj > y / 0.85 &&
        x / 0.85 < ((xj - xi) * (y / 0.85 - yi)) / (yj - yi) + xi
      )
        inside = !inside;
    }
    return inside;
  }
  hintPoint(layout) {
    const piece = this.pieces.find((p) => p.touched.size < 5);
    const i = piece?.points.findIndex((_, n) => !piece.touched.has(n)) ?? 0;
    const point = piece?.points[i] ?? outline[0];
    return {
      x: layout.x + point[0] * layout.r,
      y: layout.y + point[1] * layout.r,
    };
  }
  draw(ctx, layout, point, elapsed, pressure) {
    const { x, y, r } = layout;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r);
    const disc = (rad, paint) => {
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, tau);
      ctx.fillStyle = paint;
      ctx.fill();
    };
    const metal = ctx.createLinearGradient(-2, -2, 1.5, 2.4);
    for (const [v, c] of [
      [0, "#807b68"],
      [0.17, "#fff9d8"],
      [0.44, "#a49b7f"],
      [0.68, "#f2e9d4"],
      [0.86, "#978e77"],
      [1, "#ddd2ae"],
    ])
      metal.addColorStop(v, c);
    disc(2.25, metal);
    disc(2.19, "#665e48");
    disc(2.16, metal);
    const texture = toastedSugar();
    ctx.drawImage(texture, -2.11, -2.11, 4.22, 4.22);
    const seam = (width, col) => {
      trace(ctx, outline);
      ctx.lineJoin = "round";
      ctx.strokeStyle = col;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    seam(0.032, "#98591f");
    seam(0.011, "#d28a41");
    this.pieces.forEach((part, i) => {
      if (part.looseAt === null) return;
      edge(ctx, i, 2.09);
      ctx.fillStyle = metal;
      ctx.fill();
      const t = Math.min(1, (elapsed - part.looseAt) / 0.48);
      if (t < 1) {
        const angle = -Math.PI / 2 + ((i + 0.5) * tau) / 5;
        ctx.save();
        ctx.translate(Math.cos(angle) * t * 2, Math.sin(angle) * t * 2);
        ctx.globalAlpha = 1 - t;
        edge(ctx, i, 2.09);
        ctx.clip();
        ctx.drawImage(texture, -2.11, -2.11, 4.22, 4.22);
        ctx.restore();
      }
    });
    ctx.restore();
    drawCookieHand(
      ctx,
      layout,
      point || { x: x + 0.22 * r, y: y + 0.12 * r },
      elapsed,
      Math.min(1, pressure / 3),
    );
  }
}
