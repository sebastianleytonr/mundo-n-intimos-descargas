"use strict";

// Efectos transitorios: app.js administra confirmación, estado y retirada.
// Se usan scripts clásicos para que index.html también funcione con doble clic (file://).
const RevealEffects = (() => {
  const effects = new Map();
  const defaultName = "pop";
  const active = new Map();
  const groups = Object.freeze({
    cover: Object.freeze(["pop", "roll-away", "hinge", "shutter", "dissolve"]),
    image: Object.freeze(["iris", "focus", "rise", "unfold", "diamond"]),
  });

  function register(name, effect) {
    if (typeof name !== "string" || !name || typeof effect !== "function") {
      throw new TypeError("Un efecto necesita un nombre y una función asíncrona.");
    }
    if (effects.has(name)) throw new Error(`El efecto ${name} ya está registrado.`);
    effects.set(name, effect);
  }

  async function play(name, context) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const effect = effects.get(name) || effects.get(defaultName);
    await effect(context);
  }

  async function animate(element, slot, name, frames, duration = 600, options = {}) {
    if (!element?.isConnected || typeof element.animate !== "function") return false;
    const animation = element.animate(frames, {
      duration,
      easing: "cubic-bezier(.22, .61, .36, 1)",
      fill: "both",
      ...options,
    });
    animation.id = name;
    active.set(animation, { element, slot });
    try {
      await animation.finished;
      return true;
    } catch (error) {
      if (error.name !== "AbortError") throw error;
      return false;
    } finally {
      active.delete(animation);
      animation.cancel();
    }
  }

  function cancelFor(root) {
    window.RevealAnimations?.cancelFor(root);
    for (const [animation, { slot }] of active) {
      if (!root || root === slot || root.contains(slot)) {
        animation.cancel();
        active.delete(animation);
      }
    }
  }

  function cover(name, frames, duration) {
    register(name, ({ block, slot }) => animate(block, slot, `cover:${name}`, frames, duration));
  }

  function imageEffect(name, frames, duration) {
    register(`image:${name}`, ({ image, slot }) => animate(image, slot, `image:${name}`, frames, duration));
  }

  function playRandom(group, context) {
    const names = groups[group];
    if (!names) throw new TypeError(`Grupo de efectos desconocido: ${group}`);
    const name = names[Math.floor(Math.random() * names.length)];
    return play(group === "image" ? `image:${name}` : name, context);
  }

  // Cinco salidas de la cubierta numerada.
  cover("pop", [
      { transform: "translateY(0) scale(1)", opacity: 1, offset: 0 },
      { transform: "translateY(3%) scale(1.03, .93)", opacity: 1, offset: .18 },
      { transform: "translateY(-10%) scale(.96, 1.04)", opacity: 1, offset: .45 },
      { transform: "translateY(-18%) scale(.72)", opacity: 0, offset: 1 },
  ], 560);
  cover("roll-away", [
    { transform: "translateX(0) rotate(0deg) scale(1)", opacity: 1 },
    { transform: "translateX(14%) rotate(12deg) scale(.86)", opacity: 1, offset: .35 },
    { transform: "translateX(45%) rotate(100deg) scale(.1)", opacity: 0 },
  ], 620);
  cover("hinge", [
    { transform: "perspective(700px) rotateX(0deg)", transformOrigin: "50% 0%", opacity: 1 },
    { transform: "perspective(700px) rotateX(-55deg)", transformOrigin: "50% 0%", opacity: .9, offset: .55 },
    { transform: "perspective(700px) rotateX(-100deg)", transformOrigin: "50% 0%", opacity: 0 },
  ], 640);
  cover("shutter", [
    { clipPath: "inset(0% 0% 0% 0% round 4px)", opacity: 1 },
    { clipPath: "inset(0% 46% 0% 46% round 4px)", opacity: 1, offset: .7 },
    { clipPath: "inset(50% 50% 50% 50% round 4px)", opacity: 0 },
  ], 580);
  cover("dissolve", [
    { filter: "blur(0px)", transform: "scale(1)", opacity: 1 },
    { filter: "blur(3px)", transform: "scale(.96)", opacity: .65, offset: .45 },
    { filter: "blur(12px)", transform: "scale(.88)", opacity: 0 },
  ], 600);

  // Cinco entradas de la foto, después de retirar la cubierta.
  imageEffect("iris", [
    { clipPath: "circle(0% at 50% 50%)", opacity: .3 },
    { clipPath: "circle(72% at 50% 50%)", opacity: 1 },
  ], 580);
  imageEffect("focus", [
    { filter: "blur(12px)", transform: "scale(.9)", opacity: 0 },
    { filter: "blur(3px)", transform: "scale(.98)", opacity: .8, offset: .5 },
    { filter: "blur(0px)", transform: "scale(1)", opacity: 1 },
  ], 620);
  imageEffect("rise", [
    { transform: "translateY(22%) scale(.78)", opacity: 0 },
    { transform: "translateY(-3%) scale(.98)", opacity: 1, offset: .65 },
    { transform: "translateY(0) scale(1)", opacity: 1 },
  ], 600);
  imageEffect("unfold", [
    { transform: "perspective(700px) rotateY(-85deg) scale(.85)", opacity: 0 },
    { transform: "perspective(700px) rotateY(12deg) scale(.97)", opacity: 1, offset: .65 },
    { transform: "perspective(700px) rotateY(0deg) scale(1)", opacity: 1 },
  ], 660);
  imageEffect("diamond", [
    { clipPath: "polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)", opacity: .4 },
    { clipPath: "polygon(50% -50%, 150% 50%, 50% 150%, -50% 50%)", opacity: 1 },
  ], 620);

  return Object.freeze({ defaultName, register, play, playRandom, animate, cancelFor, cancelAll: () => cancelFor(null) });
})();
