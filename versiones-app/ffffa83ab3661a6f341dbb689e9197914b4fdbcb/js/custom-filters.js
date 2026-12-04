"use strict";

// Los filtros y sus puntos pertenecen a la biblioteca global. Las URLs y las
// imágenes decodificadas son transitorias y no forman parte del guardado.
window.CustomFilters = (() => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const listeners = new Set();
  const images = new Map();
  let library = { version: 2, items: [] };
  let generation = 0;
  let registered = false;
  const emit = () => listeners.forEach(listener => listener());
  const route = asset => `/api/global/filters/${asset}`;

  function validateAnchors(anchors, width, height, singlePointScale) {
    if (!Number.isInteger(width) || width < 1 || width > 2048 || !Number.isInteger(height) || height < 1 || height > 2048) throw new Error("La imagen debe medir entre 1 y 2048 píxeles por lado.");
    if (!anchors || typeof anchors !== "object" || Array.isArray(anchors)) throw new Error("Elegí y marcá al menos un punto de contacto.");
    const keys = Object.keys(anchors), points = Object.values(anchors);
    if (!keys.length || keys.some(key => !["leftEye", "rightEye", "nose", "mouth"].includes(key))
        || points.some(point => !point || typeof point !== "object" || Array.isArray(point) || !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1)) throw new Error("Marcá todos los puntos de contacto elegidos dentro de la imagen.");
    if (anchors.leftEye && anchors.rightEye && anchors.leftEye.x >= anchors.rightEye.x) throw new Error("El ojo izquierdo debe quedar a la izquierda del ojo derecho de la imagen.");
    for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
      if (Math.hypot((points[i].x - points[j].x) * width, (points[i].y - points[j].y) * height) < 8) throw new Error("Separá los puntos de contacto al menos 8 píxeles.");
    }
    if (!Number.isFinite(singlePointScale) || singlePointScale < .25 || singlePointScale > 4) throw new Error("El tamaño para un solo punto debe estar entre 0,25 y 4.");
  }

  function register() {
    if (registered) return;
    registered = true;
    GlobalSave.register("customFilters", {
      defaultValue: { version: 2, items: [] },
      capture: () => clone(library),
      restore(value) {
        if (Number.isInteger(value?.version) && value.version > 2) throw Object.assign(new Error("La biblioteca de filtros requiere una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
        if (![1, 2].includes(value?.version) || !Array.isArray(value.items)) throw new Error("No se puede abrir esta biblioteca de filtros.");
        const restored = clone(value);
        if (restored.version === 1) {
          if (restored.items.some(item => !Array.isArray(item.eyes) || item.eyes.length !== 2)) throw new Error("No se puede abrir esta biblioteca de filtros.");
          // Migración explícita: los ojos antiguos siguen siendo los dos puntos
          // activos. Conservamos eyes y todos los campos ajenos a esta versión.
          restored.items = restored.items.map(item => ({ ...item, anchors: { leftEye: item.eyes?.[0], rightEye: item.eyes?.[1] } }));
          restored.version = 2;
        }
        restored.items.forEach(item => validateAnchors(item.anchors, item.width, item.height, item.singlePointScale === undefined ? 1 : item.singlePointScale));
        generation++;
        images.clear();
        library = restored;
        emit();
      },
    });
  }

  async function image(id) {
    const record = library.items.find(item => item.id === id);
    if (!record) throw new Error("Este filtro no está disponible en la biblioteca global.");
    if (images.has(id)) return images.get(id);
    const token = generation;
    const pending = (async () => {
      const asset = await EpisodeStorage.request(route(record.asset));
      try {
        if (token !== generation) throw new Error("La biblioteca cambió mientras se cargaba el filtro.");
        const img = new Image();
        img.src = asset.url;
        await img.decode();
        if (token !== generation) throw new Error("La biblioteca cambió mientras se cargaba el filtro.");
        if (img.naturalWidth !== record.width || img.naturalHeight !== record.height) throw new Error("La imagen del filtro no coincide con su guardado.");
        return img;
      } finally {
        // Cada GET local proporciona una URL propia. La imagen ya decodificada
        // permanece utilizable sin retener la URL del archivo.
        if (asset.url.startsWith("blob:")) URL.revokeObjectURL(asset.url);
      }
    })();
    images.set(id, pending);
    pending.catch(() => { if (images.get(id) === pending) images.delete(id); });
    return pending;
  }

  async function add({ name, blob, width, height, anchors, singlePointScale = 1 }) {
    name = name.trim();
    if (GlobalSave.getStatus().state === "conflict") throw new Error("Cargá el guardado global del disco antes de crear un filtro.");
    if (!GlobalSave.isReady()) throw new Error("Autorizá el acceso en Permisos Requeridos para crear filtros.");
    if (!name || name.length > 48) throw new Error("Escribí un nombre de hasta 48 caracteres.");
    if (library.items.length >= 300) throw new Error("La biblioteca global ya tiene el máximo de 300 filtros creados.");
    validateAnchors(anchors, width, height, singlePointScale);
    const confirmedAnchors = clone(anchors);
    const token = generation;
    const asset = crypto.randomUUID();
    await GlobalSave.flush();
    if (generation !== token || !GlobalSave.isReady()) throw new Error("La biblioteca cambió. Volvé a crear el filtro.");
    const stored = await EpisodeStorage.request(route(asset), {
      method: "PUT", headers: { "Content-Type": "image/png" }, body: blob,
    });
    if (stored.url?.startsWith("blob:")) URL.revokeObjectURL(stored.url);
    if (generation !== token || !GlobalSave.isReady()) throw new Error("La biblioteca cambió. El filtro no se agregó; volvé a intentarlo.");
    if (stored.width !== width || stored.height !== height) throw new Error("No se pudo verificar la imagen guardada del filtro.");
    const record = { id: `custom-${asset}`, name, asset, width, height, anchors: confirmedAnchors, singlePointScale };
    library.items.push(record);
    // Publicar y registrar la decisión antes de cargar miniaturas o el motor.
    GlobalSave.changed();
    emit();
    try { await GlobalSave.flush(); return { record: clone(record), saved: true }; }
    catch (error) { return { record: clone(record), saved: false, message: error.message }; }
  }

  return Object.freeze({ register, add, image,
    list: () => clone(library.items),
    get: id => { const item = library.items.find(record => record.id === id); return item ? clone(item) : null; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
