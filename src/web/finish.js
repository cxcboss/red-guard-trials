import * as T from "three";

// A small HDR light probe. Three prefilters the sky, floor and broad softboxes
// by roughness, so a buckle, glass, jersey and track catch different highlights.
let probe;
function lightProbe() {
  if (probe) return probe;
  const w = 256,
    h = 128,
    pixels = new Uint16Array(w * h * 4);
  const sun = new T.Vector3(-0.55, 0.78, -0.38).normalize();
  const ray = new T.Vector3(),
    sky = new T.Color(0.32, 0.59, 0.93),
    sand = new T.Color(0.48, 0.34, 0.23);
  for (let j = 0; j < h; j++) {
    const lat = ((j + 0.5) / h - 0.5) * Math.PI,
      y = Math.sin(lat),
      r = Math.cos(lat);
    for (let i = 0; i < w; i++) {
      const u = ((i + 0.5) / w - 0.5) * Math.PI * 2;
      ray.set(Math.cos(u) * r, y, Math.sin(u) * r);
      const base = sand.clone().lerp(sky, T.MathUtils.smoothstep(y, -0.24, 0.62));
      const spot = 25 * Math.pow(Math.max(0, ray.dot(sun)), 150);
      const soft = y > 0.12 && y < 0.64 && Math.abs(ray.x) > 0.66 && Math.abs(ray.z) < 0.19 ? 3.6 : 0;
      const horizon = 0.39 * Math.exp(-Math.abs(y) * 6);
      const rgb = [
        base.r + horizon + soft + spot,
        base.g + horizon + soft + spot * 0.9,
        base.b + horizon + soft + spot * 0.74,
        1,
      ];
      for (let c = 0; c < 4; c++) pixels[4 * (j * w + i) + c] = T.DataUtils.toHalfFloat(rgb[c]);
    }
  }
  probe = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType);
  probe.mapping = T.EquirectangularReflectionMapping;
  probe.minFilter = probe.magFilter = T.LinearFilter;
  probe.needsUpdate = true;
  return probe;
}

// A tileable material atlas sampled in metres. Red is ground aggregate, green
// is multi-scale mottling, blue is brushed grain. No texture fetches over HTTP.
let atlas;
function grainMap() {
  if (atlas) return atlas;
  const n = 512,
    pixels = new Uint8Array(n * n * 4);
  let seed = 129388;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const layers = [4, 16, 64, 128].map((k) => Float32Array.from({ length: k * k }, random));
  function field(x, y, layer) {
    const data = layers[layer],
      k = Math.sqrt(data.length);
    x *= k / n;
    y *= k / n;
    const i = Math.floor(x),
      j = Math.floor(y);
    const p = i & (k - 1),
      q = (i + 1) & (k - 1),
      a = (j & (k - 1)) * k,
      b = ((j + 1) & (k - 1)) * k;
    const t = x - i,
      u = y - j,
      tx = t * t * (3 - 2 * t),
      ty = u * u * (3 - 2 * u);
    return (
      (data[a + p] * (1 - tx) + data[a + q] * tx) * (1 - ty) +
      (data[b + p] * (1 - tx) + data[b + q] * tx) * ty
    );
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x),
        d = field(x, y, 0),
        s = field(x, y, 1);
      pixels[i] = 255 * (0.37 * field(x, y, 3) + 0.63 * random());
      pixels[i + 1] = 255 * (0.36 * d + 0.28 * s + 0.36 * field(x, y, 2));
      pixels[i + 2] = 255 * (0.5 * field(x / 16, y, 3) + 0.2 * random() + 0.3 * s);
      pixels[i + 3] = 255;
    }
  atlas = new T.DataTexture(pixels, n, n);
  atlas.wrapS = atlas.wrapT = T.RepeatWrapping;
  atlas.generateMipmaps = true;
  atlas.anisotropy = 4;
  atlas.minFilter = T.LinearMipmapLinearFilter;
  atlas.magFilter = T.LinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

const finishes = new WeakMap();
export function coating(base, kind) {
  if (!finishes.has(base)) finishes.set(base, new Map());
  const variants = finishes.get(base);
  if (variants.has(kind)) return variants.get(kind);
  const mat = base.clone();
  mat.name = kind;
  if (kind === "enamel") {
    mat.roughness = 0.59;
    mat.metalness = 0.12;
  }
  if (kind === "steel") {
    mat.roughness = 0.42;
    mat.metalness = 0.48;
  }
  if (kind === "pane") {
    mat.roughness = 0.15;
    mat.metalness = 0.22;
    mat.opacity = 0.49;
  }
  if (kind === "track") {
    mat.roughness = 0.93;
  }
  mat.customProgramCacheKey = () => "finish-" + kind;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.arenaGrain = { value: grainMap() };
    const rope = kind === "cord";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 setPoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nsetPoint=position;");
    const surface = {
      track: `vec2 coord=setPoint.xz;
       vec3 dust=texture2D(arenaGrain,coord*.21).rgb;
       vec3 grit=texture2D(arenaGrain,coord*.66).rgb;
       float stipple=(grit.r-.5)*.55+(dust.r-.5)*.24;
       float wear=(dust.g-.5)*.36+(grit.g-.5)*.19;
       float pores=1.-smoothstep(.06,.25,grit.r);
       float relief=.0045*stipple+.003*wear-.0012*pores;
       diffuseColor.rgb*=.93+stipple+wear-pores*.23;`,
      pane: `vec2 coord=setPoint.xz;
       vec3 dust=texture2D(arenaGrain,coord*.39).rgb;
       float rim=max(smoothstep(.91,1.06,abs(coord.x)),smoothstep(1.21,1.38,abs(coord.y)));
       float wash=texture2D(arenaGrain,coord*vec2(.24,1.7)).b;
       float relief=.00034*(dust.r+wash);
       diffuseColor.rgb*=.93+.16*dust.g+.11*(wash-.5)+rim*.43;
       diffuseColor.a+=rim*.23;`,
      cord: `float strand=atan(setPoint.z,setPoint.y)*3.+setPoint.x*82.;
       float ropeShade=cos(strand)*(1.-smoothstep(.7,3.4,fwidth(strand)));
       float relief=.0026*ropeShade;
       diffuseColor.rgb*=.92+.23*ropeShade;`,
      enamel: `vec3 q=setPoint;
       vec2 coord=vec2(q.x+.67*q.z,q.y-.69*q.z);
       vec3 grain=texture2D(arenaGrain,coord*.41).rgb;
       float wear=texture2D(arenaGrain,coord*.097).g;
       float baseShade=1.-smoothstep(.02,.65,q.y);
       float relief=.0012*(grain.r-.5)+.0011*(grain.g-.5);
       diffuseColor.rgb*=.97+.14*(grain.r-.5)+.23*(grain.g-.5)+.16*(wear-.5)-.08*baseShade;`,
      steel: `vec3 q=setPoint;
       vec2 coord=vec2(q.x+.67*q.z,q.y-.69*q.z);
       vec3 grain=texture2D(arenaGrain,coord*.4).rgb;
       float relief=.0015*(grain.b-.5);
       diffuseColor.rgb*=.95+.17*(grain.r-.5)+.25*(grain.g-.5)+.31*(grain.b-.5);`,
    }[kind];
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 setPoint;\nuniform sampler2D arenaGrain;",
      )
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + surface)
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
       vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
       vec3 rx=cross(sy,normal),ry=cross(normal,sx);
       float area=dot(sx,rx);
       vec3 offset=dFdx(relief)*rx+dFdy(relief)*ry;
       normal=normalize(normal-clamp(sign(area)/max(abs(area),1e-9),-1.e8,1.e8)*offset);`,
      );
    if (!rope)
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+relief*75.,.1,1.);",
      );
  };
  variants.set(kind, mat);
  return mat;
}

export function detailSet(world) {
  const indoor = ["bridge", "rope"].includes(world.level.type);
  const cords = new Set(world.ropeEnds);
  world.env.traverse((o) => {
    if (!o.isMesh || !o.userData.baked || !o.material.isMeshStandardMaterial) return;
    const kind = cords.has(o.parent)
      ? "cord"
      : o.material.transparent
        ? "pane"
        : o.material.map
          ? "track"
          : indoor
            ? "steel"
            : "enamel";
    o.material = coating(o.material, kind);
  });
}
export function reflections(world, on) {
  world.scene.environment = on ? lightProbe() : null;
  world.scene.environmentIntensity = world.mode === "home" ? 0.32 : world.level?.night ? 0.21 : 0.39;
}
