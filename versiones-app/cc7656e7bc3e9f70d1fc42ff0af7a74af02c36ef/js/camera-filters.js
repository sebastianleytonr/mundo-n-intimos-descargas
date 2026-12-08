"use strict";

// Los fotogramas y los puntos faciales se procesan localmente; no se guardan.
window.CameraFilters = (() => {
  const FILTERS = Object.freeze([
    { id: "none", label: "Sin filtro", group: "face", supportsIntensity: false },
    { id: "sad", label: "Cara triste", group: "face", supportsIntensity: true },
    { id: "big-eyes", label: "Ojazos", group: "face", supportsIntensity: true },
    { id: "big-mouth", label: "Boca gigante", group: "face", supportsIntensity: true },
    { id: "big-nose", label: "Nariz gigante", group: "face", supportsIntensity: true },
    { id: "happy", label: "Cara feliz", group: "face", supportsIntensity: true },
    { id: "angry", label: "Furioso", group: "face", supportsIntensity: true },
    { id: "stretch", label: "Cara estirada", group: "face", supportsIntensity: true },
    { id: "squash", label: "Cara aplastada", group: "face", supportsIntensity: true },
    { id: "cry", label: "Llanto exagerado", group: "face", supportsIntensity: true },
    { id: "pixel-glasses", label: "Lentes pixelados", group: "face", category: "ornaments", supportsIntensity: false },
    { id: "hair-afro", label: "Peluca afro", group: "face", category: "ornaments", supportsIntensity: true },
    { id: "hair-bob", label: "Melena", group: "face", category: "ornaments", supportsIntensity: true },
    { id: "hair-mohawk", label: "Cresta", group: "face", category: "ornaments", supportsIntensity: true },
    { id: "bald", label: "Calva de broma", group: "face", category: "ornaments", supportsIntensity: true },
    { id: "mono", label: "Blanco y negro", group: "image", supportsIntensity: false },
    { id: "vhs", label: "VHS", group: "image", supportsIntensity: false },
    { id: "glitch", label: "Glitch", group: "image", supportsIntensity: false },
    { id: "green-skin", label: "Piel verde", group: "powerful", personMask: true, supportsIntensity: true },
    { id: "natural-hair", label: "Pelo natural", group: "powerful", materials: true, supportsIntensity: true, color: "#493023" },
    { id: "super-saiyan", label: "Super Saiyajin", group: "powerful", personMask: true, supportsIntensity: true },
    { id: "werewolf", label: "Hombre lobo", group: "powerful", materials: true, supportsIntensity: true },
    { id: "mummy", label: "Momia", group: "powerful", materials: true, personMask: true, supportsIntensity: true },
    { id: "aging", label: "Envejecer", group: "powerful", personMask: true, supportsIntensity: true },
    { id: "baby-face", label: "Cara de bebé", group: "powerful", supportsIntensity: true },
    { id: "natural-beard", label: "Barba natural", group: "powerful", materials: true, supportsIntensity: true, color: "#493023" },
    { id: "vampire", label: "Vampiro", group: "powerful", supportsIntensity: true },
    { id: "cyborg", label: "Cíborg", group: "powerful", supportsIntensity: true },
    { id: "lava-demon", label: "Demonio de lava", group: "powerful", supportsIntensity: true },
    { id: "ghost", label: "Fantasma", group: "powerful", personMask: true, supportsIntensity: true },
    { id: "head-small", label: "Achicar cabeza", group: "powerful", supportsIntensity: true },
    { id: "head-large", label: "Agrandar cabeza", group: "powerful", supportsIntensity: true },
    ...["a", "b", "c"].flatMap(letter => [
      { id: `hair-style-${letter}`, label: `Pelo ${letter.toUpperCase()}`, group: "powerful", category: "styling", styles: true, supportsIntensity: true, color: "#65462f" },
      { id: `beard-style-${letter}`, label: `Barba ${letter.toUpperCase()}`, group: "powerful", category: "styling", styles: true, supportsIntensity: true, color: "#65462f" },
    ]),
  ].map(Object.freeze));
  const INTENSITIES = Object.freeze({ soft: 0.5, bold: 1, absurd: 1.5 });
  // Migración de los tres niveles anteriores a una fuerza continua. Los
  // valores se conservan sin redondear al restaurar un guardado válido.
  function normalizeIntensity(value) {
    const amount = typeof value === "number" ? value
      : typeof value === "string" && Object.hasOwn(INTENSITIES, value) ? INTENSITIES[value] : NaN;
    return Number.isFinite(amount) && amount >= 0.5 && amount <= 1.5 ? amount : null;
  }
  function list() {
    return [...FILTERS,
      ...(window.CustomFilters?.list() || []).map(item => ({ id: item.id, label: item.name, group: "custom", supportsIntensity: false }))];
  }
  const definition = id => list().find(filter => filter.id === id);
  const cameras = new Map();
  const listeners = new Set();
  let started = false;
  let rendererModule;
  let rendererCreation = Promise.resolve();
  let materialAtlas;
  let stylesAtlas;
  let personSegmenter;
  let gpuPreferred;
  const scriptBase = new URL(".", document.currentScript?.src || document.baseURI);

  function prefersGpu() {
    if (gpuPreferred !== undefined) return gpuPreferred;
    if (!window.WebGLRenderingContext) return false;
    const probe = document.createElement("canvas").getContext("webgl", { powerPreference: "high-performance" });
    const debug = probe?.getExtension("WEBGL_debug_renderer_info");
    const name = debug ? probe.getParameter(debug.UNMASKED_RENDERER_WEBGL) : "";
    gpuPreferred = !/swiftshader|llvmpipe|software/i.test(name) && /NVIDIA|GeForce|Radeon|Arc Graphics/i.test(name);
    probe?.getExtension("WEBGL_lose_context")?.loseContext();
    return gpuPreferred;
  }

  function frameInterval(id) {
    const source = CameraStreams.get(id).frameRate;
    // Cadencia fija, incluso si quedan preferencias antiguas de FPS.
    const rate = Number.isFinite(source) && source > 0 ? Math.min(source, 24) : 24;
    return 1000 / rate;
  }

  function loadRenderer() {
    if (location.protocol !== "file:") return import("./sad-face-renderer.js");
    // Un script clásico puede leer archivos vecinos al abrir index.html. El
    // paquete trae el modelo y WASM dentro, sin fetch de archivos ni módulos.
    if (window.PortableSadFaceRenderer) return Promise.resolve(window.PortableSadFaceRenderer);
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("sad-face-runtime.js", scriptBase).href;
      script.onload = () => {
        script.remove();
        if (window.PortableSadFaceRenderer) resolve(window.PortableSadFaceRenderer);
        else reject(new Error("Falta el motor local del filtro."));
      };
      script.onerror = () => { script.remove(); reject(new Error("No se pudo leer el motor local del filtro.")); };
      document.head.append(script);
    });
  }

  async function effectAsset(name) {
    if (location.protocol === "file:") return EpisodeFiles.readCameraEffectAsset(name);
    const response = await fetch(new URL(`../assets/camera-effects/${name}`, scriptBase));
    if (!response.ok) throw new Error("Faltan los recursos de Efectos potentes en la carpeta de la escena.");
    return response.blob();
  }

  function getCamera(id) {
    const camera = cameras.get(Number(id));
    if (!camera) throw new Error("Cámara no encontrada.");
    return camera;
  }

  function get(id) {
    const { selected, intensity, status, message, effect } = getCamera(id);
    return { selected, intensity, status, message, color: effect?.color };
  }

  function emit(camera, status, message, change = {}) {
    if (camera.status === status && camera.message === message && !change.selection && !change.intensity && !change.color) return;
    camera.status = status;
    camera.message = message;
    listeners.forEach(listener => listener(camera.id, get(camera.id), change));
  }

  function stop(camera) {
    const run = camera.run;
    camera.run = null;
    if (!run) return;
    clearTimeout(run.timer);
    clearTimeout(run.staleTimer);
    run.request?.abort();
    run.renderer?.close();
    run.canvas.remove();
  }

  function hide(run) {
    run.canvas.hidden = true;
    clearTimeout(run.staleTimer);
  }

  async function loadCustom(id) {
    const record = CustomFilters.get(id);
    if (!record) throw new Error("Este filtro no está disponible en la biblioteca global.");
    return { ...record, image: await CustomFilters.image(id) };
  }

  function loadAtlas(name) {
    return effectAsset(name).then(blob => createImageBitmap(blob));
  }

  async function initialize(camera, run) {
    emit(camera, "loading", `Preparando ${run.filter.label}…`);
    if (run.kind === "image") {
      run.renderer = CameraImageRenderer.create(run.canvas);
      return;
    }
    if (run.kind === "custom") {
      const custom = await loadCustom(camera.selected);
      if (camera.run !== run) return;
      run.custom = custom;
    }
    // El motor se carga solo al pedir un filtro y tener una señal disponible.
    rendererModule ||= loadRenderer().catch(error => {
      rendererModule = null;
      throw error;
    });
    const { createSadFaceRenderer, createPersonSegmenter } = await rendererModule;
    if (camera.run !== run) return;
    const [atlas, styles] = await Promise.all([
      run.filter.materials ? (materialAtlas ||= loadAtlas("materials.webp").catch(error => { materialAtlas = null; throw error; })) : null,
      run.filter.styles ? (stylesAtlas ||= loadAtlas("hair-styles.webp").catch(error => { stylesAtlas = null; throw error; })) : null,
    ]);
    if (camera.run !== run) return;
    // La inicialización de MediaPipe comparte una factoría global; las cámaras
    // arrancan en serie, pero luego procesan sus imágenes independientemente.
    const creation = rendererCreation.catch(() => {}).then(async () => {
      if (camera.run !== run) return null;
      if (run.filter.personMask && !personSegmenter) {
        const model = await effectAsset("selfie-multiclass.tflite");
        if (camera.run !== run) return null;
        personSegmenter = await createPersonSegmenter(new Uint8Array(await model.arrayBuffer()), prefersGpu());
      }
      if (camera.run !== run) return null;
      return createSadFaceRenderer(run.canvas, {
        powerful: run.kind === "powerful", tracking: true, gpu: prefersGpu(),
        atlas, styles, segmenter: run.filter.personMask ? personSegmenter : null,
      });
    });
    rendererCreation = creation.then(() => {}, () => {});
    const renderer = await creation;
    if (!renderer) return;
    if (camera.run !== run) {
      renderer.close();
      return;
    }
    run.renderer = renderer;
  }

  async function tick(camera, run) {
    if (camera.run !== run) return;
    run.timer = null;
    const began = performance.now();
    run.began = began;
    let delay = null;
    let bitmap;
    let detectionBitmap;
    try {
      const stream = CameraStreams.get(camera.id);
      // Puede haber video sin contadores de estadísticas compatibles. La captura
      // real determina si el filtro puede trabajar; getStats no debe bloquearlo.
      if (!stream.url) {
        hide(run);
        emit(camera, "waiting", "Conectá una cámara para probar el filtro.");
        delay = 500;
        return;
      }
      const request = new AbortController();
      run.request = request;
      const resolution = window.CameraPerformance?.get().effectResolution ?? 360;
      const frame = await CameraStreams.captureFrame(camera.id, { signal: request.signal, resolution });
      // La transferencia directa ya llega reducida. Aceptar también el PNG de
      // compatibilidad; ambos caminos liberan la imagen incluso al cancelar.
      if (typeof frame !== "string") bitmap = frame;
      if (camera.run !== run || request.signal.aborted) return;
      if (!bitmap) {
        const response = await fetch(frame);
        bitmap = await createImageBitmap(await response.blob());
      }
      if (camera.run !== run || request.signal.aborted) return;
      // El respaldo PNG puede llegar a resolución completa. Ajustar su tamaño
      // antes del render, conservando proporción y sin ampliar señales pequeñas.
      const longSide = Math.ceil(resolution * 16 / 9);
      const maxWidth = bitmap.width >= bitmap.height ? longSide : resolution;
      const maxHeight = bitmap.width >= bitmap.height ? resolution : longSide;
      const outputScale = resolution ? Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height) : 1;
      if (outputScale < 1) {
        const resized = await createImageBitmap(bitmap, { resizeWidth: Math.max(1, Math.min(maxWidth, Math.ceil(bitmap.width * outputScale))), resizeHeight: Math.max(1, Math.min(maxHeight, Math.ceil(bitmap.height * outputScale))), resizeQuality: "high" });
        bitmap.close();
        bitmap = resized;
      }
      if (camera.run !== run || request.signal.aborted) return;
      // Los puntos faciales son normalizados: la detección conserva su detalle
      // aunque se cambie la resolución del resultado.
      const detectionLimit = run.kind !== "image" && prefersGpu() ? 960 : 640;
      const scale = Math.min(1, detectionLimit / Math.max(bitmap.width, bitmap.height));
      if (run.kind !== "image" && scale < 1) {
        detectionBitmap = await createImageBitmap(bitmap, { resizeWidth: Math.max(1, Math.round(bitmap.width * scale)), resizeHeight: Math.max(1, Math.round(bitmap.height * scale)), resizeQuality: "high" });
      }
      if (camera.run !== run || request.signal.aborted) return;
      if (!run.renderer) {
        try { await initialize(camera, run); } catch (error) {
          if (camera.run !== run) return;
          stop(camera);
          CameraStreams.setEffectActive?.(camera.id, false);
          emit(camera, "error", run.kind === "custom" || run.kind === "powerful"
            ? `No se pudo cargar ${run.filter.label}. ${error.message} Volvé a elegirlo para reintentar.`
            : `No se pudo iniciar ${run.filter.label}. Conservá la carpeta completa de la escena y volvé a elegir el filtro para intentarlo.`);
          console.warn("No se pudo iniciar el filtro de cámara:", error);
          return;
        }
      }
      if (camera.run !== run || request.signal.aborted) return;
      const applied = run.renderer.render(bitmap, {
        detectionImage: detectionBitmap || bitmap, filter: camera.selected, custom: run.custom,
        intensity: camera.intensity, color: camera.effect.color, time: performance.now(),
      });
      run.failures = 0;
      run.canvas.hidden = !applied;
      clearTimeout(run.staleTimer);
      if (applied) {
        emit(camera, "active", `${run.filter.label} activado`);
        // Ante una interrupción nunca queda una cara congelada sobre el video.
        run.staleTimer = setTimeout(() => {
          if (camera.run !== run) return;
          hide(run);
          emit(camera, "waiting", "Esperando nuevos fotogramas…");
        }, 1200);
      } else {
        emit(camera, "waiting", "Buscando una cara… Mirá hacia la cámara con buena luz.");
      }
    } catch (error) {
      if (camera.run !== run) return;
      hide(run);
      run.failures++;
      emit(camera, run.failures < 3 ? "waiting" : "error", run.failures < 3 ? "Esperando nuevos fotogramas…" : "No se puede aplicar el filtro a esta señal. Se muestra el video original; reintentando…");
      delay = 1500;
    } finally {
      detectionBitmap?.close();
      bitmap?.close();
      run.request = null;
      if (camera.run === run) {
        // Descontar captura y render de la cadencia fija de 24 FPS evita sumar
        // una pausa a cada fotograma. Si la fuente o el equipo son más lentos,
        // no se acumulan capturas ni procesamientos simultáneos.
        run.pacing = delay === null;
        const interval = delay ?? frameInterval(camera.id);
        run.timer = setTimeout(() => tick(camera, run), Math.max(0, interval - (performance.now() - began)));
      }
    }
  }

  function captureEffect(id) {
    const effect = getCamera(id).effect;
    return effect ? { ...effect } : null;
  }

  async function applyEffect(id, effect, intensity, change = {}) {
    const camera = getCamera(id);
    const filter = effect && definition(effect.id);
    const selected = filter?.id ?? "none";
    const same = selected === camera.selected;
    camera.effect = effect;
    camera.selected = selected;
    camera.intensity = effect?.intensity ?? intensity;
    const run = camera.run;
    // Una cámara solo tiene un renderer. Reutilizarlo cuando ya dispone
    // de los mismos recursos evita volver a abrir MediaPipe entre filtros.
    if (run && filter && camera.status !== "error" && run.kind === filter.group
        && run.filter.materials === filter.materials && run.filter.personMask === filter.personMask
        && run.filter.styles === filter.styles && (run.kind !== "custom" || same)) {
      if (!same) { hide(run); run.renderer?.reset?.(); }
      run.filter = filter;
      emit(camera, same ? camera.status : "loading", same ? camera.message : `Preparando ${filter.label}…`, change);
      return get(id);
    }
    stop(camera);
    CameraStreams.setEffectActive?.(id, Boolean(filter));
    if (!filter) {
      emit(camera, "idle", "Sin filtro", change);
      return get(id);
    }
    if (!camera.active) {
      emit(camera, "waiting", "La cámara está fuera de esta distribución.", change);
      return get(id);
    }
    const canvas = document.createElement("canvas");
    canvas.className = "camera-filter-canvas";
    canvas.hidden = true;
    canvas.setAttribute("aria-hidden", "true");
    document.querySelector(`#camera-${id}`).append(canvas);
    const nextRun = { canvas, kind: filter.group, filter, renderer: null, timer: null, staleTimer: null,
      request: null, failures: 0, connectionVersion: CameraStreams.get(id).connectionVersion };
    camera.run = nextRun;
    emit(camera, "loading", `Preparando ${filter.label}…`, change);
    await tick(camera, nextRun);
    return get(id);
  }

  function restoreEffect(id, effect, intensity = 1) {
    // Al leer un ID de una extensión desconocida se conserva la referencia,
    // aunque esta versión solo puede dibujar los efectos de su catálogo.
    return applyEffect(id, effect ? { ...effect } : null, intensity, { selection: true });
  }

  async function set(id, selected, options = {}) {
    if (!definition(selected)) throw new Error("Filtro de cámara desconocido.");
    const camera = getCamera(id);
    const intensity = options.intensity === undefined ? camera.intensity : normalizeIntensity(options.intensity);
    if (intensity === null) throw new Error("Intensidad de filtro desconocida.");
    const previous = camera.effect?.id === selected ? camera.effect : null;
    const effect = selected === "none" ? null : { ...previous, id: selected, intensity };
    return applyEffect(id, effect, intensity, { selection: camera.effect?.id !== effect?.id, intensity: camera.intensity !== intensity });
  }

  async function setIntensity(id, intensity) {
    const amount = normalizeIntensity(intensity);
    if (amount === null) throw new Error("Intensidad de filtro desconocida.");
    const camera = getCamera(id);
    if (camera.intensity === amount) return get(id);
    camera.intensity = amount;
    if (camera.effect) camera.effect.intensity = amount;
    emit(camera, camera.status, camera.message, { intensity: true });
    return get(id);
  }

  function setColor(id, filterId, color) {
    const camera = getCamera(id);
    if (camera.selected !== filterId) throw new Error("Ese filtro ya no está aplicado.");
    if (!definition(filterId)?.color || typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Color de filtro inválido.");
    const normalized = color.toLowerCase();
    if (camera.effect.color === normalized) return get(id);
    camera.effect.color = normalized;
    emit(camera, camera.status, camera.message, { color: true });
    return get(id);
  }

  function start() {
    if (started) return;
    started = true;
    for (let id = 1; id <= 6; id++) cameras.set(id, { id, active: CameraStreams.isActive?.(id) !== false, selected: "none", effect: null, intensity: 1, status: "idle", message: "Sin filtro", run: null });
    window.CameraPerformance?.subscribe(() => {
      cameras.forEach(camera => {
        const run = camera.run;
        // Un cambio de ritmo no duplica capturas en vuelo ni acorta reintentos.
        if (!run || run.timer === null || !run.pacing) return;
        clearTimeout(run.timer);
        run.timer = setTimeout(() => tick(camera, run), Math.max(0, frameInterval(camera.id) - (performance.now() - run.began)));
      });
    });
    window.CustomFilters?.subscribe(() => {
      // Una recarga de biblioteca invalida también las imágenes que aún están
      // decodificándose. Nunca queda un fotograma de la biblioteca anterior.
      cameras.forEach(camera => {
        if (!camera.effect?.id.startsWith("custom-")) return;
        stop(camera);
        void applyEffect(camera.id, camera.effect, camera.intensity);
      });
    });
    CameraStreams.subscribe((id, stream) => {
      const camera = getCamera(id);
      const wasActive = camera.active;
      camera.active = stream.active !== false;
      if (!camera.active) {
        stop(camera);
        if (camera.selected !== "none") emit(camera, "waiting", "La cámara está fuera de esta distribución.");
        return;
      }
      if (!wasActive && camera.selected !== "none") {
        void applyEffect(id, camera.effect, camera.intensity);
        return;
      }
      const run = camera.run;
      if (!run) return;
      if (!stream.url || run.connectionVersion !== stream.connectionVersion) {
        // Invalida solo al reemplazar el receptor, incluso al reconectar la misma
        // URL. Un estado waiting de las estadísticas no cancela capturas válidas.
        run.connectionVersion = stream.connectionVersion;
        hide(run);
        run.request?.abort();
        run.renderer?.reset?.();
        emit(camera, "waiting", "Esperando video para aplicar el filtro…");
      }
    });
    // OBS puede estar capturando la escena aunque Chrome la considere oculta.
    // Perder visibilidad no cancela capturas ni desactiva filtros. La suspensión
    // de dibujo del navegador se evita con la apertura opcional para OBS.
    // Cerrar la página libera el motor sin convertir la limpieza en un cambio guardable.
    window.addEventListener("pagehide", event => {
      cameras.forEach(camera => stop(camera));
      if (!event.persisted) {
        personSegmenter?.close();
        materialAtlas?.then(atlas => atlas.close(), () => {});
        stylesAtlas?.then(atlas => atlas.close(), () => {});
      }
    });
    window.addEventListener("pageshow", event => {
      if (event.persisted) cameras.forEach(camera => {
        if (camera.active && camera.selected !== "none" && !camera.run) void applyEffect(camera.id, camera.effect, camera.intensity);
      });
    });
  }

  return Object.freeze({ start, get, set, setIntensity, setColor, captureEffect, restoreEffect, list, normalizeIntensity, subscribe(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  } });
})();
