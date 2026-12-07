"use strict";

// Acceso autorizado a la carpeta de index.html. Los datos viven en su subcarpeta
// episodios; nunca se escribe fuera de la carpeta que autoriza la persona.
window.EpisodeFiles = (() => {
  const MAX_STATE_BYTES = 128 * 1024;
  const MAX_GLOBAL_STATE_BYTES = 4 * 1024 * 1024;
  const MAX_FILTER_BYTES = 16 * 1024 * 1024;
  const MAX_SOUND_BYTES = 20 * 1024 * 1024;
  const MAX_LIBRARY_BYTES = 32 * 1024 * 1024;
  const MAX_LIBRARY_STATE_BYTES = 1024 * 1024;
  const ASSET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const DB_NAME = "mundo-n-top10-folders-v1";
  const LAYOUT_VERSION = 2;
  const RANK_STREAMER_IDS = [1, 2, 3, 4, 5];
  const LAYOUT_STREAMER_COUNTS = { three: 3, four: 4, "three-host": 3, five: 5, "six-media": 3 };
  const pageUrl = typeof location !== "undefined" ? new URL(location.href) : null;
  const pageParts = pageUrl?.protocol === "file:" ? pageUrl.pathname.split("/").filter(Boolean).map(decodeURIComponent) : [];
  const expectedFolderName = pageParts.length > 1 ? pageParts.at(-2) : "";
  const FOLDER_KEY = "app-folder-v2:" + (pageUrl?.pathname || "index.html");
  const supported = typeof window.showDirectoryPicker === "function";
  const queues = new Map();
  const operations = new Set();
  const imageUrls = new Map();
  const soundFolderCache = new Map();
  let soundFolderCacheEpoch = -1;
  let root = null;
  let scope = "";
  let ready = false;
  let remembered = true;
  let database;
  let folderEpoch = 0;

  const clone = value => JSON.parse(JSON.stringify(value));
  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const error = (message, code = "STORAGE_ERROR", status = 500) => Object.assign(new Error(message), { code, status });
  const missing = cause => cause?.name === "NotFoundError";

  function validateName(value) {
    const name = typeof value === "string" ? value.trim().normalize("NFC") : "";
    if (!name || name.length > 80 || /[<>:"/\\|?*\x00-\x1f\x7f]/.test(name) || /\.$/.test(name) || /^\./.test(name)
        || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name)) {
      throw error("Escribí un nombre de episodio de hasta 80 caracteres, sin símbolos de ruta ni punto al final.", "INVALID_EPISODE", 400);
    }
    return name;
  }

  function invalid() {
    throw error("El guardado contiene datos inválidos. Se conserva el archivo anterior.", "INVALID_STATE", 400);
  }

  function validSoundFilename(name) {
    return typeof name === "string" && name.length <= 160 && /^[^.]/.test(name)
      && !/[<>:"/\\|?*\u0000-\u001f\u007f]/.test(name) && /\.(wav|mp3)$/i.test(name)
      && !/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name);
  }

  function validSoundFolder(folder) {
    return typeof folder === "string" && folder.length > 0 && folder.length <= 1024
      && folder.split("/").every(part => part.length > 0 && part.length <= 160 && !part.startsWith(".") && !/[.\s]$/.test(part)
        && !/[<>:"\\|?*\u0000-\u001f\u007f]/.test(part)
        && !/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part));
  }

  function validSoundSource(source) {
    return isObject(source) && validSoundFilename(source.name) && typeof source.digest === "string" && /^[0-9a-f]{64}$/.test(source.digest)
      && (source.folder === undefined || validSoundFolder(source.folder));
  }

  function validateFeatures(features, maxFilters = 30) {
    if (!isObject(features)) invalid();
    function walk(value, depth = 0) {
      if (depth > 20) invalid();
      if (value === null || typeof value === "string" || typeof value === "boolean") return;
      if (typeof value === "number") { if (!Number.isFinite(value)) invalid(); return; }
      if (typeof value !== "object") invalid();
      for (const [key, child] of Object.entries(value)) {
        if (["__proto__", "constructor", "prototype"].includes(key)) invalid();
        walk(child, depth + 1);
      }
    }
    walk(features);
    const cameraSlots = value => Array.isArray(value) && value.length >= 3 && value.length <= 6;
    const legacyCameraSlots = value => Array.isArray(value) && value.length === 3;
    if (features.layout !== undefined) {
      const layout = features.layout;
      if (!isObject(layout)) invalid();
      if (Number.isInteger(layout.version) && layout.version > 1) throw error("La distribución de este episodio requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (layout.version !== 1 || typeof layout.mode !== "string" || !Object.hasOwn(LAYOUT_STREAMER_COUNTS, layout.mode)) invalid();
    }
    if (features.sceneMedia !== undefined) SceneMediaFormat.validateState(features.sceneMedia);
    if (features.names !== undefined && (!cameraSlots(features.names) || features.names.some(name => typeof name !== "string" || !name.trim() || name.length > 24))) invalid();
    if (features.ranking !== undefined) {
      const ranking = features.ranking;
      if (!isObject(ranking) || !Array.isArray(ranking.imageRevisions) || ranking.imageRevisions.length < 3 || ranking.imageRevisions.length > RANK_STREAMER_IDS.length
          || !Array.isArray(ranking.revealed) || ranking.revealed.length !== ranking.imageRevisions.length) invalid();
      for (const ranks of ranking.revealed) {
        if (!Array.isArray(ranks) || ranks.length > 10 || ranks.some((rank, index) => rank !== 10 - index)) invalid();
      }
      if (ranking.imageRevisions.some(revision => revision !== null && (typeof revision !== "string" || !revision || revision.length > 128))) invalid();
    }
    if (features.rankViewer !== undefined) {
      const viewer = features.rankViewer;
      if (!isObject(viewer)) invalid();
      if (Number.isInteger(viewer.version) && viewer.version > 1) throw error("La vista ampliada de este episodio requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (viewer.version !== 1) invalid();
      const selection = viewer.selection;
      if (selection !== null && (!isObject(selection)
          || !RANK_STREAMER_IDS.includes(selection.streamerId)
          || !Number.isInteger(selection.rank) || selection.rank < 1 || selection.rank > 10
          || !(selection.imageRevision === null || typeof selection.imageRevision === "string" && selection.imageRevision.length > 0 && selection.imageRevision.length <= 128))) invalid();
    }
    if (features.instantImage !== undefined) {
      const instant = features.instantImage;
      if (!isObject(instant)) invalid();
      if (Number.isInteger(instant.version) && instant.version > 2) throw error("La imagen instantánea requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (![1, 2].includes(instant.version) || instant.version === 2 && (!Array.isArray(instant.images) || instant.images.length > 100)) invalid();
      const entries = instant.version === 1 ? [instant] : instant.images, ids = new Set();
      for (const entry of entries) {
        if (!isObject(entry)) invalid();
        const layout = entry.layout, image = entry.image;
        if (!isObject(layout) || !isObject(layout.crop)
            || ["x", "y"].some(key => !Number.isFinite(layout[key]) || layout[key] < 0 || layout[key] > 1)
            || !Number.isFinite(layout.height) || layout.height < 48 || layout.height > 1080
            || ["top", "right", "bottom", "left"].some(key => !Number.isFinite(layout.crop[key]) || layout.crop[key] < 0 || layout.crop[key] > .45)) invalid();
        if (image === null && instant.version === 1) continue;
        if (!isObject(image) || typeof image.id !== "string" || !ASSET_ID.test(image.id)
            || typeof image.name !== "string" || !image.name.trim() || image.name.length > 160 || /[\u0000-\u001f\u007f]/.test(image.name)
            || !Number.isInteger(image.width) || image.width < 1 || image.width > 16384 || image.height !== 720 || ids.has(image.id)) invalid();
        ids.add(image.id);
      }
    }
    if (features.cameras !== undefined) {
      if (!cameraSlots(features.cameras)) invalid();
      for (const camera of features.cameras) {
        if (!isObject(camera) || typeof camera.url !== "string" || camera.url.length > 4096 || typeof camera.muted !== "boolean") invalid();
        if (camera.url) {
          let url;
          try { url = new URL(camera.url); } catch { invalid(); }
          if (url.origin !== "https://vdo.ninja" || url.pathname !== "/" || url.username || url.password || !/^[a-zA-Z0-9_-]{1,128}$/.test(url.searchParams.get("view") || "")
              || ["push", "publish", "webcam", "screenshare", "director"].some(key => url.searchParams.has(key))) invalid();
          // Los ajustes opcionales de calidad siguen dentro de la URL del episodio.
          // Validar también aliases y valores repetidos; conservar otros parámetros.
          for (const key of ["videobitrate", "vb", "bitrate"]) {
            if (url.searchParams.getAll(key).some(value => !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 60000)) invalid();
          }
          for (const key of ["codec", "videocodec", "codecs"]) {
            if (url.searchParams.getAll(key).some(value => !/^(vp8|vp9|h264|h265|av1|webp|hardware)(,(vp8|vp9|h264|h265|av1|webp|hardware)){0,6}$/i.test(value))) invalid();
          }
        }
      }
    }
    if (features.revealRotation !== undefined) {
      const rotation = features.revealRotation;
      if (!isObject(rotation)) invalid();
      if (Number.isInteger(rotation.version) && rotation.version > 1) throw error("El sorteo de animaciones requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      const id = value => typeof value === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(value);
      const ids = value => Array.isArray(value) && value.length <= 1000 && value.every(id) && new Set(value).size === value.length;
      if (rotation.version !== 1 || !ids(rotation.used) || !ids(rotation.cycle)
          || rotation.cycle.some(item => !rotation.used.includes(item))
          || !(rotation.last === null || id(rotation.last) && rotation.used.includes(rotation.last) && rotation.cycle.includes(rotation.last))) invalid();
    }
    if (features.revealEffects !== undefined) {
      const reveal = features.revealEffects;
      if (!isObject(reveal)) invalid();
      if (Number.isInteger(reveal.version) && reveal.version > 4) throw error("Los efectos de revelado requieren una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (![1, 2, 3, 4].includes(reveal.version)) invalid();
      if (Object.hasOwn(reveal, "charactersEnabled") && typeof reveal.charactersEnabled !== "boolean") invalid();
      const chance = reveal.version === 1 ? reveal.marioChance : reveal.chance;
      if (reveal.version < 3 && (!Number.isInteger(chance) || chance < 0 || chance > 100)) invalid();
      if (reveal.version >= 2 && reveal.version <= 3 && (!Array.isArray(reveal.enabled) || reveal.enabled.length > (reveal.version === 3 ? 1000 : 100)
          || reveal.version === 3 && !reveal.enabled.length
          || reveal.enabled.some(id => typeof id !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(id))
          || new Set(reveal.enabled).size !== reveal.enabled.length)) invalid();
    }
    if (features.animationNames !== undefined) {
      const names = features.animationNames;
      if (!isObject(names)) invalid();
      if (Number.isInteger(names.version) && names.version > 1) throw error("Los nombres de animaciones requieren una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (names.version !== 1 || !isObject(names.names) || Object.keys(names.names).length > 300
        || Object.entries(names.names).some(([id, name]) => !/^[a-z][a-z0-9-]{0,63}$/.test(id) || typeof name !== "string" || !name.trim() || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name))) invalid();
    }
    if (features.appearance !== undefined && (!isObject(features.appearance) || typeof features.appearance.overlay !== "boolean")) invalid();
    if (features.pelado !== undefined) {
      const pelado = features.pelado;
      if (!isObject(pelado)) invalid();
      if (Number.isInteger(pelado.version) && pelado.version > 1) throw error("La hora de los pelados requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (pelado.version !== 1 || typeof pelado.enabled !== "boolean") invalid();
      const { minSize, maxSize, chance } = pelado;
      if ([minSize, maxSize].some(size => size !== undefined && (!Number.isInteger(size) || size < 1 || size > 4096))) invalid();
      // La restauración ajusta un límite ausente al valor explícito si hace falta.
      if (minSize !== undefined && maxSize !== undefined && minSize > maxSize) invalid();
      if (chance !== undefined && (!Number.isFinite(chance) || chance < 0 || chance > 100)) invalid();
    }
    // Los IDs futuros válidos se conservan aunque esta versión no los dibuje.
    if (features.cameraFilters !== undefined && (!cameraSlots(features.cameraFilters) || features.cameraFilters.some(id => typeof id !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(id)))) invalid();
    if (features.cameraFilterIntensity !== undefined && (!cameraSlots(features.cameraFilterIntensity) || features.cameraFilterIntensity.some(level => !["soft", "bold", "absurd"].includes(level) && !(Number.isFinite(level) && level >= 0.5 && level <= 1.5)))) invalid();
    if (features.cameraEffectLayers !== undefined) {
      const value = features.cameraEffectLayers;
      if (value?.version > 2) throw error("Estos efectos de cámara requieren una versión más nueva de la página. Se conserva el guardado.", "UNSUPPORTED_STATE_VERSION", 409);
      if (!isObject(value) || ![1, 2].includes(value.version) || !cameraSlots(value.cameras)) invalid();
      for (const layers of value.cameras) {
        if (!Array.isArray(layers) || layers.length > (value.version === 1 ? 360 : 1) || new Set(layers.map(layer => layer?.id)).size !== layers.length) invalid();
        if (layers.some(layer => !isObject(layer) || typeof layer.id !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(layer.id) || layer.id === "none"
          || !Number.isFinite(layer.intensity) || layer.intensity < 0.5 || layer.intensity > 1.5
          || (layer.color !== undefined && (typeof layer.color !== "string" || !/^#[0-9a-f]{6}$/i.test(layer.color))))) invalid();
      }
    }
    if (features.cameraPerformance !== undefined) {
      const performance = features.cameraPerformance;
      if (!isObject(performance)) invalid();
      if (Number.isInteger(performance.version) && performance.version > 1) throw error("El rendimiento de las cámaras requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (performance.version !== 1 || ["withEffects", "withoutEffects"].some(key => !Number.isInteger(performance[key]) || performance[key] < 0 || performance[key] > 120)) invalid();
      if (Object.hasOwn(performance, "effectResolution") && ![0, 360, 480, 540, 720, 1080].includes(performance.effectResolution)) invalid();
    }
    if (features.cameraFraming !== undefined) {
      if (!cameraSlots(features.cameraFraming)) invalid();
      for (const framing of features.cameraFraming) {
        if (!isObject(framing)) invalid();
        if (Number.isInteger(framing.version) && framing.version > 1) throw error("El encuadre de las cámaras requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
        if (framing.version !== 1 || !isObject(framing.crop)
            || ["x", "y"].some(key => !Number.isFinite(framing[key]) || framing[key] < -2 || framing[key] > 2)
            || ["scaleX", "scaleY"].some(key => !Number.isFinite(framing[key]) || framing[key] < .25 || framing[key] > 4)
            || ["top", "right", "bottom", "left"].some(key => !Number.isFinite(framing.crop[key]) || framing.crop[key] < 0 || framing.crop[key] > .45)) invalid();
      }
    }
    if (features.cameraImages !== undefined) {
      const images = features.cameraImages;
      const legacy = Array.isArray(images);
      if (!legacy && !isObject(images)) invalid();
      if (!legacy && Number.isInteger(images.version) && images.version > 3) throw error("Las imágenes globales requieren una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (legacy ? !legacyCameraSlots(images) : images.version === 2
        ? !legacyCameraSlots(images.cameras) || images.cameras.some(items => !Array.isArray(items))
        : images.version !== 3 || !Array.isArray(images.items)) invalid();
      const instances = new Set();
      for (const item of legacy ? images : images.version === 2 ? images.cameras.flat() : images.items) {
        if (legacy && item === null) continue;
        if (!isObject(item) || typeof item.id !== "string" || !ASSET_ID.test(item.id) || !["certificates", "my-images"].includes(item.category)) invalid();
        if (!legacy) {
          if (typeof item.instanceId !== "string" || !ASSET_ID.test(item.instanceId) || instances.has(item.instanceId)) invalid();
          instances.add(item.instanceId);
        }
        if (legacy && item.layout === undefined) continue; // Las selecciones antiguas usan la posición centrada.
        const layout = item.layout;
        if (!legacy && images.version === 3 && item.layout?.version === 1
            && (!Number.isInteger(item.legacyCameraId) || item.legacyCameraId < 1 || item.legacyCameraId > 3)) invalid();
        if (!isObject(layout)) invalid();
        if (Number.isInteger(layout.version) && layout.version > 2) throw error("La posición de las imágenes de este episodio requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
        if (![1, 2].includes(layout.version) || !Number.isFinite(layout.x) || layout.x < 0 || layout.x > 1
            || !Number.isFinite(layout.y) || layout.y < 0 || layout.y > 1
            || !Number.isFinite(layout.scale) || layout.scale < (layout.version === 1 ? .08 : .001) || layout.scale > 1) invalid();
      }
    }
    if (features.sounds !== undefined) {
      const sounds = features.sounds;
      if (!isObject(sounds)) invalid();
      if (Number.isInteger(sounds.version) && sounds.version > 1) throw error("Los sonidos de este episodio requieren una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (sounds.version !== 1 || !isObject(sounds.reveal)) invalid();
      const reveal = sounds.reveal;
      if (typeof reveal.enabled !== "boolean" || !Number.isFinite(reveal.volume) || reveal.volume < 0 || reveal.volume > 1) invalid();
      const asset = reveal.asset;
      if (asset !== null && (!isObject(asset) || typeof asset.id !== "string" || !ASSET_ID.test(asset.id)
          || typeof asset.name !== "string" || !asset.name.trim() || asset.name.length > 160
          || !["wav", "mp3"].includes(asset.format) || !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > MAX_SOUND_BYTES)) invalid();
    }
    if (features.soundboard !== undefined) {
      const board = features.soundboard;
      if (!isObject(board)) invalid();
      if (Number.isInteger(board.version) && board.version > 1) throw error("La botonera requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (board.version !== 1 || !Array.isArray(board.items) || board.items.length > 300) invalid();
      if (board.ignoredSources !== undefined && (!Array.isArray(board.ignoredSources) || board.ignoredSources.length > 3000 || board.ignoredSources.some(source => !validSoundSource(source)))) invalid();
      const ids = new Set();
      for (const item of board.items) {
        if (!isObject(item) || typeof item.id !== "string" || !ASSET_ID.test(item.id) || ids.has(item.id)
            || typeof item.name !== "string" || !item.name.trim() || item.name.length > 80 || /[\u0000-\u001f\u007f]/.test(item.name)) invalid();
        const asset = item.asset;
        if (item.source !== undefined && !validSoundSource(item.source)) invalid();
        if (asset !== null && (!isObject(asset) || typeof asset.id !== "string" || !ASSET_ID.test(asset.id)
            || typeof asset.name !== "string" || !asset.name.trim() || asset.name.length > 160
            || !["wav", "mp3"].includes(asset.format) || !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > MAX_SOUND_BYTES)) invalid();
        ids.add(item.id);
      }
    }
    if (features.customFilters !== undefined) {
      const library = features.customFilters;
      if (!isObject(library)) invalid();
      if (Number.isInteger(library.version) && library.version > 2) throw error("Los filtros de este episodio requieren una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
      if (![1, 2].includes(library.version) || !Array.isArray(library.items) || library.items.length > maxFilters) invalid();
      const ids = new Set(), assets = new Set();
      for (const item of library.items) {
        if (!isObject(item) || typeof item.asset !== "string" || !ASSET_ID.test(item.asset) || item.id !== `custom-${item.asset}` || ids.has(item.id) || assets.has(item.asset)
            || typeof item.name !== "string" || !item.name.trim() || item.name.length > 48
            || !Number.isInteger(item.width) || item.width < 1 || item.width > 2048 || !Number.isInteger(item.height) || item.height < 1 || item.height > 2048) invalid();
        let anchors;
        if (library.version === 1) {
          if (!Array.isArray(item.eyes) || item.eyes.length !== 2) invalid();
          anchors = { leftEye: item.eyes[0], rightEye: item.eyes[1] };
        } else {
          anchors = item.anchors;
          if (!isObject(anchors) || !Object.keys(anchors).length || Object.keys(anchors).some(key => !["leftEye", "rightEye", "nose", "mouth"].includes(key))) invalid();
          if (item.singlePointScale !== undefined && (!Number.isFinite(item.singlePointScale) || item.singlePointScale < .25 || item.singlePointScale > 4)) invalid();
        }
        const points = Object.values(anchors);
        if (points.some(point => !isObject(point) || !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1)) invalid();
        if (anchors.leftEye && anchors.rightEye && anchors.leftEye.x >= anchors.rightEye.x) invalid();
        for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
          if (Math.hypot((points[i].x - points[j].x) * item.width, (points[i].y - points[j].y) * item.height) < 8) invalid();
        }
        ids.add(item.id); assets.add(item.asset);
      }
    }
    if (new Blob([JSON.stringify(features)]).size > (maxFilters === 300 ? MAX_GLOBAL_STATE_BYTES : MAX_STATE_BYTES) - 1024) invalid();
    return features;
  }

  function validateEnvelope(value, maxFilters = 30) {
    if (!isObject(value)) invalid();
    if (Number.isInteger(value.version) && value.version > 1) {
      throw error("Este episodio se guardó con una versión más nueva. Abrilo con la versión actualizada de la página.", "UNSUPPORTED_STATE_VERSION", 409);
    }
    if (value.version !== 1 || typeof value.revision !== "string" || !value.revision || value.revision.length > 128 || typeof value.savedAt !== "string" || !Number.isFinite(Date.parse(value.savedAt))) invalid();
    validateFeatures(value.features, maxFilters);
    return value;
  }

  async function db() {
    if (!database) database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("settings");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(error("Cerrá las otras ventanas de esta página para recordar la carpeta."));
    });
    return database;
  }

  async function readRemembered() {
    const store = (await db()).transaction("settings", "readonly").objectStore("settings");
    return new Promise((resolve, reject) => {
      const request = store.get(FOLDER_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function rememberFolder() {
    try {
      const transaction = (await db()).transaction("settings", "readwrite");
      transaction.objectStore("settings").put({ handle: root, scope, layoutVersion: LAYOUT_VERSION }, FOLDER_KEY);
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      remembered = true;
    } catch { remembered = false; }
  }

  function getStatus() {
    return { supported, ready, name: root?.name || "", storageName: "episodios", expectedFolderName, scope, needsPermission: Boolean(root && !ready), remembered };
  }

  async function hasAdminFile() {
    const folder = root, epoch = folderEpoch;
    if (!folder || !ready) return false;
    try {
      if (await folder.queryPermission({ mode: "readwrite" }) !== "granted") return false;
      // Sin create ni selector: solo un archivo real con el nombre exacto.
      await (await folder.getFileHandle("admin")).getFile();
      return folder === root && epoch === folderEpoch;
    } catch { return false; }
  }

  async function validateAppFolder(candidate) {
    const instruction = expectedFolderName ? `la carpeta “${expectedFolderName}” que contiene index.html` : "la carpeta que contiene index.html";
    if (expectedFolderName && candidate.name !== expectedFolderName) throw error(`Seleccioná ${instruction}. El guardado se creará dentro de su subcarpeta episodios.`, "INVALID_APP_FOLDER", 400);
    try {
      const index = await (await candidate.getFileHandle("index.html")).getFile();
      if (!index.size) throw error(`Seleccioná ${instruction}; no encontramos un index.html válido.`, "INVALID_APP_FOLDER", 400);
    } catch (cause) {
      if (cause.code === "INVALID_APP_FOLDER") throw cause;
      if (missing(cause) || cause.name === "TypeMismatchError") throw error(`Seleccioná ${instruction}; no encontramos index.html allí.`, "INVALID_APP_FOLDER", 400);
      throw cause;
    }
  }

  async function initialize() {
    if (!supported) return getStatus();
    if (root) {
      try {
        ready = await root.queryPermission({ mode: "readwrite" }) === "granted";
        if (ready) await validateAppFolder(root);
      } catch (cause) { ready = false; throw normalizeError(cause); }
      return getStatus();
    }
    try {
      const saved = await readRemembered();
      if (saved?.layoutVersion === LAYOUT_VERSION && saved?.handle?.kind === "directory") {
        root = saved.handle;
        scope = typeof saved.scope === "string" ? saved.scope : crypto.randomUUID();
        ready = await root.queryPermission({ mode: "readwrite" }) === "granted";
        if (ready) await validateAppFolder(root);
      }
    } catch { remembered = false; root = null; scope = ""; ready = false; }
    return getStatus();
  }

  async function chooseFolder() {
    if (!supported) throw error("Abrí index.html en Google Chrome o Microsoft Edge para autorizar su carpeta.", "UNSUPPORTED_BROWSER", 400);
    // Debe ser la primera operación: el navegador exige un clic de la persona.
    const chosen = await window.showDirectoryPicker({ mode: "readwrite", id: "mundo-n-app-folder", ...(root ? { startIn: root } : {}) });
    await validateAppFolder(chosen);
    while (operations.size) await Promise.allSettled([...operations]);
    const same = root && await root.isSameEntry(chosen).catch(() => false);
    root = chosen;
    if (!same || !scope) { scope = crypto.randomUUID(); folderEpoch++; }
    ready = true;
    await rememberFolder();
    return getStatus();
  }

  async function ensurePermission() {
    if (!root) return chooseFolder();
    // No query/IndexedDB antes de requestPermission: conserva el gesto del clic.
    ready = await root.requestPermission({ mode: "readwrite" }) === "granted";
    if (!ready) throw error("No se autorizó el acceso. Pulsá Renovar permiso y elegí Permitir para recuperar y guardar tus episodios.", "FOLDER_PERMISSION", 403);
    try { await validateAppFolder(root); }
    catch (cause) { ready = false; throw normalizeError(cause); }
    return getStatus();
  }

  async function requireRoot() {
    if (!root) throw error("Abrí Permisos Requeridos y pulsá Autorizar acceso para guardar el episodio.", "FOLDER_REQUIRED", 403);
    ready = await root.queryPermission({ mode: "readwrite" }) === "granted";
    if (!ready) throw error("Renová el acceso en Permisos Requeridos para continuar; tus cambios siguen pendientes.", "FOLDER_PERMISSION", 403);
    return root;
  }

  async function directory(parent, name, create = false) {
    try { return await parent.getDirectoryHandle(name, { create }); }
    catch (cause) { if (!create && missing(cause)) return null; throw cause; }
  }

  async function episodeDirectory(name, create = false) {
    const episodes = await directory(await requireRoot(), "episodios", create);
    return episodes ? directory(episodes, validateName(name), create) : null;
  }

  async function file(directory, name) {
    if (!directory) return null;
    try { return await (await directory.getFileHandle(name)).getFile(); }
    catch (cause) { if (missing(cause)) return null; throw cause; }
  }

  async function readCameraEffectAsset(name) {
    if (!["selfie-multiclass.tflite", "materials.webp", "hair-styles.webp"].includes(name)) {
      throw new Error("Recurso de cámara desconocido.");
    }
    let installed = await requireRoot();
    const base = window.document?.querySelector("base")?.getAttribute("href") || "";
    const version = /^\.\/versiones-app\/([a-f0-9]{40})\/$/.exec(base)?.[1];
    if (version) {
      const versions = await directory(installed, "versiones-app");
      installed = versions && await directory(versions, version);
    }
    const assets = installed && await directory(installed, "assets");
    const asset = await file(assets && await directory(assets, "camera-effects"), name);
    if (!asset?.size) throw new Error("Falta un recurso de los filtros de cámara en la carpeta de la escena.");
    return asset;
  }

  async function writeFile(directory, name, data) {
    const handle = await directory.getFileHandle(name, { create: true });
    const stream = await handle.createWritable();
    try {
      await stream.write(data);
      // createWritable writes a temporary file; close publishes it atomically.
      await stream.close();
    } catch (cause) {
      await stream.abort().catch(() => {});
      throw cause;
    }
  }

  async function stateCandidate(directory, name, maxFilters = 30) {
    const source = await file(directory, name);
    if (!source) return { missing: true };
    if (source.size > (maxFilters === 300 ? MAX_GLOBAL_STATE_BYTES : MAX_STATE_BYTES) * 2) return { corrupt: true };
    try { return { state: validateEnvelope(JSON.parse(await source.text()), maxFilters) }; }
    catch (cause) {
      if (cause.code === "UNSUPPORTED_STATE_VERSION") throw cause;
      if (cause instanceof SyntaxError || cause.code === "INVALID_STATE") return { corrupt: true };
      throw cause;
    }
  }

  async function readState(directory, maxFilters = 30) {
    if (!directory) return null;
    const primary = await stateCandidate(directory, "guardado.json", maxFilters);
    if (primary.state) return primary.state;
    const backup = await stateCandidate(directory, "guardado.previous.json", maxFilters);
    if (backup.state) {
      await writeFile(directory, "guardado.json", JSON.stringify(backup.state) + "\n");
      return backup.state;
    }
    // getFileHandle(create:true) puede dejar el primer archivo vacío si la página
    // se cierra antes de close(). La copia completa de preparación permite recuperarlo.
    const pending = await stateCandidate(directory, ".guardado.pending.json", maxFilters);
    if (pending.state) {
      await writeFile(directory, "guardado.json", JSON.stringify(pending.state) + "\n");
      await directory.removeEntry(".guardado.pending.json").catch(() => {});
      return pending.state;
    }
    if (primary.missing && backup.missing && pending.missing) return null;
    throw error("No se pudo leer el guardado ni su copia anterior. Se conservaron ambos archivos para poder recuperarlos.", "STATE_CORRUPT", 409);
  }

  async function writeState(directory, features, previous, maxFilters = 30) {
    validateFeatures(features, maxFilters);
    await validateFilterReferences(directory, features.customFilters);
    await validateInstantImageReference(directory, features.instantImage);
    if (features.sceneMedia) {
      for (const media of SceneMediaFormat.referencesForWrite(features.sceneMedia, previous?.features.sceneMedia)) {
        SceneMediaFormat.verifySize(media.size, (await sceneMediaFile(directory, media.id, media.format)).size);
      }
    }
    await validateSoundReferences(directory, features.sounds);
    for (const item of features.soundboard?.items || []) await validateSoundReferences(directory, { reveal: { asset: item.asset } });
    const next = { ...previous, version: 1, revision: crypto.randomUUID(), savedAt: new Date().toISOString(), features: clone(features) };
    await writeFile(directory, ".guardado.pending.json", JSON.stringify(next) + "\n");
    if (previous) await writeFile(directory, "guardado.previous.json", JSON.stringify(previous) + "\n");
    await writeFile(directory, "guardado.json", JSON.stringify(next) + "\n");
    await directory.removeEntry(".guardado.pending.json").catch(() => {});
    return next;
  }

  function validateAsset(asset) {
    if (typeof asset !== "string" || !ASSET_ID.test(asset)) throw error("El identificador del filtro no es válido.", "INVALID_FILTER", 400);
    return asset;
  }

  function validateSoundId(id, format) {
    if (typeof id !== "string" || !ASSET_ID.test(id) || !["wav", "mp3"].includes(format)) throw error("El identificador o formato del sonido no es válido.", "INVALID_SOUND", 400);
  }

  // Structural checks precede publication. The sound UI also decodes the audio
  // before uploading, so unsupported codecs do not replace the selected sound.
  async function soundBytes(blob, format) {
    if (!(blob instanceof Blob) || blob.size < 12 || blob.size > MAX_SOUND_BYTES) throw error("Elegí un sonido WAV o MP3 de hasta 20 MB.", "INVALID_SOUND_FILE", 422);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const tag = (offset, value) => [...value].every((char, index) => bytes[offset + index] === char.charCodeAt(0));
    let valid = false;
    if (format === "wav" && tag(0, "RIFF") && tag(8, "WAVE")) {
      const end = view.getUint32(4, true) + 8;
      let fmt = false, data = false, offset = 12;
      if (end <= bytes.length && end >= 12) {
        while (offset + 8 <= end) {
          const length = view.getUint32(offset + 4, true), next = offset + 8 + length;
          if (next > end) break;
          if (tag(offset, "fmt ") && length >= 16) fmt = view.getUint16(offset + 10, true) > 0 && view.getUint32(offset + 12, true) > 0;
          if (tag(offset, "data") && length > 0) data = true;
          offset = next + (length % 2);
        }
        valid = fmt && data && offset >= end;
      }
    } else if (format === "mp3") {
      let offset = 0;
      if (tag(0, "ID3")) {
        if (![2, 3, 4].includes(bytes[3]) || bytes[4] === 255 || bytes.slice(6, 10).some(byte => byte & 128)) throw error("El archivo MP3 está dañado.", "INVALID_SOUND_FILE", 422);
        offset = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);
        if (bytes[3] === 4 && (bytes[5] & 16)) offset += 10;
      }
      const end = Math.min(bytes.length - 4, offset + 4096);
      for (; offset <= end; offset++) {
        const a = bytes[offset], b = bytes[offset + 1], c = bytes[offset + 2];
        const version = (b >> 3) & 3, bitrate = c >> 4, sample = (c >> 2) & 3;
        if (a !== 255 || (b & 224) !== 224 || version === 1 || ((b >> 1) & 3) !== 1 || bitrate === 0 || bitrate === 15 || sample === 3) continue;
        const rate = [44100, 48000, 32000][sample] / (version === 3 ? 1 : version === 2 ? 2 : 4);
        const kbps = (version === 3 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[bitrate];
        const length = Math.floor((version === 3 ? 144000 : 72000) * kbps / rate) + ((c >> 1) & 1);
        if (offset + length <= bytes.length) { valid = true; break; }
      }
    }
    if (!valid) throw error("El archivo no contiene un sonido WAV o MP3 válido.", "INVALID_SOUND_FILE", 422);
    return bytes;
  }

  async function soundFile(episode, id, format) {
    validateSoundId(id, format);
    const sounds = episode && await directory(episode, "sounds");
    const source = await file(sounds, `${id}.${format}`);
    if (!source) throw error("No se encuentra el sonido en la carpeta de este episodio.", "SOUND_ASSET_MISSING", 409);
    return source;
  }

  async function validateSoundReferences(episode, sounds) {
    const asset = sounds?.reveal?.asset;
    if (!asset) return;
    const source = await soundFile(episode, asset.id, asset.format);
    if (source.size !== asset.size) throw error("El sonido cambió. Se conserva el guardado anterior.", "INVALID_SOUND_FILE", 409);
    await soundBytes(source, asset.format);
  }

  async function soundInfo(episode, id, format) {
    const source = await soundFile(episode, id, format);
    await soundBytes(source, format);
    return { id, format, size: source.size, url: URL.createObjectURL(new Blob([source], { type: format === "wav" ? "audio/wav" : "audio/mpeg" })) };
  }

  function getSoundAsset(name, id, format) {
    name = validateName(name); validateSoundId(id, format);
    return run(name, async () => soundInfo(await episodeDirectory(name), id, format));
  }

  function saveSoundAsset(name, id, format, sound) {
    name = validateName(name); validateSoundId(id, format);
    return run(name, async () => {
      const bytes = await soundBytes(sound, format);
      const episode = await episodeDirectory(name, true);
      await readState(episode);
      const sounds = await directory(episode, "sounds", true);
      const filename = `${id}.${format}`;
      const previous = await file(sounds, filename);
      // A first interrupted createWritable can leave an empty placeholder;
      // it was never a valid published sound and is safe to complete on retry.
      if (previous?.size) {
        const oldBytes = new Uint8Array(await previous.arrayBuffer());
        if (oldBytes.length !== bytes.length || oldBytes.some((byte, index) => byte !== bytes[index])) throw error("Ya existe otro sonido con este identificador.", "SOUND_ASSET_CONFLICT", 409);
      } else {
        try { await writeFile(sounds, filename, sound); }
        catch (cause) { await sounds.removeEntry(filename).catch(() => {}); throw cause; }
      }
      return soundInfo(episode, id, format);
    });
  }

  async function pngDimensions(blob) {
    if (!(blob instanceof Blob) || blob.size < 45 || blob.size > MAX_FILTER_BYTES) throw error("Elegí una imagen PNG de hasta 16 MB.", "INVALID_FILTER_IMAGE", 422);
    const header = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
    if ([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82].some((byte, index) => header[index] !== byte)) throw error("La imagen del filtro no es un PNG válido.", "INVALID_FILTER_IMAGE", 422);
    const view = new DataView(header.buffer);
    const width = view.getUint32(16), height = view.getUint32(20);
    if (width < 1 || height < 1 || width > 2048 || height > 2048) throw error("La imagen del filtro debe medir hasta 2048 px por lado.", "INVALID_FILTER_IMAGE", 422);
    return { width, height };
  }

  async function filterFile(episode, asset) {
    const filters = episode && await directory(episode, "filters");
    const image = await file(filters, `${validateAsset(asset)}.png`);
    if (!image) throw error("No se encuentra la imagen de un filtro en la carpeta de este episodio.", "FILTER_ASSET_MISSING", 409);
    return image;
  }

  async function validateFilterReferences(episode, library) {
    for (const item of library?.items || []) {
      const size = await pngDimensions(await filterFile(episode, item.asset));
      if (size.width !== item.width || size.height !== item.height) throw error("La imagen de un filtro cambió. Se conserva el guardado anterior.", "INVALID_FILTER_IMAGE", 409);
    }
  }

  async function filterInfo(episode, name, asset) {
    const image = await filterFile(episode, asset);
    const size = await pngDimensions(image);
    // The caller owns this URL and revokes it after decoding; never reuse it.
    return { asset, ...size, url: URL.createObjectURL(new Blob([image], { type: "image/png" })) };
  }

  function getFilterAsset(name, asset) {
    name = validateName(name); validateAsset(asset);
    return run(name, async () => filterInfo(await episodeDirectory(name), name, asset));
  }

  function validateInstantImageId(id) {
    if (typeof id !== "string" || !ASSET_ID.test(id)) throw error("El identificador de la imagen instantánea no es válido.", "INVALID_INSTANT_IMAGE", 400);
  }

  async function instantImageDimensions(blob) {
    if (!(blob instanceof Blob) || blob.size < 45 || blob.size > MAX_LIBRARY_BYTES) throw error("La imagen instantánea debe ser un PNG de hasta 32 MB.", "INVALID_INSTANT_IMAGE", 422);
    const header = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
    if ([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82].some((byte, index) => header[index] !== byte)) throw error("La imagen instantánea no es un PNG válido.", "INVALID_INSTANT_IMAGE", 422);
    const view = new DataView(header.buffer), width = view.getUint32(16), height = view.getUint32(20);
    if (width < 1 || width > 16384 || height !== 720) throw error("La imagen instantánea debe medir 720 px de alto y hasta 16384 px de ancho.", "INVALID_INSTANT_IMAGE", 422);
    return { width, height };
  }

  async function instantImageFile(episode, id) {
    validateInstantImageId(id);
    const images = episode && await directory(episode, "instant-images");
    const source = await file(images, `${id}.png`);
    if (!source) throw error("No se encuentra la imagen instantánea en este episodio.", "INSTANT_IMAGE_MISSING", 409);
    return source;
  }

  async function validateInstantImageReference(episode, instant) {
    if (!instant) return;
    const entries = instant.version === 2 ? instant.images : instant.image ? [instant] : [];
    for (const { image } of entries) {
      const size = await instantImageDimensions(await instantImageFile(episode, image.id));
      if (size.width !== image.width || size.height !== image.height) throw error("La imagen instantánea cambió en el disco. Se conserva el guardado anterior.", "INVALID_INSTANT_IMAGE", 409);
    }
  }

  async function instantImageInfo(episode, id) {
    const source = await instantImageFile(episode, id);
    const size = await instantImageDimensions(source);
    // El consumidor es dueño de esta URL y debe liberarla al dejar de usarla.
    return { id, ...size, url: URL.createObjectURL(new Blob([source], { type: "image/png" })) };
  }

  function getInstantImageAsset(name, id) {
    name = validateName(name); validateInstantImageId(id);
    return run(name, async () => instantImageInfo(await episodeDirectory(name), id));
  }

  function saveInstantImageAsset(name, id, image) {
    name = validateName(name); validateInstantImageId(id);
    return run(name, async () => {
      const size = await instantImageDimensions(image);
      let decoded;
      try {
        decoded = await createImageBitmap(image);
        if (decoded.width !== size.width || decoded.height !== size.height) throw new Error("size");
      } catch { throw error("No se pudo leer la imagen instantánea PNG.", "INVALID_INSTANT_IMAGE", 422); }
      finally { decoded?.close(); }
      const episode = await episodeDirectory(name, true);
      await readState(episode);
      const images = await directory(episode, "instant-images", true), filename = `${id}.png`;
      const previous = await file(images, filename);
      // Un placeholder vacío dejado por una interrupción nunca fue publicado.
      if (previous?.size) {
        const oldBytes = new Uint8Array(await previous.arrayBuffer()), nextBytes = new Uint8Array(await image.arrayBuffer());
        if (oldBytes.length !== nextBytes.length || oldBytes.some((byte, index) => byte !== nextBytes[index])) throw error("Ya existe otra imagen instantánea con este identificador.", "INSTANT_IMAGE_CONFLICT", 409);
      } else {
        try { await writeFile(images, filename, image); }
        catch (cause) { await images.removeEntry(filename).catch(() => {}); throw cause; }
      }
      return instantImageInfo(episode, id);
    });
  }

  async function checkSceneMedia(source, format) {
    if (!(source instanceof Blob)) throw error("Elegí un archivo PNG o MP4.", "INVALID_SCENE_MEDIA", 422);
    const bytes = new Uint8Array(await source.slice(0, SceneMediaFormat.headerSize).arrayBuffer());
    SceneMediaFormat.validateHeader(format, source.size, bytes);
  }

  async function sceneMediaFile(episode, id, format) {
    SceneMediaFormat.validateAssetKey(id, format);
    const folder = episode && await directory(episode, "scene-media");
    const source = await file(folder, `${id}.${format}`);
    if (!source) throw error("No se encuentra el archivo de la pantalla multimedia en este episodio.", "SCENE_MEDIA_MISSING", 409);
    await checkSceneMedia(source, format);
    return source;
  }

  function sceneMediaInfo(source, id, format) {
    const typed = source.slice(0, source.size, SceneMediaFormat.types[format]);
    return { id, format, size: source.size, url: URL.createObjectURL(typed) };
  }

  function getSceneMediaAsset(name, id, format) {
    return run(name, async () => sceneMediaInfo(await sceneMediaFile(await episodeDirectory(name), id, format), id, format));
  }

  function saveSceneMediaAsset(name, id, format, source) {
    SceneMediaFormat.validateAssetKey(id, format);
    return run(name, async () => {
      await checkSceneMedia(source, format);
      const episode = await episodeDirectory(name);
      if (!await readState(episode)) throw error("Confirmá el episodio para cargar un archivo.", "EPISODE_REQUIRED", 409);
      const folder = await directory(episode, "scene-media", true), filename = `${id}.${format}`;
      if ((await file(folder, filename))?.size) throw error("Ya existe un archivo con este identificador.", "SCENE_MEDIA_CONFLICT", 409);
      try { await writeFile(folder, filename, source); }
      catch (cause) { await folder.removeEntry(filename).catch(() => {}); throw cause; }
      return sceneMediaInfo(await sceneMediaFile(episode, id, format), id, format);
    });
  }

  function saveFilterAsset(name, asset, image) {
    name = validateName(name); validateAsset(asset);
    return run(name, async () => {
      const episode = await episodeDirectory(name, true);
      await readState(episode);
      const size = await pngDimensions(image);
      let decoded;
      try {
        decoded = await createImageBitmap(image);
        if (decoded.width !== size.width || decoded.height !== size.height) throw new Error("size");
      } catch { throw error("No se pudo leer la imagen PNG del filtro.", "INVALID_FILTER_IMAGE", 422); }
      finally { decoded?.close(); }
      const filters = await directory(episode, "filters", true);
      const previous = await file(filters, `${asset}.png`);
      if (previous) {
        const oldBytes = new Uint8Array(await previous.arrayBuffer()), nextBytes = new Uint8Array(await image.arrayBuffer());
        if (oldBytes.length !== nextBytes.length || oldBytes.some((byte, index) => byte !== nextBytes[index])) throw error("Ya existe otra imagen con este identificador de filtro.", "FILTER_ASSET_CONFLICT", 409);
      } else {
        try { await writeFile(filters, `${asset}.png`, image); }
        catch (cause) { await filters.removeEntry(`${asset}.png`).catch(() => {}); throw cause; }
      }
      return filterInfo(episode, name, asset);
    });
  }

  async function streamerInfo(episode, name, id) {
    const empty = { id, ready: false, exists: false, revision: null, images: [] };
    if (!episode) return empty;
    const streamer = await directory(episode, `streamer-${id}`);
    if (!streamer) return empty;
    for await (const key of streamer.keys()) { if (key !== "versions") { empty.exists = true; break; } }
    const source = await file(streamer, "metadata.json");
    if (!source || source.size > 128 * 1024) return empty;
    let metadata;
    try { metadata = JSON.parse(await source.text()); } catch { return empty; }
    if (!Array.isArray(metadata?.images) || metadata.images.length !== 10) return empty;
    const revision = String(metadata.revision || metadata.savedAt || "legacy");
    if (revision.length > 128) return empty;
    let storage = streamer;
    if (metadata.storage !== undefined) {
      if (typeof metadata.storage !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(metadata.storage)) return empty;
      const versions = await directory(streamer, "versions");
      storage = versions && await directory(versions, metadata.storage);
      if (!storage) return empty;
    }
    const images = [];
    for (let rank = 1; rank <= 10; rank++) {
      const detail = metadata.images.find(item => item?.rank === rank);
      if (!detail || !Number.isSafeInteger(detail.width) || detail.width < 1 || ![480, 720].includes(detail.height)) return empty;
      const image = await file(storage, `${rank}.png`);
      if (!image || !image.size || image.size > 40 * 1024 * 1024) return empty;
      const key = `${scope}/${name}/${id}/${revision}/${rank}/${image.lastModified}/${image.size}`;
      if (!imageUrls.has(key)) imageUrls.set(key, URL.createObjectURL(image));
      images.push({ rank, width: detail.width, height: detail.height, url: imageUrls.get(key) });
    }
    return { id, ready: true, exists: true, revision, images };
  }

  function reconcileRankViewer(features) {
    const selection = features.rankViewer?.selection;
    if (!selection) return features;
    const index = selection.streamerId - 1;
    if (features.ranking?.imageRevisions[index] === selection.imageRevision
        && features.ranking.revealed[index].includes(selection.rank)) return features;
    return { ...features, rankViewer: { ...features.rankViewer, selection: null } };
  }

  function reconcileRanking(features, streamers) {
    const ranking = features.ranking;
    if (ranking) {
      const lastReady = streamers.findLast(item => item.ready)?.id || 0;
      const revisions = streamers.slice(0, Math.max(ranking.imageRevisions.length, lastReady)).map(item => item.revision);
      if (revisions.some((revision, index) => revision !== ranking.imageRevisions[index])) {
        const revealed = revisions.map((revision, index) => revision === ranking.imageRevisions[index] ? ranking.revealed[index] : []);
        features = { ...features, ranking: { ...ranking, imageRevisions: revisions, revealed } };
      }
    }
    return reconcileRankViewer(features);
  }

  async function episodeInfo(name, create = false) {
    const episode = await episodeDirectory(name, create);
    let state = await readState(episode);
    const streamers = await Promise.all(RANK_STREAMER_IDS.map(id => streamerInfo(episode, name, id)));
    if (state) {
      const features = reconcileRanking(state.features, streamers);
      if (features !== state.features) state = await writeState(episode, features, state);
    }
    const count = Math.max(
      LAYOUT_STREAMER_COUNTS[state?.features.layout?.mode ?? "three"],
      state?.features.ranking?.imageRevisions.length || 0,
      streamers.findLast(item => item.exists)?.id || 0,
    );
    return { name, streamers: streamers.slice(0, count), state };
  }

  function normalizeError(cause) {
    if (typeof cause?.code === "string") return cause;
    if (["NotAllowedError", "SecurityError"].includes(cause?.name)) {
      ready = false;
      return error("Renová el acceso en Permisos Requeridos para continuar; tus cambios siguen pendientes.", "FOLDER_PERMISSION", 403);
    }
    if (cause?.name === "AbortError") return cause;
    return error("No se pudo leer o guardar en la carpeta elegida. Comprobá que siga disponible y tenga espacio libre.");
  }

  function run(name, action) {
    name = validateName(name);
    // Dos pestañas pueden haber elegido la misma carpeta con identificadores
    // recordados distintos. Serializar por nombre también protege ese caso.
    return runLocked(`mundo-n-episodes:${name.toLocaleLowerCase("es")}`, action);
  }

  function runLocked(key, action) {
    const task = () => Promise.resolve().then(action).catch(cause => { throw normalizeError(cause); });
    const result = navigator.locks ? navigator.locks.request(key, task) : (queues.get(key) || Promise.resolve()).catch(() => {}).then(task);
    if (!navigator.locks) queues.set(key, result);
    operations.add(result);
    result.finally(() => {
      operations.delete(result);
      if (queues.get(key) === result) queues.delete(key);
    }).catch(() => {});
    return result;
  }

  function libraryInvalid(message = "La biblioteca global contiene datos inválidos. Se conserva la versión anterior.") {
    throw error(message, "INVALID_LIBRARY", 409);
  }

  function validateLibraryItem(item) {
    if (!isObject(item) || typeof item.id !== "string" || !ASSET_ID.test(item.id)
        || !["certificates", "my-images"].includes(item.category)
        || typeof item.name !== "string" || !item.name.trim() || item.name.length > 80 || /[\u0000-\u001f\u007f]/.test(item.name)
        || !Number.isInteger(item.width) || item.width < 1 || item.width > 16384 || item.height !== 480) libraryInvalid();
    return item;
  }

  function validateLibrary(value) {
    if (!isObject(value)) libraryInvalid();
    if (Number.isInteger(value.version) && value.version > 1) throw error("Esta biblioteca requiere una versión más nueva de la página.", "UNSUPPORTED_LIBRARY_VERSION", 409);
    if (value.version !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 0 || !Array.isArray(value.items) || value.items.length > 1000
        || !BundledLibrary.validRemovals(value)) libraryInvalid();
    const ids = new Set();
    for (const item of value.items) {
      validateLibraryItem(item);
      if (ids.has(item.id)) libraryInvalid();
      ids.add(item.id);
    }
    if (new Blob([JSON.stringify(value)]).size > MAX_LIBRARY_STATE_BYTES) libraryInvalid("La biblioteca alcanzó el tamaño máximo de su catálogo.");
    return value;
  }

  async function libraryCandidate(folder, name) {
    const source = await file(folder, name);
    if (!source) return { missing: true };
    if (source.size > MAX_LIBRARY_STATE_BYTES) return { corrupt: true };
    try { return { value: validateLibrary(JSON.parse(await source.text())) }; }
    catch (cause) {
      if (cause instanceof SyntaxError || cause.code === "INVALID_LIBRARY") return { corrupt: true };
      throw cause;
    }
  }

  async function readLibrary(folder) {
    if (!folder) return { version: 1, revision: 0, items: [] };
    const primary = await libraryCandidate(folder, "metadata.json");
    if (primary.value) return primary.value;
    const backup = await libraryCandidate(folder, "metadata.previous.json");
    if (backup.value) {
      await writeFile(folder, "metadata.json", JSON.stringify(backup.value) + "\n");
      return backup.value;
    }
    const pending = await libraryCandidate(folder, ".metadata.pending.json");
    if (pending.value) {
      // Images were completely written before this pending catalog was created.
      await writeFile(folder, "metadata.json", JSON.stringify(pending.value) + "\n");
      await folder.removeEntry(".metadata.pending.json").catch(() => {});
      return pending.value;
    }
    if (primary.missing && backup.missing && pending.missing) return { version: 1, revision: 0, items: [] };
    throw error("No se pudo leer la biblioteca global ni sus copias de recuperación. Se conservaron los archivos.", "LIBRARY_CORRUPT", 409);
  }

  async function libraryPngDimensions(blob) {
    if (!(blob instanceof Blob) || blob.size < 45 || blob.size > MAX_LIBRARY_BYTES) throw error("La imagen debe ser un PNG de hasta 32 MB.", "INVALID_LIBRARY_IMAGE", 422);
    const header = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
    if ([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82].some((byte, index) => header[index] !== byte)) throw error("La imagen no es un PNG válido.", "INVALID_LIBRARY_IMAGE", 422);
    const view = new DataView(header.buffer);
    const width = view.getUint32(16), height = view.getUint32(20);
    if (width < 1 || width > 16384 || height !== 480) throw error("La imagen debe medir 480 px de alto y hasta 16384 px de ancho.", "INVALID_LIBRARY_IMAGE", 422);
    return { width, height };
  }

  async function libraryInfo(folder, item) {
    const images = folder && await directory(folder, "images");
    const image = await file(images, `${item.id}.png`);
    if (!image) throw error(`No se encuentra “${item.name}” en la biblioteca global.`, "LIBRARY_ASSET_MISSING", 409);
    const size = await libraryPngDimensions(image);
    if (size.width !== item.width || size.height !== item.height) throw error("Una imagen de la biblioteca cambió en el disco. Se conserva la selección del episodio.", "INVALID_LIBRARY_IMAGE", 409);
    const key = `${scope}/library/${item.id}/${image.lastModified}/${image.size}`;
    if (!imageUrls.has(key)) imageUrls.set(key, URL.createObjectURL(new Blob([image], { type: "image/png" })));
    return { ...item, url: imageUrls.get(key) };
  }

  function listLibrary() {
    return runLocked("mundo-n-global-library", async () => {
      const folder = await directory(await requireRoot(), "biblioteca-global");
      const catalog = await readLibrary(folder);
      const uploaded = await Promise.all(catalog.items.map(item => libraryInfo(folder, item)));
      return { revision: catalog.revision, items: [...BundledLibrary.list(catalog), ...uploaded] };
    });
  }

  function getLibraryImage(id) {
    if (typeof id !== "string" || !ASSET_ID.test(id)) libraryInvalid();
    return runLocked("mundo-n-global-library", async () => {
      const folder = await directory(await requireRoot(), "biblioteca-global");
      const catalog = await readLibrary(folder);
      const item = catalog.items.find(entry => entry.id === id);
      if (item) return libraryInfo(folder, item);
      const bundled = BundledLibrary.list(catalog).find(entry => entry.id === id);
      if (bundled) return bundled;
      throw error("La imagen no se encuentra en la biblioteca global.", "LIBRARY_ASSET_MISSING", 404);
    });
  }

  function saveLibraryImage(id, options, image) {
    return runLocked("mundo-n-global-library", async () => {
      const size = await libraryPngDimensions(image);
      const item = validateLibraryItem({ id, category: options?.category, name: typeof options?.name === "string" ? options.name.trim().normalize("NFC") : "", ...size });
      if (!Number.isSafeInteger(options?.revision) || options.revision < 0) libraryInvalid("Falta la revisión de la biblioteca global.");
      let decoded;
      try {
        decoded = await createImageBitmap(image);
        if (decoded.width !== size.width || decoded.height !== size.height) throw new Error("size");
      } catch { throw error("No se pudo leer la imagen PNG.", "INVALID_LIBRARY_IMAGE", 422); }
      finally { decoded?.close(); }
      const folder = await directory(await requireRoot(), "biblioteca-global", true);
      const catalog = await readLibrary(folder);
      const existing = catalog.items.find(entry => entry.id === id);
      if (!existing && BundledLibrary.get(id)) throw error("Ese identificador está reservado para una imagen incluida.", "LIBRARY_ASSET_CONFLICT", 409);
      if (existing && ["category", "name", "width", "height"].some(key => existing[key] !== item[key])) throw error("Ese identificador ya pertenece a otra imagen.", "LIBRARY_ASSET_CONFLICT", 409);
      if (!existing && options.revision !== catalog.revision) throw error("Otra ventana cambió la biblioteca global. Actualizá la lista y volvé a cargar la imagen.", "LIBRARY_CONFLICT", 409);
      const next = existing ? catalog : validateLibrary({ ...catalog, revision: catalog.revision + 1, savedAt: new Date().toISOString(), items: [...catalog.items, item] });
      const images = await directory(folder, "images", true);
      const previous = await file(images, `${id}.png`);
      if (previous && (previous.size || existing)) {
        if (previous.size > MAX_LIBRARY_BYTES) throw error("Ese identificador ya pertenece a otra imagen.", "LIBRARY_ASSET_CONFLICT", 409);
        const oldBytes = new Uint8Array(await previous.arrayBuffer()), nextBytes = new Uint8Array(await image.arrayBuffer());
        if (oldBytes.length !== nextBytes.length || oldBytes.some((byte, index) => byte !== nextBytes[index])) throw error("Ese identificador ya pertenece a otra imagen.", "LIBRARY_ASSET_CONFLICT", 409);
      } else await writeFile(images, `${id}.png`, image);
      if (existing) return { revision: catalog.revision, item: await libraryInfo(folder, existing) };
      await writeFile(folder, ".metadata.pending.json", JSON.stringify(next) + "\n");
      if (catalog.revision) await writeFile(folder, "metadata.previous.json", JSON.stringify(catalog) + "\n");
      await writeFile(folder, "metadata.json", JSON.stringify(next) + "\n");
      await folder.removeEntry(".metadata.pending.json").catch(() => {});
      return { revision: next.revision, item: await libraryInfo(folder, item) };
    });
  }

  function deleteLibraryImage(id, baseRevision) {
    if (typeof id !== "string" || !ASSET_ID.test(id)) libraryInvalid();
    if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) libraryInvalid("Falta la revisión de la biblioteca global.");
    return runLocked("mundo-n-global-library", async () => {
      const root = await requireRoot();
      let folder = await directory(root, "biblioteca-global");
      const catalog = await readLibrary(folder);
      // Reintentar una respuesta perdida no elimina otro recurso ni escribe de nuevo.
      if (!catalog.items.some(item => item.id === id) && !BundledLibrary.list(catalog).some(item => item.id === id)) return { revision: catalog.revision };
      if (baseRevision !== catalog.revision) throw error("Otra ventana cambió la biblioteca global. Actualizá la lista y volvé a eliminar la imagen.", "LIBRARY_CONFLICT", 409);
      const next = validateLibrary({ ...BundledLibrary.remove(catalog, id), revision: catalog.revision + 1, savedAt: new Date().toISOString() });
      if (!folder) folder = await directory(root, "biblioteca-global", true);
      await writeFile(folder, ".metadata.pending.json", JSON.stringify(next) + "\n");
      await writeFile(folder, "metadata.previous.json", JSON.stringify(catalog) + "\n");
      await writeFile(folder, "metadata.json", JSON.stringify(next) + "\n");
      await folder.removeEntry(".metadata.pending.json").catch(() => {});
      // El PNG inmutable sigue disponible para las copias de recuperación.
      return { revision: next.revision };
    });
  }

  async function listEpisodes() {
    try {
      const folder = await directory(await requireRoot(), "episodios");
      if (!folder) return [];
      const episodes = [];
      for await (const [name, handle] of folder.entries()) {
        if (handle.kind !== "directory") continue;
        try { if (validateName(name) === name) episodes.push(name); } catch { /* Ignora carpetas ajenas. */ }
      }
      return episodes.sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
    } catch (cause) { throw normalizeError(cause); }
  }

  function getEpisode(name) {
    name = validateName(name);
    return run(name, () => episodeInfo(name));
  }

  function saveState(name, payload) {
    name = validateName(name);
    if (!isObject(payload) || !(payload.baseRevision === null || typeof payload.baseRevision === "string")) invalid();
    const features = clone(validateFeatures(payload.features));
    const baseRevision = payload.baseRevision;
    return run(name, async () => {
      const current = await episodeInfo(name, true);
      if (baseRevision !== (current.state?.revision || null)) throw error("Otra ventana cambió este episodio. Cargá el guardado del disco para continuar con esa versión.", "STATE_CONFLICT", 409);
      if (features.ranking && features.ranking.imageRevisions.some((revision, index) => revision !== (current.streamers[index]?.revision ?? null))) {
        throw error("Las imágenes del episodio cambiaron. Cargá el guardado del disco antes de continuar.", "STATE_CONFLICT", 409);
      }
      return writeState(await episodeDirectory(name, true), features, current.state);
    });
  }

  // Global preferences use the same atomic state contract, independently of the
  // episode list and of the image catalogue in metadata.json.
  const globalDirectory = (create = false) => requireRoot().then(parent => directory(parent, "biblioteca-global", create));
  const runGlobal = action => runLocked("mundo-n-global-state", action);

  function getGlobalState() {
    return runGlobal(async () => ({ state: await readState(await globalDirectory(), 300) }));
  }

  function saveGlobalState(payload) {
    if (!isObject(payload) || !(payload.baseRevision === null || typeof payload.baseRevision === "string")) invalid();
    const features = clone(validateFeatures(payload.features, 300)), baseRevision = payload.baseRevision;
    return runGlobal(async () => {
      const folder = await globalDirectory(true), previous = await readState(folder, 300);
      if (baseRevision !== (previous?.revision || null)) throw error("Otra ventana cambió los ajustes globales. Cargá el guardado del disco para continuar.", "STATE_CONFLICT", 409);
      return writeState(folder, features, previous, 300);
    });
  }

  async function publishGlobalAsset(folder, kind, id, format, data) {
    if (kind === "filters") {
      validateAsset(id);
      const dimensions = await pngDimensions(data);
      let decoded;
      try {
        decoded = await createImageBitmap(data);
        if (decoded.width !== dimensions.width || decoded.height !== dimensions.height) throw new Error("size");
      } catch { throw error("No se pudo leer la imagen PNG del filtro.", "INVALID_FILTER_IMAGE", 422); }
      finally { decoded?.close(); }
    } else { validateSoundId(id, format); await soundBytes(data, format); }
    const assets = await directory(folder, kind, true), filename = `${id}.${format}`;
    const previous = await file(assets, filename);
    if (previous?.size) {
      const before = new Uint8Array(await previous.arrayBuffer()), after = new Uint8Array(await data.arrayBuffer());
      if (before.length !== after.length || before.some((byte, index) => byte !== after[index])) {
        throw error("Ya existe otro recurso global con este identificador.", kind === "filters" ? "FILTER_ASSET_CONFLICT" : "SOUND_ASSET_CONFLICT", 409);
      }
    } else await writeFile(assets, filename, data);
  }

  function getGlobalFilterAsset(asset) {
    validateAsset(asset);
    return runGlobal(async () => filterInfo(await globalDirectory(), "", asset));
  }

  function saveGlobalFilterAsset(asset, image) {
    validateAsset(asset);
    return runGlobal(async () => {
      const folder = await globalDirectory(true);
      await readState(folder, 300);
      await publishGlobalAsset(folder, "filters", asset, "png", image);
      return filterInfo(folder, "", asset);
    });
  }

  function getGlobalSoundAsset(id, format) {
    validateSoundId(id, format);
    return runGlobal(async () => soundInfo(await globalDirectory(), id, format));
  }

  const soundDigest = async data => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await data.arrayBuffer()))].map(byte => byte.toString(16).padStart(2, "0")).join("");

  async function folderSoundId(name, digest) {
    const hex = await soundDigest(new Blob([name.toLowerCase() + "\0" + digest]));
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }

  function safeSoundFilename(name, format) {
    if (typeof name !== "string" || !name.trim() || name.length > 160 || !name.toLowerCase().endsWith(`.${format}`)) throw error("El nombre del sonido no es válido.", "INVALID_SOUND", 400);
    let stem = name.slice(0, -(format.length + 1)).normalize("NFC").replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "-").replace(/^[.\s]+|[.\s]+$/g, "") || "audio";
    if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem)) stem = `audio-${stem}`;
    return `${stem.slice(0, 155)}.${format}`;
  }

  async function copySoundToFolder(name, format, sound) {
    const original = safeSoundFilename(name, format), digest = await soundDigest(sound);
    const sounds = await directory(await requireRoot(), "sonidos", true);
    for (let index = 1; index <= 10000; index++) {
      const suffix = index === 1 ? "" : ` (${index})`;
      const filename = original.slice(0, -(format.length + 1)).slice(0, 160 - suffix.length - format.length - 1) + suffix + `.${format}`;
      const previous = await file(sounds, filename);
      if (previous) {
        if (previous.size === sound.size && await soundDigest(previous) === digest) return { name: filename, digest };
        continue;
      }
      await writeFile(sounds, filename, sound);
      const written = await file(sounds, filename);
      if (!written || written.size !== sound.size || await soundDigest(written) !== digest) throw error("No se pudo verificar la copia del sonido. Volvé a intentarlo.", "INVALID_SOUND_FILE", 409);
      return { name: filename, digest };
    }
    throw error("Hay demasiados archivos con el mismo nombre.", "SOUND_NAME_CONFLICT", 409);
  }

  function listSoundFolder() {
    return runGlobal(async () => {
      if (soundFolderCacheEpoch !== folderEpoch) { soundFolderCache.clear(); soundFolderCacheEpoch = folderEpoch; }
      const library = await globalDirectory();
      await readState(library, 300); // Rechaza versiones futuras antes de copiar.
      const sounds = await directory(await requireRoot(), "sonidos");
      const items = [], errors = [], folders = [];
      if (!sounds) { soundFolderCache.clear(); return { items, errors, folders }; }
      const assets = library && await directory(library, "sounds");
      const entries = [];
      async function collect(parent, folder = "") {
        for await (const [name, handle] of parent.entries()) {
          const relative = folder ? `${folder}/${name}` : name;
          if (handle.kind === "directory") {
            if (!validSoundFolder(relative)) continue;
            folders.push(relative);
            try { await collect(handle, relative); }
            catch (cause) { errors.push({ name: relative, message: cause.message }); }
          } else if (handle.kind === "file" && /\.(wav|mp3)$/i.test(name)) entries.push({ name, folder, relative, handle });
        }
      }
      await collect(sounds);
      entries.sort((a, b) => a.relative.localeCompare(b.relative, "es", { numeric: true }));
      folders.sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
      const present = new Set(entries.map(entry => entry.relative));
      for (const relative of soundFolderCache.keys()) if (!present.has(relative)) soundFolderCache.delete(relative);
      for (const { name, folder, relative, handle } of entries) {
        try {
          if (!validSoundFilename(name)) throw error("El nombre del sonido no es válido.", "INVALID_SOUND", 400);
          const sound = await handle.getFile(), format = name.split(".").at(-1).toLowerCase();
          const cached = soundFolderCache.get(relative);
          if (cached && cached.size === sound.size && cached.modified === sound.lastModified) {
            const copy = await file(assets, `${cached.entry.asset.id}.${format}`);
            if (copy && copy.size === cached.size && copy.lastModified === cached.copyModified) { items.push(clone(cached.entry)); continue; }
          }
          await soundBytes(sound, format);
          const digest = await soundDigest(sound), id = await folderSoundId(relative, digest);
          const target = library || await globalDirectory(true);
          await publishGlobalAsset(target, "sounds", id, format, sound);
          const copy = await file(await directory(target, "sounds"), `${id}.${format}`);
          const entry = { asset: { id, name, format, size: sound.size }, source: { name, digest, ...(folder ? { folder } : {}) } };
          soundFolderCache.set(relative, { entry, size: sound.size, modified: sound.lastModified, copyModified: copy.lastModified });
          items.push(clone(entry));
        } catch (cause) { soundFolderCache.delete(relative); errors.push({ name: relative, message: cause.message }); }
      }
      return { items, errors, folders };
    });
  }

  function saveGlobalSoundAsset(id, format, sound, name = null) {
    validateSoundId(id, format);
    if (name !== null) safeSoundFilename(name, format);
    return runGlobal(async () => {
      const folder = await globalDirectory(true);
      await readState(folder, 300);
      await publishGlobalAsset(folder, "sounds", id, format, sound);
      const source = name === null ? null : await copySoundToFolder(name, format, sound);
      return { ...await soundInfo(folder, id, format), ...(source ? { source } : {}) };
    });
  }

  function migrateGlobalAssets(payload) {
    if (!isObject(payload) || !Array.isArray(payload.filters) || !Array.isArray(payload.sounds)
        || payload.filters.length > 30 || payload.sounds.length > 30) invalid();
    const name = validateName(payload.episode);
    payload.filters.forEach(validateAsset);
    payload.sounds.forEach(asset => validateSoundId(asset?.id, asset?.format));
    return runGlobal(async () => {
      const source = await episodeDirectory(name), target = await globalDirectory(true);
      await readState(target, 300);
      // Immutable copies may be retried after interruption; the source is kept.
      for (const asset of payload.filters) await publishGlobalAsset(target, "filters", asset, "png", await filterFile(source, asset));
      for (const asset of payload.sounds) await publishGlobalAsset(target, "sounds", asset.id, asset.format, await soundFile(source, asset.id, asset.format));
      return { filters: payload.filters.length, sounds: payload.sounds.length };
    });
  }

  async function importStreamer(name, id, archive, { replace = false } = {}) {
    name = validateName(name);
    id = Number(id);
    if (!RANK_STREAMER_IDS.includes(id)) throw error("Streamer no encontrado.", "INVALID_STREAMER", 400);
    await requireRoot();
    const initialFolder = folderEpoch;
    const before = await getEpisode(name);
    if (before.streamers[id - 1]?.exists && !replace) throw error("Este streamer ya tiene imágenes guardadas. Confirmá si querés reemplazarlas.", "ALREADY_EXISTS", 409);
    const images = await window.BrowserArchives.process(archive);
    if (!Array.isArray(images) || images.length !== 10 || images.some((image, index) => image.rank !== index + 1 || !Number.isInteger(image.width) || image.width < 1 || image.height !== 720 || !(image.data instanceof Blob) || !image.data.size)) {
      throw error("El archivo no produjo las diez imágenes completas. Se conservó el ranking anterior.", "INVALID_IMAGES", 422);
    }
    return run(name, async () => {
      if (initialFolder !== folderEpoch) throw error("La carpeta de episodios cambió mientras se preparaban las imágenes. Elegí de nuevo el archivo para guardarlo en esta carpeta.", "FOLDER_CHANGED", 409);
      const current = await episodeInfo(name, true);
      if (current.streamers[id - 1]?.exists && !replace) throw error("Este streamer ya tiene imágenes guardadas. Confirmá si querés reemplazarlas.", "ALREADY_EXISTS", 409);
      const episode = await episodeDirectory(name, true);
      const streamer = await directory(episode, `streamer-${id}`, true);
      const versions = await directory(streamer, "versions", true);
      const revision = crypto.randomUUID();
      const staged = await directory(versions, revision, true);
      let committed = false;
      try {
        for (const image of images) await writeFile(staged, `${image.rank}.png`, image.data);
        const metadata = { revision, storage: revision, source: archive.name || "ranking", savedAt: new Date().toISOString(), images: images.map(({ rank, width, height }) => ({ rank, width, height })) };
        // Una sola escritura publica el conjunto. Un cierre anterior deja la versión previa intacta.
        await writeFile(streamer, "metadata.json", JSON.stringify(metadata) + "\n");
        committed = true;
        const streamers = await Promise.all(RANK_STREAMER_IDS.map(streamerId => streamerInfo(episode, name, streamerId)));
        const ranking = current.state?.features.ranking || { revealed: [[], [], []], imageRevisions: [null, null, null] };
        const features = reconcileRanking({ ...current.state?.features, ranking }, streamers);
        const state = await writeState(episode, features, current.state);
        return { ...streamers[id - 1], state };
      } finally {
        if (!committed) await versions.removeEntry(revision, { recursive: true }).catch(() => {});
      }
    });
  }

  window.addEventListener("pagehide", event => {
    if (event.persisted) return;
    imageUrls.forEach(url => URL.revokeObjectURL(url));
    imageUrls.clear();
  });

  return Object.freeze({ supported, initialize, chooseFolder, ensurePermission, ensureAppFolder: ensurePermission, getStatus, hasAdminFile, listEpisodes, getEpisode, saveState, importStreamer, saveFilterAsset, getFilterAsset, getInstantImageAsset, saveInstantImageAsset, getSceneMediaAsset, saveSceneMediaAsset, getSoundAsset, saveSoundAsset, listLibrary, getLibraryImage, saveLibraryImage, deleteLibraryImage, getGlobalState, saveGlobalState, getGlobalFilterAsset, saveGlobalFilterAsset, getGlobalSoundAsset, saveGlobalSoundAsset, listSoundFolder, migrateGlobalAssets, readCameraEffectAsset });
})();
