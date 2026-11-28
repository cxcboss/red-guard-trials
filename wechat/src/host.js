// Only the mini-game bundle injects these bindings. The browser build uses its native APIs.
const physicalCanvas = wx.createCanvas();
export let innerWidth, innerHeight, devicePixelRatio, safeArea, capsule;
export function measureWindow() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  innerWidth = info.windowWidth;
  innerHeight = info.windowHeight;
  devicePixelRatio = Math.min(info.pixelRatio || 1, 1.35);
  safeArea = info.safeArea || { top: 0, bottom: innerHeight };
  capsule = wx.getMenuButtonBoundingClientRect?.();
}
measureWindow();

// Canvas dimensions in CSS pixels must stay independent of the WebGL backing buffer.
export const surface = {
  get width() {
    return physicalCanvas.width;
  },
  set width(value) {
    physicalCanvas.width = value;
  },
  get height() {
    return physicalCanvas.height;
  },
  set height(value) {
    physicalCanvas.height = value;
  },
  get clientWidth() {
    return innerWidth;
  },
  get clientHeight() {
    return innerHeight;
  },
  getContext(type, attributes) {
    return physicalCanvas.getContext(type, attributes);
  },
  addEventListener(...args) {
    physicalCanvas.addEventListener?.(...args);
  },
  removeEventListener(...args) {
    physicalCanvas.removeEventListener?.(...args);
  },
  style: {},
};

export function newCanvas() {
  return wx.createCanvas();
}
function makeElement(tag) {
  if (tag === "canvas") return newCanvas();
  if (tag === "img") return wx.createImage();
  throw new Error("不支持的绘图元素 " + tag);
}
export const document = {
  createElement: makeElement,
  createElementNS(_namespace, tag) {
    return makeElement(tag);
  },
};

export const navigator = {
  userAgent: "WeChat MiniGame",
  vibrate() {
    wx.vibrateShort?.({ type: "light" });
  },
};
export const localStorage = {
  getItem(key) {
    return wx.getStorageSync(key) || null;
  },
  setItem(key, value) {
    wx.setStorageSync(key, String(value));
  },
};

function NativeAudio() {
  const audio = wx.createWebAudioContext();
  return {
    get currentTime() {
      return audio.currentTime;
    },
    get sampleRate() {
      return audio.sampleRate;
    },
    get state() {
      return audio.state || "running";
    },
    get destination() {
      return audio.destination;
    },
    createOscillator: () => audio.createOscillator(),
    createBuffer: (...args) => audio.createBuffer(...args),
    createBufferSource: () => audio.createBufferSource(),
    createBiquadFilter: () => audio.createBiquadFilter(),
    createGain: () => audio.createGain(),
    createDynamicsCompressor: () =>
      audio.createDynamicsCompressor?.() || audio.createGain(),
    resume: () => Promise.resolve(audio.resume()),
    suspend: () => Promise.resolve(audio.suspend()),
  };
}
export const window = {
  get devicePixelRatio() {
    return devicePixelRatio;
  },
  AudioContext:
    typeof wx.createWebAudioContext === "function" ? NativeAudio : undefined,
};
