"use strict";

// Solo los nombres confirmados son durables. Reproducciones y destinos de
// cámara siguen siendo transitorios y conservan sus IDs internos originales.
window.AnimationNames = (() => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const listeners = new Set();
  const defaults = { version: 1, names: {} };
  let config = clone(defaults), registered = false;
  const validId = id => typeof id === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(id);
  const validName = name => typeof name === "string" && Boolean(name.trim()) && name.length <= 80 && !/[\u0000-\u001f\u007f]/.test(name);
  function validate(value) {
    if (value?.version > 1) throw Object.assign(new Error("Los nombres de animaciones requieren una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
    if (!value || Array.isArray(value) || value.version !== 1 || !value.names || typeof value.names !== "object" || Array.isArray(value.names)
      || Object.keys(value.names).length > 300 || Object.entries(value.names).some(([id, name]) => !validId(id) || !validName(name))) {
      throw Object.assign(new Error("El guardado de nombres de animaciones no es válido."), { code: "INVALID_STATE" });
    }
  }
  const notify = () => listeners.forEach(listener => listener());
  function register() {
    if (registered) return;
    registered = true;
    GlobalSave.register("animationNames", { defaultValue: clone(defaults), capture: () => clone(config),
      restore(value) { validate(value); config = clone(value); notify(); },
    });
  }
  function rename(id, value) {
    if (!GlobalSave.isReady()) throw new Error("Autorizá el acceso desde Permisos Requeridos para renombrar animaciones.");
    const name = typeof value === "string" ? value.trim().normalize("NFC") : "";
    if (!validId(id) || !validName(name)) throw new Error("Escribí un nombre de entre 1 y 80 caracteres, sin saltos de línea.");
    const next = { ...config, names: { ...config.names, [id]: name } };
    validate(next);
    if (config.names[id] === name) return;
    config = next;
    GlobalSave.changed();
    notify();
  }
  return Object.freeze({ register, rename,
    get: (id, fallback) => Object.hasOwn(config.names, id) ? config.names[id] : fallback,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
