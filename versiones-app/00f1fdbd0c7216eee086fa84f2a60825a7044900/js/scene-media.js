"use strict";

window.SceneMedia = (() => {
  const { width, height, types, initial, validateState, verifySize } = SceneMediaFormat;
  const listeners = new Set();
  let state = initial;
  let scene, toolbar, picker, input, name, clear, empty, image, video, controls, play, pause, stop, progress, time, volume, status;
  let resourceUrl = "";
  let presented = null;
  let available = false;
  let operation = null, session = "", lastState = "";

  const editable = () => available && !scene.hidden;
  const fullscreen = () => editable() && presented?.format === "mp4"
    && presented.id === state.asset?.id && state.asset.fullscreen === true;
  const assetPath = (episode, { id, format }) => `/api/episodes/${encodeURIComponent(episode)}/scene-media/${id}?format=${format}`;
  const release = url => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); };
  const loopFor = id => state.items.find(item => item.id === id)?.loop === true;

  function getRemoteState() {
    const enabled = !scene.hidden;
    const ready = editable();
    return {
      enabled, ready, session, busy: Boolean(operation),
      items: ready ? state.items.map(({ id, format, name, loop }) => ({ id, format, name, loop: Boolean(loop) })) : [],
      active: ready && presented ? { id: presented.id, format: presented.format, name: presented.name } : null,
      playing: ready && !video.hidden && !video.paused && !video.ended,
      fullscreen: fullscreen(),
    };
  }

  function refresh() {
    scene.toggleAttribute("data-fullscreen", fullscreen());
    updateControls();
    if (!listeners.size) return;
    const snapshot = getRemoteState();
    const serialized = JSON.stringify(snapshot);
    if (serialized === lastState) return;
    lastState = serialized;
    listeners.forEach(listener => listener(snapshot));
  }

  async function normalizedImage(source) {
    let bitmap;
    try { bitmap = await createImageBitmap(source); }
    catch { throw new Error("No se pudo abrir la imagen. Probá con un archivo PNG, JPG o WebP."); }
    try {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { alpha: false });
      const scale = Math.min(width / bitmap.width, height / bitmap.height);
      const drawWidth = bitmap.width * scale;
      const drawHeight = bitmap.height * scale;
      context.fillStyle = "#000";
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
      const png = await new Promise(resolve => canvas.toBlob(resolve, types.png));
      if (!png) throw new Error("No se pudo preparar la imagen de 1280 × 720.");
      return png;
    } finally { bitmap.close(); }
  }

  async function checkPlayable(url, format) {
    if (format === "png") {
      const preview = new Image();
      preview.src = url;
      try { await preview.decode(); }
      catch { throw new Error("No se pudo abrir la imagen guardada de la pantalla multimedia."); }
      return;
    }
    const probe = document.createElement("video");
    try {
      await new Promise((resolve, reject) => {
        const fail = () => reject(new Error("No se pudo abrir el MP4. Comprobá que se reproduzca en el navegador."));
        const timeout = setTimeout(fail, 20000);
        probe.onloadedmetadata = () => { clearTimeout(timeout); resolve(); };
        probe.onerror = () => { clearTimeout(timeout); fail(); };
        probe.preload = "metadata";
        probe.src = url;
      });
      if (!probe.videoWidth || !probe.videoHeight || !Number.isFinite(probe.duration) || probe.duration <= 0) {
        throw new Error("El MP4 debe contener una pista de video reproducible.");
      }
      if (Math.abs(probe.videoWidth * 9 - probe.videoHeight * 16) > 16) {
        throw new Error("El video MP4 debe tener proporción 16:9.");
      }
    } finally {
      probe.onloadedmetadata = probe.onerror = null;
      probe.removeAttribute("src");
      probe.load();
    }
  }

  function timestamp(seconds) {
    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    const remainder = String(total % 60).padStart(2, "0");
    return minutes < 60 ? `${minutes}:${remainder}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${remainder}`;
  }

  function updateControls() {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const position = Math.min(video.currentTime, duration);
    const canPlay = Boolean(editable() && !video.hidden && duration);
    picker.disabled = !editable() || Boolean(operation);
    clear.disabled = picker.disabled;
    play.disabled = !canPlay || !video.paused;
    pause.disabled = !canPlay || video.paused;
    stop.disabled = progress.disabled = volume.disabled = !canPlay;
    progress.max = duration;
    progress.value = position;
    progress.setAttribute("aria-valuetext", `${timestamp(position)} de ${timestamp(duration)}`);
    time.textContent = `${timestamp(position)} / ${timestamp(duration)}`;
  }

  function present(url = "") {
    video.pause();
    if (video.hasAttribute("src")) {
      video.removeAttribute("src");
      video.load();
    }
    image.removeAttribute("src");
    release(resourceUrl);
    resourceUrl = url;

    const asset = url ? state.asset : null;
    presented = asset;
    const moving = asset?.format === "mp4";
    const pickerParent = asset ? toolbar : empty;
    if (picker.parentElement !== pickerParent) pickerParent.prepend(picker);
    toolbar.hidden = !asset;
    empty.hidden = Boolean(asset);
    clear.hidden = !asset;
    image.hidden = asset?.format !== "png";
    video.hidden = controls.hidden = !moving;
    name.textContent = name.title = asset?.name || "";
    if (moving) {
      video.loop = loopFor(asset.id);
      video.volume = state.volume;
      volume.value = state.volume;
      video.src = url;
    } else if (asset) {
      image.alt = asset.name;
      image.src = url;
    }
    refresh();
  }

  function cancelOperation() {
    if (!operation) return;
    operation = null;
    status.textContent = "";
  }

  function persist() {
    EpisodeSave.changed();
    return EpisodeSave.flush();
  }

  function report(promise) {
    const origin = session;
    promise.catch(error => {
      if (editable() && origin === session) status.textContent = error.message;
    });
  }

  function requireAvailable() {
    if (!editable()) throw new Error("La pantalla multimedia necesita un episodio activo con el layout de seis cámaras.");
    if (operation) throw new Error("Esperá a que termine la operación en la pantalla multimedia.");
  }

  async function runOperation(action) {
    requireAvailable();
    const task = operation = {};
    const checkCurrent = () => {
      if (task !== operation || !editable()) throw new Error("Cambió el episodio o el layout. Volvé a intentarlo en la escena activa.");
    };
    refresh();
    try {
      await action(EpisodeSave.getEpisodeName(), checkCurrent);
    } finally {
      if (operation === task) {
        operation = null;
        refresh();
      }
    }
  }

  async function importFile(file, { display = false, expected } = {}) {
    if (!(file instanceof File) || !file.size) throw new Error("Elegí un archivo local que no esté vacío.");
    const format = /\.mp4$/i.test(file.name) || file.type === types.mp4 ? "mp4" : "png";
    if (expected && expected !== format) throw new Error(expected === "mp4" ? "Elegí un video MP4." : "Elegí un archivo de imagen.");
    await runOperation(async (episode, checkCurrent) => {
      if (display) status.textContent = "Preparando archivo…";
      let source;
      let url;
      try {
        if (format === "png") source = await normalizedImage(file);
        else {
          source = file.slice(0, file.size, types.mp4);
          const preview = URL.createObjectURL(source);
          try { await checkPlayable(preview, format); }
          finally { release(preview); }
        }
        checkCurrent();
        const asset = { id: crypto.randomUUID(), format, size: source.size,
          name: file.name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 160) || `Archivo.${format}` };
        if (display) status.textContent = "Guardando archivo…";
        const result = await EpisodeStorage.request(assetPath(episode, asset), {
          method: "PUT", headers: { "Content-Type": types[format] }, body: source,
        });
        url = result.url;
        checkCurrent();
        verifySize(asset.size, result.size);
        state = { ...state, items: [...state.items, asset], asset: display ? asset : state.asset };
        const saved = persist();
        if (display) {
          status.textContent = "";
          present(url);
          url = "";
        }
        await saved;
      } finally { release(url); }
    });
  }

  async function openAsset(episode, asset) {
    const { url, size } = await EpisodeStorage.request(assetPath(episode, asset));
    try {
      verifySize(asset.size, size);
      await checkPlayable(url, asset.format);
      return url;
    } catch (error) {
      release(url);
      throw error;
    }
  }

  async function playVideo() {
    status.textContent = "";
    try { await video.play(); }
    catch (error) {
      if (error.name === "NotAllowedError") {
        if (fullscreen()) await setFullscreen(false);
        throw new Error("Chrome o Edge bloqueó la reproducción. Pulsá Reproducir en la escena y volvé al control remoto.");
      }
      if (error.name !== "AbortError") throw new Error("No se pudo reproducir el video.");
    }
  }

  async function stopVideo() {
    video.pause();
    if (!video.hidden) video.currentTime = 0;
    if (fullscreen()) await setFullscreen(false);
    else refresh();
  }

  async function setFullscreen(value) {
    if (!editable() || presented?.format !== "mp4" || presented.id !== state.asset?.id) {
      throw new Error("Elegí un video para usar la pantalla completa.");
    }
    if (value === fullscreen()) return;
    state = { ...state, asset: { ...state.asset, fullscreen: value } };
    const saved = persist();
    refresh();
    await saved;
  }

  function clearScreen(items = state.items) {
    state = { ...state, items, asset: null };
    status.textContent = "";
    const saved = persist();
    present();
    return saved;
  }

  async function showAsset(asset, expand) {
    if (expand && asset.format !== "mp4") throw new Error("La pantalla completa está disponible para videos.");
    if (state.asset?.id === asset.id && resourceUrl) {
      if (asset.format === "mp4") await Promise.all([expand ? setFullscreen(true) : null, playVideo()]);
      return;
    }
    await runOperation(async (episode, checkCurrent) => {
      let url = await openAsset(episode, asset);
      try {
        checkCurrent();
        const { loop, ...selection } = asset;
        state = { ...state, asset: expand ? { ...selection, fullscreen: true } : selection };
        const saved = persist();
        status.textContent = "";
        present(url);
        url = "";
        await Promise.all([saved, asset.format === "mp4" ? playVideo() : null]);
      } finally { release(url); }
    });
  }

  async function execute(command) {
    requireAvailable();
    if (!command || command.session !== session) throw new Error("El episodio cambió. Elegí el archivo en la lista actual.");
    if (command.action === "add" && Object.hasOwn(types, command.format)) {
      await importFile(command.file, { expected: command.format });
    } else if (command.action === "clear") await clearScreen();
    else if (command.action === "pause") video.pause();
    else if (command.action === "stop") await stopVideo();
    else if (command.action === "fullscreen" && typeof command.value === "boolean") {
      if (command.id !== presented?.id) throw new Error("Cambió el video de la pantalla.");
      await setFullscreen(command.value);
    }
    else {
      const item = state.items.find(asset => asset.id === command.id);
      if (!item) throw new Error("El archivo ya no está en la lista de este episodio.");
      if (command.action === "show") await showAsset(item, command.fullscreen === true);
      else if (command.action === "loop" && item.format === "mp4" && typeof command.loop === "boolean") {
        state = { ...state, items: state.items.map(asset => asset === item ? { ...item, loop: command.loop } : asset) };
        if (state.asset?.id === item.id) video.loop = command.loop;
        const saved = persist();
        refresh();
        await saved;
      } else if (command.action === "remove") {
        const items = state.items.filter(asset => asset !== item);
        if (state.asset?.id === item.id) await clearScreen(items);
        else {
          state = { ...state, items };
          const saved = persist();
          refresh();
          await saved;
        }
      } else throw new Error("Acción multimedia desconocida.");
    }
    return getRemoteState();
  }

  async function restore(value) {
    cancelOperation();
    session = crypto.randomUUID();
    status.textContent = "";
    present();
    const restored = validateState(value);
    const items = restored.items || [];
    const asset = restored.asset;
    // Un guardado anterior solo tenía la referencia a la pantalla activa.
    state = { ...restored, items };
    if (asset && !items.some(item => item.id === asset.id)) {
      const { id, format, size, name } = asset;
      state.items = [...items, { id, format, size, name }];
    }
    if (asset) present(await openAsset(EpisodeSave.getEpisodeName(), asset));
    else refresh();
  }

  function start() {
    const find = id => document.querySelector(`#scene-media-${id}`);
    scene = document.querySelector("#scene-media");
    [toolbar, picker, input, name, clear, empty, image, video, controls, play, pause, stop, progress, time, volume, status] =
      ["toolbar", "pick", "file", "name", "clear", "empty", "image", "video", "controls", "play", "pause", "stop", "progress", "time", "volume", "status"].map(find);
    picker.addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
      const file = input.files[0];
      input.value = "";
      if (file) report(importFile(file, { display: true }));
    });
    clear.addEventListener("click", () => {
      if (!editable()) return;
      report(clearScreen());
      picker.focus();
    });
    play.addEventListener("click", () => report(playVideo()));
    pause.addEventListener("click", () => video.pause());
    stop.addEventListener("click", () => report(stopVideo()));
    progress.addEventListener("input", () => { video.currentTime = Number(progress.value); });
    volume.addEventListener("input", () => { video.volume = Number(volume.value); });
    volume.addEventListener("change", () => {
      if (!editable() || state.volume === video.volume) return;
      state = { ...state, volume: video.volume };
      report(persist());
    });
    ["emptied", "loadedmetadata", "durationchange", "play", "pause"].forEach(event => {
      video.addEventListener(event, refresh);
    });
    video.addEventListener("ended", () => {
      if (video.ended && fullscreen()) report(setFullscreen(false));
      else refresh();
    });
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.defaultPrevented || !fullscreen() || document.querySelector("dialog:modal")) return;
      event.preventDefault();
      report(setFullscreen(false));
    });
    video.addEventListener("timeupdate", updateControls);
    video.addEventListener("error", () => {
      if (!video.hidden && resourceUrl) status.textContent = "No se pudo reproducir el MP4 de este episodio.";
    });
    refresh();
  }

  return Object.freeze({
    start, execute, getRemoteState,
    subscribe(listener) { listeners.add(listener); },
    register() { EpisodeSave.register("sceneMedia", { defaultValue: initial, capture: () => state, restore }); },
    setAvailable(value) {
      available = value;
      if (!available) { cancelOperation(); video.pause(); }
      refresh();
    },
    setVisible(visible) {
      scene.hidden = !visible;
      if (!visible) { cancelOperation(); video.pause(); }
      refresh();
    },
  });
})();
