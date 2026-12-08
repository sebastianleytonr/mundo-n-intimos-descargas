"use strict";

// El catálogo es común a todos los episodios. Las copias en escena guardan su ID.
window.ImageLibrary = (() => {
  const CATEGORIES = { certificates: "Certificados", "my-images": "Mis Imágenes" };
  const MAX_BYTES = 32 * 1024 * 1024;
  const listeners = new Set();
  const panels = new Set();
  const thumbnails = new Map();
  let thumbnailQueue = Promise.resolve();
  let items = [];
  let revision = 0;
  let scope = null;
  let loaded = false;
  let loading = false;
  let saving = false;
  let message = "";
  let pendingRefresh = null;

  function accessible() {
    return !EpisodeStorage.local || EpisodeFiles.getStatus().ready;
  }

  function getStatus() {
    return { ready: loaded && accessible() && scope === EpisodeStorage.getScope(), loading, saving, error: message, revision };
  }

  function emit() {
    panels.forEach(panel => panel.render());
    listeners.forEach(listener => listener(getStatus()));
  }

  function list(category) {
    return items.filter(item => !category || item.category === category).map(item => ({ ...item }));
  }

  async function makeThumbnail(url) {
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 88 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // La ventana file:// del control no puede abrir los Blob de la escena.
      return canvas.toDataURL("image/webp", 0.85);
    } catch { return ""; }
  }

  function thumbnail(url) {
    if (thumbnails.has(url)) return thumbnails.get(url).src;
    const entry = { src: "" };
    thumbnails.set(url, entry);
    thumbnailQueue = thumbnailQueue.then(async () => {
      if (thumbnails.get(url) !== entry) return;
      entry.src = await makeThumbnail(url);
      if (entry.src && thumbnails.get(url) === entry) listeners.forEach(listener => listener(getStatus()));
    });
    return entry.src;
  }

  function listForRemote() {
    const ready = getStatus().ready;
    const urls = new Set(ready ? items.map(item => item.url) : []);
    for (const url of thumbnails.keys()) if (!urls.has(url)) thumbnails.delete(url);
    return items.map(item => {
      const bundledUrl = BundledLibrary.get(item.id)?.url;
      const duplicateId = BundledLibrary.duplicateId(item);
      return {
        id: item.id, name: item.name, category: item.category,
        ...(duplicateId ? { duplicateId } : {}),
        thumbnail: !ready ? "" : bundledUrl === item.url ? bundledUrl : thumbnail(item.url),
      };
    });
  }

  async function get(id) {
    return EpisodeStorage.request(`/api/library/${encodeURIComponent(id)}`);
  }

  async function publishImage(category, title, id, preparePng) {
    const uploadScope = EpisodeStorage.getScope();
    if (!accessible()) throw new Error("Autorizá el acceso a la carpeta desde Permisos Requeridos.");
    if (loading || saving) throw new Error("Esperá a que termine la operación de la biblioteca.");
    if (!loaded || scope !== uploadScope) throw new Error("Abrí la biblioteca desde Opciones y pulsá Actualizar.");
    function checkScope() {
      if (uploadScope !== EpisodeStorage.getScope() || !accessible()) throw new Error("Cambió el acceso a la carpeta. Volvé a abrir la biblioteca.");
    }

    saving = true;
    try {
      emit();
      const png = await preparePng();
      checkScope();
      let data;
      try {
        data = await EpisodeStorage.request(`/api/library/${id}?category=${category}&name=${encodeURIComponent(title)}&revision=${revision}`, {
          method: "PUT", headers: { "Content-Type": "image/png" }, body: png,
        });
      } catch (error) {
        checkScope();
        // Una respuesta perdida puede corresponder a un PNG ya publicado.
        await refresh().catch(() => {});
        checkScope();
        const confirmed = loaded && items.find(item => item.id === id && item.name === title && item.category === category);
        if (!confirmed || error.code === "LIBRARY_ASSET_CONFLICT") throw error;
        return confirmed;
      }
      checkScope();
      const existing = items.some(item => item.id === id);
      // Un reintento idempotente puede recibir también revisiones de otras ventanas.
      if (data.revision !== revision + (existing ? 0 : 1)) {
        await refresh();
        checkScope();
        const confirmed = items.find(item => item.id === id);
        if (!confirmed) throw new Error("El recurso ya no está en la biblioteca. Volvé a guardarlo.");
        return confirmed;
      }
      revision = data.revision;
      if (!existing) items = [...items, data.item];
      return data.item;
    } finally {
      saving = false;
      emit();
    }
  }

  async function createCertificate(text, id) {
    const title = typeof text === "string" ? text.trim().normalize("NFC") : "";
    if (!title || title.length > 80 || /[\u0000-\u001f\u007f]/.test(text)) {
      throw new Error("Escribí un texto de hasta 80 caracteres, sin saltos de línea.");
    }
    if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
      throw new Error("El identificador del certificado no es válido.");
    }
    return publishImage("certificates", title, id, () => CustomCertificate.toPng(title));
  }

  async function deleteCertificate(id) {
    if (!getStatus().ready || !GlobalSave.isReady()) throw new Error("Abrí la biblioteca de certificados desde Opciones para continuar.");
    if (loading || saving) throw new Error("Esperá a que termine la operación de la biblioteca.");
    const item = items.find(entry => entry.id === id && entry.category === "certificates");
    if (!item) throw new Error("Ese certificado ya no está en la biblioteca.");
    const deleteScope = scope;
    const baseRevision = revision;
    saving = true;
    try {
      emit();
      let data;
      try {
        data = await EpisodeStorage.request(`/api/library/${encodeURIComponent(id)}?revision=${baseRevision}`, { method: "DELETE" });
      } catch (error) {
        // Una respuesta perdida sólo cuenta como éxito si el catálogo lo confirma.
        if (deleteScope !== EpisodeStorage.getScope()) throw error;
        await refresh();
        if (!getStatus().ready || items.some(entry => entry.id === id)) throw error;
        data = { revision };
      }
      if (deleteScope !== EpisodeStorage.getScope()) throw new Error("La carpeta cambió mientras se eliminaba el certificado. Actualizá la biblioteca.");
      items = items.filter(entry => entry.id !== id);
      const reloadCatalog = data.revision > Math.max(revision, baseRevision + 1);
      revision = Math.max(revision, data.revision);
      try {
        // El guardado central registra la retirada antes de esperar su escritura.
        CameraImages.removeAsset(id);
        const duplicateId = BundledLibrary.duplicateId(item);
        if (duplicateId) CameraImages.removeAsset(duplicateId);
        emit();
        await GlobalSave.flush();
      } catch (error) {
        throw new Error(`El certificado se eliminó de la biblioteca, pero no se pudo guardar la retirada de sus copias: ${error.message}`);
      }
      if (reloadCatalog) await refresh();
    } finally {
      saving = false;
      emit();
    }
  }

  async function refresh() {
    if (pendingRefresh) return pendingRefresh;
    const nextScope = EpisodeStorage.getScope();
    if (scope !== nextScope) {
      scope = nextScope;
      items = [];
      revision = 0;
      loaded = false;
    }
    if (!accessible()) {
      message = "";
      emit();
      return;
    }
    loading = true;
    message = "";
    emit();
    const requestScope = scope, readRevision = revision;
    pendingRefresh = (async () => {
      try {
        const data = await EpisodeStorage.request("/api/library");
        if (requestScope !== EpisodeStorage.getScope() || (revision !== readRevision && data.revision < revision)) return;
        items = data.items;
        revision = data.revision;
        loaded = true;
      } catch (error) {
        if (requestScope === EpisodeStorage.getScope()) {
          loaded = false;
          message = error.message || "No se pudo abrir la biblioteca. Volvé a intentarlo.";
        }
        throw error;
      } finally {
        loading = false;
        pendingRefresh = null;
        emit();
      }
    })();
    return pendingRefresh;
  }

  async function convert(file) {
    if (!file.size || file.size > MAX_BYTES) throw new Error("Elegí una imagen de hasta 32 MB.");
    if (!/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name) && !/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file.type)) {
      throw new Error("Elegí una imagen PNG, JPG, WebP, GIF, BMP o AVIF.");
    }
    let bitmap;
    const canvas = document.createElement("canvas");
    try {
      try { bitmap = await createImageBitmap(file); }
      catch { throw new Error("No se pudo leer esa imagen. Probá con un PNG, JPG o WebP válido."); }
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 80000000) {
        throw new Error("La imagen es demasiado grande. Usá una de hasta 80 megapíxeles.");
      }
      const width = Math.max(1, Math.round(bitmap.width * 480 / bitmap.height));
      if (width > 16384) throw new Error("La imagen es demasiado panorámica. Usá una imagen con menos ancho en relación a su alto.");
      canvas.width = width;
      canvas.height = 480;
      const context = canvas.getContext("2d", { alpha: true });
      if (!context) throw new Error("No se pudo preparar la imagen. Volvé a intentarlo.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, width, 480);
      const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!png || !png.size || png.size > MAX_BYTES) throw new Error("No se pudo convertir la imagen a un PNG de hasta 32 MB.");
      return png;
    } finally {
      bitmap?.close();
      canvas.width = canvas.height = 0;
    }
  }

  function startPanel(panel, category, { setBusy = () => {} } = {}) {
    if (!CATEGORIES[category]) throw new Error("Categoría de imágenes desconocida.");
    const prefix = `library-${category}`;
    panel.innerHTML = `
      <p class="image-library-intro">${category === "certificates" ? "Guardá tus certificados en una biblioteca propia." : "Guardá las imágenes que quieras mostrar en pantalla."} Estarán disponibles en todos los episodios. Mostralos desde su pestaña del control remoto.</p>
      ${category === "certificates" ? '<button type="button" class="episode-action" id="certificate-diagnostics">Diagnóstico de animaciones</button>' : ""}
      <p class="image-library-availability" id="${prefix}-availability" role="status"></p>
      ${category === "certificates" ? '<details class="custom-certificate-editor"></details>' : ""}
      <fieldset class="image-library-editor" disabled>
        <label class="episode-name-label" for="${prefix}-name">Nombre de la imagen</label>
        <input class="episode-name-input" id="${prefix}-name" type="text" maxlength="80" autocomplete="off" placeholder="${category === "certificates" ? "Ej.: Certificado de campeón" : "Ej.: Volvemos enseguida"}" />
        <label class="episode-name-label image-library-upload-label" for="${prefix}-file">Archivo de imagen</label>
        <input class="archive-input" id="${prefix}-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif" aria-describedby="${prefix}-help" />
        <p class="episode-name-help" id="${prefix}-help">Hasta 32 MB. Se guarda como PNG de 480 px de alto, conservando las proporciones y la transparencia. Las imágenes animadas se guardan como una imagen fija.</p>
        <div class="image-library-actions"><button type="button" class="episode-action episode-action-primary" id="${prefix}-save" disabled>Guardar imagen</button></div>
      </fieldset>
      <p class="image-library-feedback" id="${prefix}-feedback" role="status" aria-live="polite"></p>
      <div class="image-library-content">
        <div class="image-library-heading"><h2>${CATEGORIES[category]}</h2><button type="button" class="episode-action image-library-refresh">Actualizar</button></div>
        <p class="episode-name-help">Elegilas desde la pestaña ${category === "certificates" ? "Certificados" : "Imágenes"} del control remoto.${category === "certificates" ? " Eliminar retira el certificado de todos los episodios y quita sus copias de la escena." : ""}</p>
        <p class="image-library-error" role="status" aria-live="polite" hidden></p>
        <ul class="image-library-grid" aria-label="${CATEGORIES[category]} guardados"></ul>
        <p class="image-library-empty">${category === "certificates" ? "Todavía no cargaste certificados." : "Todavía no cargaste imágenes."}</p>
      </div>`;
    const fieldset = panel.querySelector("fieldset");
    const name = panel.querySelector(`#${prefix}-name`);
    const file = panel.querySelector(`#${prefix}-file`);
    const save = panel.querySelector(`#${prefix}-save`);
    const feedback = panel.querySelector(`#${prefix}-feedback`);
    const availability = panel.querySelector(`#${prefix}-availability`);
    const grid = panel.querySelector(".image-library-grid");
    const empty = panel.querySelector(".image-library-empty");
    const errorText = panel.querySelector(".image-library-error");
    const reload = panel.querySelector(".image-library-refresh");
    let allowed = false;
    let processing = false;
    let retry = null;
    let renderKey = "";
    const custom = category === "certificates" && CustomCertificateEditor.start(
      panel.querySelector(".custom-certificate-editor"),
      async (text, id) => {
        setBusy(true);
        try { await createCertificate(text, id); }
        finally { setBusy(false); }
      }
    );

    function announce(text, error = false) {
      feedback.textContent = text;
      feedback.classList.toggle("is-error", error);
    }

    function controls() {
      fieldset.disabled = !allowed || !loaded || loading || saving;
      if (custom) custom.setAvailable(!fieldset.disabled);
      save.disabled = fieldset.disabled || !name.value.trim() || !file.files[0];
      save.textContent = processing ? "Guardando…" : "Guardar imagen";
      reload.disabled = !accessible() || loading || saving;
      grid.querySelectorAll(".image-library-delete").forEach(button => {
        button.disabled = !allowed || !loaded || loading || saving || !GlobalSave.isReady();
      });
      availability.textContent = !accessible()
        ? "Habilitá el acceso en Permisos Requeridos para usar la biblioteca compartida entre todos los episodios."
        : loading ? "Abriendo la biblioteca compartida…" : "";
      availability.hidden = !availability.textContent;
      fieldset.setAttribute("aria-busy", String(processing));
    }

    function render() {
      errorText.textContent = message;
      errorText.hidden = !message;
      const entries = list(category);
      const key = JSON.stringify(entries);
      if (key !== renderKey) {
        renderKey = key;
        grid.replaceChildren(...entries.map(item => {
          const li = document.createElement("li");
          const image = document.createElement("img");
          image.src = item.url;
          image.alt = "";
          image.loading = "lazy";
          image.width = item.width;
          image.height = item.height;
          const label = document.createElement("span");
          label.textContent = item.name;
          const size = document.createElement("small");
          size.textContent = `${item.width} × ${item.height} px`;
          li.append(image, label, size);
          if (category === "certificates") {
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "episode-action image-library-delete";
            remove.textContent = "Eliminar";
            remove.setAttribute("aria-label", `Eliminar certificado: ${item.name}`);
            remove.addEventListener("click", () => confirmDelete(item));
            li.append(remove);
          }
          return li;
        }));
      }
      controls();
      empty.hidden = Boolean(entries.length) || loading || Boolean(message);
    }

    async function confirmDelete(item) {
      if (!allowed || !loaded || loading || saving || !GlobalSave.isReady()) return;
      if (!window.confirm(`¿Eliminar “${item.name}” de la biblioteca de todos los episodios y quitar sus copias de la escena?`)) return;
      setBusy(true);
      announce(`Eliminando “${item.name}”…`);
      try {
        await deleteCertificate(item.id);
        announce(`“${item.name}” eliminado de la biblioteca y de la escena.`);
      } catch (error) {
        announce(error.message || "No se pudo eliminar el certificado. Volvé a intentarlo.", true);
      } finally {
        setBusy(false);
        if (!items.some(entry => entry.id === item.id)) reload.focus();
      }
    }

    const controller = {
      render,
      setAvailable(value) { allowed = Boolean(value); controls(); },
    };
    panels.add(controller);

    name.addEventListener("input", () => { retry = null; announce(""); controls(); });
    file.addEventListener("change", () => {
      retry = null;
      announce("");
      if (!name.value.trim() && file.files[0]) name.value = file.files[0].name.replace(/\.[^.]+$/, "").slice(0, 80);
      controls();
    });
    reload.addEventListener("click", () => refresh().catch(() => {}));
    async function upload() {
      const source = file.files[0];
      const title = name.value.trim().normalize("NFC");
      if (!allowed || !loaded || loading || saving || !source || !title) return;
      if (title.length > 80 || /[\u0000-\u001f\u007f]/.test(title)) {
        announce("Usá un nombre de hasta 80 caracteres, sin saltos de línea.", true);
        name.focus();
        return;
      }
      const id = retry?.id || crypto.randomUUID();
      processing = true;
      setBusy(true);
      announce("Convirtiendo a 480 px de alto y guardando en la biblioteca…");
      try {
        const item = await publishImage(category, title, id, async () => {
          const png = retry?.png || await convert(source);
          retry = { id, png };
          return png;
        });
        name.value = file.value = "";
        retry = null;
        announce(`“${item.name}” guardada. Ya podés elegirla en el control remoto.`);
      } catch (error) {
        announce(error.message || "No se pudo guardar la imagen. Volvé a intentarlo.", true);
      } finally {
        processing = false;
        setBusy(false);
        controls();
      }
    }
    save.addEventListener("click", upload);
    name.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); upload(); }
    });
    render();
    return Object.freeze(controller);
  }

  return Object.freeze({ startPanel, refresh, list, listForRemote, get, getStatus, createCertificate, deleteCertificate,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
