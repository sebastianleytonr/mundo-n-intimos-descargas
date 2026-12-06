"use strict";

// Las imágenes colocadas pertenecen al guardado central del episodio.
// El borrador del creador permanece en el control remoto hasta confirmarlo.
window.InstantImage = (() => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const initialLayout = () => ({ x: .5, y: .5, height: 480, crop: { top: 0, right: 0, bottom: 0, left: 0 } });
  const defaults = () => ({ version: 2, images: [] });
  const validId = id => typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
  const listeners = new Set(), resources = new Map();
  let state = defaults(), session = crypto.randomUUID(), generation = 0;
  let allowed = false, busy = false, message = "", error = false, pendingSaveError = "";
  let scene, gesture = null;

  function usable() {
    return allowed && Boolean(EpisodeSave.getEpisodeName()) && EpisodeSave.getStatus().state !== "conflict"
      && (!EpisodeStorage.local || EpisodeFiles.getStatus().ready);
  }
  function getState() {
    const ready = usable(), status = EpisodeSave.getStatus();
    return { ...clone(state), images: state.images.map(entry => ({ ...clone(entry), preview: resources.get(entry.image.id)?.preview || null })),
      session, episode: EpisodeSave.getEpisodeName(), ready, busy,
      aspectRatio: scene?.clientHeight ? scene.clientWidth / scene.clientHeight : 16 / 9,
      message: message || pendingSaveError || (!ready ? status.state === "conflict" ? status.message
        : !EpisodeSave.getEpisodeName() ? "Confirmá un episodio en Opciones → Episodio para cargar una imagen."
          : "Esperá a que termine la carga o revisá Opciones → Permisos Requeridos."
        : status.state === "error" ? status.message : ""), error: error || Boolean(pendingSaveError) || status.state === "error" || status.state === "conflict" };
  }
  function emit() { listeners.forEach(listener => listener()); }
  function revoke(url) { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); }
  function release(id) {
    const resource = resources.get(id);
    if (!resource) return;
    resource.entrance?.cancel();
    revoke(resource.url); resource.picture.removeAttribute("src"); resource.frame.remove(); resources.delete(id);
  }
  function cancelEntrances() { resources.forEach(resource => resource.entrance?.cancel()); }
  function present(entry) {
    const resource = resources.get(entry.image.id);
    const entrance = window.ImageDrop?.play({ overlay: resource.frame,
      surface: document.querySelector(".preview-surface"), bottomInset: entry.layout.crop.bottom },
    () => { if (resource.entrance === entrance) resource.entrance = null; });
    resource.entrance = entrance;
  }
  function interruptEntrance(entry) {
    const resource = resources.get(entry.image.id);
    if (!resource?.entrance) return;
    const rect = resource.frame.getBoundingClientRect(), bounds = scene.getBoundingClientRect();
    resource.entrance.cancel();
    // Empezar el gesto en la posición visible, sin saltar al destino guardado.
    entry.layout = { ...entry.layout,
      x: clamp((rect.left + rect.width / 2 - bounds.left) / bounds.width, 0, 1),
      y: clamp((rect.top + rect.height / 2 - bounds.top) / bounds.height, 0, 1),
      height: clamp(rect.height * 1080 / bounds.height, 48, 1080) };
    EpisodeSave.changed(); render();
  }
  function clearPictures() { [...resources.keys()].forEach(release); }
  function cancelGesture() {
    if (!gesture) return;
    const entry = state.images.find(item => item.image.id === gesture.id);
    if (entry) entry.layout = gesture.original;
    gesture = null;
  }
  function invalidate() { generation++; session = crypto.randomUUID(); busy = false; cancelGesture(); cancelEntrances(); }
  function render() {
    if (!scene) return;
    for (const entry of state.images) {
      const resource = resources.get(entry.image.id);
      if (!resource) continue;
      const { frame, picture } = resource;
      frame.hidden = !allowed || !resource.url;
      frame.inert = !usable() || busy;
      if (frame.hidden) continue;
      const layout = entry.layout, crop = layout.crop, height = scene.clientHeight * layout.height / 1080;
      frame.style.left = `${layout.x * 100}%`;
      frame.style.top = `${layout.y * 100}%`;
      frame.style.width = `${height * entry.image.width / entry.image.height}px`;
      frame.style.height = `${height}px`;
      picture.style.clipPath = `inset(${crop.top * 100}% ${crop.right * 100}% ${crop.bottom * 100}% ${crop.left * 100}%)`;
      for (const side of ["top", "right", "bottom", "left"]) frame.style.setProperty(`--instant-${side}`, `${crop[side] * 100}%`);
    }
  }
  function changed() { message = ""; error = false; EpisodeSave.changed(); render(); emit(); }
  function validLayout(layout) {
    return layout && typeof layout === "object" && !Array.isArray(layout)
      && ["x", "y"].every(key => Number.isFinite(layout[key]) && layout[key] >= 0 && layout[key] <= 1)
      && Number.isFinite(layout.height) && layout.height >= 48 && layout.height <= 1080
      && layout.crop && typeof layout.crop === "object" && !Array.isArray(layout.crop)
      && ["top", "right", "bottom", "left"].every(key => Number.isFinite(layout.crop[key]) && layout.crop[key] >= 0 && layout.crop[key] <= .45);
  }
  function validImage(image) {
    return image && typeof image === "object" && !Array.isArray(image) && validId(image.id)
      && typeof image.name === "string" && image.name.trim() && image.name.length <= 160
      && Number.isInteger(image.width) && image.width >= 1 && image.width <= 16384 && image.height === 720;
  }
  function mergeLayout(previous, layout) {
    if (!validLayout(layout)) throw new Error("La posición, el tamaño o el recorte de la imagen no son válidos.");
    return { ...previous, x: layout.x, y: layout.y, height: layout.height,
      crop: { ...previous.crop, ...Object.fromEntries(["top", "right", "bottom", "left"].map(key => [key, layout.crop[key]])) } };
  }
  function checkSession(command) {
    if (!usable()) throw new Error(getState().message || "El episodio no está disponible.");
    if (command.session !== session) throw new Error("El episodio cambió. Revisá la imagen actual y volvé a intentarlo.");
    if (busy) throw new Error("Esperá a que termine de colocar la imagen.");
  }

  async function convert(file) {
    if (!(file instanceof Blob) || !file.size || file.size > 32 * 1024 * 1024) throw new Error("Elegí una imagen de hasta 32 MB.");
    if (!/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name || "") && !/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file.type)) throw new Error("Elegí una imagen PNG, JPG, WebP, GIF, BMP o AVIF.");
    let bitmap;
    const canvas = document.createElement("canvas");
    try {
      try { bitmap = await createImageBitmap(file); }
      catch { throw new Error("No se pudo leer la imagen. Probá con un PNG, JPG o WebP válido."); }
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 80000000) throw new Error("Usá una imagen de hasta 80 megapíxeles.");
      canvas.width = Math.max(1, Math.round(bitmap.width * 720 / bitmap.height)); canvas.height = 720;
      if (canvas.width > 16384) throw new Error("La imagen es demasiado panorámica. Elegí otra con menos ancho en relación a su alto.");
      const context = canvas.getContext("2d", { alpha: true });
      if (!context) throw new Error("No se pudo preparar la imagen.");
      context.imageSmoothingEnabled = true; context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, canvas.width, 720);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!blob?.size || blob.size > 32 * 1024 * 1024) throw new Error("No se pudo convertir la imagen a un PNG de hasta 32 MB.");
      return { blob, width: canvas.width, height: 720 };
    } finally { bitmap?.close(); canvas.width = canvas.height = 0; }
  }
  async function prepare(url, expected) {
    const image = new Image(); image.src = url;
    try { await image.decode(); }
    catch { throw new Error("No se pudo leer la imagen instantánea guardada. Se conserva su referencia para recuperarla."); }
    if (image.naturalWidth !== expected.width || image.naturalHeight !== expected.height) throw new Error("La imagen instantánea cambió en el disco. Se conserva el guardado para recuperarlo.");
    const canvas = document.createElement("canvas"), scale = Math.min(426 / image.naturalWidth, 240 / image.naturalHeight, 1);
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    const thumbnail = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    canvas.width = canvas.height = 0;
    return thumbnail;
  }
  function endpoint(name, id) { return `/api/episodes/${encodeURIComponent(name)}/instant-images/${encodeURIComponent(id)}`; }

  async function placeImage(command) {
    const { id, file } = command;
    if (!validId(id)) throw new Error("El identificador de la imagen no es válido.");
    const layout = mergeLayout(initialLayout(), command.layout);
    const existing = state.images.some(entry => entry.image.id === id);
    if (!existing && state.images.length >= 100) throw new Error("Ya hay 100 imágenes en pantalla. Quitá una antes de colocar otra.");
    const operation = ++generation, episode = EpisodeSave.getEpisodeName(), scope = EpisodeStorage.getScope();
    const current = () => operation === generation && episode === EpisodeSave.getEpisodeName() && scope === EpisodeStorage.getScope() && usable();
    busy = true; message = existing ? "Guardando imagen…" : "Convirtiendo y guardando imagen…"; error = false; pendingSaveError = ""; render(); emit();
    let url, published = existing;
    try {
      if (!existing) {
        const converted = await convert(file);
        if (!current()) throw new Error("La carga se canceló porque cambió el episodio o su disponibilidad.");
        const asset = await EpisodeStorage.request(endpoint(episode, id), { method: "PUT", headers: { "Content-Type": "image/png" }, body: converted.blob });
        url = asset.url;
        if (!current()) throw new Error("La carga se canceló porque cambió el episodio o su disponibilidad.");
        const thumbnail = await prepare(url, converted);
        if (!current()) throw new Error("La carga se canceló porque cambió el episodio o su disponibilidad.");
        const name = (file.name || "Imagen instantánea").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 160) || "Imagen instantánea";
        const entry = { image: { id, name, width: converted.width, height: converted.height }, layout };
        state.images.push(entry);
        // Registrar la referencia antes de mostrarla; el diario central conserva
        // la colocación si se interrumpe la escritura final.
        EpisodeSave.changed(); published = true;
        attach(entry, url, thumbnail); url = null;
        render(); present(entry); emit();
      }
      await EpisodeSave.flush();
      if (!current()) throw new Error("La carga se canceló porque cambió el episodio o su disponibilidad.");
      message = ""; pendingSaveError = "";
    } catch (cause) {
      if (operation === generation) {
        message = "";
        if (published) pendingSaveError = cause.message || "No se pudo guardar la imagen. Volvé a intentarlo.";
        else { message = cause.message; error = true; }
      }
      throw cause;
    } finally { revoke(url); if (operation === generation) { busy = false; render(); emit(); } }
  }

  function migrate(value) {
    if (value?.version > 2) throw Object.assign(new Error("Las imágenes instantáneas requieren una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
    const invalid = () => { throw Object.assign(new Error("El guardado de las imágenes instantáneas no es válido. Se conservan sus datos."), { code: "INVALID_STATE" }); };
    if (value?.version === 1) {
      if (!validLayout(value.layout) || !(value.image === null || validImage(value.image))) invalid();
      const { image, layout, ...rest } = clone(value);
      return { ...rest, version: 2, images: image ? [{ image, layout }] : [] };
    }
    if (value?.version !== 2 || !Array.isArray(value.images) || value.images.length > 100
      || value.images.some(entry => !entry || typeof entry !== "object" || Array.isArray(entry) || !validImage(entry.image) || !validLayout(entry.layout))
      || new Set(value.images.map(entry => entry.image.id)).size !== value.images.length) invalid();
    return clone(value);
  }
  async function restore(value) {
    invalidate(); clearPictures(); message = ""; error = false; pendingSaveError = "";
    state = migrate(value);
    const operation = generation, episode = EpisodeSave.getEpisodeName(), scope = EpisodeStorage.getScope();
    const current = () => operation === generation && episode === EpisodeSave.getEpisodeName() && scope === EpisodeStorage.getScope();
    if (!state.images.length) { render(); emit(); return; }
    const entries = state.images.slice();
    busy = true; emit();
    try {
      for (const entry of entries) {
        let url;
        try {
          const asset = await EpisodeStorage.request(endpoint(episode, entry.image.id)); url = asset.url;
          if (!current()) return;
          const thumbnail = await prepare(url, entry.image);
          if (!current()) return;
          attach(entry, url, thumbnail); url = null;
        } finally { revoke(url); }
      }
    } catch (cause) {
      if (!current()) return;
      clearPictures(); message = cause.message; error = true; throw cause;
    } finally { if (operation === generation) { busy = false; render(); emit(); } }
  }

  async function execute(command) {
    if (!command || typeof command !== "object") throw new Error("La acción de imagen no es válida.");
    checkSession(command); cancelGesture(); render();
    if (command.type === "place") await placeImage(command);
    else {
      const entry = state.images.find(item => item.image.id === command.id);
      if (!entry) throw new Error("La imagen ya no está en pantalla. Elegí otra imagen.");
      resources.get(entry.image.id)?.entrance?.cancel();
      switch (command.type) {
        case "layout": entry.layout = mergeLayout(entry.layout, command.layout); changed(); break;
        case "reset": entry.layout = mergeLayout(entry.layout, initialLayout()); changed(); break;
        case "remove": state.images = state.images.filter(item => item !== entry); changed(); release(entry.image.id); break;
        default: throw new Error("La acción de imagen no es válida.");
      }
    }
    return getState();
  }

  function attach(entry, url, preview) {
    const id = entry.image.id, frame = document.createElement("div");
    frame.className = "instant-image"; frame.dataset.imageId = id; frame.hidden = true;
    frame.innerHTML = '<img draggable="false" alt=""/><div class="instant-image-hit" tabindex="0" role="group" aria-label="Imagen instantánea: arrastrá para mover; flechas para ajustar la posición"><button class="instant-image-resize" type="button" aria-label="Cambiar tamaño de imagen instantánea" title="Arrastrá para cambiar el tamaño; usá + o − con el teclado">↘</button></div>';
    const picture = frame.querySelector("img"), handle = frame.querySelector("button"), hit = frame.querySelector(".instant-image-hit");
    picture.src = url; picture.alt = entry.image.name;
    resources.set(id, { frame, picture, url, preview }); scene.append(frame);
    hit.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !usable() || busy) return;
      cancelGesture();
      interruptEntrance(entry);
      gesture = { id, pointer: event.pointerId, original: clone(entry.layout), x: event.clientX, y: event.clientY, resize: event.target === handle, session };
      hit.setPointerCapture(event.pointerId); event.preventDefault(); hit.focus({ preventScroll: true });
    });
    hit.addEventListener("pointermove", event => {
      if (!gesture || gesture.id !== id || gesture.pointer !== event.pointerId || gesture.session !== session) return;
      const rect = scene.getBoundingClientRect(), dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (gesture.resize) entry.layout.height = clamp(gesture.original.height + dy * 1080 / rect.height * 2 / (1 - 2 * gesture.original.crop.bottom), 48, 1080);
      else { entry.layout.x = clamp(gesture.original.x + dx / rect.width, 0, 1); entry.layout.y = clamp(gesture.original.y + dy / rect.height, 0, 1); }
      render();
    });
    const finish = event => {
      if (!gesture || gesture.id !== id || gesture.pointer !== event.pointerId) return;
      if (event.type === "pointercancel" || event.type === "lostpointercapture") { cancelGesture(); render(); return; }
      gesture = null; changed();
    };
    hit.addEventListener("pointerup", finish); hit.addEventListener("pointercancel", finish); hit.addEventListener("lostpointercapture", finish);
    hit.addEventListener("keydown", event => {
      if (!usable() || busy) return;
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-"].includes(event.key)) return;
      interruptEntrance(entry);
      const step = event.shiftKey ? .025 : .005;
      if (event.key === "ArrowLeft") entry.layout.x = clamp(entry.layout.x - step, 0, 1);
      else if (event.key === "ArrowRight") entry.layout.x = clamp(entry.layout.x + step, 0, 1);
      else if (event.key === "ArrowUp") entry.layout.y = clamp(entry.layout.y - step, 0, 1);
      else if (event.key === "ArrowDown") entry.layout.y = clamp(entry.layout.y + step, 0, 1);
      else if (["+", "="].includes(event.key)) entry.layout.height = clamp(entry.layout.height + 12, 48, 1080);
      else if (event.key === "-") entry.layout.height = clamp(entry.layout.height - 12, 48, 1080);
      else return;
      event.preventDefault(); changed();
    });
  }
  function capture() {
    const result = clone(state);
    if (gesture) {
      const entry = result.images.find(item => item.image.id === gesture.id);
      if (entry) entry.layout = clone(gesture.original);
    }
    return result;
  }
  function start() {
    scene = document.querySelector("#scene");
    let width = scene.clientWidth, height = scene.clientHeight;
    new ResizeObserver(() => {
      if (width !== scene.clientWidth || height !== scene.clientHeight) cancelEntrances();
      width = scene.clientWidth; height = scene.clientHeight;
      render(); emit();
    }).observe(scene);
    EpisodeSave.subscribe(() => {
      if (EpisodeSave.getStatus().state === "saved") pendingSaveError = "";
      if (!usable()) cancelEntrances();
      render(); emit();
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) cancelEntrances(); });
    window.addEventListener("resize", cancelEntrances);
    window.addEventListener("pagehide", () => { invalidate(); });
  }
  return Object.freeze({ start, getState, execute,
    register() { EpisodeSave.register("instantImage", { defaultValue: defaults(), capture, restore }); },
    setAvailable(value) { value = Boolean(value); if (allowed === value) return; allowed = value; if (!value) invalidate(); render(); emit(); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
