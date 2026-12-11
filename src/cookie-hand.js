import hand from "./characters/needle-hand.json" with { type: "json" };

let drawing;
function bytes(base64) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const value = base64.replace(/=+$/, "");
  const data = new Uint8Array(Math.floor(value.length * 3 / 4));
  let buffer = 0, bits = 0, index = 0;
  for (const character of value) {
    buffer = (buffer << 6) | alphabet.indexOf(character);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      data[index++] = (buffer >>> bits) & 255;
    }
  }
  return data;
}
function handCanvas() {
  if (drawing) return drawing;
  const canvas = document.createElement("canvas");
  canvas.width = hand.width;
  canvas.height = hand.height;
  const context = canvas.getContext("2d");
  const image = context.createImageData(hand.width, hand.height);
  const palette = bytes(hand.palette), pixels = bytes(hand.pixels);
  let cursor = 0, offset = 0;
  while (cursor < pixels.length) {
    const control = pixels[cursor++], count = (control & 127) + 1;
    const same = (control & 128) !== 0;
    const repeated = same ? pixels[cursor++] : 0;
    for (let j = 0; j < count; j++) {
      const color = (same ? repeated : pixels[cursor++]) * 4;
      image.data[offset++] = palette[color];
      image.data[offset++] = palette[color + 1];
      image.data[offset++] = palette[color + 2];
      image.data[offset++] = palette[color + 3];
    }
  }
  context.putImageData(image, 0, 0);
  drawing = canvas;
  return drawing;
}
export function drawCookieHand(ctx, layout, point, elapsed, pressure = 0) {
  const { x, y, r } = layout;
  const touch = Math.max(0, Math.min(1, Number(pressure) || 0));
  const reachX = Math.max(-1.2, Math.min(1.2, (point.x - x) / r));
  const reachY = Math.max(-1.2, Math.min(1.2, (point.y - y) / r));
  const twist = reachX * 0.12 - reachY * 0.08 + Math.sin(elapsed * 2.4) * (1 - touch) * 0.014;
  // Pin the steel point to the contact. The palm rotates and rises around it.
  const scale = (r * (2.06 + (1 - touch) * 0.06)) / hand.width;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(twist);
  ctx.scale(scale, scale);
  ctx.translate(-hand.tip[0], -hand.tip[1]);
  ctx.drawImage(handCanvas(), 0, 0, hand.width, hand.height);
  // Draw the uniform cuff in hand-local coordinates so the wrist stays covered during a turn.
  ctx.beginPath();
  ctx.moveTo(-1, 307);
  ctx.lineTo(103, 321);
  ctx.lineTo(58, 2200);
  ctx.lineTo(-370, 2200);
  ctx.closePath();
  ctx.fillStyle = "#236f63";
  ctx.fill();
  ctx.translate(50, 323);
  ctx.rotate(.14);
  ctx.fillStyle = "#174b43";
  ctx.fillRect(-60, -17, 120, 36);
  ctx.fillStyle = "#d9ddcc";
  ctx.fillRect(-60, -9, 120, 5);
  ctx.fillRect(-60, 1, 120, 5);
  ctx.restore();
}
