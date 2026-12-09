"use strict";

// Historial de visitas del episodio. Las preferencias y el modo Test son aparte.
(() => {
  const defaults = Object.freeze({ version: 3, used: Object.freeze([]), cycle: Object.freeze([]), last: null });
  const weights = new Map([["dino-chan", 3], ["confesion-poe", 3]]);
  const earlyReveals = new Set(["dino-chan", "confesion-poe"]);
  const earlyRevealLimit = 30;
  const weightOf = item => weights.get(item) ?? 1;
  const clone = value => JSON.parse(JSON.stringify(value));
  const id = value => typeof value === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(value);
  const ids = value => Array.isArray(value) && value.length <= 1000 && value.every(id);
  const unique = values => new Set(values).size === values.length;
  let state = clone(defaults);

  function validateState(value) {
    if (Number.isInteger(value?.version) && value.version > defaults.version) {
      throw Object.assign(new Error("El sorteo de animaciones requiere una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION", status: 409 });
    }
    if (!value || ![1, 2, 3].includes(value.version) || !ids(value.used) || !unique(value.used) || !ids(value.cycle)
        || value.version !== 2 && !unique(value.cycle)
        || value.cycle.some(item => !value.used.includes(item))
        || !(value.last === null || value.cycle.includes(value.last))) {
      throw Object.assign(new Error("El historial del sorteo contiene datos inválidos. Se conserva el guardado."), { code: "INVALID_STATE", status: 400 });
    }
  }

  function register() {
    EpisodeSave.register("revealRotation", {
      defaultValue: clone(defaults),
      capture: () => clone(state),
      restore(value) {
        validateState(value);
        const restored = clone(value);
        // En v2 una animación podía salir varias veces. Una aparición basta
        // para excluirla de esta vuelta en v3. La vuelta de v1 ya era única.
        if (restored.version === 2) restored.cycle = [...new Set(restored.cycle)];
        state = { ...restored, version: defaults.version };
      },
    });
  }

  function drawWeighted(available) {
    const totalWeight = available.reduce((sum, item) => sum + weightOf(item), 0);
    let ticket = Math.floor(Math.random() * totalWeight);
    for (const item of available) {
      ticket -= weightOf(item);
      if (ticket < 0) return item;
    }
  }

  function pick(candidates) {
    if (!candidates.length) return null;
    let available = candidates.filter(item => !state.cycle.includes(item));
    if (!available.length) {
      state.cycle = [];
      available = candidates.length === 1 ? candidates : candidates.filter(item => item !== state.last);
    }
    const pendingEarly = available.filter(item => earlyReveals.has(item));
    const slotsLeft = earlyRevealLimit - state.cycle.length;
    if (pendingEarly.length > 0 && slotsLeft <= pendingEarly.length) available = pendingEarly;
    const selected = drawWeighted(available);
    if (!state.used.includes(selected)) state.used.push(selected);
    state.cycle.push(selected);
    state.last = selected;
    return selected;
  }

  if (typeof module === "object" && module.exports) module.exports = { validateState };
  else window.RevealRotation = Object.freeze({ register, pick, validateState });
})();
