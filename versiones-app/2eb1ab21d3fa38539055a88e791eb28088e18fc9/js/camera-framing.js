"use strict";

// El encuadre modifica el video y su filtro dentro del marco. Las imágenes
// superpuestas mantienen su propia geometría y su propio editor.
window.CameraFraming = (() => {
  const cameras = new Map();
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const defaults = () => ({ version: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, crop: { top: 0, right: 0, bottom: 0, left: 0 } });
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let started = false, registered = false, active = null, gesture = null, slider = null;
  let panel, mode = "frame", status, help;

  function cameraFor(id) {
    const camera = cameras.get(Number(id));
    if (!camera) throw new Error("Cámara no encontrada.");
    return camera;
  }

  function visible(camera) {
    return window.CameraStreams?.isActive?.(camera.id) !== false && !camera.element.closest("[hidden]");
  }

  function render(camera, value = camera.value) {
    const style = camera.element.style;
    style.setProperty("--framing-x", `${value.x * 100}%`);
    style.setProperty("--framing-y", `${value.y * 100}%`);
    style.setProperty("--framing-scale-x", value.scaleX);
    style.setProperty("--framing-scale-y", value.scaleY);
    for (const side of ["top", "right", "bottom", "left"]) style.setProperty(`--framing-${side}`, `${value.crop[side] * 100}%`);
    // El rectángulo permite ver el recorte incluso cuando el video no tiene señal.
    const left = .5 + value.x + value.scaleX * (value.crop.left - .5);
    const right = .5 + value.x + value.scaleX * (.5 - value.crop.right);
    const top = .5 + value.y + value.scaleY * (value.crop.top - .5);
    const bottom = .5 + value.y + value.scaleY * (.5 - value.crop.bottom);
    Object.assign(camera.outline.style, {
      left: `${left * 100}%`, top: `${top * 100}%`,
      width: `${(right - left) * 100}%`, height: `${(bottom - top) * 100}%`,
    });
  }

  function save(camera, value) {
    if (!visible(camera) || !GlobalSave.isReady() || equal(value, camera.value)) { render(camera); return; }
    camera.value = clone(value);
    GlobalSave.changed();
    render(camera);
    update();
  }

  function finishGesture(commit = true) {
    const current = gesture;
    if (!current) return;
    gesture = null;
    current.camera.surface.classList.remove("is-dragging");
    if (current.camera.surface.hasPointerCapture(current.pointerId)) current.camera.surface.releasePointerCapture(current.pointerId);
    if (commit) save(current.camera, current.next);
    else render(current.camera);
    update();
  }

  function finishSlider(commit = true) {
    const current = slider;
    if (!current) return;
    slider = null;
    if (commit) save(current.camera, current.next);
    else render(current.camera);
    update();
  }

  function close(focus = false, commit = true) {
    finishGesture(commit); finishSlider(commit);
    if (!active) return;
    const previous = active;
    active = null;
    previous.surface.hidden = true;
    previous.element.classList.remove("is-framing");
    panel.hidden = true;
    if (focus) previous.element.focus({ preventScroll: true });
  }

  function position() {
    if (!active) return;
    const bounds = active.element.getBoundingClientRect();
    const rect = panel.getBoundingClientRect(), margin = 10;
    // Dejar libre la cámara aunque esté en la columna izquierda de la escena.
    const fitsLeft = bounds.left >= rect.width + margin * 2;
    const fitsRight = innerWidth - bounds.right >= rect.width + margin * 2;
    const x = fitsLeft ? bounds.left - rect.width - margin : fitsRight ? bounds.right + margin : margin;
    const y = fitsLeft || fitsRight ? bounds.top : bounds.top > innerHeight / 2 ? margin : bounds.bottom + margin;
    panel.style.left = `${clamp(x, margin, Math.max(margin, innerWidth - rect.width - margin))}px`;
    panel.style.top = `${clamp(y, margin, Math.max(margin, innerHeight - rect.height - margin))}px`;
  }

  function showStatus(value = GlobalSave.getStatus()) {
    if (!status) return;
    const messages = { saved: "Encuadre guardado · Se comparte entre episodios.", saving: "Guardando encuadre…", error: value.message, conflict: value.message };
    status.textContent = messages[value.state] || "Los ajustes se guardan al terminar cada movimiento.";
    status.classList.toggle("is-error", ["error", "conflict"].includes(value.state));
  }

  function update() {
    if (!active) return;
    const value = gesture?.next || slider?.next || active.value;
    const zoom = Math.sqrt(value.scaleX * value.scaleY);
    panel.querySelectorAll("[data-framing-field]").forEach(input => {
      const field = input.dataset.framingField;
      const number = field.startsWith("crop.") ? value.crop[field.slice(5)] : field === "zoom" ? zoom : value[field];
      if (field === "zoom") {
        input.min = Math.ceil(.25 * zoom / Math.min(value.scaleX, value.scaleY) * 100);
        input.max = Math.floor(4 * zoom / Math.max(value.scaleX, value.scaleY) * 100);
      }
      input.value = Math.round(number * 100);
      input.closest("label").querySelector("output").textContent = `${Math.round(number * 100)}%`;
    });
    panel.querySelectorAll("[data-framing-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.framingMode === mode)));
    panel.querySelectorAll("[data-framing-section]").forEach(section => { section.hidden = section.dataset.framingSection !== mode; });
    help.textContent = mode === "crop"
      ? "Arrastrá los tiradores hacia adentro para recortar. Arrastrá el centro para mover el video."
      : "Arrastrá para mover. Esquinas: agrandar. Bordes: estirar. Flechas: mover; + / −: tamaño.";
    active.surface.classList.toggle("is-cropping", mode === "crop");
    active.surface.querySelectorAll("[data-framing-handle]").forEach(handle => {
      handle.title = mode === "crop" ? "Arrastrá para recortar este borde" : handle.dataset.framingHandle.length === 2 ? "Arrastrá para agrandar sin deformar" : "Arrastrá para estirar";
    });
  }

  function open(id) {
    const camera = cameraFor(id);
    if (!visible(camera)) return;
    close();
    if (!GlobalSave.isReady()) {
      if (GlobalSave.getStatus().state === "conflict") document.querySelector("#episode-settings-button")?.click();
      else window.EpisodeOptions?.showPermissions();
      return;
    }
    window.CameraMenu?.close();
    active = camera;
    const name = active.element.closest(".camera-block").querySelector(".camera-name").textContent;
    panel.querySelector("#camera-framing-title").textContent = `Ajustar cámara · ${name}`;
    panel.style.setProperty("--framing-accent", getComputedStyle(active.element).getPropertyValue("--accent"));
    active.element.classList.add("is-framing");
    active.surface.hidden = false;
    panel.hidden = false;
    mode = "frame";
    render(active); update(); showStatus(); position();
    active.surface.focus({ preventScroll: true });
  }

  function pointerDown(camera, event) {
    if (event.button !== 0 || !event.isPrimary || !GlobalSave.isReady() || active !== camera) return;
    finishGesture(); finishSlider();
    event.preventDefault(); event.stopPropagation();
    camera.surface.focus({ preventScroll: true });
    gesture = { camera, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      bounds: camera.element.getBoundingClientRect(), initial: clone(camera.value), next: clone(camera.value),
      handle: event.target.closest("[data-framing-handle]")?.dataset.framingHandle, mode };
    camera.surface.setPointerCapture(event.pointerId);
  }

  function pointerMove(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const { camera, bounds, startX, startY, initial, handle } = gesture;
    if (!bounds.width || !bounds.height) return;
    const dx = (event.clientX - startX) / bounds.width, dy = (event.clientY - startY) / bounds.height;
    if (Math.hypot(event.clientX - startX, event.clientY - startY) < 2) return;
    const value = clone(initial);
    if (!handle) {
      value.x = clamp(initial.x + dx, -2, 2); value.y = clamp(initial.y + dy, -2, 2);
    } else if (gesture.mode === "crop") {
      if (handle.includes("w")) value.crop.left = clamp(initial.crop.left + dx / initial.scaleX, 0, .45);
      if (handle.includes("e")) value.crop.right = clamp(initial.crop.right - dx / initial.scaleX, 0, .45);
      if (handle.includes("n")) value.crop.top = clamp(initial.crop.top + dy / initial.scaleY, 0, .45);
      if (handle.includes("s")) value.crop.bottom = clamp(initial.crop.bottom - dy / initial.scaleY, 0, .45);
    } else if (handle.length === 2) {
      const sx = handle.includes("e") ? 1 : -1, sy = handle.includes("s") ? 1 : -1;
      const factor = clamp(1 + (sx * dx / initial.scaleX + sy * dy / initial.scaleY),
        .25 / Math.min(initial.scaleX, initial.scaleY), 4 / Math.max(initial.scaleX, initial.scaleY));
      value.scaleX = clamp(value.scaleX * factor, .25, 4); value.scaleY = clamp(value.scaleY * factor, .25, 4);
    } else {
      if (handle === "e" || handle === "w") value.scaleX = clamp(initial.scaleX + (handle === "e" ? 2 : -2) * dx, .25, 4);
      else value.scaleY = clamp(initial.scaleY + (handle === "s" ? 2 : -2) * dy, .25, 4);
    }
    gesture.next = value;
    camera.surface.classList.add("is-dragging");
    render(camera, value); update();
  }

  function keyDown(event) {
    if (!active) return;
    if (event.key === "Tab" && event.target === active.surface && !event.shiftKey) {
      event.preventDefault(); event.stopPropagation();
      panel.querySelector("button").focus({ preventScroll: true });
      return;
    }
    if (event.key === "Tab" && event.shiftKey && event.target === panel.querySelector("button")) {
      event.preventDefault(); active.surface.focus({ preventScroll: true }); return;
    }
    if (event.key === "Escape") {
      event.preventDefault(); event.stopPropagation();
      if (gesture || slider) { finishGesture(false); finishSlider(false); }
      else close(true);
      return;
    }
    if (event.target !== active.surface || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "_", "Enter"].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.key === "Enter") { close(true); return; }
    finishGesture(); finishSlider();
    const value = clone(active.value), bounds = active.element.getBoundingClientRect(), step = event.shiftKey ? 10 : 1;
    if (event.key === "ArrowLeft") value.x = clamp(value.x - step / bounds.width, -2, 2);
    else if (event.key === "ArrowRight") value.x = clamp(value.x + step / bounds.width, -2, 2);
    else if (event.key === "ArrowUp") value.y = clamp(value.y - step / bounds.height, -2, 2);
    else if (event.key === "ArrowDown") value.y = clamp(value.y + step / bounds.height, -2, 2);
    else {
      const factor = clamp(1 + (["+", "="].includes(event.key) ? 1 : -1) * (event.shiftKey ? .1 : .02),
        .25 / Math.min(value.scaleX, value.scaleY), 4 / Math.max(value.scaleX, value.scaleY));
      value.scaleX = clamp(value.scaleX * factor, .25, 4); value.scaleY = clamp(value.scaleY * factor, .25, 4);
    }
    save(active, value);
  }

  function inputSlider(event) {
    if (!active || !GlobalSave.isReady()) return;
    finishGesture();
    const input = event.target, field = input.dataset.framingField;
    if (slider?.input !== input) { finishSlider(); slider = { camera: active, input, initial: clone(active.value), next: clone(active.value) }; }
    const value = clone(slider.initial), number = Number(input.value) / 100;
    if (field.startsWith("crop.")) value.crop[field.slice(5)] = clamp(number, 0, .45);
    else if (field === "zoom") {
      const factor = clamp(number / Math.sqrt(value.scaleX * value.scaleY), .25 / Math.min(value.scaleX, value.scaleY), 4 / Math.max(value.scaleX, value.scaleY));
      value.scaleX = clamp(value.scaleX * factor, .25, 4); value.scaleY = clamp(value.scaleY * factor, .25, 4);
    } else value[field] = clamp(number, field.startsWith("scale") ? .25 : -2, field.startsWith("scale") ? 4 : 2);
    slider.next = value;
    render(active, value); update();
  }

  function register() {
    if (registered) return;
    registered = true;
    GlobalSave.register("cameraFraming", {
      defaultValue: [defaults(), defaults(), defaults()],
      capture() {
        const values = Array.from({ length: 6 }, (_, index) => clone(cameras.get(index + 1)?.value || defaults()));
        while (values.length > 3 && equal(values.at(-1), defaults())) values.pop();
        return values;
      },
      restore(values) {
        close(false, false);
        // También se valida el journal del navegador: no pasa por la lectura
        // de archivos y puede haberlo escrito una versión posterior de la app.
        const invalid = () => { throw Object.assign(new Error("El encuadre guardado contiene datos inválidos. Se conservan los datos anteriores."), { code: "INVALID_STATE" }); };
        if (!Array.isArray(values) || values.length < 3 || values.length > 6) invalid();
        const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
        for (const value of values) {
          if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
          if (Number.isInteger(value.version) && value.version > 1) throw Object.assign(new Error("El encuadre requiere una versión más nueva de la página. Se conserva el guardado."), { code: "UNSUPPORTED_STATE_VERSION" });
          if (value.version !== 1 || !inRange(value.x, -2, 2) || !inRange(value.y, -2, 2)
              || !inRange(value.scaleX, .25, 4) || !inRange(value.scaleY, .25, 4)
              || !value.crop || Array.isArray(value.crop) || ["top", "right", "bottom", "left"].some(side => !inRange(value.crop[side], 0, .45))) invalid();
        }
        cameras.forEach((camera, id) => {
          camera.value = values[id - 1] ? clone(values[id - 1]) : defaults();
          render(camera);
        });
      },
    });
  }

  function start() {
    if (started) return;
    started = true;
    const range = (field, label, min, max) => `<label class="camera-framing-range"><span>${label}</span><output></output><input type="range" min="${min}" max="${max}" step="1" data-framing-field="${field}" aria-label="${label}"></label>`;
    panel = document.createElement("section");
    panel.id = "camera-framing-panel";
    panel.className = "camera-framing-panel";
    panel.hidden = true;
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-labelledby", "camera-framing-title");
    panel.innerHTML = `<header><h2 id="camera-framing-title">Ajustar cámara</h2><button type="button" data-framing-action="done">Hecho</button></header>
      <div class="camera-framing-modes" role="group" aria-label="Tipo de ajuste"><button type="button" data-framing-mode="frame" aria-pressed="true">Mover y tamaño</button><button type="button" data-framing-mode="crop" aria-pressed="false">Recortar</button></div>
      <p class="camera-framing-help" id="camera-framing-help"></p>
      <div data-framing-section="frame">${range("zoom", "Tamaño", 25, 400)}<div class="camera-framing-pair">${range("scaleX", "Ancho", 25, 400)}${range("scaleY", "Alto", 25, 400)}</div><div class="camera-framing-pair">${range("x", "Horizontal", -200, 200)}${range("y", "Vertical", -200, 200)}</div></div>
      <div data-framing-section="crop" hidden><div class="camera-framing-pair">${range("crop.left", "Izquierda", 0, 45)}${range("crop.right", "Derecha", 0, 45)}${range("crop.top", "Arriba", 0, 45)}${range("crop.bottom", "Abajo", 0, 45)}</div><p class="camera-framing-note">El recorte oculta los bordes del video. Podés volver a ampliarlo en cualquier momento.</p></div>
      <div class="camera-framing-actions"><button type="button" data-framing-action="center">Centrar</button><button type="button" data-framing-action="reset">Restablecer</button></div><p class="camera-framing-status" role="status" aria-live="polite"></p>`;
    document.body.append(panel);
    status = panel.querySelector(".camera-framing-status"); help = panel.querySelector(".camera-framing-help");
    panel.querySelectorAll("[data-framing-field]").forEach(input => {
      input.addEventListener("input", inputSlider);
      input.addEventListener("change", () => finishSlider());
      input.addEventListener("pointercancel", () => finishSlider(false));
      input.addEventListener("blur", () => finishSlider());
    });
    panel.querySelectorAll("[data-framing-mode]").forEach(button => button.addEventListener("click", () => {
      finishGesture(); finishSlider(); mode = button.dataset.framingMode; update(); position();
    }));
    panel.querySelectorAll("[data-framing-action]").forEach(button => button.addEventListener("click", () => {
      if (!active) return;
      finishGesture(); finishSlider();
      if (button.dataset.framingAction === "done") { close(true); return; }
      const value = clone(active.value);
      if (button.dataset.framingAction === "reset") Object.assign(value, defaults(), { crop: { ...value.crop, ...defaults().crop } });
      else { value.x = value.scaleX * (value.crop.right - value.crop.left) / 2; value.y = value.scaleY * (value.crop.bottom - value.crop.top) / 2; }
      save(active, value);
    }));
    panel.addEventListener("keydown", keyDown);
    for (const element of document.querySelectorAll(".camera-window")) {
      const id = Number(element.id.replace("camera-", ""));
      const surface = document.createElement("div"), outline = document.createElement("div");
      surface.className = "camera-framing-surface"; surface.tabIndex = 0; surface.hidden = true;
      surface.setAttribute("role", "group"); surface.setAttribute("aria-label", id === 6 ? "Mover y ajustar cámara del host" : `Mover y ajustar cámara ${id}`);
      surface.setAttribute("aria-describedby", "camera-framing-help");
      outline.className = "camera-framing-outline"; surface.append(outline);
      for (const direction of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
        const handle = document.createElement("span"); handle.className = "camera-framing-handle";
        handle.dataset.framingHandle = direction; handle.setAttribute("aria-hidden", "true"); surface.append(handle);
      }
      element.append(surface);
      const camera = { id, element, surface, outline, value: defaults() }; cameras.set(id, camera); render(camera);
      element.title = "Doble clic para ajustar el encuadre · Clic derecho para filtros e imágenes";
      element.addEventListener("dblclick", event => { event.preventDefault(); event.stopPropagation(); open(id); });
      element.addEventListener("keydown", event => { if (event.target === element && event.key.toLowerCase() === "a" && !event.ctrlKey && !event.altKey && !event.metaKey) { event.preventDefault(); open(id); } });
      surface.addEventListener("pointerdown", event => pointerDown(camera, event));
      surface.addEventListener("pointermove", pointerMove);
      surface.addEventListener("pointerup", event => { if (gesture?.pointerId === event.pointerId) finishGesture(); });
      surface.addEventListener("pointercancel", event => { if (gesture?.pointerId === event.pointerId) finishGesture(false); });
      surface.addEventListener("lostpointercapture", event => { if (gesture?.pointerId === event.pointerId) finishGesture(); });
      surface.addEventListener("keydown", keyDown);
      surface.addEventListener("dblclick", event => { event.preventDefault(); event.stopPropagation(); });
    }
    document.addEventListener("pointerdown", event => {
      if (active && !panel.contains(event.target) && !active.element.contains(event.target)) close();
    });
    document.addEventListener("focusin", event => {
      if (active && !panel.contains(event.target) && !active.element.contains(event.target)) close();
    });
    document.addEventListener("contextmenu", () => close());
    // El cambio de layout cancela el ajuste en curso antes de mover las cámaras.
    window.addEventListener("episode-layout-change", () => close(false, false));
    window.addEventListener("resize", () => { finishGesture(); position(); });
    window.addEventListener("blur", () => close());
    window.addEventListener("beforeunload", () => { finishGesture(); finishSlider(); }, { capture: true });
    window.addEventListener("pagehide", () => { finishGesture(); finishSlider(); }, { capture: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) { finishGesture(); finishSlider(); } });
    window.CameraStreams?.subscribe?.((id, stream) => { if (active?.id === id && stream.active === false) close(false, false); });
    GlobalSave.subscribe(value => { showStatus(value); if (value.state === "conflict") close(false, false); });
  }

  return Object.freeze({ start, register, open, close, get: id => clone(cameraFor(id).value) });
})();
