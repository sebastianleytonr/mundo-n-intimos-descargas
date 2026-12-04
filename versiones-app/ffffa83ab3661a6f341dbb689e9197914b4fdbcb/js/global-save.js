"use strict";

// Misma durabilidad que los episodios, con un archivo y una revisión globales.
window.GlobalSave = (() => {
  const engine = createStateSave({ global: true });
  const keys = Object.freeze(["sounds", "customFilters", "cameraImages", "cameraFilters", "cameraFilterIntensity", "appearance"]);
  let scope = null;
  let loading = null;
  let ready = false;
  const clone = value => JSON.parse(JSON.stringify(value));

  async function initialize({ reload = false } = {}) {
    if (loading) return loading;
    const target = EpisodeStorage.getScope();
    if (ready && scope === target && !reload) return;
    ready = false;
    loading = (async () => {
      const { state } = await EpisodeStorage.request("/api/global/state");
      await engine.open("global", state);
      scope = target;
      ready = engine.getStatus().state !== "conflict";
    })();
    try { await loading; }
    catch (error) { engine.reportError(error); throw error; }
    finally { loading = null; }
  }

  async function migrateEpisode(name, values) {
    const images = values.cameraImages;
    const selections = Array.isArray(images) ? images : (Array.isArray(images?.items) ? images.items : Array.isArray(images?.cameras) ? images.cameras.flat() : []);
    const future = values.customFilters?.version > 2 || values.sounds?.version > 1
      || images?.version > 3 || selections.some(item => item?.layout?.version > 2);
    if (future) throw Object.assign(new Error("Los ajustes antiguos requieren una versión más nueva de la página. Se conserva el guardado."), { code: "UNSUPPORTED_STATE_VERSION" });
    await initialize();
    await engine.flush();
    const current = engine.getFeatures();
    const additions = {};
    for (const key of keys) {
      if (!Object.hasOwn(current, key) && Object.hasOwn(values, key)) additions[key] = clone(values[key]);
    }
    const normalize = library => (library?.items || []).map(item => library.version === 1
      ? { ...clone(item), anchors: { leftEye: item.eyes[0], rightEye: item.eyes[1] } } : clone(item));
    const existing = normalize(current.customFilters);
    const incoming = values.customFilters?.items || [];
    const missing = incoming.filter(item => !existing.some(known => known.id === item.id));
    if (existing.length + missing.length > 300) throw new Error("La biblioteca global supera el máximo de 300 filtros. Se conservan los filtros originales del episodio.");
    if (current.customFilters && missing.length) {
      // v1 utilizaba dos ojos; v2 permite puntos individuales. La unión conserva
      // los campos desconocidos de ambos catálogos sin cambiar IDs existentes.
      const items = missing.map(item => values.customFilters.version === 1
        ? { ...clone(item), anchors: { leftEye: item.eyes[0], rightEye: item.eyes[1] } } : clone(item));
      additions.customFilters = { ...clone(values.customFilters), ...clone(current.customFilters), version: 2, items: [...existing, ...items] };
    }
    if (!Object.keys(additions).length) return;
    const sound = additions.sounds?.reveal?.asset;
    await EpisodeStorage.request("/api/global/migrate-assets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ episode: name, filters: missing.map(item => item.asset), sounds: sound ? [{ id: sound.id, format: sound.format }] : [] }),
    });
    // Solo publicar referencias una vez copiadas todas las dependencias. Los
    // originales y sus campos legacy quedan intactos como copias de seguridad.
    await engine.mergeFeatures(additions);
  }

  return Object.freeze({ ...engine, keys, initialize, migrateEpisode,
    isReady: () => ready && scope === EpisodeStorage.getScope() && engine.getStatus().state !== "conflict",
  });
})();
