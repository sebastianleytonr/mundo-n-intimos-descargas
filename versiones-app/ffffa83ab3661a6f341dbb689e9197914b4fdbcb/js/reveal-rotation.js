"use strict";

// Historial de visitas del episodio. Las preferencias y el modo Test son aparte.
window.RevealRotation = (() => {
  const defaults = Object.freeze({ version: 1, used: Object.freeze([]), cycle: Object.freeze([]), last: null });
  const clone = value => JSON.parse(JSON.stringify(value));
  const id = value => typeof value === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(value);
  const ids = value => Array.isArray(value) && value.length <= 1000 && value.every(id) && new Set(value).size === value.length;
  let state = clone(defaults);

  function register() {
    EpisodeSave.register("revealRotation", {
      defaultValue: clone(defaults),
      capture: () => clone(state),
      restore(value) {
        if (Number.isInteger(value?.version) && value.version > 1) throw Object.assign(new Error("El sorteo de animaciones requiere una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
        if (!value || value.version !== 1 || !ids(value.used) || !ids(value.cycle)
            || value.cycle.some(item => !value.used.includes(item))
            || !(value.last === null || id(value.last) && value.used.includes(value.last) && value.cycle.includes(value.last))) {
          throw Object.assign(new Error("El historial del sorteo contiene datos inválidos. Se conserva el guardado."), { code: "INVALID_STATE" });
        }
        state = clone(value);
      },
    });
  }

  function pick(candidates) {
    if (!candidates.length) return null;
    // Los episodios con selecciones antiguas pueden tener varias vueltas parciales.
    // Primero dar paso a los personajes que aún no visitaron este episodio.
    let available = candidates.filter(item => !state.used.includes(item));
    if (!available.length) available = candidates.filter(item => !state.cycle.includes(item));
    if (!available.length) {
      state.cycle = [];
      // Al empezar otra vuelta, evitar también una repetición pegada al final.
      available = candidates.length > 1 ? candidates.filter(item => item !== state.last) : candidates;
    }
    const selected = available[Math.floor(Math.random() * available.length)];
    if (!state.used.includes(selected)) state.used.push(selected);
    if (!state.cycle.includes(selected)) state.cycle.push(selected);
    state.last = selected;
    return selected;
  }

  return Object.freeze({ register, pick });
})();
