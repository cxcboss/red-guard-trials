// The autoplay clock uses fixed steps, including a hidden or previously frozen
// tab. The foreground clock sleeps while a modal is open or waiting for input.
export function createClock({ advance, auto, sleeping, reportError, world, sound }) {
  let last = performance.now(),
    debt = 0,
    timer,
    frame,
    queued = false,
    stopped = false;
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    queued = false;
    if (!stopped && auto()) tick();
  };
  function reset() {
    last = performance.now();
    debt = 0;
  }
  function arm() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    if (stopped) return;
    if (auto() && (document.hidden || !document.hasFocus())) {
      timer = setTimeout(tick, document.hidden ? 250 : 33);
    } else if (!document.hidden && !sleeping()) {
      frame = requestAnimationFrame(tick);
    }
  }
  function tick() {
    if (stopped) return;
    const now = performance.now();
    const elapsed = Math.max(0, (now - last) / 1000);
    try {
      if (auto()) {
        last = now;
        debt += elapsed;
        const step = 1 / 30;
        while (debt >= step && performance.now() < now + 16 && auto()) {
          debt -= step;
          world.simulationOnly = document.hidden || debt >= step;
          sound.silent = world.simulationOnly;
          advance(step);
        }
        if (debt >= step && !queued) {
          queued = true;
          channel.port2.postMessage(0);
        }
      } else if (!document.hidden && !sleeping()) {
        const fps =
          world.mode === "home" ? (world.settings.economy ? 20 : 30) : world.settings.economy ? 30 : 120;
        if (elapsed >= 1 / fps - 0.001) {
          last = now;
          debt = 0;
          advance(Math.min(0.07, elapsed));
        }
      }
    } catch (e) {
      stopped = true;
      reportError(e);
    } finally {
      world.simulationOnly = false;
      sound.silent = document.hidden;
    }
    arm();
  }
  return {
    reset,
    arm,
    stop() {
      stopped = true;
      arm();
    },
    resume() {
      stopped = false;
      reset();
      arm();
    },
  };
}
