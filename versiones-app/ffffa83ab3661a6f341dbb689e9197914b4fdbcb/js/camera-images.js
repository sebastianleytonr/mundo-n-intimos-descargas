"use strict";

// Cada copia tiene identidad y encuadre propios; todas se guardan globalmente.
window.CameraImages = (() => {
  // Una colección de escena. La cámara orienta la colocación inicial; después
  // cada copia conserva su posición global y se puede mover libremente.
  let collection;
  const listeners = new Set();
  const clone = value => JSON.parse(JSON.stringify(value));
  let started = false;
  let registered = false;
  let editing = null;
  let gesture = null;
  let retained = {};
  let scene, layer;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const MIN_SCALE = .001;
  const CERTIFICATE_SCALE = .21;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const sameLayout = (a, b) => ["x", "y", "scale"].every(key => Math.abs(a[key] - b[key]) < .000001);
  const alive = instance => collection.items.includes(instance);

  // Migración aditiva: las selecciones antiguas conservan el encuadre completo.
  function withLayout(selection, scale = 1) {
    return selection && { ...clone(selection), layout: selection.layout ? clone(selection.layout) : { version: 1, x: .5, y: .5, scale } };
  }

  function sceneLayout(instance, layout) {
    if (layout.version === 2) return layout;
    const origin = document.querySelector(`#camera-area-${instance.selected.legacyCameraId}`);
    if (!origin) return null;
    const bounds = scene.getBoundingClientRect(), camera = origin.getBoundingClientRect();
    if (!instance.image || !bounds.width || !bounds.height || !camera.width || !camera.height) return null;
    const ratio = instance.image.naturalWidth / instance.image.naturalHeight;
    const width = Math.min(camera.width, camera.height * ratio) * layout.scale;
    const height = width / ratio;
    // v1 se limitaba al recuadro. Conservar exactamente la posición que se veía,
    // incluso cuando el centro guardado quedaba junto a un borde de la cámara.
    const x = clamp(layout.x, width / camera.width / 2, 1 - width / camera.width / 2);
    const y = clamp(layout.y, height / camera.height / 2, 1 - height / camera.height / 2);
    return { ...layout, version: 2,
      x: (camera.left - bounds.left + x * camera.width) / bounds.width,
      y: (camera.top - bounds.top + y * camera.height) / bounds.height,
      scale: clamp(width / Math.min(bounds.width, bounds.height * ratio), MIN_SCALE, 1) };
  }

  function geometry(instance, layout) {
    const bounds = scene.getBoundingClientRect();
    const image = instance.image || ImageLibrary.list?.().find(item => item.id === instance.selected.id);
    if (!image || !bounds.width || !bounds.height) return null;
    layout = sceneLayout(instance, layout);
    if (!layout) return null;
    const ratio = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
    const width = Math.min(bounds.width, bounds.height * ratio);
    const height = width / ratio;
    const halfWidth = width * layout.scale / bounds.width / 2;
    const halfHeight = height * layout.scale / bounds.height / 2;
    return { bounds, width, height, layout: { ...layout,
      x: clamp(layout.x, halfWidth, 1 - halfWidth),
      y: clamp(layout.y, halfHeight, 1 - halfHeight) } };
  }

  function render(instance, layout = instance.selected?.layout) {
    if (!instance.overlay || !layout) return null;
    const size = geometry(instance, layout);
    if (!size) return null;
    Object.assign(instance.overlay.style, {
      left: `${size.layout.x * 100}%`, top: `${size.layout.y * 100}%`,
      width: `${size.width * size.layout.scale / size.bounds.width * 100}%`,
      height: `${size.height * size.layout.scale / size.bounds.height * 100}%`,
    });
    return size;
  }

  function presentCertificate(instance) {
    if (!instance.entranceScale) return;
    if (!window.CertificateFlight) {
      window.RevealDiagnostics?.record("Vuelo omitido", { reason: "módulo no disponible" });
      return;
    }
    // El tamaño definitivo ya está guardado. La entrada es solo presentación y
    // no se repite al restaurar, aunque se cierre la página durante la espera.
    const size = geometry(instance, instance.selected.layout);
    if (!size) {
      window.RevealDiagnostics?.record("Vuelo omitido", { reason: "escena sin tamaño" });
      return;
    }
    const animation = CertificateFlight.play({ overlay: instance.overlay, layer,
      width: size.bounds.width, height: size.bounds.height,
      imageWidth: size.width * size.layout.scale, imageHeight: size.height * size.layout.scale,
      destination: size.layout, entranceScale: instance.entranceScale,
    }, () => { if (instance.entrance === animation) instance.entrance = null; });
    instance.entrance = animation;
  }

  function cancelEntrance(instance, reason) {
    instance.entrance?.cancel(reason);
    instance.entrance = null;
  }

  function interruptEntrance(instance) {
    if (!instance.entrance) return;
    const size = geometry(instance, instance.selected.layout);
    const rect = instance.overlay.getBoundingClientRect();
    const scale = size && rect.width / size.width;
    cancelEntrance(instance, "interacción");
    // Tomar la posición visible al agarrar la copia evita saltos hacia el destino.
    if (Number.isFinite(scale)) {
      instance.selected.layout = { ...instance.selected.layout, scale: clamp(scale, MIN_SCALE, 1),
        x: clamp((rect.left + rect.width / 2 - size.bounds.left) / size.bounds.width, 0, 1),
        y: clamp((rect.top + rect.height / 2 - size.bounds.top) / size.bounds.height, 0, 1) };
      GlobalSave.changed();
    }
  }

  function edit(instance, focus = false) {
    if (GlobalSave.getStatus().state === "conflict") instance = null;
    if (editing && editing !== instance) editing.overlay?.classList.remove("is-selected");
    editing = instance;
    instance?.overlay?.classList.add("is-selected");
    if (focus) instance?.overlay?.focus({ preventScroll: true });
  }

  function finishGesture(commit = true) {
    const current = gesture;
    if (!current) return;
    gesture = null;
    const { instance, overlay, pointerId } = current;
    overlay.classList.remove("is-dragging");
    if (overlay.hasPointerCapture(pointerId)) overlay.releasePointerCapture(pointerId);
    if (!alive(instance)) return;
    if (commit && GlobalSave.getStatus().state !== "conflict" && !sameLayout(current.initial, current.next)) {
      instance.selected.layout = { ...instance.selected.layout, ...current.next };
      GlobalSave.changed();
    }
    render(instance);
  }

  function pointerDown(instance, event) {
    if (event.target.closest(".camera-image-remove")) return;
    if (event.button !== 0 || !event.isPrimary || !GlobalSave.isReady()) return;
    finishGesture();
    const corner = event.target.closest("[data-corner]")?.dataset.corner;
    interruptEntrance(instance);
    const size = render(instance);
    if (!size) return;
    event.preventDefault();
    edit(instance, true);
    const sx = corner?.includes("e") ? 1 : -1;
    const sy = corner?.includes("s") ? 1 : -1;
    gesture = { instance, overlay: instance.overlay, pointerId: event.pointerId,
      startX: event.clientX, startY: event.clientY, initial: size.layout, next: size.layout, size, corner, sx, sy,
      anchorX: size.layout.x * size.bounds.width - sx * size.width * size.layout.scale / 2,
      anchorY: size.layout.y * size.bounds.height - sy * size.height * size.layout.scale / 2 };
    instance.overlay.setPointerCapture(event.pointerId);
  }

  function pointerMove(event) {
    const current = gesture;
    if (!current || current.overlay !== event.currentTarget || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX, dy = event.clientY - current.startY;
    if (Math.hypot(dx, dy) < 2 && sameLayout(current.initial, current.next)) return;
    const { instance, initial, size, corner, sx, sy, anchorX, anchorY } = current;
    let layout = { ...initial };
    if (corner) {
      // Proyección sobre la diagonal: conserva la proporción y fija la esquina opuesta.
      const delta = (sx * dx * size.width + sy * dy * size.height) / (size.width ** 2 + size.height ** 2);
      const maximum = Math.min(1,
        (sx > 0 ? size.bounds.width - anchorX : anchorX) / size.width,
        (sy > 0 ? size.bounds.height - anchorY : anchorY) / size.height);
      layout.scale = clamp(initial.scale + delta, MIN_SCALE, Math.max(MIN_SCALE, maximum));
      layout.x = (anchorX + sx * size.width * layout.scale / 2) / size.bounds.width;
      layout.y = (anchorY + sy * size.height * layout.scale / 2) / size.bounds.height;
    } else {
      layout.x += dx / size.bounds.width;
      layout.y += dy / size.bounds.height;
    }
    current.next = render(instance, layout).layout;
    instance.overlay.classList.add("is-dragging");
  }

  function keyDown(instance, event) {
    if (event.target.closest(".camera-image-remove") && ["Enter", " "].includes(event.key)) return;
    if (event.key === "Escape") {
      event.preventDefault(); event.stopPropagation();
      if (gesture) finishGesture(false);
      else { edit(null); instance.container.focus({ preventScroll: true }); }
      return;
    }
    if (["Enter", " "].includes(event.key)) {
      event.preventDefault(); event.stopPropagation(); edit(instance); return;
    }
    if (["Delete", "Backspace"].includes(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault(); event.stopPropagation();
      if (!GlobalSave.isReady()) return;
      remove(instance.selected.instanceId);
      instance.container.focus({ preventScroll: true });
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "_"].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    if (!GlobalSave.isReady()) return;
    finishGesture(); edit(instance);
    interruptEntrance(instance);
    const size = render(instance);
    if (!size) return;
    const layout = { ...size.layout }, step = event.shiftKey ? 10 : 1;
    if (event.key === "ArrowLeft") layout.x -= step / size.bounds.width;
    else if (event.key === "ArrowRight") layout.x += step / size.bounds.width;
    else if (event.key === "ArrowUp") layout.y -= step / size.bounds.height;
    else if (event.key === "ArrowDown") layout.y += step / size.bounds.height;
    else layout.scale = clamp(layout.scale + (["+", "="].includes(event.key) ? 1 : -1) * (event.shiftKey ? .1 : .02), MIN_SCALE, 1);
    const next = render(instance, layout).layout;
    if (!sameLayout(size.layout, next)) {
      instance.selected.layout = { ...instance.selected.layout, ...next };
      GlobalSave.changed();
    }
  }

  function mount(instance) {
    const overlay = document.createElement("div");
    overlay.className = "camera-image-overlay";
    overlay.dataset.instanceId = instance.selected.instanceId;
    overlay.hidden = true;
    overlay.tabIndex = 0;
    overlay.setAttribute("role", "group");
    overlay.setAttribute("aria-label", "Imagen en pantalla");
    overlay.title = "Arrastrá por toda la escena. Clic derecho: eliminar. Esquinas: tamaño. Flechas: mover; +/−: tamaño; Supr: quitar esta copia; Escape: terminar.";
    const removeButton = document.createElement("button");
    removeButton.className = "camera-image-remove";
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", "Quitar esta copia");
    removeButton.title = "Quitar esta copia";
    removeButton.addEventListener("click", event => {
      event.stopPropagation();
      if (!GlobalSave.isReady()) return;
      remove(instance.selected.instanceId);
      instance.container.focus({ preventScroll: true });
    });
    overlay.append(removeButton);
    for (const [corner, label] of [["nw", "superior izquierda"], ["ne", "superior derecha"], ["sw", "inferior izquierda"], ["se", "inferior derecha"]]) {
      const handle = document.createElement("span");
      handle.className = "camera-image-resize";
      handle.dataset.corner = corner;
      handle.setAttribute("aria-hidden", "true");
      handle.title = `Arrastrá la esquina ${label} para cambiar el tamaño`;
      overlay.append(handle);
    }
    overlay.addEventListener("pointerdown", event => pointerDown(instance, event));
    overlay.addEventListener("pointermove", pointerMove);
    overlay.addEventListener("pointerup", event => { if (gesture?.overlay === overlay && gesture.pointerId === event.pointerId) finishGesture(); });
    overlay.addEventListener("pointercancel", event => { if (gesture?.overlay === overlay && gesture.pointerId === event.pointerId) finishGesture(false); });
    overlay.addEventListener("lostpointercapture", event => { if (gesture?.overlay === overlay && gesture.pointerId === event.pointerId) finishGesture(); });
    overlay.addEventListener("keydown", event => keyDown(instance, event));
    overlay.addEventListener("focus", () => edit(instance));
    instance.overlay = overlay;
    layer.append(overlay);
  }

  function get() {
    const camera = collection;
    return { items: camera.items.map(instance => clone(instance.selected)), status: camera.status, message: camera.message };
  }

  function emit(camera) {
    const failed = camera.items.find(instance => instance.status === "error");
    const loading = camera.items.some(instance => instance.status === "loading");
    camera.status = failed ? "error" : loading ? "loading" : camera.items.length ? "ready" : "idle";
    camera.message = failed?.message || (loading ? "Cargando imágenes…" : "");
    camera.notice.textContent = failed ? camera.message : "";
    camera.notice.hidden = !failed;
    listeners.forEach(listener => listener(get()));
  }

  function validate(selection) {
    if (selection === null) return;
    if (!selection || Array.isArray(selection) || !UUID.test(selection.id)
      || !["certificates", "my-images"].includes(selection.category)) throw new Error("Selección de imagen inválida.");
    if (selection.layout !== undefined) {
      const layout = selection.layout;
      if (layout?.version > 2) throw new Error("La posición de esta imagen pertenece a una versión más nueva.");
      if (!layout || ![1, 2].includes(layout.version) || ![layout.x, layout.y, layout.scale].every(Number.isFinite)
        || layout.x < 0 || layout.x > 1 || layout.y < 0 || layout.y > 1 || layout.scale < (layout.version === 1 ? .08 : MIN_SCALE) || layout.scale > 1) throw new Error("Posición o tamaño de imagen inválidos.");
    }
  }

  function dispose(instance) {
    if (gesture?.instance === instance) finishGesture(false);
    if (editing === instance) edit(null);
    cancelEntrance(instance, "copia retirada");
    instance.overlay?.remove();
    instance.overlay = null;
    instance.image = null;
  }

  function clear(camera) {
    camera.focusGeneration++;
    camera.items.forEach(dispose);
    camera.items = [];
  }

  function createInstance(camera, selection) {
    const instance = { camera, container: camera.container, selected: selection, image: null, overlay: null, status: "loading", message: "" };
    camera.items.push(instance);
    // Reservar el orden de las capas antes de las cargas asíncronas.
    mount(instance);
    return instance;
  }

  async function load(instance, select = false, saveLayout = false) {
    const { camera, selected: selection } = instance;
    const focusGeneration = camera.focusGeneration;
    emit(camera);
    let phase = "imagen";
    try {
      const asset = await ImageLibrary.get(selection.id);
      if (!alive(instance)) return get();
      if (asset.category !== selection.category) throw new Error("La imagen no coincide con la categoría guardada.");
      const image = new Image();
      image.className = "camera-library-image";
      image.alt = asset.name;
      image.draggable = false;
      image.src = asset.url;
      await image.decode();
      if (!alive(instance)) return get();
      if (image.naturalWidth !== asset.width || image.naturalHeight !== asset.height) throw new Error("La imagen no coincide con el archivo guardado.");
      instance.image = image;
      const migrated = sceneLayout(instance, selection.layout);
      if (migrated && selection.layout.version !== 2) {
        selection.layout = migrated;
        delete selection.legacyCameraId;
        // La referencia ya estaba registrada antes de cargar. Publicar ahora su
        // posición de escena para que la cámara deje de influir en esta copia.
        if (saveLayout) GlobalSave.changed();
      }
      instance.overlay.prepend(image);
      instance.overlay.hidden = false;
      instance.overlay.setAttribute("aria-label", `${asset.name}. Imagen en pantalla`);
      render(instance);
      phase = "vuelo";
      presentCertificate(instance);
      if (instance.dropEntrance) {
        instance.dropEntrance = false;
        const entrance = window.ImageDrop?.play({ overlay: instance.overlay, surface: scene },
          () => { if (instance.entrance === entrance) instance.entrance = null; });
        instance.entrance = entrance;
      }
      if (select && focusGeneration === camera.focusGeneration) edit(instance, true);
      instance.status = "ready";
      emit(camera);
      return get();
    } catch (error) {
      if (!alive(instance)) return get();
      if (selection.category === "certificates") window.RevealDiagnostics?.record("Error de certificado", { phase, error });
      instance.status = "error";
      instance.message = error.message || "No se pudo cargar una imagen. Se conserva su copia para recuperarla al recargar.";
      emit(camera);
      throw error;
    }
  }

  function requireReady() {
    if (GlobalSave.getStatus().state === "conflict") throw new Error("Cargá el guardado del disco desde Opciones antes de cambiar las imágenes.");
    if (!GlobalSave.isReady()) throw new Error("Autorizá el acceso en Permisos Requeridos para guardar las imágenes globales.");
  }

  function placeCertificate(selection, target) {
    const camera = target.getBoundingClientRect();
    const size = geometry({ selected: selection }, selection.layout);
    if (!camera?.width || !camera.height || !size) throw new Error("Esperá a que la cámara y la biblioteca terminen de cargar.");
    const { bounds } = size, width = size.width * size.layout.scale, height = size.height * size.layout.scale;
    const area = { left: Math.max(0, camera.left - bounds.left), top: Math.max(0, camera.top - bounds.top),
      right: Math.min(bounds.width, camera.left - bounds.left + camera.width),
      bottom: Math.min(bounds.height, camera.top - bounds.top + camera.height) };
    // Incluye copias todavía cargando: sus referencias ya reservan el hueco.
    const occupied = collection.items.flatMap(instance => {
      const current = geometry(instance, instance.selected.layout);
      if (!current) return [];
      const w = current.width * current.layout.scale, h = current.height * current.layout.scale;
      return [{ left: current.layout.x * bounds.width - w / 2, right: current.layout.x * bounds.width + w / 2,
        top: current.layout.y * bounds.height - h / 2, bottom: current.layout.y * bounds.height + h / 2 }];
    });
    // También respetar el recorte visible de las imágenes instantáneas del episodio.
    for (const image of document.querySelectorAll?.(".instant-image:not([hidden]) .instant-image-hit") || []) {
      const rect = image.getBoundingClientRect();
      if (rect.width && rect.height) occupied.push({ left: rect.left - bounds.left, right: rect.right - bounds.left,
        top: rect.top - bounds.top, bottom: rect.bottom - bounds.top });
    }
    const gap = bounds.width * .004;
    let spot = CertificatePlacement.find({ area, width, height, occupied, gap });
    if (!spot) {
      const cameras = [1, 2, 3, 4, 5, 6].flatMap(id => {
        const rect = document.querySelector(`#camera-area-${id}`)?.getBoundingClientRect();
        return rect?.width && rect.height ? [{ left: rect.left - bounds.left, right: rect.left - bounds.left + rect.width,
          top: rect.top - bounds.top, bottom: rect.top - bounds.top + rect.height }] : [];
      });
      spot = CertificatePlacement.find({ area: { left: 0, top: 0, right: bounds.width, bottom: bounds.height },
        width, height, occupied: [...occupied, ...cameras], gap, near: area });
      // Si tampoco hay un hueco cercano, dejarlo junto a su cámara para moverlo.
      spot ||= { x: clamp(area.left - gap - width, 0, bounds.width - width),
        y: clamp((area.top + area.bottom - height) / 2, 0, bounds.height - height) };
    }
    selection.layout = { ...selection.layout, x: (spot.x + width / 2) / bounds.width, y: (spot.y + height / 2) / bounds.height };
    return { x: (area.left + area.right) / 2 / bounds.width, y: (area.top + area.bottom) / 2 / bounds.height };
  }

  function add(selection, options = {}) {
    validate(selection);
    requireReady();
    if (!selection) throw new Error("Selección de imagen inválida.");
    if (options.center && (options.center !== true || options.cameraId !== undefined || selection.category !== "certificates")) {
      throw new Error("Elegí un único destino para el certificado.");
    }
    const id = options.cameraId;
    const target = Number.isInteger(id) && id >= 1 && id <= 6 ? document.querySelector(`#camera-area-${id}`) : null;
    if (id !== undefined && (selection.category !== "certificates" || !target || window.CameraStreams?.isActive?.(id) === false)) {
      throw new Error("Elegí la cámara de un streamer visible o del host para el certificado.");
    }
    finishGesture();
    const camera = collection;
    const value = { ...clone(selection), layout: selection.layout ? clone(selection.layout) : {
      version: 2, x: .5 + (camera.items.length % 5) * .025, y: .5 + (camera.items.length % 5) * .025, scale: .35,
    } };
    if (options.center) {
      Object.assign(value.layout, { version: 2, x: .5, y: .5 });
      delete value.legacyCameraId;
    }
    value.instanceId = crypto.randomUUID();
    const shrink = value.category === "certificates" && value.layout.version === 2 && options.shrink !== false;
    if (value.category === "certificates") {
      window.RevealDiagnostics?.record("Certificado solicitado");
      if (!shrink) window.RevealDiagnostics?.record("Vuelo omitido", { reason: "sin entrada" });
    }
    const initialScale = value.layout.scale;
    if (shrink) value.layout.scale = Math.max(MIN_SCALE, initialScale * CERTIFICATE_SCALE);
    if (target) {
      try { placeCertificate(value, target); }
      catch (error) {
        window.RevealDiagnostics?.record("Error de certificado", { phase: "colocación", error });
        throw error;
      }
    }
    camera.focusGeneration++;
    const instance = createInstance(camera, value);
    if (shrink) instance.entranceScale = initialScale / value.layout.scale;
    instance.dropEntrance = value.category === "my-images";
    // Cada clic se registra antes de pedir el archivo, aun si todavía está cargando.
    GlobalSave.changed();
    return load(instance, options.edit !== false, true);
  }

  function duplicate(instanceId) {
    requireReady();
    finishGesture();
    const camera = collection;
    const original = camera.items.find(item => item.selected.instanceId === instanceId);
    if (!original) throw new Error("Esa copia ya no está en la escena.");
    const size = render(original);
    if (!size) throw new Error("Esperá a que termine de cargar la imagen para duplicarla.");
    const layout = { ...size.layout };
    const dx = 20 / size.bounds.width, dy = 20 / size.bounds.height;
    const right = 1 - size.width * layout.scale / size.bounds.width / 2;
    const bottom = 1 - size.height * layout.scale / size.bounds.height / 2;
    layout.x += layout.x + dx <= right ? dx : -dx;
    layout.y += layout.y + dy <= bottom ? dy : -dy;
    const selection = { ...clone(original.selected), layout: geometry(original, layout).layout };
    // add crea una identidad nueva y registra la copia antes de la carga.
    return add(selection, { shrink: false });
  }

  function remove(instanceId) {
    requireReady();
    const camera = collection;
    const instance = camera.items.find(item => item.selected.instanceId === instanceId);
    if (!instance) throw new Error("Esa copia ya no está en pantalla.");
    dispose(instance);
    camera.items.splice(camera.items.indexOf(instance), 1);
    camera.focusGeneration++;
    GlobalSave.changed();
    emit(camera);
    return get();
  }

  function removeCategory(category) {
    requireReady();
    if (!["certificates", "my-images"].includes(category)) throw new Error("Categoría inválida.");
    const removed = collection.items.filter(instance => instance.selected.category === category);
    removed.forEach(dispose);
    collection.items = collection.items.filter(instance => instance.selected.category !== category);
    collection.focusGeneration++;
    if (removed.length) GlobalSave.changed();
    emit(collection);
    return get();
  }

  function removeAsset(id) {
    requireReady();
    const removed = collection.items.filter(instance => instance.selected.id === id);
    removed.forEach(dispose);
    collection.items = collection.items.filter(instance => instance.selected.id !== id);
    collection.focusGeneration++;
    if (removed.length) GlobalSave.changed();
    emit(collection);
    return get();
  }

  function normalize(value) {
    if (Array.isArray(value)) {
      if (value.length !== 3) throw new Error("Selección de imágenes inválida.");
      value.forEach(validate);
      // v1: una referencia o null por cámara. v2: listas de copias con identidad.
      value = { version: 2, cameras: value.map(selection => selection === null ? [] : [{ ...withLayout(selection), instanceId: crypto.randomUUID() }]) };
    }
    if (value?.version > 3) throw new Error("Las imágenes pertenecen a una versión más nueva.");
    if (value?.version === 2) {
      if (!Array.isArray(value.cameras) || value.cameras.length !== 3 || value.cameras.some(list => !Array.isArray(list))) throw new Error("Copias de imágenes inválidas.");
      const { cameras: lists, ...extra } = clone(value);
      value = { ...extra, version: 3, items: lists.flatMap((list, index) => list.map(item => item?.layout?.version === 1
        ? { ...item, legacyCameraId: index + 1 } : item)) };
    }
    if (!value || value.version !== 3 || !Array.isArray(value.items)) throw new Error("Copias de imágenes inválidas.");
    const ids = new Set();
    for (const selection of value.items) {
      validate(selection);
      if (!selection?.layout || !UUID.test(selection.instanceId) || ids.has(selection.instanceId)) throw new Error("Identidad de copia inválida.");
      if (selection.layout.version === 1 && (!Number.isInteger(selection.legacyCameraId) || selection.legacyCameraId < 1 || selection.legacyCameraId > 3)) throw new Error("Origen de imagen antigua inválido.");
      ids.add(selection.instanceId);
    }
    return clone(value);
  }

  function register() {
    if (registered) return;
    registered = true;
    GlobalSave.register("cameraImages", {
      defaultValue: { version: 3, items: [] },
      capture: () => ({ ...clone(retained), version: 3, items: get().items }),
      restore(value) {
        const normalized = normalize(value);
        const { items, ...extra } = normalized;
        retained = extra;
        const certificates = items.filter(selection => selection.category === "certificates").length;
        if (certificates) window.RevealDiagnostics?.record("Certificados restaurados", { count: certificates });
        clear(collection);
        items.forEach(selection => createInstance(collection, selection));
        // Los fallos de archivo se muestran, conservando la referencia para recuperarla.
        collection.items.forEach(instance => { void load(instance).catch(() => {}); });
        emit(collection);
      },
    });
  }

  function start() {
    if (started) return;
    started = true;
    scene = document.querySelector(".preview-surface");
    layer = document.createElement("div");
    layer.className = "camera-images-layer";
    scene.append(layer);
    const notice = document.createElement("span");
    notice.className = "camera-image-status";
    notice.setAttribute("role", "status");
    notice.hidden = true;
    layer.append(notice);
    if (!scene.hasAttribute("tabindex")) scene.tabIndex = -1;
    collection = { container: scene, notice, items: [], status: "idle", message: "", focusGeneration: 0 };
    document.addEventListener("pointerdown", event => {
      if (gesture && !gesture.overlay.contains(event.target)) finishGesture();
      if (editing && !editing.overlay?.contains(event.target)) edit(null);
    }, true);
    document.addEventListener("focusin", event => {
      if (editing && !editing.overlay?.contains(event.target)) edit(null);
    });
    window.addEventListener("blur", () => { finishGesture(); edit(null); });
    window.addEventListener("beforeunload", () => finishGesture(), { capture: true });
    window.addEventListener("pagehide", () => finishGesture(), { capture: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { finishGesture(); collection.items.forEach(instance => cancelEntrance(instance, "página oculta")); }
    });
    window.addEventListener("resize", () => { finishGesture(); collection.items.forEach(instance => cancelEntrance(instance, "cambio de tamaño")); });
    let previousBounds = scene.getBoundingClientRect();
    const observer = new ResizeObserver(() => {
      const bounds = scene.getBoundingClientRect();
      if (bounds.width !== previousBounds.width || bounds.height !== previousBounds.height) {
        collection.items.forEach(instance => cancelEntrance(instance, "cambio de tamaño"));
      }
      previousBounds = bounds;
      collection.items.forEach(instance => render(instance, gesture?.instance === instance ? gesture.next : instance.selected.layout));
    });
    observer.observe(scene);
    GlobalSave.subscribe(status => {
      if (status.state === "conflict") { finishGesture(false); edit(null); collection.items.forEach(instance => cancelEntrance(instance, "conflicto de guardado")); }
    });
  }

  return Object.freeze({ start, register, get, add, duplicate, remove, removeCategory, removeAsset,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
