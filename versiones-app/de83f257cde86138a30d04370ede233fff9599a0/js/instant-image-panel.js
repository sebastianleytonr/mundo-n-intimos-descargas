"use strict";

// La ventana remota conserva solamente una vista previa y envía decisiones.
// El archivo y el estado durable pertenecen siempre a la escena y su episodio.
window.InstantImagePanel = (() => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const initialLayout = () => ({ x: .5, y: .5, height: 480, crop: { top: 0, right: 0, bottom: 0, left: 0 } });
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function start(container, { send }) {
    let snapshot = null, connected = false, pending = false, error = "", epoch = 0;
    let layout = initialLayout(), dragging = null, editing = false;
    let previewUrl = "", previewKey = "", draft = null, selectedId = "", notice = "", listKey = "";
    const controls = [];
    const root = element("div", "instant-panel");
    const description = element("p", "instant-intro", "Elegí una imagen, ajustala en la vista previa y pulsá Colocar imagen. Después podés agregar otra sin quitar las anteriores. Solo para este episodio.");
    const episode = element("p", "instant-episode");
    const upload = element("div", "instant-upload");
    const fileInput = element("input");
    fileInput.type = "file";
    fileInput.accept = "image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif";
    fileInput.hidden = true;
    const choose = element("button", "instant-choose", "Elegir imagen");
    choose.type = "button";
    const dropHelp = element("span", "instant-drop-help", "o arrastrá un archivo aquí");
    upload.append(choose, dropHelp, fileInput);
    const body = element("div", "instant-editor");
    const previewColumn = element("div", "instant-preview-column");
    const preview = element("div", "instant-preview");
    preview.setAttribute("aria-label", "Vista previa de la posición en pantalla");
    const empty = element("p", "instant-preview-empty", "Tu imagen aparecerá aquí");
    const image = element("img", "instant-preview-image");
    image.alt = "Imagen instantánea. Arrastrá para moverla; también podés usar las flechas.";
    image.draggable = false;
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.hidden = true;
    preview.append(empty, image);
    const previewHelp = element("p", "instant-help", "Arrastrá la imagen en esta vista para moverla. Las flechas del teclado permiten ajustarla con precisión.");
    previewColumn.append(preview, previewHelp);
    const settings = element("div", "instant-settings");
    const title = element("p", "instant-filename");
    settings.append(title);

    function available() { return Boolean(connected && snapshot?.ready && !snapshot?.busy && !pending); }
    function entries() { return snapshot?.images || []; }
    function selectedEntry() { return entries().find(entry => entry.image.id === selectedId); }
    function selectedImage() { return draft?.image || selectedEntry()?.image; }
    function editable() { return available() && Boolean(selectedImage()) && !(draft?.submitted && entries().some(entry => entry.image.id === draft.image.id)); }
    function aspectRatio() { return Number.isFinite(snapshot?.aspectRatio) && snapshot.aspectRatio > 0 ? snapshot.aspectRatio : 16 / 9; }

    function slider(label, key, { min, max, step = 1, get, set, unit }) {
      const row = element("label", "instant-slider-row");
      const heading = element("span", "instant-slider-label", label);
      const value = element("output", "instant-slider-value");
      const input = element("input");
      input.type = "range";
      input.min = String(min); input.max = String(max); input.step = String(step);
      input.dataset.instantControl = key;
      input.setAttribute("aria-label", label);
      row.append(heading, value, input);
      const control = { input, refresh() {
        input.value = String(get());
        value.textContent = `${Math.round(get())}${unit}`;
        input.setAttribute("aria-valuetext", value.textContent);
      } };
      input.addEventListener("input", () => {
        if (!editable()) return;
        editing = true;
        set(clamp(Number(input.value), min, max));
        draw();
      });
      input.addEventListener("change", () => {
        if (!editing) return;
        editing = false;
        commitLayout();
      });
      controls.push(control);
      return row;
    }

    settings.append(slider("Tamaño (alto sin recortar)", "height", { min: 48, max: 1080, step: 1, get: () => layout.height, set: value => { layout.height = value; }, unit: " px" }));
    const positions = element("div", "instant-position-controls");
    for (const [axis, label] of [["x", "Horizontal"], ["y", "Vertical"]]) {
      positions.append(slider(label, axis, { min: 0, max: 100, step: .1, get: () => layout[axis] * 100, set: value => { layout[axis] = value / 100; }, unit: "%" }));
    }
    settings.append(positions);
    const cropHeading = element("p", "instant-crop-heading", "Recortar por los cuatro lados");
    const crops = element("div", "instant-crop-controls");
    for (const [side, label] of [["top", "Arriba"], ["bottom", "Abajo"], ["left", "Izquierda"], ["right", "Derecha"]]) {
      crops.append(slider(label, side, { min: 0, max: 45, get: () => layout.crop[side] * 100, set: value => { layout.crop[side] = value / 100; }, unit: "%" }));
    }
    settings.append(cropHeading, crops);
    const actions = element("div", "instant-actions");
    const place = element("button", "instant-place", "Colocar imagen");
    const reset = element("button", "instant-reset", "Restablecer posición, tamaño y recorte");
    const remove = element("button", "instant-remove", "Quitar imagen");
    const finish = element("button", "instant-finish", "Listo · Agregar otra imagen");
    place.type = reset.type = remove.type = finish.type = "button";
    actions.append(place, reset, remove, finish);
    settings.append(actions);
    body.append(previewColumn, settings);
    const feedback = element("p", "instant-feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    const placed = element("div", "instant-placed");
    placed.setAttribute("aria-label", "Imágenes en pantalla");
    root.append(description, episode, upload, body, feedback, placed);
    container.replaceChildren(root);

    function draw() {
      controls.forEach(control => { control.refresh(); control.input.disabled = !editable(); });
      const selected = selectedImage();
      title.textContent = selected ? selected.name : "Sin imagen";
      episode.textContent = snapshot?.episode ? `Episodio: ${snapshot.episode}` : "Confirmá un episodio en Opciones → Episodio para agregar una imagen.";
      choose.textContent = draft ? "Cambiar imagen elegida" : "Elegir imagen";
      choose.disabled = !available();
      fileInput.disabled = !available();
      reset.disabled = remove.disabled = !editable();
      remove.textContent = draft ? "Descartar imagen" : "Quitar imagen";
      place.hidden = Boolean(selectedId);
      place.disabled = !available() || !draft;
      finish.hidden = !selectedId;
      finish.disabled = !available();
      image.tabIndex = editable() ? 0 : -1;
      image.setAttribute("aria-disabled", String(!editable()));
      upload.classList.toggle("is-disabled", !available());
      root.setAttribute("aria-busy", String(pending || Boolean(snapshot?.busy)));
      image.hidden = !selected || !previewUrl;
      empty.hidden = !image.hidden;
      empty.textContent = selected ? "Vista previa no disponible" : "Tu imagen aparecerá aquí";
      preview.style.aspectRatio = String(aspectRatio());
      if (selected) {
        image.style.width = `${layout.height * selected.width / selected.height / (1080 * aspectRatio()) * 100}%`;
        image.style.height = `${layout.height / 1080 * 100}%`;
        image.style.left = `${layout.x * 100}%`;
        image.style.top = `${layout.y * 100}%`;
        const crop = layout.crop;
        image.style.clipPath = `inset(${crop.top * 100}% ${crop.right * 100}% ${crop.bottom * 100}% ${crop.left * 100}%)`;
      }
      const message = !connected ? "La escena está desconectada. Abrí el control desde la ventana principal."
        : error || (pending ? "Preparando imagen…" : snapshot?.message || notice);
      feedback.textContent = message;
      feedback.classList.toggle("is-error", Boolean(error || snapshot?.error));
      feedback.hidden = !message;
      drawPlaced();
    }

    function drawPlaced() {
      const key = JSON.stringify([entries().map(entry => [entry.image.id, entry.image.name]), available(), Boolean(draft), selectedId]);
      if (key === listKey) return;
      listKey = key;
      placed.hidden = entries().length === 0;
      const heading = element("p", "instant-placed-heading", `Imágenes en pantalla (${entries().length})`);
      const rows = entries().map(entry => {
        const row = element("div", "instant-placed-row");
        row.dataset.imageId = entry.image.id;
        const label = element("span", "instant-placed-name", entry.image.name);
        const edit = element("button", "instant-edit", "Ajustar");
        const erase = element("button", "instant-delete", "Quitar");
        edit.type = erase.type = "button";
        edit.disabled = !available() || Boolean(draft);
        erase.disabled = !available();
        edit.setAttribute("aria-label", `Ajustar ${entry.image.name}`);
        edit.setAttribute("aria-pressed", String(selectedId === entry.image.id));
        erase.setAttribute("aria-label", `Quitar ${entry.image.name}`);
        edit.addEventListener("click", () => {
          if (!available() || draft) return;
          selectedId = entry.image.id; dragging = null; editing = false; error = ""; notice = "Los ajustes se aplican a esta imagen en pantalla.";
          layout = clone(selectedEntry().layout); refreshPreview(); draw();
        });
        erase.addEventListener("click", () => { void act("remove", { id: entry.image.id }); });
        row.append(label, edit, erase);
        return row;
      });
      placed.replaceChildren(heading, ...rows);
    }

    function refreshPreview() {
      const entry = selectedEntry(), selected = selectedImage();
      const blob = draft?.file || entry?.preview;
      const key = `${snapshot?.session || ""}/${selected?.id || ""}`;
      if (key === previewKey && (previewUrl || !(blob instanceof Blob))) return;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewKey = key;
      previewUrl = selected && blob instanceof Blob ? URL.createObjectURL(blob) : "";
      if (previewUrl) image.src = previewUrl;
      else image.removeAttribute("src");
    }

    function clearEditor() {
      draft = null; selectedId = ""; dragging = null; editing = false; layout = initialLayout();
      fileInput.value = ""; refreshPreview();
    }

    function commitLayout() {
      if (!draft && selectedId) void act("layout", { id: selectedId, layout: clone(layout) });
    }

    function update(value) {
      if (!value || typeof value !== "object") return;
      const changedSession = snapshot?.session !== value.session;
      if (changedSession) { epoch++; pending = false; error = ""; notice = ""; clearEditor(); }
      // El guardado central puede recuperarse después de rechazar el envío.
      // Su transición de error a recuperado retira también el error remoto.
      else if (snapshot?.error === true && value.error === false) error = "";
      if (changedSession || !value.ready) { dragging = null; editing = false; }
      snapshot = value;
      if (draft?.submitted && !value.busy && !value.error && entries().some(entry => entry.image.id === draft.image.id)) {
        clearEditor(); error = ""; notice = "Imagen colocada. Podés elegir otra para agregarla.";
      }
      if (selectedId && !selectedEntry()) clearEditor();
      if (!draft && !dragging && !editing) layout = clone(selectedEntry()?.layout || initialLayout());
      refreshPreview();
      draw();
    }

    async function act(type, data = {}) {
      if (!available()) return;
      const session = snapshot.session, currentEpoch = epoch;
      pending = true; error = ""; notice = ""; draw();
      try {
        const next = await send({ type, session, ...data });
        if (currentEpoch === epoch && snapshot?.session === session && next?.session === session) update(next);
      } catch (cause) {
        if (currentEpoch === epoch && snapshot?.session === session) {
          error = cause?.message || "No se pudo aplicar el cambio. Volvé a intentarlo.";
          if (!draft) layout = clone(selectedEntry()?.layout || initialLayout());
        }
      } finally {
        if (currentEpoch === epoch) { pending = false; draw(); }
      }
    }

    async function importFiles(files) {
      if (!available()) return;
      if (files.length !== 1) { error = "Elegí una sola imagen por vez."; draw(); return; }
      const file = files[0], currentEpoch = epoch;
      pending = true; error = ""; notice = ""; draw();
      let bitmap;
      try {
        if (!(file instanceof Blob) || !file.size || file.size > 32 * 1024 * 1024) throw new Error("Elegí una imagen de hasta 32 MB.");
        if (!/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name || "") && !/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file.type)) throw new Error("Elegí una imagen PNG, JPG, WebP, GIF, BMP o AVIF.");
        try { bitmap = await createImageBitmap(file); }
        catch { throw new Error("No se pudo leer la imagen. Probá con un PNG, JPG o WebP válido."); }
        if (currentEpoch !== epoch) return;
        if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 80000000) throw new Error("Usá una imagen de hasta 80 megapíxeles.");
        if (Math.round(bitmap.width * 720 / bitmap.height) > 16384) throw new Error("La imagen es demasiado panorámica. Elegí otra con menos ancho en relación a su alto.");
        clearEditor();
        draft = { file, submitted: false, image: { id: crypto.randomUUID(), name: file.name || "Imagen instantánea", width: bitmap.width, height: bitmap.height } };
        notice = "Ajustá la vista previa y pulsá Colocar imagen para agregarla a la pantalla.";
        refreshPreview();
      } catch (cause) {
        if (currentEpoch === epoch) error = cause.message;
      } finally {
        bitmap?.close();
        if (currentEpoch === epoch) { pending = false; draw(); }
      }
    }
    choose.addEventListener("click", () => { if (available()) fileInput.click(); });
    fileInput.addEventListener("change", () => { if (fileInput.files?.length) importFiles(fileInput.files); fileInput.value = ""; });
    root.addEventListener("dragover", event => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = available() ? "copy" : "none";
      upload.classList.toggle("is-dragging", available());
    });
    root.addEventListener("dragleave", event => { if (!root.contains(event.relatedTarget)) upload.classList.remove("is-dragging"); });
    root.addEventListener("drop", event => {
      event.preventDefault(); upload.classList.remove("is-dragging");
      importFiles(event.dataTransfer?.files || []);
    });
    place.addEventListener("click", () => {
      if (!available() || !draft) return;
      draft.submitted = true;
      void act("place", { id: draft.image.id, file: draft.file, layout: clone(layout) });
    });
    reset.addEventListener("click", () => {
      if (!editable()) return;
      if (draft) { layout = initialLayout(); draw(); }
      else void act("reset", { id: selectedId });
    });
    remove.addEventListener("click", () => {
      if (!editable()) return;
      if (draft) { clearEditor(); error = ""; notice = ""; draw(); }
      else void act("remove", { id: selectedId });
    });
    finish.addEventListener("click", () => { if (available()) { clearEditor(); error = ""; notice = ""; draw(); } });
    image.addEventListener("pointerdown", event => {
      if (!editable() || event.button !== 0) return;
      event.preventDefault();
      image.focus({ preventScroll: true });
      dragging = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, layout: clone(layout), session: snapshot.session };
      image.setPointerCapture(event.pointerId);
    });
    image.addEventListener("pointermove", event => {
      if (!dragging || event.pointerId !== dragging.pointerId) return;
      const bounds = preview.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      layout.x = clamp(dragging.layout.x + (event.clientX - dragging.x) / bounds.width, 0, 1);
      layout.y = clamp(dragging.layout.y + (event.clientY - dragging.y) / bounds.height, 0, 1);
      draw();
    });
    image.addEventListener("pointerup", event => {
      if (!dragging || event.pointerId !== dragging.pointerId) return;
      const before = dragging;
      dragging = null;
      if (image.hasPointerCapture(event.pointerId)) image.releasePointerCapture(event.pointerId);
      if (snapshot.session === before.session && (layout.x !== before.layout.x || layout.y !== before.layout.y)) commitLayout();
    });
    const cancelDrag = () => { if (dragging) { layout = dragging.layout; dragging = null; draw(); } };
    image.addEventListener("pointercancel", cancelDrag);
    image.addEventListener("lostpointercapture", cancelDrag);
    image.addEventListener("keydown", event => {
      if (!editable() || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault(); editing = true;
      const distance = event.shiftKey ? 10 : 1;
      if (event.key === "ArrowLeft") layout.x = clamp(layout.x - distance / (1080 * aspectRatio()), 0, 1);
      if (event.key === "ArrowRight") layout.x = clamp(layout.x + distance / (1080 * aspectRatio()), 0, 1);
      if (event.key === "ArrowUp") layout.y = clamp(layout.y - distance / 1080, 0, 1);
      if (event.key === "ArrowDown") layout.y = clamp(layout.y + distance / 1080, 0, 1);
      draw();
    });
    function commitKeys() { if (editing) { editing = false; commitLayout(); } }
    image.addEventListener("keyup", commitKeys);
    image.addEventListener("blur", commitKeys);
    window.addEventListener("pagehide", () => { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ""; });
    draw();
    return Object.freeze({ update, setConnected(value) {
      connected = Boolean(value);
      if (!connected) { dragging = null; editing = false; if (!draft) layout = clone(selectedEntry()?.layout || initialLayout()); }
      draw();
    } });
  }
  return Object.freeze({ start });
})();
