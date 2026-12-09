"use strict";

// Presentación transitoria: la posición final ya pertenece al guardado central.
window.ImageDrop = (() => {
  function play({ overlay, surface, bottomInset = 0 }, onDone = () => {}) {
    if (!overlay?.animate || !surface?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
    const bounds = surface.getBoundingClientRect(), rect = overlay.getBoundingClientRect();
    if (!bounds.height || !rect.width || !rect.height) return null;

    // Empezar con la imagen completa por encima del borde, incluso si es grande
    // o su destino está cerca de la parte inferior de la escena.
    const distance = Math.max(24, rect.bottom - bounds.top + bounds.height * .025);
    const fall = Math.min(780, Math.max(460, Math.sqrt(2 * distance / (bounds.height * 3.8)) * 1000));
    const duration = fall + 440, bounce = Math.min(bounds.height * .045, rect.height * .2);
    const origin = `50% ${(1 - bottomInset) * 100}%`;
    const frame = (time, y, sx = 1, sy = 1, easing = "linear") => ({ offset: time / duration, easing,
      transformOrigin: origin, transform: `translate(-50%, -50%) translateY(${y}px) scale(${sx}, ${sy})` });
    const frames = [
      // Esta curva es una aceleración cuadrática: arranca quieta y gana velocidad.
      frame(0, -distance, 1, 1, "cubic-bezier(.333333, 0, .666667, .333333)"),
      frame(fall, 0, 1, 1, "ease-out"),
      frame(fall + 55, 0, 1.065, .91, "ease-out"),
      frame(fall + 170, -bounce, .99, 1.015, "ease-in"),
      frame(fall + 280, 0, 1.025, .97, "ease-out"),
      frame(fall + 350, -bounce * .19, 1, 1, "ease-in"),
      frame(duration, 0),
    ];
    overlay.classList.add("is-image-dropping");
    const animation = overlay.animate(frames, { duration, fill: "both", easing: "linear" });
    // La sacudida empieza en el primer contacto, sin temporizadores ni escrituras.
    // `translate` no sustituye las transformaciones de otros efectos de la escena.
    const strength = Math.min(3, Math.max(.8, bounds.height * .0025));
    const shake = surface.animate([
      [0, 0], [.35, 1], [-.6, -.65], [.45, .4], [-.25, -.2], [.1, .08], [0, 0],
    ].map(([x, y]) => ({ translate: `${x * strength}px ${y * strength}px` })),
    { duration: 300, delay: fall, easing: "linear" });
    let active = true;
    const cancel = () => {
      if (!active) return;
      active = false;
      animation.cancel(); shake.cancel();
      overlay.classList.remove("is-image-dropping");
      onDone();
    };
    animation.onfinish = cancel;
    animation.oncancel = cancel;
    return { cancel };
  }
  return Object.freeze({ play });
})();
