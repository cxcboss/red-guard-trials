import {
  Scene,
  Camera,
  Mesh,
  PlaneGeometry,
  CanvasTexture,
  MeshBasicMaterial,
  LinearFilter,
  SRGBColorSpace,
} from "three";

// WeChat exposes one screen canvas. Composite the shared reticle and native UI
// over the 3D scene using its existing GL context, without a framebuffer readback.
export function screenOverlay(renderer, canvas) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  const material = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const panel = new Mesh(new PlaneGeometry(2, 2), material);
  panel.frustumCulled = false;
  const scene = new Scene();
  const camera = new Camera();
  scene.add(panel);
  let width = canvas.width,
    height = canvas.height;
  return function paint(changed) {
    if (canvas.width !== width || canvas.height !== height) {
      texture.dispose();
      width = canvas.width;
      height = canvas.height;
      changed = true;
    }
    if (changed) texture.needsUpdate = true;
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = clear;
  };
}
