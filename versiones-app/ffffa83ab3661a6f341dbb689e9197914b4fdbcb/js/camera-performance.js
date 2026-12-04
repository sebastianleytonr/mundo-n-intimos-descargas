"use strict";

// Preferencia global; las mediciones de FPS y los fotogramas nunca se guardan.
window.CameraPerformance = (() => {
  const DEFAULTS = Object.freeze({ version: 1, withEffects: 24, withoutEffects: 24, effectResolution: 360 });
  const listeners = new Set();
  const clone = value => JSON.parse(JSON.stringify(value));
  let state = { ...DEFAULTS };
  let registered = false;

  function validate(value) {
    if (value && value.version > 1) throw Object.assign(new Error("Estos ajustes de cámaras requieren una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
    if (!value || Array.isArray(value) || value.version !== 1
      || [value.withEffects, value.withoutEffects].some(rate => !Number.isInteger(rate) || rate < 0 || rate > 120)) {
      throw new Error("El guardado de rendimiento de cámaras no es válido.");
    }
    if (Object.hasOwn(value, "effectResolution") && ![0, 360, 480, 540, 720, 1080].includes(value.effectResolution)) {
      throw new Error("Elegí una resolución de 1280 × 720, 960 × 540, 854 × 480 o 640 × 360 para los efectos.");
    }
  }

  function get() { return clone(state); }
  function notify() { listeners.forEach(listener => listener(get())); }

  function set(value) {
    if (!window.GlobalSave?.isReady()) throw new Error("Autorizá el acceso desde Permisos Requeridos para cambiar estos ajustes.");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Los ajustes de rendimiento no son válidos.");
    // Los argumentos de FPS de clientes anteriores ya no cambian el ritmo fijo.
    const next = { ...state, withEffects: 24, withoutEffects: 24 };
    if (Object.hasOwn(value, "effectResolution")) next.effectResolution = value.effectResolution;
    validate(next);
    if (next.withEffects === state.withEffects && next.withoutEffects === state.withoutEffects && next.effectResolution === state.effectResolution) return get();
    state = next;
    // Registrar la decisión antes de reiniciar cualquier procesamiento de video.
    GlobalSave.changed();
    notify();
    return get();
  }

  function register() {
    if (registered) return;
    registered = true;
    GlobalSave.register("cameraPerformance", {
      defaultValue: { ...DEFAULTS }, capture: get,
      restore(value) {
        const next = value === undefined ? { ...DEFAULTS } : value;
        validate(next);
        // Normalización explícita de v1: validar primero el guardado anterior,
        // luego usar 24 FPS en ambos modos y 360p si no había resolución.
        // No escribe al cargar; conserva resolución confirmada y campos ajenos.
        state = { effectResolution: DEFAULTS.effectResolution, ...clone(next), withEffects: 24, withoutEffects: 24 };
        notify();
      },
    });
  }

  return Object.freeze({ get, set, register, subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  } });
})();
