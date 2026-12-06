"use strict";

window.HuntFootsteps = (() => {
  // Ataques de la pista incluida en a-la-caza.webm, en segundos. La pisada
  // inicial y las dos últimas se oyen cuando los pies están fuera del plano.
  const steps = [
    [0.75, .30], [1.58, .40], [2.47, .50], [3.37, .76], [4.28, .68], [5.17, .58],
    [10.30, .94], [10.75, 1], [11.12, .85], [11.42, .71], [11.70, .49], [12.04, .28],
  ];

  // El marco de cámara cuelga desde arriba y oscila más tiempo que un puesto.
  const jolt = [[0, 0], [.09, 1], [.25, -.65], [.44, .36], [.66, -.16], [1, 0]];
  const sway = [[0, 0], [.13, 1], [.37, -.66], [.61, .31], [.81, -.12], [1, 0]];

  function attach(video, surface) {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const running = new Set();
    const track = video.addTextTrack("metadata");
    track.mode = "hidden";

    function settle() {
      for (const animation of running) animation.cancel();
      running.clear();
    }

    function animate(target, frames, duration, delay) {
      const animation = target.animate(frames, { duration, delay, composite: "add" });
      running.add(animation);
      animation.onfinish = () => running.delete(animation);
    }

    function impact(time, strength, index) {
      const age = (video.currentTime - time) * 1000;
      if (motion.matches || video.paused || video.seeking || age > 160) return;
      const size = surface.clientHeight * .011 * strength;
      const side = index % 2 ? 1 : -1;
      const sceneFrames = jolt.map(([offset, amount]) => ({
        offset, translate: `${side * size * .42 * amount}px ${size * amount}px`,
      }));
      // El lienzo sigue recortando en el mismo lugar. El fondo, el personaje
      // y las capas visibles reciben el mismo impulso dentro de ese encuadre.
      for (const layer of surface.querySelectorAll(":scope > :not(.scene-backdrop, [hidden]), .background-tiles")) {
        animate(layer, sceneFrames, 210, -age);
      }

      function wobble(target, order, camera) {
        const direction = order % 2 ? -side : side;
        const variation = .8 + ((order * 5) % 7) * .06;
        const tilt = (camera ? 5.4 : 3.6) * strength * variation * direction;
        const travel = (camera ? .48 : 1.05) * size * variation;
        const frames = sway.map(([offset, amount]) => ({
          offset,
          translate: `0px ${-travel * amount}px`,
          rotate: `${tilt * amount}deg`,
        }));
        const lag = (camera ? 33 : 5) + (order * 17) % 43;
        animate(target, frames, (camera ? 540 : 365) + (order * 11) % 55, lag - age);
      }
      const rows = ".ranking-row:not([hidden])";
      surface.querySelectorAll(rows + " .ranking-block:not([hidden]) .rank-slot")
        .forEach((slot, order) => wobble(slot, order, false));
      surface.querySelectorAll(rows + " .camera-block")
        .forEach((camera, order) => wobble(camera, order, true));
    }

    // El reloj del video dispara cada impacto aunque el audio salga por la
    // ventana del control. Una pausa o un salto nunca acumula golpes atrasados.
    const cues = steps.map(([time, strength], index) => {
      const cue = new VTTCue(time, time + .15, "pisada");
      cue.onenter = () => impact(time, strength, index);
      track.addCue(cue);
      return cue;
    });
    motion.addEventListener("change", settle);
    video.addEventListener("seeking", settle);
    video.addEventListener("pause", settle);
    return () => {
      motion.removeEventListener("change", settle);
      video.removeEventListener("seeking", settle);
      video.removeEventListener("pause", settle);
      for (const cue of cues) cue.onenter = null;
      track.mode = "disabled";
      settle();
    };
  }

  return Object.freeze({ attach });
})();
