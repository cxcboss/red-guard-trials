import * as T from "three";
import guardClothing from "./guard-tailoring.json" with { type: "json" };
import runnerClothing from "./runner-tailoring.json" with { type: "json" };
import maleHead from "./male-portrait.json" with { type: "json" };
import femaleHead from "./female-portrait.json" with { type: "json" };
import dollHair from "./doll-hair.json" with { type: "json" };
import handShape from "./hands.json" with { type: "json" };
import { wardrobe as uniforms } from "../uniforms.js";

// Body surfaces, hair, wardrobe shaders and animation are authored for this game.
// Head / hand topology is fitted from the CC0 MakeHuman core mesh. Sources and file layout are in SOURCES.md.
const geometries = new Map();
const materials = new Map();
const smooth = T.MathUtils.smoothstep;

// Joint positions use stature as the unit. Each arm's bind pose is straight out to its side.
export const bones = [
  ["pelvis", -1, 0, 0.492, -0.004],
  ["spine", 0, 0, 0.576, -0.009],
  ["chest", 1, 0, 0.697, -0.009],
  ["neck", 2, 0, 0.811, -0.002],
  ["head", 3, 0, 0.852, 0.003],
];
for (const [prefix, s] of [
  ["left", 1],
  ["right", -1],
]) {
  const i = bones.length;
  bones.push(
    [prefix + "Clavicle", 2, s * 0.044, 0.756, -0.007],
    [prefix + "Arm", i, s * 0.108, 0.768, -0.01],
    [prefix + "Forearm", i + 1, s * 0.261, 0.759, -0.016],
    [prefix + "Hand", i + 2, s * 0.405, 0.751, -0.002],
    [prefix + "Thigh", 0, s * 0.061, 0.488, -0.005],
    [prefix + "Shin", i + 4, s * 0.062, 0.264, -0.002],
    [prefix + "Foot", i + 5, s * 0.061, 0.08, -0.018],
  );
}

const alphabetCodes = new Uint8Array(128);
for (const [i, ch] of Array.from(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
).entries())
  alphabetCodes[ch.charCodeAt(0)] = i;
function decode(base64, View) {
  const end = base64.indexOf("="),
    length = end < 0 ? base64.length : end;
  const bytes = new Uint8Array(Math.floor((length * 3) / 4));
  let bits = 0,
    count = 0,
    n = 0;
  for (let i = 0; i < length; i++) {
    bits = (bits << 6) | alphabetCodes[base64.charCodeAt(i)];
    count += 6;
    if (count >= 8) {
      count -= 8;
      bytes[n++] = (bits >> count) & 255;
    }
  }
  return new View(bytes.buffer);
}
function influences(x, y, zone) {
  const one = (index) => [[index, 1]];
  const pair = (a, b, t) => [
    [a, 1 - t],
    [b, t],
  ];
  const arm = x >= 0 ? 5 : 12,
    a = Math.abs(x);
  if (zone === 11 || zone === 12 || zone === 15) return one(0);
  if (zone === 14) return one(arm + 6);
  if (zone === 16) zone = 2;
  if (zone === 17 || zone === 18) zone = 1;
  if (zone === 5) return one(arm + 3);
  if (zone >= 7) return one(4);
  if (zone === 6) return pair(3, 4, smooth(y, 0.827, 0.868));
  if (zone === 4) return pair(2, 4, smooth(y, 0.797, 0.845));
  if (zone === 3) return [[arm + 6, 1]];
  if (zone === 2) {
    if (y > 0.425) return pair(0, arm + 4, 1 - smooth(y, 0.425, 0.521));
    if (y > 0.178) return pair(arm + 5, arm + 4, smooth(y, 0.208, 0.305));
    return pair(arm + 6, arm + 5, smooth(y, 0.069, 0.116));
  }
  // Blend clavicle and chest across the armhole; the armpit follows both under arm raise.
  if ((a > 0.079 && y > 0.7) || a > 0.129) {
    if (a > 0.36) return pair(arm + 2, arm + 3, smooth(a, 0.375, 0.413));
    if (a > 0.187) return pair(arm + 1, arm + 2, smooth(a, 0.222, 0.294));
    const rise = smooth(y, 0.68, 0.757);
    const upper =
      smooth(a, 0.078, 0.159) * Math.max(rise, smooth(a, 0.107, 0.136));
    const clav = rise * (1 - upper) * smooth(a, 0.066, 0.112);
    return [
      [2, 1 - upper - clav],
      [arm, clav],
      [arm + 1, upper],
    ];
  }
  if (y > 0.69) return pair(2, 3, smooth(y, 0.801, 0.846) * 0.78);
  if (y > 0.546) return pair(1, 2, smooth(y, 0.583, 0.681));
  return pair(0, 1, smooth(y, 0.5, 0.566));
}
function diskMask(lod) {
  const v = [],
    f = [],
    nr = lod === 2 ? 4 : lod === 1 ? 8 : 15,
    na = lod === 2 ? 16 : lod === 1 ? 32 : 56;
  // The rolled edge and its recessed gasket have their own silhouette in profile.
  const rings = Array.from({ length: nr + 1 }, (_, i) => [0.91 * i / nr, 0]);
  rings.push([0.928, -0.0008], [0.952, 0.0018], [0.98, 0.0034], [1.013, 0.0017], [1.035, -0.0025], [1.035, -.023]);
  for (const [j, [radius, lip]] of rings.entries()) {
    for (let i = 0; i < na; i++) {
      const angle = (i * Math.PI * 2) / na;
      const yy = Math.cos(angle) * radius;
      const x = Math.sin(angle) * radius * (0.0575 + 0.006 * yy);
      const y = 0.912 + yy * 0.071;
      const jaw = smooth(-yy, 0.16, 0.68);
      const z = 0.087 - 0.041 * radius ** 1.85 + lip + 0.002 * yy
        - 0.004 * jaw - 0.003 * Math.exp(-(((yy + 0.19 - Math.abs(x) * 2) / 0.044) ** 2));
      v.push(x, y, z);
      if (j + 1 < rings.length) {
        const q = j * na + i, k = j * na + ((i + 1) % na);
        f.push(q, k, q + na, k, k + na, q + na);
      }
    }
  }
  return { v, t: f, sections: [[10, 0, v.length / 3]] };
}
const accessoryCache = new Map();
function tailoringDetails(kind, lod) {
  const key = kind + lod;
  if (accessoryCache.has(key)) return accessoryCache.get(key);
  const result = [],
    guard = kind === "guard";
  function part(region, v, t) {
    result.push({ v, t, sections: [[region, 0, v.length / 3]] });
  }
  if (kind === "runner") {
    // The front dips below the throat, leaving space under the chin on a landing.
    const v=[], faces=[], n=lod===2 ? 12 : 32;
    for(const [y,rx,rz] of [[.788,.059,.055],[.814,.05,.048],[.846,.043,.041],[.848,.041,.039],[.843,.038,.037],[.807,.039,.039]]){
      for(let i=0;i<n;i++){
        const t=i*Math.PI*2/n;
        v.push(Math.sin(t)*rx,y-.014*Math.max(0,Math.cos(t)),Math.cos(t)*rz-.008);
        const u=v.length/3-1,b=u-i+(i+1)%n;
        if(u>=n)faces.push(u-n,b-n,u,b-n,b,u);
      }
    }
    part(1,v,faces);
  }
  // A shaped strap wraps all the way round the waist, with a separate metal clasp at the centre.
  if (guard) {
    const vertices = [],
      triangles = [],
      segments = lod === 2 ? 16 : 48;
    for (const [height, wx, wz] of [
      [0.494, 0.104, 0.083],
      [0.496, 0.111, 0.088],
      [0.515, 0.111, 0.090],
      [0.517, 0.104, 0.083],
    ]) {
      for (let i = 0; i < segments; i++) {
        const a = (i * Math.PI * 2) / segments;
        vertices.push(
          Math.sin(a) * wx,
          height + 0.0012 * Math.cos(a * 2 + 0.3),
          0.004 + Math.cos(a) * wz,
        );
        const k = vertices.length / 3 - 1,
          n = k - i + ((i + 1) % segments);
        if (k >= segments)
          triangles.push(k - segments, n - segments, k, n - segments, n, k);
      }
    }
    part(11, vertices, triangles);
  }
  if (lod !== 2) {
    function addRegion(region, geo, x = 0, y = 0, z = 0, ry = 0, rz = 0) {
      const m = new T.Matrix4().makeRotationFromEuler(
        new T.Euler(0, ry, rz, "YXZ"),
      );
      m.setPosition(x, y, z);
      geo.applyMatrix4(m);
      const pos = geo.attributes.position.array;
      part(
        region,
        Array.from(pos),
        geo.index
          ? Array.from(geo.index.array)
          : Array.from({ length: pos.length / 3 }, (_, i) => i),
      );
      geo.dispose();
    }
    if (guard) {
      addRegion(
        12,
        new T.BoxGeometry(0.022, 0.013, 0.004),
        -0.002,
        0.506,
        0.095,
      );
      addRegion(
        11,
        new T.BoxGeometry(0.011, 0.006, 0.005),
        -0.002,
        0.506,
        0.097,
      );
      for (const angle of [-2.72, -1.71, -0.67, 0.61, 1.74, 2.71]) {
        addRegion(
          15,
          new T.BoxGeometry(0.012, 0.024, 0.005),
          0.113 * Math.sin(angle),
          0.507,
          0.004 + 0.091 * Math.cos(angle),
          angle,
        );
      }
      // A low-profile cargo flap angles with the outer thigh.
      for (const s of [-1, 1]) {
        addRegion(
          16,
          new T.BoxGeometry(0.006, 0.026, 0.061),
          s * 0.108,
          0.394,
          -0.003,
        );
        addRegion(
          16,
          new T.BoxGeometry(0.008, 0.009, 0.062),
          s * 0.111,
          0.404,
          -0.003,
        );
      }
    }
    function line(region, vertices, radius) {
      const path = new T.CatmullRomCurve3(
        vertices.map((v) => new T.Vector3(...v)),
      );
      addRegion(
        region,
        new T.TubeGeometry(path, vertices.length * 2, radius, 4, false),
      );
    }
    if (guard && lod === 0) {
      const coat = unpack(guardClothing, 0);
      const [, start, count] = coat.sections[0];
      // Sample the front triangle at the stitching point so the trim follows the garment.
      function fabricDepth(x, y) {
        let front = -Infinity;
        for (let i = 0; i < coat.t.length; i += 3) {
          const a = coat.t[i], b = coat.t[i + 1], c = coat.t[i + 2];
          if (a < start || a >= start + count) continue;
          const v = coat.v;
          const ax = v[a*3], ay = v[a*3+1];
          const bx = v[b*3], by = v[b*3+1];
          const cx = v[c*3], cy = v[c*3+1];
          if (x < Math.min(ax,bx,cx) || x > Math.max(ax,bx,cx) || y < Math.min(ay,by,cy) || y > Math.max(ay,by,cy)) continue;
          const den = (by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
          if (Math.abs(den) < 1e-10) continue;
          const u = ((by-cy)*(x-cx)+(cx-bx)*(y-cy))/den;
          const w = ((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/den;
          if (u >= 0 && w >= 0 && u+w <= 1)
            front = Math.max(front,u*v[a*3+2]+w*v[b*3+2]+(1-u-w)*v[c*3+2]);
        }
        return front;
      }
      for (const side of [-1, 1]) {
        const flap = [], faces = [];
        for (let j = 0; j <= 4; j++) {
          for (let i = 0; i <= 8; i++) {
            const u = i/8, v = j/4;
            const x = side * (.024 + u*.057);
            const y = .722 - u*.010 - v*(.012+.009*Math.sin(u*Math.PI));
            const thickness = .001 + .0027 * Math.sin(u*Math.PI) * v;
            flap.push(x,y,fabricDepth(x,y)+thickness);
            if (i && j) {
              const n = j*9+i;
              if (side > 0) faces.push(n-10,n,n-9,n-10,n-1,n);
              else faces.push(n-10,n-9,n,n-10,n,n-1);
            }
          }
        }
        part(17,flap,faces);
        const x = side*.053, y = .704;
        addRegion(18,new T.SphereGeometry(.0023,8,5),x,y,fabricDepth(x,y)+.0031);
      }
      const track = [];
      for (let i = 0; i <= 24; i++) {
        const y = .529 + i*.0116;
        track.push([0,y,fabricDepth(0,y)+.001]);
      }
      line(17,track,.0023);
      const y = .768, z = fabricDepth(0,y);
      line(18,[[0,y+.004,z+.002],[.003,y-.004,z+.005],[.003,y-.013,z+.006],[-.002,y-.013,z+.006],[-.002,y-.004,z+.005],[0,y+.004,z+.002]],.0011);
    }
    if (lod === 0) {
      // Raised woven shoelaces and eyelet rows sit over the actual sloping vamp.
      for (const s of [-1, 1]) {
        const cx = s * 0.061;
        for (let k = 0; k < 4; k++) {
          const z = -0.012 + k * 0.011,
            y = (guard ? 0.089 : 0.078) - k * (guard ? 0.0076 : 0.0042);
          for (const a of [-1, 1])
            line(
              14,
              [
                [cx + a * 0.016, y - 0.003, z],
                [cx + a * 0.002, y + 0.002, z + 0.005],
                [cx - a * 0.013, y - 0.004, z + 0.012],
              ],
              guard ? 0.0016 : 0.00135,
            );
        }
      }
    }
  }
  accessoryCache.set(key, result);
  return result;
}
const decoded = new WeakMap();
function unpack(data, low, withoutHair = false) {
  const d = low === 2 ? data.distant : low ? data.lod : data;
  if (decoded.has(d) && !withoutHair) return decoded.get(d);
  const part = {
    v: Float32Array.from(decode(d.vertices, Int16Array), (n) => n / 24000),
    t: decode(d.triangles, Uint16Array),
    sections: d.sections,
    colors: d.colors ? decode(d.colors, Uint8Array) : null,
  };
  if (withoutHair) {
    const [, start, n] = d.sections.find((section) => section[0] === 8);
    part.t = part.t.filter((i) => i < start || i >= start + n);
  } else decoded.set(d, part);
  return part;
}
const tempColor = new T.Color();
function shadeColor(palette, light, target, offset) {
  target[offset] = palette.r * light;
  target[offset + 1] = palette.g * light;
  target[offset + 2] = palette.b * light;
}
function geometry(kind, variant, low = false, podium=false) {
  const key = [kind, variant, Number(low),podium].join("/");
  if (geometries.has(key)) return geometries.get(key);
  const isGuard = kind === "guard",
    isHead = kind === "doll";
  const female = isHead || variant % 2 === 1;
  const cloth = isGuard ? guardClothing : runnerClothing;
  const parts = isHead
    ? [unpack(femaleHead, low, true), unpack(dollHair, low)]
    : [
        unpack(cloth, low),
        unpack(handShape, low),
        isGuard ? diskMask(low) : unpack(female ? femaleHead : maleHead, low),
        ...tailoringDetails(kind, low),
      ];
  const count = parts.reduce((n, p) => n + p.v.length / 3, 0);
  const positions = new Float32Array(count * 3),
    color = new Float32Array(count * 3),
    index = new Uint16Array(parts.reduce((n, p) => n + p.t.length, 0)),
    zone = new Uint8Array(count),
    joints = new Uint16Array(count * 4),
    weights = new Float32Array(count * 4);
  const handFlex =
    kind === "runner" && !low ? new Float32Array(count * 3) : null;
  const uniform = uniforms[variant] || uniforms[0];
  const palette = (
    isGuard
      ? [
          "#fff",
          uniform.coat,
          uniform.trousers || uniform.coat,
          "#24242b",
          uniform.hood || uniform.coat,
          "#292731",
        ]
      : [
          "#fff",
          variant % 3 === 0 ? "#1d9280" : "#178b7c",
          variant % 3 === 0 ? "#148572" : "#147d70",
          "#ece9da",
          "#fff",
          "#ddb18e",
        ]
  ).map((c) => new T.Color(c));
  // Foreground accents are part of the skinned body and share its single draw call.
  palette[11] = new T.Color("#352632");
  palette[12] = new T.Color("#71656b");
  palette[17] = new T.Color(isGuard ? uniform.coat : "#28685c").multiplyScalar(.64);
  palette[18] = new T.Color("#767679");
  palette[14] = new T.Color(isGuard ? "#4e4b52" : "#c0c3b4");
  palette[15] = new T.Color(isGuard ? uniform.coat : "#327368");
  palette[15].multiplyScalar(0.67);
  palette[16] = palette[15].clone().multiplyScalar(1.12);
  const tone = [1, 0.96, 0.88, 1.03][variant % 4];
  let o = 0,
    io = 0;
  for (const p of parts) {
    for (let j = 0; j < p.t.length; j++) index[io++] = o + p.t[j];
    for (const [type, start, length] of p.sections)
      for (let j = start; j < start + length; j++) {
        const vi = o + j,
          vo = vi * 3;
        let x = p.v[j * 3],
          y = p.v[j * 3 + 1],
          z = p.v[j * 3 + 2];
        zone[vi] = type;
        const side = x < 0 ? -1 : 1,
          absolute = Math.abs(x);
        // The top of the trousers sits inside the jacket at every LOD.
        // Taper only the covered section so the hips keep their silhouette.
        if(type===2){
          const tuck=smooth(y,isGuard?.456:.43,.506);
          x*=1-.14*tuck;
          z*=1-.16*tuck;
        }else if(type===1&&kind==="runner"&&y<.57){
          const hem=1-smooth(y,.486,.567);
          x*=1+.126*hem;
          z*=1+(z<0?.21:.04)*hem;
        }
        if (type === 5) {
          const digit = Math.max(0, absolute - 0.451),
            maxAngle = isGuard ? (podium ? .94 : 2.45) : 0.61;
          if (digit > 0) {
            const r = 0.054 / maxAngle,
              a = digit / r;
            if (handFlex) {
              const radius = 0.054 / 2.28,
                flex = digit / radius;
              handFlex[vo] = side * (Math.sin(flex) * (radius+y-.751) - Math.sin(a) * (r+y-.751));
              handFlex[vo + 1] =
                (r+y-.751) * (1 - Math.cos(a)) - (radius+y-.751) * (1 - Math.cos(flex));
            }
            // Rotate the finger cross section with the bend to preserve volume at the knuckles.
            const depth = y-.751;
            x = (0.451 + Math.sin(a) * (r+depth)) * side;
            y -= (r+depth) * (1 - Math.cos(a));
          }
          if (isGuard) {
            y = 0.751 + (y - 0.751) * 1.14;
            z = -0.002 + (z + 0.002) * 1.1;
          }
        }
        if(kind==="runner" && type===8) {
          // Fit the hairline to the nape, keeping the brow and temples in place.
          const nape = (1-smooth(z,-.028,.012)) * (1-smooth(y,.885,.968));
          if(!female){
            y-= nape*(variant===0?.022:.014);
            z-= .002*nape;
          } else {
            y+=.012*nape;
            x*=1-.07*nape;
          }
        }
        if (isHead && type === 6) {
          const cheek = Math.max(0, 1 - Math.abs(y - 0.895) / 0.034);
          x *= 1 + 0.075 * cheek;
          y += 0.0045 * cheek;
          z += 0.0013 * cheek;
        }
        positions[vo] = x;
        positions[vo + 1] = y;
        positions[vo + 2] = z;
        const skin = influences(x, y, type);
        skin.forEach(([bone, w], k) => {
          joints[vi * 4 + k] = bone;
          weights[vi * 4 + k] = w;
        });
        if (p.colors) {
          tempColor.setRGB(
            p.colors[j * 3] / 255,
            p.colors[j * 3 + 1] / 255,
            p.colors[j * 3 + 2] / 255,
            T.SRGBColorSpace,
          );
          shadeColor(tempColor, type === 6 ? tone : 1, color, vo);
        } else if (type === 10) {
          tempColor.set("#292832");
          shadeColor(tempColor, 1, color, vo);
        } else {
          const occlusion =
            type === 1
              ? 0.86 + 0.14 * smooth(y, 0.5, 0.72)
              : type === 2
                ? 0.89 + 0.11 * smooth(absolute, 0.015, 0.075)
                : 1;
          shadeColor(palette[type], occlusion, color, vo);
        }
      }
    o += p.v.length / 3;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(positions, 3));
  g.setAttribute("color", new T.BufferAttribute(color, 3));
  if (handFlex) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new T.BufferAttribute(handFlex, 3)];
  }
  g.setAttribute("region", new T.BufferAttribute(zone, 1));
  g.setAttribute("skinIndex", new T.BufferAttribute(joints, 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(weights, 4));
  g.setIndex(new T.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.48, 0), 1.17);
  geometries.set(key, g);
  return g;
}

// Pattern coordinates are bind-pose coordinates. Weave, zipper, side tape and face grille remain attached
// as the cloth deforms. Derivative filtering drops the fine detail cleanly when a character is far away.
const maskMarks = {
  sun: `float insignia=max(stroke(length(d)-.012,.0024),
    stripe(length(d),.017,.024)*stroke(sin(atan(d.y,d.x)*4.),.25));`,
  peak: `float insignia=max(stroke(d.y+abs(d.x)*.97-.011,.0023),
    stroke(d.y+abs(d.x)*.97+.003,.0016))*stripe(d.x,-.021,.021);`,
  star: `float insignia=stroke(pow(abs(d.x)*58.,.67)+pow(abs(d.y)*43.,.67)-1.,.085);`,
  ring: "float insignia=stroke(length(d)-.021,.0015);",
  triangle: "float side=max(abs(d.x)*.866+d.y*.50,-d.y);float insignia=stroke(side-.013,.0016);",
  square: "float insignia=stroke(max(abs(d.x),abs(d.y))-.021,.0017);",
  chevrons: `float v=d.y+.72*abs(d.x);
    float insignia=max(stroke(v-.014,.0022),stroke(v+.001,.0022))*stripe(d.x,-.020,.020);`,
  diamond: `float insignia=max(stroke(abs(d.x)+abs(d.y)*.83-.019,.0019),
    stroke(d.x,.0012)*stripe(d.y,-.007,.007));`,
};
function finishMaterial(kind, mark = 0, detail = 0, rank=0) {
  const key = kind + mark + (detail ? "distance" : "near") + rank;
  if (materials.has(key)) return materials.get(key);
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
  });
  mat.customProgramCacheKey = () => key;
  const uniform = uniforms[mark] || uniforms[0];
  const collector = kind === "guard" && uniform.cost;
  const frost = kind === "guard" && uniform.emblem === "chevrons";
  const gold = kind === "guard" && uniform.emblem === "diamond";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uniformTrim = { value: new T.Color(uniform.trim || "#b1b6b3") };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float region; varying float vRegion; varying vec3 vBind;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvRegion=region; vBind=position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
       varying float vRegion;
       varying vec3 vBind;
       uniform vec3 uniformTrim;
       float clothSquare(float v){return v*v;}\n       float fold(vec3 p,float region){
         float ax=abs(p.x);
         if(region<1.5){
           float ang=atan(p.z+.012,p.y-.758);
           float elbow=exp(-clothSquare((ax-.259)/.076));
           float cuff=exp(-clothSquare((ax-.368)/.045));
           float around=.42+.58*pow(.5+.5*sin(ang-.50),2.);
           float sleeve=around*((.0010+.0012*elbow)*sin(ax*105.+2.8*sin(ang+.20)+ax*ang*3.)+
                              .0015*elbow*sin(ax*161.-2.4*cos(ang*1.7))+.0008*cuff*cos(ax*209.+3.*sin(ang)));
           float hem=exp(-clothSquare((p.y-.555)/.069));
           float sweep=sin((p.y-.53*ax-.10*p.x)*91.+1.7*sin(ax*30.+p.z*7.));
           float diagonal=exp(-clothSquare((p.y-.69-.52*ax)/.064))*smoothstep(.005,.09,ax);
           float body=(.0006+.0017*hem)*sin(p.y*118.+2.1*sin(p.x*30.+p.z*18.))+
                      .0023*diagonal*sweep+.00095*cos(p.x*47.+p.y*14.-p.z*38.);
           return mix(body,sleeve,smoothstep(.085,.135,ax)*smoothstep(.702,.743,p.y));
         }
         if(region<2.5){
           float a=atan(p.x-sign(p.x)*.061,p.z+.008);
           float pinch=exp(-clothSquare((p.y-.263)/.053))+.64*exp(-clothSquare((p.y-.121)/.039));
           return .0016*pinch*sin(101.*p.y+.7*cos(3.*a)+1.4*sin(a+20.*p.y))+
             .0013*cos(3.*a+7.*p.y)*(1.-smoothstep(.39,.52,p.y));
         }
         if(region>3.5&&region<4.5) return .0010*sin(45.*p.x+17.*p.y+10.*p.z)*(1.-smoothstep(.83,.94,p.y));
         return 0.;
       }
       float stroke(float d,float width){float aa=max(fwidth(d),.00008);return 1.-smoothstep(width-aa,width+aa,abs(d));}
       float stripe(float x,float lo,float hi){float aa=max(fwidth(x),.00008);return smoothstep(lo-aa,lo+aa,x)*(1.-smoothstep(hi-aa,hi+aa,x));}
       float wire(vec2 xy,float freq){vec2 grid=xy*freq;vec2 w=fwidth(grid);vec2 fil=abs(fract(grid)-.5);
          vec2 cov=1.-smoothstep(vec2(.052)-w*.45,vec2(.12)+w*.45,fil);
          return mix(max(cov.x,cov.y),.21,smoothstep(.23,.82,max(w.x,w.y)));}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
       vec3 p=vBind;
       float ax=abs(p.x);
       if (vRegion<2.5 || (vRegion>3.5 && vRegion<4.5)) {
         vec2 weaveCoords=vec2(p.x+.54*p.z, p.y+.37*p.z);
         float weave=wire(weaveCoords,720.);
         // Broad twill remains visible at wardrobe distance; filter fine threads before they shimmer.
         vec2 grainCoords=weaveCoords*vec2(218.,184.);
         float grainPhase=grainCoords.x+grainCoords.y+.24*sin(6.283*grainCoords.y);
         float twill=cos(6.283*grainPhase)*(1.-smoothstep(.16,.65,fwidth(grainPhase)));
         float yarn=sin(p.y*269.+2.*sin(p.z*84.+p.x*39.))*cos(p.x*198.+p.z*146.);
         vec2 yarnCell=floor(weaveCoords*526.);
         float slub=fract(sin(dot(yarnCell,vec2(23.712,78.533)))*139.47)-.5;
         float fibreFade=1.-smoothstep(.002,.008,length(fwidth(weaveCoords)));
         diffuseColor.rgb*=1.+.108*twill+.035*yarn+.125*slub*fibreFade;
         float dye=.975+.020*sin(p.x*77.+p.z*33.+p.y*41.)*cos(p.y*25.-p.z*55.);
         diffuseColor.rgb*=dye*(.923+.10*weave+14.*fold(p,vRegion));

         if(vRegion<1.5){
           float cuff=stripe(ax,.387,.407)*smoothstep(.688,.72,p.y);
           float hem=stripe(p.y,${kind === "guard" ? ".503,.521" : ".478,.494"})*(1.-smoothstep(.11,.13,ax));
           diffuseColor.rgb*=1.-.23*max(cuff,hem);
           float front=smoothstep(.008,.058,p.z);
           float zip=stroke(p.x,.0023)*front*stripe(p.y,.52,.816);
           float zipperEdge=stroke(ax-.0036,.00062)*front*stripe(p.y,.52,.816);
           float teeth=stroke(ax-.001,.0009)*front*stripe(p.y,.52,.812)*(.5+.5*cos(p.y*2462.));
           diffuseColor.rgb+=teeth*.27+zipperEdge*.037;
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.082,.08,.079),zip*.86);
           float piping=stroke(ax-(.060+(p.y-.635)*.86),.00125)*stripe(p.y,.58,.651)*front;
           diffuseColor.rgb*=1.-.42*piping;
           ${
             kind === "guard"
               ? `float frontPocket=stroke(p.y-(.699-.045*ax),.0015)*stripe(ax,.034,.080)*front;
             float armPanel=stripe(ax,.153,.209)*smoothstep(-.014,.012,p.z);
             float panelEdge=max(stroke(ax-.154,.0013),stroke(ax-.208,.0013))*smoothstep(-.011,.014,p.z);
             diffuseColor.rgb*=1.-.24*armPanel-.18*panelEdge;
             float stitches=stroke(abs(ax-.181)-.022,.0008)*smoothstep(-.005,.014,p.z);
             diffuseColor.rgb+=.032*stitches;
             vec2 patchUV=vec2(ax-.177,p.z-.016);
             vec2 patchEdge=abs(patchUV)-vec2(.017,.012);
             float badgeCoverage=1.-smoothstep(.001,.003,length(max(patchEdge,0.)));
             badgeCoverage*=smoothstep(.772,.797,p.y);
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.043,.04,.042),badgeCoverage*.83);
             float bars=max(stroke(patchUV.x+.004,.0016),stroke(patchUV.x-.004,.0016))*stripe(patchUV.y,-.008,.008);
             diffuseColor.rgb=mix(diffuseColor.rgb,uniformTrim,badgeCoverage*bars*.73);
             float stitching=stroke(p.y-(.704-.045*ax),.00045)*stripe(ax,.036,.079)*front;
             float backYoke=stroke(p.y-(.752-.26*ax),.0012)*stripe(ax,.0,.148)*(1.-smoothstep(-.048,-.015,p.z));
             float sleeveSeam=stroke(p.z+.019,.0010)*smoothstep(.132,.167,ax)*(1.-smoothstep(.733,.754,p.y));
             diffuseColor.rgb*=1.-.42*frontPocket-.23*backYoke-.25*sleeveSeam;
             diffuseColor.rgb+=stitching*.032*step(.12,sin(1050.*ax));`
               : ""
           }
           ${kind==="guard" && mark===0 ? `
             float shoulder=stripe(p.y-.20*min(.15,ax),.731,.83)*(1.-smoothstep(.188,.204,ax));
             float border=stroke(p.y-.20*min(.15,ax)-.724,.002)*(1.-smoothstep(.185,.195,ax));
             float stripes=max(stripe(ax,.314,.325),stripe(ax,.333,.337));
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.029,.037,.056),.92*max(shoulder,stripe(ax,.303,.348)));
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.51,.07),max(border,stripes));
             float crestUV=abs(p.x-.061);
             float crestY=p.y-.754;
             float crest=stroke(max(crestUV*.89+abs(crestY)*.58,abs(crestY))-.012,.002)*front;
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.65,.15),crest);
             float inseam=stroke(p.y-.20*min(.15,ax)-.731,.0008)*(1.-smoothstep(.182,.19,ax));
             float gusset=stroke(abs(ax-.328)-.025,.0011);
             float basted=smoothstep(-.1,.3,sin((p.x+p.z*.8)*950.));
             diffuseColor.rgb+=vec3(.13,.10,.075)*max(inseam,gusset)*basted;
             diffuseColor.rgb+=slub*.006*fibreFade*shoulder;`:""}
           ${collector ? `float bandCoord=abs(ax-.287);
             float tape=max(stripe(bandCoord,.018,.022),stripe(bandCoord,.026,.031));
             float band=stripe(bandCoord,0.,.037);
             float shoulder=stripe(p.y-.23*min(ax,.16),.684,.733)*(1.-smoothstep(.17,.18,ax));
             float collar=stripe(p.y-.23*min(ax,.16),.731,.735)*(1.-smoothstep(.17,.18,ax));
             float emblem=stripe(abs(p.y-.617)-.22*ax,.002,.006)*stripe(ax,.012,.069)*(1.-front);
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015,.024,.032),max(band,shoulder)*.74);
             diffuseColor.rgb=mix(diffuseColor.rgb,uniformTrim,max(max(tape,collar),emblem));
             ${uniform.emblem==="star" ? "float fleck=fract(sin(dot(floor(weaveCoords*110.),vec2(7.13,42.1)))*875.); diffuseColor.rgb+=uniformTrim*.5*step(.983,fleck)*stroke(length(fract(weaveCoords*110.)-.5),.10);" : ""}
             ${uniform.emblem==="peak" ? "float scalePattern=stroke(cos(p.y*230.+abs(sin(p.x*178.))*1.6)-.82,.085); diffuseColor.rgb+=uniformTrim*.065*scalePattern;" : ""}
             ${uniform.emblem==="sun" ? "float chevron=step(0.,sin((p.y+ax*.57)*350.)); diffuseColor.rgb+=uniformTrim*.3*chevron*stripe(bandCoord,0.,.012);" : ""}` : ""}
           ${frost ? `float yoke=smoothstep(.738,.744,p.y+.18*min(ax,.14))*(1.-smoothstep(.20,.22,ax));
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.070,.142,.167),yoke*.9);
             float armband=stripe(ax,.199,.227)*smoothstep(.699,.726,p.y);
             diffuseColor.rgb=mix(diffuseColor.rgb,uniformTrim,armband);
             float seam=stroke(p.y+.18*min(ax,.14)-.739,.0014)*(1.-smoothstep(.18,.20,ax));
             diffuseColor.rgb=mix(diffuseColor.rgb,uniformTrim,seam);` : ""}
           ${gold ? `float diagonal=p.y-.695-.35*p.x;
             float sash=stripe(diagonal,-.012,.012)*front*(1.-smoothstep(.10,.12,ax));
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.011,.014,.018),sash*.80);
             float edging=stroke(abs(diagonal)-.011,.0019)*front*(1.-smoothstep(.10,.12,ax));
             float bands=max(stripe(ax,.322,.332),stripe(ax,.339,.343))*smoothstep(.69,.725,p.y);
             float back=(1.-smoothstep(-.050,-.015,p.z))*(1.-smoothstep(.10,.13,ax));
             float yokeLine=stroke(abs(p.y-.736-.29*ax)-.004,.0015);
             float crest=stroke(ax+.80*abs(p.y-.695)-.022,.0019);
             diffuseColor.rgb=mix(diffuseColor.rgb,uniformTrim,max(max(edging,bands),max(yokeLine,crest)*back));` : ""}
           ${kind==="guard" ? `
             vec2 badgePoint=vec2(p.x+.054,p.y-.749);
             float tab=stripe(badgePoint.x,-.023,.023)*stripe(badgePoint.y,-.013,.013)*front;
             float rankLine=stroke(badgePoint.y+.46*abs(badgePoint.x)-.004,.0018)*stripe(badgePoint.x,-.018,.018);
             float rankFill=stripe(badgePoint.x,-.017,.017)*stripe(badgePoint.y,-.007,.006);
             float marks=step(.34,mod((badgePoint.x+.016)*89.,1.))*step(badgePoint.x+.015,${rank}.0*.011)*rankFill;
             vec3 tapeColor=mix(vec3(.016,.021,.024),vec3(1.,.56,.12),${rank?"marks":"rankLine"});
             float borderLine=stroke(abs(badgePoint.y)-.010,.00055)*step(.16,sin(badgePoint.x*1070.));
             diffuseColor.rgb=mix(diffuseColor.rgb,tapeColor+.1*borderLine,tab);
           `:""}
           ${
             kind === "runner"
               ? `float tape=stroke(p.z+.009,.0055)*smoothstep(.099,.127,ax)*smoothstep(.749,.775,p.y);
             float shoulderTape=stroke(p.y-(.820-(ax-.046)*.358),.006)*stripe(ax,.044,.136)*smoothstep(-.022,.002,p.z);
             float backMark=stripe(ax,.003,.065)*stripe(p.y-.52*ax,.662,.682)*(1.-smoothstep(-.042,-.016,p.z));
             float backBar=stripe(ax,.003,.065)*stripe(p.y-.52*ax,.624,.634)*(1.-smoothstep(-.042,-.016,p.z));
             float sleeveTape=max(stripe(ax,.233,.247),stripe(ax,.222,.226));
             float ribbing=stripe(p.y,.816,.850)*(1.-smoothstep(.041,.054,ax));
             diffuseColor.rgb*=1.-.27*ribbing-.088*ribbing*cos(p.x*907.);
             float neckTape=stroke(p.y-.838,.00225)*ribbing;
             float tail=stripe(p.y,.510,.523)*(1.-smoothstep(.086,.126,ax));
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.89,.75),max(neckTape,tail)*.88);
             float yokeline=stroke(p.y-.74-.19*ax,.0019)*stripe(ax,.0,.135);
             diffuseColor.rgb*=1.-.36*yokeline;
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.89,.75),max(max(tape,shoulderTape),max(sleeveTape,backMark+backBar)));`
               : ""
           }
         }else if(vRegion<2.5){
           ${
             kind === "runner"
               ? `float sideTape=stroke(p.z+.007,.0042)*smoothstep(.070,.088,ax);
             float piping=stroke(p.y+.085*ax-.29,.00185);
             diffuseColor.rgb*=1.-.17*piping;
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.65,.53),.77*stripe(p.y,.095,.103));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.69,.63),sideTape);`
               : `float sideSeam=stroke(p.z+.008,.0012)*smoothstep(.070,.089,ax);diffuseColor.rgb*=1.-.23*sideSeam;`
           }
           diffuseColor.rgb*=1.-.16*stripe(p.y,.078,.094);
           ${gold || frost || collector ? `float trouserTape=stroke(p.z+.007,.0021)*smoothstep(.070,.09,ax);
             diffuseColor.rgb=mix(diffuseColor.rgb,uniformTrim,trouserTape*.86);` : ""}
         }else{
           float seam=stroke(p.x,.0012)*(1.-smoothstep(-.066,-.02,p.z));
           float yy=(p.y-.912)/.071;
           float opening=length(vec2(p.x/(.0575+.006*clamp(yy,-1.,1.)),yy));
           float welt=stroke(opening-1.084,.015)*smoothstep(.025,.052,p.z);
           diffuseColor.rgb*=1.-.22*seam-.3*welt;
         }
       }else if(vRegion>2.5 && vRegion<3.5){
         float outsole=1.-smoothstep(.007,.015,p.y);
         float welt=stroke(p.y-.014,.0013)*smoothstep(.015,.025,abs(ax-.061));
         float toeSeam=stroke(p.z-.041+1.04*abs(ax-.061),.0012)*smoothstep(.020,.034,p.y);
         float heelTab=(1.-smoothstep(-.058,-.049,p.z))*stripe(p.y,.022,.060)*stripe(abs(ax-.061),0.,.019);
         float rubberRand=stroke(p.y-.022,.0018);
         diffuseColor.rgb*=1.-.51*outsole-.22*toeSeam-.23*rubberRand-.62*heelTab;
         diffuseColor.rgb+=welt*.034;
       }else if(vRegion>4.5 && vRegion<5.5){
         float cuff=stripe(ax,.404,.423);
         float piping=stroke(ax-.421,.0015);
         float knuckle=smoothstep(.745,.758,p.y)*stripe(ax,.432,.461);
         float ridges=stroke(abs(ax-.445)-.006,.0015)*smoothstep(.747,.755,p.y);
         diffuseColor.rgb*=1.-.35*cuff+.24*knuckle+.32*ridges;
         float fingerWelt=stroke(abs(ax-.466)-.008,.00085);
         float panel=stroke(p.z-.009-.4*(ax-.433),.0012)*stripe(ax,.426,.456);
         diffuseColor.rgb*=1.-.26*fingerWelt-.31*panel;
         diffuseColor.rgb+=vec3(.022,.018,.018)*piping;
       }else if(vRegion>5.5 && vRegion<6.5){
         // Tinted skin in the bind frame keeps the eyelid and lip shadows
         // steady through head turns. Filter the pores at normal play distance.
         float faceFront=smoothstep(.014,.036,p.z);
         vec2 underEye=vec2((ax-.017)/.015,(p.y-.924)/.008);
         vec2 cheekbone=vec2((ax-.023)/.016,(p.y-.910)/.013);
         vec2 lipUV=vec2(p.x/.012,(p.y-.894-.0015*cos(240.*p.x))/.0029);
         float blush=exp(-dot(cheekbone,cheekbone));
         float nose=exp(-dot(vec2(p.x/.007,(p.y-.91)/.007),vec2(p.x/.007,(p.y-.91)/.007)));
         float lips=exp(-dot(lipUV,lipUV));
         float lid=exp(-dot(underEye,underEye));
         float pore=sin(2700.*p.y+sin(1421.*p.x))*cos(1824.*p.x+421.*p.z);
         float fade=1.-smoothstep(.0006,.0019,fwidth(p.y));
         diffuseColor.rgb*=vec3(1.)+vec3(.06,-.085,-.065)*faceFront*(blush+nose)
           -vec3(.11,.28,.23)*faceFront*lips-.126*faceFront*lid+.032*fade*pore;
         diffuseColor.rgb*=.84+.16*smoothstep(.851,.888,p.y);
       }else if(vRegion>6.5 && vRegion<7.5){
         vec2 eye=vec2(ax-.0169,p.y-.9288);
         float rr=length(eye);float limb=1.-smoothstep(.0039,.00445,rr);
         vec3 iris=mix(vec3(.061,.034,.019),vec3(.115,.061,.028),.5+.5*cos(atan(eye.y,eye.x)*19.));
         vec3 globe=mix(vec3(.62,.54,.46),vec3(.79,.74,.65),smoothstep(-.004,.001,eye.y));
         vec3 shade=mix(globe,iris,limb);shade=mix(shade,vec3(.009,.006,.005),1.-smoothstep(.00145,.0019,rr));
         float shine=1.-smoothstep(.00050,.00085,length(eye-vec2(-.00135,.0019)));
         diffuseColor.rgb=mix(shade,vec3(.9,.91,.87),shine*.85);
       }else if(vRegion>9.5 && vRegion<10.5){
         float yy=(p.y-.912)/.071;
         float radius=length(vec2(p.x/(.0575+.006*yy),yy));
         vec2 face=vec2(p.x*(1.+.20*radius*radius),p.y-.912);
         vec2 grid=face*vec2(245.,280.);
         vec2 pixel=fwidth(grid);
         grid.x+=.5*mod(floor(grid.y),2.);
         vec2 cell=fract(grid)-.5;
         float aa=clamp(max(pixel.x,pixel.y)*.45,.025,.34);
         float hole=1.-smoothstep(.30-aa,.30+aa,length(cell));
         float lip=1.-smoothstep(.07,.16+aa,abs(length(cell-vec2(.035,-.045))-.35));
         float resolve=1.-smoothstep(.32,1.,max(pixel.x,pixel.y));
         vec3 plate=vec3(.044,.051,.059)*(1.-.075*cos(yy*5.));
         vec3 perforated=mix(plate*(1.+.48*lip),vec3(.0025,.0035,.0055),hole);
         vec3 finish=mix(plate*.75,perforated,resolve);
         float gasket=stripe(radius,.918,.948);
         finish=mix(finish,vec3(.009,.012,.017),gasket);
         finish=mix(finish,vec3(.063,.072,.078),smoothstep(.948,.974,radius));
         float joint=stroke(p.y-(.8975+.14*ax),.0010);
         diffuseColor.rgb=finish*(1.-joint*.67);
         vec2 d=vec2(p.x,p.y-.942);
         ${maskMarks[uniform.emblem]}
         float rivets=stroke(abs(yy)-.12,.022)*stripe(radius,.94,.985);
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.21,.24),rivets);
         diffuseColor.rgb=mix(diffuseColor.rgb,uniformTrim,insignia);
       }else if(vRegion>7.5 && vRegion<8.5){
         float angle=atan(p.x,p.z+.006);float lengthwise=(p.y-.86)*7.;
         float flow=angle+.35*sin(angle+.3)*lengthwise+.38*lengthwise*lengthwise;
         float fibre=flow*119.+.68*sin(flow*21.+9.*lengthwise);
         float band=.5+.5*cos(fibre);
         band=mix(band,.5,smoothstep(.3,2.1,fwidth(fibre)));
         diffuseColor.rgb*=.78+.39*band+.13*cos(flow*17.+lengthwise*4.);
       }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
       float clothHeight=fold(vBind,vRegion);
       if(vRegion<1.5){
         float cuffFalloff=smoothstep(.706,.746,vBind.y)*smoothstep(.216,.267,abs(vBind.x));
         float crush=sin(156.*abs(vBind.x)+6.*sin(vBind.z*47.)+vBind.y*61.);
         clothHeight+=.00062*cuffFalloff*crush;
       }
       vec2 stitch=vec2(vBind.x+.54*vBind.z,vBind.y+.37*vBind.z);
       float diagonalThread=dot(stitch,vec2(1350.,1180.));
       if(vRegion<2.5||(vRegion>3.5&&vRegion<5.5)){
         clothHeight+=.000096*sin(diagonalThread)*(1.-smoothstep(.5,3.2,fwidth(diagonalThread)));
       }
       vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
       vec3 rx=cross(sy,normal),ry=cross(normal,sx);float determinant=dot(sx,rx);
       if(abs(determinant)>.00000000001)normal=normalize(abs(determinant)*normal-sign(determinant)*(dFdx(clothHeight)*rx+dFdy(clothHeight)*ry));`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
       if(vRegion>9.5&&vRegion<10.5)roughnessFactor=.44;
       if(vRegion>2.5&&vRegion<3.5)roughnessFactor=.57;
       if(vRegion>4.5&&vRegion<5.5)roughnessFactor=.61;
       if(vRegion>11.5&&vRegion<12.5)roughnessFactor=.32;
       if(vRegion>17.5)roughnessFactor=.39;
       if(vRegion>6.5&&vRegion<7.5)roughnessFactor=.36;
       if(vRegion>5.5&&vRegion<6.5)roughnessFactor=.76;
       if(vRegion>7.5&&vRegion<8.5)roughnessFactor=.66;`,
      );
  };
  if (detail) {
    const full = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader) => {
      full(shader);
      // Mid and far figures occupy fewer than a hundred to two hundred pixels in height.
      // Keep their printed patterns, skip subpixel cloth normal and eye catchlight calculations.
      shader.fragmentShader = shader.fragmentShader.replace(
        /float fold\(vec3 p,float region\)\{[\s\S]*?(?=float stroke)/,
        "float fold(vec3 p,float region){return 0.;}\n",
      );
    };
  }
  materials.set(key, mat);
  return mat;
}

const weaponKey = new T.MeshStandardMaterial({
  color: "#363940",
  roughness: 0.68,
  metalness: 0.34,
});
const weaponAccent = new T.MeshStandardMaterial({
  color: "#51565c",
  roughness: 0.55,
  metalness: 0.49,
});
let kit;
function gearGeometry() {
  if (kit) return kit;
  const parts = [];
  function add(geo, mat, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parts.push(m);
    return m;
  }
  function outline(points, depth, mat = weaponKey, holes = []) {
    const s = new T.Shape();
    points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    for (const ring of holes) {
      const cut = new T.Path();
      ring.forEach(([x, y], i) => (i ? cut.lineTo(x, y) : cut.moveTo(x, y)));
      cut.closePath();
      s.holes.push(cut);
    }
    const g = new T.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.0022,
      bevelThickness: 0.0022,
    });
    return add(g, mat, 0, 0, -depth * 0.5);
  }
  // A fictional low-poly prop: bevels and a glass sight catch the rim light as the guard raises it.
  outline(
    [
      [-0.305, 0.02],
      [-0.28, 0.032],
      [-0.241, 0.033],
      [-0.217, 0.044],
      [-0.171, 0.042],
      [-0.15, 0.026],
      [-0.112, 0.023],
      [-0.078, 0.015],
      [-0.078, -0.012],
      [-0.135, -0.016],
      [-0.152, -0.027],
      [-0.212, -0.025],
      [-0.271, -0.065],
      [-0.307, -0.064],
    ],
    0.034,
    weaponKey,
    [
      [
        [-0.269, -0.045],
        [-0.214, -0.01],
        [-0.178, -0.011],
        [-0.2, -0.019],
      ],
    ],
  );
  outline(
    [
      [-0.312, 0.024],
      [-0.3, 0.024],
      [-0.298, -0.061],
      [-0.31, -0.068],
    ],
    0.04,
    weaponAccent,
  );
  outline(
    [
      [-0.238, 0.033],
      [-0.223, 0.047],
      [-0.176, 0.046],
      [-0.163, 0.035],
    ],
    0.041,
    weaponAccent,
  );
  outline(
    [
      [-0.145, 0.025],
      [0.105, 0.025],
      [0.139, 0.013],
      [0.132, -0.018],
      [0.039, -0.023],
      [-0.045, -0.024],
      [-0.084, -0.057],
      [-0.112, -0.053],
      [-0.091, -0.013],
      [-0.152, -0.012],
    ],
    0.043,
  );
  const magazine = outline(
    [
      [-0.052, -0.015],
      [-0.011, -0.019],
      [-0.003, -0.085],
      [-0.045, -0.08],
    ],
    0.027,
    weaponAccent,
  );
  magazine.userData.magazine = true;
  outline(
    [
      [0.055, 0.025],
      [0.18, 0.029],
      [0.197, 0.015],
      [0.183, -0.014],
      [0.057, -0.019],
    ],
    0.041,
    weaponAccent,
  );
  function barrel(x, r, h, y, mat) {
    const m = add(new T.CylinderGeometry(r, r, h, 14), mat, x, y, 0);
    m.rotation.z = -Math.PI / 2;
  }
  barrel(0.232, 0.009, 0.112, 0.011, weaponAccent);
  barrel(0.302, 0.015, 0.052, 0.011, weaponKey);
  barrel(-0.038, 0.015, 0.114, 0.057, weaponKey);
  barrel(0.031, 0.023, 0.034, 0.057, weaponAccent);
  barrel(-0.102, 0.021, 0.026, 0.057, weaponKey);
  for (const x of [-0.074, -0.021])
    add(new T.BoxGeometry(0.014, 0.043, 0.021), weaponKey, x, 0.043, 0);
  const guard = new T.Shape();
  guard.moveTo(-0.088, -0.014);
  guard.quadraticCurveTo(-0.063, -0.061, -0.034, -0.031);
  const c = guard.getPoints(8).map((v) => new T.Vector3(v.x, v.y, 0));
  add(
    new T.TubeGeometry(new T.CatmullRomCurve3(c), 12, 0.0024, 6, false),
    weaponAccent,
  );
  outline(
    [
      [0.05, -0.014],
      [0.186, -0.014],
      [0.176, -0.027],
      [0.128, -0.031],
      [0.099, -0.026],
      [0.059, -0.023],
    ],
    0.04,
  );
  for (let j = 0; j < 6; j++) {
    const vent = add(
      new T.BoxGeometry(0.011, 0.008, 0.046),
      weaponKey,
      0.073 + j * 0.018,
      0.008,
      0,
    );
    vent.rotation.z = -0.28;
  }
  for (let j = 0; j < 9; j++)
    add(
      new T.BoxGeometry(0.005, 0.006, 0.025),
      weaponAccent,
      -0.145 + j * 0.014,
      0.029,
      0,
    );
  for (const z of [-0.0225, 0.0225]) {
    for (const x of [-0.127, -0.013, 0.034]) {
      const screw = add(
        new T.CylinderGeometry(0.003, 0.003, 0.002, 8),
        weaponAccent,
        x,
        0.003,
        z,
      );
      screw.rotation.x = Math.PI / 2;
    }
  }
  barrel(0.166, 0.018, 0.012, 0.011, weaponKey);
  barrel(0.33, 0.014, 0.005, 0.011, weaponAccent);
  // Merge by material into two draw calls.
  kit = [];
  for (const mat of [weaponKey, weaponAccent]) {
    const p = [],
      n = [],
      travel = [];
    for (const m of parts.filter((q) => q.material === mat)) {
      m.updateMatrix();
      const gg = m.geometry.index
        ? m.geometry.toNonIndexed()
        : m.geometry.clone();
      gg.applyMatrix4(m.matrix);
      const v = gg.attributes.position.array;
      p.push(...v);
      if (mat === weaponAccent) {
        for (let i = 0; i < v.length; i += 3) {
          if (m.userData.magazine) {
            const x = v[i] + 0.03,
              y = v[i + 1] + 0.018;
            travel.push(
              -0.022 + x * (Math.cos(0.28) - 1) - y * Math.sin(0.28),
              -0.121 + x * Math.sin(0.28) + y * (Math.cos(0.28) - 1),
              0.01,
            );
          } else travel.push(0, 0, 0);
        }
      }
      n.push(...gg.attributes.normal.array);
      gg.dispose();
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(n, 3));
    if (travel.length) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = [new T.Float32BufferAttribute(travel, 3)];
      g.userData.magazine = true;
    }
    kit.push([g, mat]);
  }
  parts.forEach((m) => m.geometry.dispose());
  return kit;
}

const camPos = new T.Vector3(),
  origin = new T.Vector3();
export class CharacterLOD extends T.LOD {
  update(camera) {
    camPos.setFromMatrixPosition(camera.matrixWorld);
    origin.set(0, 0.57, 0).applyMatrix4(this.matrixWorld);
    const h = Math.hypot(
      this.matrixWorld.elements[4],
      this.matrixWorld.elements[5],
      this.matrixWorld.elements[6],
    );
    const size =
      h /
      ((Math.max(0.05, origin.distanceTo(camPos)) *
        2 *
        Math.tan((camera.fov * Math.PI) / 360)) /
        camera.zoom);
    const detail = size > 0.235 ? 0 : size > 0.112 ? 1 : 2;
    const active =
      this.levels.find((level) => level.object.userData.detail >= detail) ??
      this.levels[this.levels.length - 1];
    this.levels.forEach((level) => {
      level.object.visible = level === active;
    });
    if (this.bib) this.bib.visible = active.object.userData.detail === 0;
  }
}
let digitMap;
function bib(root, number) {
  if (!digitMap) {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 56;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#e2e7da";
    ctx.fillRect(0, 0, 320, 56);
    ctx.fillStyle = "#26534a";
    ctx.font = "bold 46px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 10; i++) ctx.fillText(String(i), i * 32 + 16, 30);
    digitMap = new T.MeshStandardMaterial({
      map: new T.CanvasTexture(c),
      roughness: 0.9,
    });
    digitMap.map.colorSpace = T.SRGBColorSpace;
  }
  const positions = [],
    uv = [],
    faces = [];
  const text = String(number).padStart(3, "0");
  for (let j = 0; j < 3; j++) {
    const x = -0.0135 + j * 0.009,
      k = j * 4,
      d = Number(text[j]);
    positions.push(x, 0, 0, x + 0.009, 0, 0, x + 0.009, 0.018, 0, x, 0.018, 0);
    uv.push(
      (d + 0.02) / 10,
      0,
      (d + 0.98) / 10,
      0,
      (d + 0.98) / 10,
      1,
      (d + 0.02) / 10,
      1,
    );
    faces.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  const m = new T.Mesh(g, digitMap);
  m.position.set(-0.045, 0.023, 0.087);
  m.rotation.y = -0.34;
  m.userData.disposeOwnGeometry = true;
  root.add(m);
  return m;
}
export function buildCharacter(
  parent,
  {
    guard = false,
    index = 0,
    number = 0,
    mark = 0,
    field = false,
    lowDetail = false,
    skin = 0,
  },
) {
  const wrapper = new T.Group(),
    model = new T.Group();
  wrapper.add(model);
  const js = [],
    byName = {};
  for (const [name, parentIndex, x, y, z] of bones) {
    const b = new T.Bone();
    b.name = name;
    if (parentIndex < 0) {
      model.add(b);
      b.position.set(x, y, z);
    } else {
      const pp = bones[parentIndex];
      b.position.set(x - pp[2], y - pp[3], z - pp[4]);
      js[parentIndex].add(b);
    }
    js.push(b);
    byName[name] = b;
  }
  const rig = {
    joints: js,
    byName,
    model,
    wrapper,
    index,
    field,
    worldRot: js.map(() => new T.Quaternion()),
    worldPos: js.map(() => new T.Vector3()),
    anchors: {},
  };
  model.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(js);
  const lod = new CharacterLOD();
  model.add(lod);
  const kind = guard ? "guard" : "runner";
  for (const detail of lowDetail ? [1, 2] : [0, 1, 2]) {
    const mesh = new T.SkinnedMesh(
      geometry(kind, guard ? skin : index % 4, detail),
      finishMaterial(kind, guard ? mark : 0, detail),
    );
    mesh.bind(skeleton, new T.Matrix4());
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.51, 0), 1.17);
    mesh.userData.ownsSkeleton = detail === (lowDetail ? 1 : 0);
    mesh.userData.detail = detail;
    lod.addLevel(mesh, detail * 5);
  }
  rig.meshes = lod.levels.map((l) => l.object);
  function anchor(name, on, x = 0, y = 0, z = 0) {
    const a = new T.Object3D();
    a.position.set(x, y, z);
    on.add(a);
    rig.anchors[name] = a;
  }
  anchor("head", byName.head, 0, 0.074, 0.025);
  anchor("chest", byName.chest, 0, 0.025, 0.025);
  anchor("pelvis", byName.pelvis);
  anchor("leftHand", byName.leftHand, 0.037, 0, 0.001);
  anchor("rightHand", byName.rightHand, -0.037, 0, 0.001);
  if (guard) {
    const prop = new T.Group();
    for (const [geo, mat] of gearGeometry()) {
      const shell = new T.Mesh(geo, mat);
      prop.add(shell);
      if (geo.userData.magazine) rig.magazine = shell;
    }
    model.add(prop);
    rig.prop = prop;
    anchor("muzzle", prop, 0.336, 0.011, 0);
  } else if (!lowDetail) lod.bib = bib(byName.chest, number);
  model.scale.setScalar(guard ? 2 : 1.64);
  wrapper.userData.anchors = rig.anchors;
  parent.add(wrapper);
  return rig;
}
export function setGuardUniform(wrapper, index) {
  const rig = wrapper?.userData.guardRig;
  if (!rig || !uniforms[index]) return;
  for (const mesh of rig.meshes) {
    const detail = mesh.userData.detail;
    mesh.geometry = geometry("guard", index, detail,rig.podium);
    mesh.material = finishMaterial("guard", index, detail, rig.rank);
  }
}
export function makeCharacterOutline(person, material) {
  return person.rig.meshes.map((m) => {
    const rim = new T.SkinnedMesh(m.geometry, material);
    rim.bind(m.skeleton, m.bindMatrix);
    if (m.morphTargetInfluences)
      rim.morphTargetInfluences = m.morphTargetInfluences;
    rim.boundingSphere = m.boundingSphere;
    rim.visible = false;
    m.add(rim);
    return rim;
  });
}
export function dollHand(root, side, color) {
  const key = "doll-hand" + side;
  if (!geometries.has(key)) {
    const part = unpack(handShape, 1),
      section = part.sections[side < 0 ? 0 : 1],
      positions = [],
      triangles = [];
    let [, first, count] = section;
    for (let i = first; i < first + count; i++) {
      const x = part.v[i * 3] * side - 0.405,
        y = part.v[i * 3 + 1] - 0.751,
        z = part.v[i * 3 + 2] + 0.002;
      const d = Math.max(0, x - 0.047),
        a = d * 12;
      positions.push(
        side * (x - d + Math.sin(a) / 12),
        y - (1 - Math.cos(a)) / 12,
        z,
      );
    }
    for (const i of part.t)
      if (i >= first && i < first + count) triangles.push(i - first);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    geometries.set(key, g);
  }
  const matKey = "porcelain" + color;
  if (!materials.has(matKey))
    materials.set(
      matKey,
      new T.MeshStandardMaterial({ color, roughness: 0.66 }),
    );
  const hand = new T.Mesh(geometries.get(key), materials.get(matKey));
  root.add(hand);
  return hand;
}
export function dollPortrait(root) {
  const g = geometry("doll", 1);
  const m = new T.Mesh(g, finishMaterial("doll"));
  root.add(m);
  return m;
}
