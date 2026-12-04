"use strict";

// Permiso transitorio: depende del archivo de la carpeta actual, nunca del guardado.
window.AdminMode = (() => {
  const listeners = new Set();
  let active = false, generation = 0;
  function publish(value) {
    if (active === value) return;
    active = value;
    listeners.forEach(listener => listener(active));
  }
  async function refresh() {
    const token = ++generation, scope = EpisodeStorage.getScope();
    let allowed = false;
    try {
      const result = await EpisodeStorage.request("/api/admin", { signal: AbortSignal.timeout(3000) });
      allowed = result.admin === true;
    } catch { /* Sin acceso o ante un error, las herramientas quedan ocultas. */ }
    if (token !== generation) return active;
    publish(allowed && scope === EpisodeStorage.getScope());
    return active;
  }
  function subscribe(listener) { listeners.add(listener); listener(active); return () => listeners.delete(listener); }
  window.addEventListener("focus", () => { refresh(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  return Object.freeze({ refresh, subscribe, isActive: () => active });
})();
