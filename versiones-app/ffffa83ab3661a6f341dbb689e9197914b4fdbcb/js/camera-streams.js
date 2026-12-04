"use strict";

// VDO.Ninja recibe el WebRTC dentro de su iframe; la página controla cada visor por postMessage.
window.CameraStreams = (() => {
  const STORAGE_KEY = "mundo-n-top10-cameras-v1";
  const ORIGIN = "https://vdo.ninja";
  const EXAMPLE_URL = "https://vdo.ninja/?view=vDAvZ5EAy";
  const DEFAULT_VIDEO_BITRATE = 6000; // kbps; objetivo, sujeto al emisor y a la red.
  const CAMERA_COUNT = 6;
  const listeners = new Set();
  const cameras = new Map();
  let activeIds = new Set([1, 2, 3]);
  let started = false;
  let restoring = false;
  let frameRequestSequence = 0;

  function normalizeUrl(value) {
    let url;
    try { url = new URL(String(value).trim()); } catch {
      throw new Error("Pegá una URL completa de VDO.Ninja, con ?view= y el identificador de la cámara.");
    }
    if (url.origin !== ORIGIN || url.pathname !== "/" || url.username || url.password) {
      throw new Error("Usá un enlace de visualización https://vdo.ninja/?view=…");
    }
    const view = url.searchParams.get("view");
    if (!view || !/^[a-zA-Z0-9_-]{1,128}$/.test(view)) {
      throw new Error("El enlace debe tener un único identificador de cámara en ?view=.");
    }
    if (["push", "publish", "webcam", "screenshare", "director"].some(key => url.searchParams.has(key))) {
      throw new Error("Pegá el enlace para ver la cámara (?view=), no el enlace para transmitir.");
    }
    // Conserva conexión y preferencias de calidad. El visor administra la escala
    // de recepción, la presentación y el audio, sin descartar un bitrate o codec elegido.
    const clean = new URL(ORIGIN + "/");
    for (const key of ["view", "room", "password", "pw", "salt"]) {
      if (url.searchParams.has(key)) clean.searchParams.set(key, url.searchParams.get(key));
    }
    const bitrateKeys = ["videobitrate", "bitrate", "vb"];
    for (const key of bitrateKeys) {
      for (const bitrate of url.searchParams.getAll(key)) {
        if (!/^\d+$/.test(bitrate) || Number(bitrate) < 1 || Number(bitrate) > 60000) {
          throw new Error("El bitrate de la cámara debe ser un número entero entre 1 y 60000 kbps.");
        }
      }
    }
    const bitrateKey = bitrateKeys.find(key => url.searchParams.has(key));
    if (bitrateKey) clean.searchParams.set("videobitrate", String(Number(url.searchParams.get(bitrateKey))));
    const codecKeys = ["codec", "codecs", "videocodec"];
    for (const key of codecKeys) {
      for (const codec of url.searchParams.getAll(key)) {
        if (!/^(vp8|vp9|h264|h265|av1|webp|hardware)(,(vp8|vp9|h264|h265|av1|webp|hardware)){0,6}$/i.test(codec)) {
          throw new Error("El codec de la cámara no es compatible. Usá vp8, vp9, h264, h265 o av1, o quitá ese parámetro del enlace.");
        }
      }
    }
    const codecKey = codecKeys.find(key => url.searchParams.has(key));
    if (codecKey) clean.searchParams.set("codec", url.searchParams.get(codecKey).toLowerCase());
    return clean.href;
  }

  function getCamera(id) {
    const camera = cameras.get(Number(id));
    if (!camera) throw new Error("Cámara no encontrada.");
    return camera;
  }

  function get(id) {
    const camera = getCamera(id);
    const { url, status, message, muted, connectionVersion, frameRate } = camera;
    return { url, status, message, muted, connectionVersion, frameRate, active: activeIds.has(camera.id) };
  }

  function emit(camera, status = camera.status, message = camera.message) {
    camera.status = status;
    camera.message = message;
    camera.container.dataset.streamState = status;
    listeners.forEach(listener => listener(camera.id, get(camera.id), restoring));
  }

  function rememberLegacy() {
    // Las cámaras adicionales pertenecen únicamente al guardado del episodio.
    try {
      const preferences = capture().slice(0, 3).map(({ url }) => ({ url, muted: true }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch { /* La sesión sigue funcionando si el navegador bloquea preferencias. */ }
  }

  function remember() {
    if (restoring) return;
    rememberLegacy();
    window.EpisodeSave?.changed();
  }

  function capture() {
    let length = 3;
    const preferences = Array.from({ length: CAMERA_COUNT }, (_, index) => {
      const camera = cameras.get(index + 1);
      if (camera && (camera.url || Object.keys(camera.extra).length)) length = Math.max(length, index + 1);
      return { ...camera?.extra, url: camera?.url || "", muted: true };
    });
    return preferences.slice(0, length);
  }

  function checkedIds(ids) {
    const next = new Set(ids);
    if ([...next].some(id => !Number.isInteger(id) || id < 1 || id > CAMERA_COUNT)) throw new Error("La cámara indicada no es válida.");
    return next;
  }

  function setActiveIds(ids) {
    const previous = activeIds;
    activeIds = checkedIds(ids);
    cameras.forEach(camera => {
      if (previous.has(camera.id) !== activeIds.has(camera.id)) useStream(camera, camera.url);
    });
  }

  function restore(value, { activeIds: ids = activeIds } = {}) {
    // Validar incluso la copia pendiente y no conectar nunca las URL del
    // episodio anterior al cambiar de distribución durante la restauración.
    const invalid = () => { throw Object.assign(new Error("Las cámaras guardadas contienen datos inválidos. Se conserva el guardado anterior."), { code: "INVALID_STATE" }); };
    if (!Array.isArray(value) || value.length < 3 || value.length > CAMERA_COUNT) invalid();
    const preferences = value.map(item => {
      if (!item || typeof item !== "object" || Array.isArray(item)
          || item.url !== undefined && (typeof item.url !== "string" || item.url.length > 4096)
          || item.muted !== undefined && typeof item.muted !== "boolean") invalid();
      const { url, muted, ...extra } = item;
      return { url: url ? normalizeUrl(url) : "", extra };
    });
    const nextIds = checkedIds(ids);
    restoring = true;
    try {
      activeIds = nextIds;
      cameras.forEach(camera => {
        const preference = preferences[camera.id - 1];
        camera.extra = preference?.extra || {};
        useStream(camera, preference?.url || "");
      });
      rememberLegacy();
    } finally {
      restoring = false;
    }
  }

  function send(camera, data) {
    camera.frame?.contentWindow?.postMessage(data, ORIGIN);
  }

  function applyPlaybackRate(camera, force = false) {
    if (!camera.frame || !window.CameraPlaybackRate || !window.CameraPerformance) return;
    // Con filtro, su propio render limita a 24 FPS; sin filtro, lo hace el visor.
    const rate = camera.effectActive ? 0 : 24;
    if (!force && camera.playbackRate === rate) return;
    const streamID = new URL(camera.url).searchParams.get("view");
    send(camera, CameraPlaybackRate.command(rate, streamID));
    camera.playbackRate = rate;
  }

  function setEffectActive(id, active) {
    const camera = getCamera(id);
    camera.effectActive = Boolean(active);
    applyPlaybackRate(camera);
  }

  function isBitmap(value) { return typeof ImageBitmap !== "undefined" && value instanceof ImageBitmap; }

  function captureFrame(id, { signal, resolution = 0 } = {}) {
    const camera = getCamera(id);
    if (signal?.aborted) return Promise.reject(new DOMException("Captura cancelada.", "AbortError"));
    if (!camera.frame || !camera.url) return Promise.reject(new Error("No hay una cámara conectada."));
    if (camera.pendingFrame) return Promise.reject(new Error("Ya hay un fotograma pendiente para esta cámara."));
    const streamID = new URL(camera.url).searchParams.get("view");
    const cib = `mundo-n-frame-${camera.id}-${++frameRequestSequence}`;
    return new Promise((resolve, reject) => {
      let timer, fallbackTimer;
      let legacyRequested = false;
      const pending = { cib, streamID, finish, fallback };
      function finish(error, image) {
        if (camera.pendingFrame !== pending) return;
        camera.pendingFrame = null;
        clearTimeout(timer);
        clearTimeout(fallbackTimer);
        signal?.removeEventListener("abort", abort);
        if (error) reject(error);
        else resolve(image);
      }
      function abort() { finish(new DOMException("Captura cancelada.", "AbortError")); }
      function fallback() {
        if (camera.pendingFrame !== pending || legacyRequested) return;
        legacyRequested = true;
        clearTimeout(fallbackTimer);
        // Si el visor no admite la transferencia, conservar compatibilidad sin
        // repetir una espera por cada fotograma. Reintentar más adelante.
        if (Date.now() >= camera.bitmapRetryAt) camera.bitmapRetryAt = Date.now() + 30000;
        try { send(camera, { getSnapshotByStreamID: streamID, cib }); }
        catch (error) { finish(error); }
      }
      camera.pendingFrame = pending;
      signal?.addEventListener("abort", abort, { once: true });
      timer = setTimeout(() => finish(new Error("La cámara no entregó un fotograma. Probá nuevamente.")), 1800);
      // Transferir un bitmap reducido evita codificar y decodificar un PNG por
      // fotograma. Usa el mismo video/receptor, con la API anterior de respaldo.
      if (window.CameraFrameCapture && typeof ImageBitmap !== "undefined" && Date.now() >= camera.bitmapRetryAt) {
        fallbackTimer = setTimeout(fallback, 500);
        try { send(camera, CameraFrameCapture.command(streamID, cib, resolution)); }
        catch { fallback(); }
      } else fallback();
    });
  }

  function dispose(camera) {
    camera.connectionVersion++;
    camera.pendingFrame?.finish(new Error("La cámara se desconectó durante la captura."));
    clearInterval(camera.poll);
    camera.poll = null;
    // Retirar el iframe cierra su conexión WebRTC y libera el reproductor.
    camera.frame?.remove();
    camera.frame = null;
    camera.lastVideoAt = 0;
    camera.lastFrames = -1;
    camera.frameRate = null;
    camera.playbackRate = null;
    camera.bitmapRetryAt = 0;
    camera.container.classList.remove("has-stream");
  }

  function startReceiver(camera) {
    camera.connectedAt = Date.now();
    camera.muteNeedsSync = true;
    camera.container.classList.add("has-stream");
    const source = new URL(camera.url);
    for (const flag of ["cleanoutput", "transparent", "hidemenu", "autostart"]) source.searchParams.set(flag, "");
    source.searchParams.set("mutespeaker", "1");
    // Los recuadros pequeños no deben solicitar una señal de menor resolución.
    // Estos valores se aplican también a episodios antiguos, sin cambiar su formato.
    source.searchParams.set("scale", "100");
    if (!source.searchParams.has("videobitrate")) source.searchParams.set("videobitrate", String(DEFAULT_VIDEO_BITRATE));
    // file:// tiene origen opaco: el iframe necesita "*" para contestarle al
    // padre. Los mensajes entrantes siguen validándose por origen y ventana.
    source.searchParams.set("iframetarget", location.protocol === "file:" || location.origin === "null" ? "*" : location.origin);

    const frame = document.createElement("iframe");
    frame.className = "camera-stream";
    frame.title = camera.id === CAMERA_COUNT ? "Cámara del host" : `Cámara del streamer ${camera.id}`;
    frame.tabIndex = -1;
    frame.allow = "autoplay; fullscreen; picture-in-picture";
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    frame.setAttribute("allowtransparency", "true");
    frame.referrerPolicy = "no-referrer";
    frame.src = source.href;
    camera.frame = frame;
    frame.addEventListener("load", () => {
      if (camera.frame !== frame) return;
      send(camera, { mute: true });
      send(camera, { getStats: true });
      applyPlaybackRate(camera, true);
      // load solo confirma el reproductor; el estado live necesita fotogramas decodificados.
    });
    frame.addEventListener("error", () => {
      if (camera.frame === frame) emit(camera, "error", "No se pudo abrir VDO.Ninja. Revisá la conexión y volvé a conectar.");
    });
    camera.container.prepend(frame);
    emit(camera, "connecting", "Conectando con la cámara…");
    camera.poll = setInterval(() => {
      send(camera, { getStats: true });
      const now = Date.now();
      if (now - (camera.lastVideoAt || camera.connectedAt) > 15000 && camera.status !== "error") {
        emit(camera, "waiting", "Esperando video. Verificá que la cámara siga transmitiendo.");
      }
    }, 3000);
  }

  function useStream(camera, url, reconnect = false) {
    const shouldRun = Boolean(url && activeIds.has(camera.id));
    const replaced = reconnect || camera.url !== url || Boolean(camera.frame) !== shouldRun;
    if (replaced) dispose(camera);
    camera.url = url;
    camera.muted = true;
    if (!shouldRun) emit(camera, "idle", url ? "Cámara fuera de esta distribución" : "Sin cámara");
    else if (replaced) startReceiver(camera);
    else emit(camera);
  }

  function connect(id, value) {
    const camera = getCamera(id);
    useStream(camera, normalizeUrl(value), true); // Una URL inválida conserva la conexión anterior.
    remember();
    return get(id);
  }

  function disconnect(id) {
    useStream(getCamera(id), "");
    remember();
  }

  function setMuted(id) {
    const camera = getCamera(id);
    // Compatibilidad con llamadas antiguas: ninguna puede volver a activar audio.
    camera.muted = true;
    camera.muteNeedsSync = true;
    send(camera, { mute: true });
    emit(camera);
    remember();
  }

  function checkStats(camera, stats) {
    if (!stats || typeof stats !== "object") return;
    const inbound = stats.inbound || stats.inbound_stats;
    if (!inbound || typeof inbound !== "object") return;
    let decoded = 0;
    let hasCounter = false;
    let playing = false;
    let frameRate = null;
    function visit(value, depth = 0) {
      if (!value || typeof value !== "object" || depth > 4) return;
      if (value.kind === "audio" || value.mediaType === "audio") return;
      const frames = Number(value._decodeFrames ?? value._framesDecoded ?? value.framesDecoded);
      const fps = [value.FPS, value.framesPerSecond].map(Number).find(rate => Number.isFinite(rate) && rate > 0);
      const width = Number(value._frameWidth ?? value.frameWidth);
      const height = Number(value._frameHeight ?? value.frameHeight);
      if (Number.isFinite(frames)) {
        hasCounter = true;
        decoded += Math.max(0, frames);
      }
      if (fps) frameRate = Math.max(frameRate || 0, fps);
      if (fps > 0 && width > 0 && height > 0) playing = true;
      Object.entries(value).forEach(([key, child]) => {
        if (key !== "audio") visit(child, depth + 1);
      });
    }
    visit(inbound);
    // Es una medición transitoria del receptor, nunca una preferencia guardable.
    // Sin FPS válidos, el filtro procesa al ritmo que permiten las capturas.
    camera.frameRate = frameRate;
    if (hasCounter ? decoded > 0 && decoded !== camera.lastFrames : playing) {
      camera.lastVideoAt = Date.now();
      emit(camera, "live", "Recibiendo video");
    }
    camera.lastFrames = decoded;
  }

  function onMessage(event) {
    if (!event.data || typeof event.data !== "object") return;
    if (event.origin !== ORIGIN) {
      if (event.data.type === "mundo-n-bitmap-frame" && isBitmap(event.data.frame)) event.data.frame.close();
      return;
    }
    const camera = [...cameras.values()].find(item => item.frame && event.source === item.frame.contentWindow);
    if (event.data.type === "mundo-n-bitmap-frame") {
      const bitmap = isBitmap(event.data.frame) ? event.data.frame : null;
      const pending = camera?.pendingFrame;
      if (!pending || event.data.cib !== pending.cib || event.data.streamID !== pending.streamID) {
        bitmap?.close(); // Respuesta tardía de una captura cancelada o conexión anterior.
        return;
      }
      if (event.data.code === "NO_NEW_FRAME") {
        bitmap?.close();
        pending.finish(new Error("Esperando un nuevo fotograma de la cámara."));
        return;
      }
      if (!bitmap || !bitmap.width || !bitmap.height || bitmap.width > 16384 || bitmap.height > 16384) {
        bitmap?.close();
        pending.fallback();
      } else {
        camera.bitmapRetryAt = 0;
        camera.lastVideoAt = Date.now();
        if (camera.status !== "live") emit(camera, "live", "Recibiendo video");
        pending.finish(null, bitmap); // El consumidor debe liberar el bitmap.
      }
      return;
    }
    if (!camera) return;
    if (event.data.type === "frame") {
      const pending = camera.pendingFrame;
      if (!pending || event.data.cib !== pending.cib || event.data.streamID !== pending.streamID) return;
      if (typeof event.data.frame !== "string" || event.data.frame.length > 48 * 1024 * 1024 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(event.data.frame)) {
        pending.finish(new Error("La cámara devolvió un fotograma no compatible."));
      } else {
        // Un fotograma solicitado confirma video incluso sin estadísticas compatibles.
        camera.lastVideoAt = Date.now();
        if (camera.status !== "live") emit(camera, "live", "Recibiendo video");
        pending.finish(null, event.data.frame);
      }
      return;
    }
    if (event.data.stats) {
      // La primera respuesta confirma que la API está lista, incluso si load se adelantó.
      if (camera.muteNeedsSync) {
        send(camera, { mute: true });
        camera.muteNeedsSync = false;
        applyPlaybackRate(camera, true);
      }
      checkStats(camera, event.data.stats);
    }
    if (event.data.action === "view-connection" && event.data.value === false) {
      camera.lastVideoAt = 0;
      camera.frameRate = null;
      // Una última respuesta con el contador anterior no debe reactivar una señal cerrada.
      emit(camera, "waiting", "Esperando video. Verificá que la cámara siga transmitiendo.");
    }
  }

  function start() {
    if (started) return;
    started = true;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { /* Preferencias opcionales. */ }
    for (let id = 1; id <= CAMERA_COUNT; id++) {
      const container = document.querySelector(`#camera-${id}`);
      if (!container) continue;
      cameras.set(id, {
        id, container, extra: {}, url: "", status: "idle", message: "Sin cámara",
        muted: true, frame: null, poll: null, pendingFrame: null, lastFrames: -1, lastVideoAt: 0, connectionVersion: 0, frameRate: null,
        effectActive: false, playbackRate: null, bitmapRetryAt: 0,
      });
    }
    window.addEventListener("message", onMessage);
    window.CameraPerformance?.subscribe(() => cameras.forEach(camera => applyPlaybackRate(camera)));
    window.addEventListener("pageshow", event => {
      if (event.persisted) cameras.forEach(camera => applyPlaybackRate(camera, true));
    });
    // Todas las cámaras existen antes de conectar: remember nunca guarda un conjunto parcial.
    for (let id = 1; id <= 3; id++) {
      const url = Array.isArray(saved) ? saved[id - 1]?.url : id === 1 ? EXAMPLE_URL : "";
      if (url) {
        try { connect(id, url); } catch (error) { emit(getCamera(id), "error", error.message); }
      }
    }
    remember();
  }

  return Object.freeze({ start, get, connect, disconnect, setMuted, setEffectActive, capture, restore, captureFrame,
    setActiveIds, isActive: id => activeIds.has(Number(id)), subscribe(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  } });
})();
