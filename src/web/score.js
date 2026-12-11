// Five original scores. Each cue has two sample-locked stems. The audio clock
// can keep them playing through a slow render, with no metronome on the UI thread.
const rate = 24000;
const arrangements = [
  {
    name: "检票口",
    bpm: 86,
    key: 50,
    roots: [0, -5, -2, -7, -4, -2, -5, -5],
    third: [4, 4, 3, 3, 3, 3, 4, 4],
    phrase: [
      12,
      null,
      16,
      19,
      null,
      21,
      19,
      null,
      14,
      null,
      null,
      9,
      12,
      null,
      7,
      null,
      9,
      12,
      null,
      16,
      14,
      null,
      12,
      null,
      7,
      null,
      9,
      null,
      4,
      null,
      null,
      null,
    ],
  },
  {
    name: "跳格子",
    bpm: 104,
    key: 50,
    roots: [0, 0, -2, -5, -7, -4, -2, -5],
    third: [3, 3, 4, 4, 3, 4, 4, 4],
    phrase: [
      12,
      null,
      19,
      15,
      null,
      14,
      null,
      7,
      12,
      null,
      10,
      null,
      7,
      null,
      null,
      null,
      10,
      null,
      17,
      null,
      15,
      14,
      null,
      12,
      7,
      null,
      9,
      null,
      13,
      null,
      null,
      null,
    ],
  },
  {
    name: "钟楼回声",
    bpm: 118,
    key: 48,
    roots: [0, -4, -2, -5, 0, 3, -4, -5],
    third: [3, 4, 4, 4, 3, 4, 4, 4],
    phrase: [
      7,
      12,
      null,
      15,
      null,
      14,
      null,
      10,
      8,
      null,
      7,
      3,
      null,
      null,
      12,
      null,
      10,
      null,
      14,
      17,
      null,
      15,
      14,
      null,
      7,
      null,
      11,
      null,
      null,
      8,
      7,
      null,
    ],
  },
  {
    name: "最后一圈",
    bpm: 136,
    key: 52,
    roots: [0, -2, -4, -5, 0, -7, -4, -5],
    third: [3, 4, 4, 4, 3, 3, 4, 4],
    phrase: [
      12,
      null,
      7,
      null,
      15,
      14,
      12,
      null,
      10,
      null,
      7,
      10,
      null,
      null,
      5,
      null,
      8,
      null,
      12,
      15,
      null,
      14,
      12,
      8,
      7,
      null,
      11,
      null,
      14,
      null,
      19,
      null,
    ],
  },
  {
    name: "零点来电",
    bpm: 96,
    key: 50,
    roots: [0, 0, -5, -5, -2, -2, -7, -7],
    third: [3, 3, 4, 4, 3, 3, 3, 3],
    phrase: [
      null,
      7,
      null,
      null,
      12,
      null,
      null,
      null,
      10,
      null,
      7,
      null,
      null,
      5,
      null,
      null,
      null,
      3,
      null,
      null,
      null,
      10,
      null,
      7,
      null,
      null,
      5,
      null,
      2,
      null,
      null,
      null,
    ],
  },
];
const bank = {};
function instrument(name) {
  if (bank[name]) return bank[name];
  const [duration, pitch] = {
    chime: [1.68, 72],
    pluck: [0.78, 60],
    bow: [3.6, 55],
    bass: [1.34, 36],
    drum: [0.45, 36],
    wood: [0.19, 67],
    brush: [0.17, 60],
  }[name];
  const buf = new Float32Array(Math.round(duration * rate));
  const step = 2 * Math.PI * 440 * Math.pow(2, (pitch - 69) / 12);
  const { sin, exp } = Math;
  let seed = 17,
    prev = 0;
  for (let i = 0; i < buf.length; i++) {
    const t = i / rate,
      a = t * step;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1,
      hiss = white - prev;
    prev = white;
    let v = 0;
    switch (name) {
      case "chime":
        v =
          (sin(a) +
            0.18 * sin(2.003 * a) +
            0.13 * sin(3.98 * a) * exp(-4 * t) +
            0.17 * sin(5.37 * a) * exp(-12 * t)) *
            exp(-3.45 * t) +
          0.035 * hiss * exp(-72 * t);
        break;
      case "pluck":
        v =
          (sin(a) +
            0.55 * sin(a * 2.004) * exp(-3 * t) +
            0.22 * sin(3.02 * a) +
            0.09 * sin(a * 5.04) * exp(-19 * t)) *
            exp(-7 * t) +
          white * 0.18 * exp(-55 * t);
        break;
      case "bow": {
        const bend = a + 0.19 * sin(32 * t);
        for (let n = 1; n <= 6; n++)
          v +=
            (sin(n * bend) +
              0.74 * sin(n * (bend * 1.005 + 0.37)) +
              0.67 * sin(n * (bend * 0.996 + 1.4))) /
            n ** 1.34;
        v *= 0.34 * (1 - exp(-7 * t)) * (0.87 + 0.13 * sin(t * 5.5));
        break;
      }
      case "bass":
        v =
          (sin(a) + 0.39 * sin(2 * a) + 0.15 * sin(3.01 * a) + 0.08 * sin(5 * a) * exp(-7 * t)) *
          exp(-2.7 * t);
        break;
      case "drum":
        v =
          (sin(2 * Math.PI * 58 * t + 4.4 * (1 - exp(-t * 119))) + 0.14 * white * exp(-t * 60)) *
          exp(-t * 12);
        break;
      case "wood":
        v = (sin(a * 1.8) + 0.58 * sin(a * 2.93) + 0.53 * white) * exp(-t * 34);
        break;
      case "brush":
        v = hiss * exp(-t * 39);
        break;
    }
    const attack = name === "bow" ? 0.08 : name === "bass" ? 0.009 : 0.0022;
    buf[i] = v * Math.min(1, t / attack, (duration - t) / 0.04);
  }
  return (bank[name] = { buf, pitch });
}

export const tracks = arrangements.map(({ name, bpm }) => ({ name, bpm }));
export function trackFor(level, stage) {
  if (!level) return 0;
  if (level.night || level.type === "signal") return 4;
  if (Number.isInteger(stage)) return 1 + Math.floor(stage / 3);
  return ["run", "rope", "trace"].includes(level.type)
    ? 1
    : ["bridge", "bonus", "hard"].includes(level.type)
      ? 3
      : 2;
}

export function renderTrack(id) {
  const song = arrangements[id];
  const tick = (rate * 30) / song.bpm;
  const length = Math.round(128 * tick);
  const bed = new Float32Array(length),
    pulse = new Float32Array(length);
  function note(track, pos, type, midi, level, beats = 8) {
    const { buf, pitch } = instrument(type);
    const speed = 2 ** (((midi ?? pitch) - pitch) / 12);
    const start = Math.round(pos * tick),
      frames = Math.floor(Math.min((buf.length - 1) / speed, beats * tick));
    const release = Math.min(frames * 0.36, type === "bow" ? rate * 0.32 : rate * 0.04);
    for (let i = 0; i < frames; i++) {
      const x = i * speed,
        j = Math.floor(x),
        f = x - j;
      const s = buf[j] + (buf[j + 1] - buf[j]) * f;
      track[(start + i) % length] += level * s * Math.min(1, (frames - i) / release);
    }
  }
  for (let bar = 0; bar < 16; bar++) {
    const p = bar * 8,
      root = song.key + song.roots[bar % 8],
      third = song.third[bar % 8];
    const chord = [root, root + third, root + 7, root + 12];
    note(bed, p, "bass", root - 12, 0.24, 6);
    if (bar % 2 === 1) note(bed, p + 5, "bass", root - 5, 0.13, 2.6);
    note(bed, p + 0.04, "bow", root + third, 0.103, 8.1);
    note(bed, p + 0.12, "bow", root + 7, 0.089, 8);
    for (let n = 0; n < 8; n++) {
      const at = p + n + (n % 2 ? 0.027 : 0),
        a = song.phrase[(p + n) % 32];
      const echo = bar % 8 >= 4;
      if (a !== null && !(bar === 15 && n > 3) && (id !== 4 || bar % 4 !== 3)) {
        const midi = song.key + a + (bar >= 8 && n === 0 ? 12 : 0);
        note(bed, at, echo || id === 4 ? "pluck" : "chime", midi, id === 4 ? 0.12 : echo ? 0.18 : 0.158);
        if (!echo && id !== 4) note(bed, at + 1.52, "chime", midi, 0.032);
      }
      if (id === 4 ? n === 0 || n === 5 : [0, 3, 6].includes(n) || (id === 3 && n % 2 === 0)) {
        const index = [0, 1, 2, 2, 1, 2, 1, 3][n];
        note(bed, at + 0.012, "pluck", chord[index], n === 0 ? 0.145 : 0.102, 2.6);
      }
      if (n === 0 || n === 4 || (id === 4 && n === 1) || (id === 3 && [3, 7].includes(n)))
        note(pulse, at, "drum", null, n % 4 ? 0.24 : 0.38);
      if (n === 2 || n === 6) note(pulse, at, "wood", n === 6 ? 64 : 67, 0.107);
      if (n % 2) note(pulse, at, "brush", 60 + (bar % 3), 0.068);
      if (n % 2 === 0) note(pulse, at, "pluck", chord[n === 6 ? 2 : 0] - 12, 0.142, 1.85);
    }
  }
  return { rate, bed, pulse };
}
