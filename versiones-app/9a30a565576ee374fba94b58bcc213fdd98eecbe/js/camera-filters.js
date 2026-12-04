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
    return [...FILTERS, ...(window.CustomFilters?.list() || []).map(item => ({ id: item.id, label: item.name, group: "custom", supportsIntensity: false }))];
  }
  const definition = id => list().find(filter => filter.id === id);
  const cameras = new Map();
  const listeners = new Set();
  let started = false;
  let rendererModule;
  let rendererCreation = Promise.resolve();
  const scriptBase = new URL(".", document.currentScript?.src || document.baseURI);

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

  function getCamera(id) {
    const camera = cameras.get(Number(id));
    if (!camera) throw new Error("Cámara no encontrada.");
    return camera;
  }

  function get(id) {
    const { selected, intensity, status, message } = getCamera(id);
    return { selected, intensity, status, message };
  }

  function emit(camera, status, message, change = {}) {
    if (camera.status === status && camera.message === message && !change.selection && !change.intensity) return;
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

  async function initialize(camera, run) {
    emit(camera, "loading", `Preparando ${definition(camera.selected).label}…`);
    if (run.kind === "image") {
      run.renderer = CameraImageRenderer.create(run.canvas);
      return;
    }
    if (run.kind === "custom") {
      const record = CustomFilters.get(camera.selected);
      if (!record) throw new Error("Este filtro no está disponible en la biblioteca global.");
      const image = await CustomFilters.image(record.id);
      if (camera.run !== run) return;
      run.custom = { ...record, image };
    }
    // El motor se carga solo al pedir un filtro y tener una señal disponible.
    rendererModule ||= loadRenderer().catch(error => {
      rendererModule = null;
      throw error;
    });
    const { createSadFaceRenderer } = await rendererModule;
    if (camera.run !== run) return;
    // La inicialización de MediaPipe comparte una factoría global; las cámaras
    // arrancan en serie, pero luego procesan sus imágenes independientemente.
    const creation = rendererCreation.catch(() => {}).then(() => camera.run === run ? createSadFaceRenderer(run.canvas) : null);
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
      const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
      if (run.kind !== "image" && scale < 1) {
        detectionBitmap = await createImageBitmap(bitmap, { resizeWidth: Math.max(1, Math.round(bitmap.width * scale)), resizeHeight: Math.max(1, Math.round(bitmap.height * scale)), resizeQuality: "high" });
      }
      if (camera.run !== run || request.signal.aborted) return;
      if (!run.renderer) {
        try { await initialize(camera, run); } catch (error) {
          if (camera.run !== run) return;
          stop(camera);
          CameraStreams.setEffectActive?.(camera.id, false);
          emit(camera, "error", run.kind === "custom"
            ? `No se pudo cargar ${definition(camera.selected)?.label || "el filtro"}. ${error.message} Volvé a elegirlo para reintentar.`
            : `No se pudo iniciar ${definition(camera.selected).label}. Conservá la carpeta completa de la escena y volvé a elegir el filtro para intentarlo.`);
          console.warn("No se pudo iniciar el filtro de cámara:", error);
          return;
        }
      }
      if (camera.run !== run || request.signal.aborted) return;
      const applied = run.renderer.render(bitmap, { detectionImage: detectionBitmap || bitmap, filter: camera.selected, custom: run.custom, intensity: camera.intensity, time: performance.now() });
      run.failures = 0;
      run.canvas.hidden = !applied;
      clearTimeout(run.staleTimer);
      if (applied) {
        emit(camera, "active", `${definition(camera.selected).label} activado`);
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

  async function set(id, selected, options = {}) {
    const filter = definition(selected);
    if (!filter) throw new Error("Filtro de cámara desconocido.");
    const intensity = options.intensity === undefined ? undefined : normalizeIntensity(options.intensity);
    if (intensity === null) throw new Error("Intensidad de filtro desconocida.");
    const camera = getCamera(id);
    const change = { selection: true, intensity: options.intensity !== undefined };
    if (change.intensity) camera.intensity = intensity;
    if (camera.run && camera.run.kind === filter.group && camera.status !== "error" && selected !== "none" && (filter.group !== "custom" || camera.selected === selected)) {
      const same = camera.selected === selected;
      camera.selected = selected;
      if (!same) hide(camera.run);
      emit(camera, same ? camera.status : "loading", same ? camera.message : `Preparando ${filter.label}…`, change);
      return get(id);
    }
    stop(camera);
    camera.selected = selected;
    CameraStreams.setEffectActive?.(id, selected !== "none");
    if (selected === "none") {
      emit(camera, "idle", "Sin filtro", change);
      return get(id);
    }
    if (!camera.active) {
      emit(camera, "waiting", "La cámara está fuera de esta distribución.", change);
      return get(id);
    }
    return startEffect(camera, filter, change);
  }

  async function startEffect(camera, filter, change) {
    const { id } = camera;
    const canvas = document.createElement("canvas");
    canvas.className = "camera-filter-canvas";
    canvas.hidden = true;
    canvas.setAttribute("aria-hidden", "true");
    document.querySelector(`#camera-${id}`).append(canvas);
    const run = { canvas, kind: filter.group, renderer: null, timer: null, staleTimer: null, request: null, failures: 0, connectionVersion: CameraStreams.get(id).connectionVersion };
    camera.run = run;
    emit(camera, "loading", `Preparando ${filter.label}…`, change);
    await tick(camera, run);
    return get(id);
  }

  async function setIntensity(id, intensity) {
    const amount = normalizeIntensity(intensity);
    if (amount === null) throw new Error("Intensidad de filtro desconocida.");
    const camera = getCamera(id);
    camera.intensity = amount;
    emit(camera, camera.status, camera.message, { intensity: true });
    return get(id);
  }

  function start() {
    if (started) return;
    started = true;
    for (let id = 1; id <= 6; id++) cameras.set(id, { id, active: CameraStreams.isActive?.(id) !== false, selected: "none", intensity: 1, status: "idle", message: "Sin filtro", run: null });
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
        if (!camera.selected.startsWith("custom-")) return;
        stop(camera);
        void set(camera.id, definition(camera.selected) ? camera.selected : "none");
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
        const filter = definition(camera.selected);
        if (filter) {
          CameraStreams.setEffectActive?.(id, true);
          void startEffect(camera, filter);
        }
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
        emit(camera, "waiting", "Esperando video para aplicar el filtro…");
      }
    });
    // OBS puede estar capturando la escena aunque Chrome la considere oculta.
    // Perder visibilidad no cancela capturas ni desactiva filtros. La suspensión
    // de dibujo del navegador se evita con la apertura opcional para OBS.
    // Cerrar la página libera el motor sin convertir la limpieza en un cambio guardable.
    window.addEventListener("pagehide", () => cameras.forEach(camera => stop(camera)));
    window.addEventListener("pageshow", event => {
      if (event.persisted) cameras.forEach(camera => {
        if (camera.active && camera.selected !== "none" && !camera.run) void set(camera.id, camera.selected);
      });
    });
  }

  return Object.freeze({ start, get, set, setIntensity, list, normalizeIntensity, subscribe(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  } });
})();
