"use strict";

// La botonera usa el mismo guardado global y los mismos archivos inmutables de
// Sonidos. El control remoto recibe Blobs; nunca necesita permisos de carpeta.
window.Soundboard = (() => {
  const defaults = { version: 1, items: [] };
  const MAX_ITEMS = 300;
  const MAX_BYTES = 20 * 1024 * 1024;
  const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const clone = value => JSON.parse(JSON.stringify(value));
  const listeners = new Set();
  const media = new Map();
  let config = clone(defaults), generation = 0, revision = 0;
  let registered = false, importing = false, message = "", failed = false;
  let scanning = null;
  let folderMessage = "";
  let folders = []; // Directorios detectados; navegación transitoria, fuera del guardado.
  const route = asset => `/api/global/sounds/${asset.id}?format=${asset.format}`;
  const emit = () => listeners.forEach(listener => listener());
  const revoke = url => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); };
  const announce = (text, error = false) => { message = text; failed = error; emit(); };
  const announceFolder = (text, error = false) => { folderMessage = text; announce(text, error); };
  const sourcePath = source => source ? `${source.folder ? source.folder + "/" : ""}${source.name}`.toLocaleLowerCase("es") : null;
  const sourceKey = source => `${sourcePath(source)}\n${source.digest}`;
  const sameFile = (left, right) => Boolean(left && right && sourcePath(left) === sourcePath(right));
  const validFolder = folder => typeof folder === "string" && folder.length > 0 && folder.length <= 1024
    && folder.split("/").every(part => part.length > 0 && part.length <= 160 && !part.startsWith(".")
      && !/[<>:"\\|?*\u0000-\u001f\u007f]/.test(part) && !/[.\s]$/.test(part)
      && !/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part));
  const validSource = source => source && typeof source.name === "string" && source.name.length <= 160
    && !/[<>:"/\\|?*\u0000-\u001f\u007f]/.test(source.name) && !source.name.startsWith(".")
    && /\.(wav|mp3)$/i.test(source.name) && /^[a-f0-9]{64}$/.test(source.digest)
    && (source.folder === undefined || validFolder(source.folder));
  const mergeSource = (previous, next) => {
    const source = { ...previous, ...next };
    if (next.folder === undefined) delete source.folder;
    return source;
  };

  function nameFromFile(filename) {
    return String(filename).replace(/\.(wav|mp3)$/i, "").replace(/^[\d\s-]+/, "")
      .replace(/-/g, " ").replace(/\s+/g, " ").trim().normalize("NFC").slice(0, 80) || "Sonido";
  }

  function validate(value) {
    if (!value || value.version !== 1 || !Array.isArray(value.items) || value.items.length > MAX_ITEMS) throw new Error("No se puede abrir esta versión de la botonera de sonidos.");
    const ids = new Set();
    if (value.ignoredSources !== undefined && (!Array.isArray(value.ignoredSources) || value.ignoredSources.length > 3000 || value.ignoredSources.some(source => !validSource(source)))) throw new Error("La botonera contiene referencias de carpeta inválidas. Se conserva el guardado.");
    for (const item of value.items) {
      if (!item || !ID.test(item.id) || ids.has(item.id) || typeof item.name !== "string" || !item.name.trim() || item.name.length > 80 || /[\u0000-\u001f\u007f]/.test(item.name)) throw new Error("La botonera contiene un sonido inválido. Se conserva el guardado.");
      const asset = item.asset;
      if (asset !== null && (!asset || !ID.test(asset.id) || typeof asset.name !== "string" || !asset.name.trim() || asset.name.length > 160 || !["wav", "mp3"].includes(asset.format) || !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > MAX_BYTES)) throw new Error("La botonera contiene una referencia de sonido inválida. Se conserva el guardado.");
      ids.add(item.id);
      if (item.source !== undefined && !validSource(item.source)) throw new Error("La botonera contiene una referencia de carpeta inválida. Se conserva el guardado.");
    }
  }

  function register() {
    if (registered) return;
    registered = true;
    GlobalSave.register("soundboard", {
      defaultValue: defaults,
      capture: () => clone(config),
      restore(value) {
        validate(value);
        generation++;
        config = clone(value); // Incluye campos desconocidos del catálogo y sus filas.
        folders = [];
        media.clear();
        revision++;
        announce("");
      },
    });
  }

  function writable() {
    if (!GlobalSave.isReady()) throw new Error("Autorizá el acceso en Permisos Requeridos para configurar la botonera global.");
    if (importing) throw new Error("Esperá a que termine de guardarse el archivo.");
  }

  function changed() {
    revision++;
    GlobalSave.changed(); // Registra la decisión antes de cualquier trabajo asíncrono.
    emit();
  }

  function ignoreSource(source) {
    if (!source) return;
    const ignored = config.ignoredSources || [];
    if (ignored.some(entry => sourceKey(entry) === sourceKey(source))) return;
    if (ignored.length >= 3000) throw new Error("Hay demasiados sonidos retirados. Conservá el guardado y revisá la biblioteca antes de quitar más.");
    config.ignoredSources = [...ignored, clone(source)];
  }

  // Se consulta la carpeta autorizada, sin fetch de rutas locales ni un segundo
  // catálogo. Las referencias nuevas participan del mismo journal global.
  function refreshFolder() {
    if (scanning) return scanning;
    if (!GlobalSave.isReady() || importing) return Promise.resolve();
    const token = generation;
    scanning = (async () => {
      try {
        const result = await EpisodeStorage.request("/api/global/sound-folder");
        if (token !== generation || !GlobalSave.isReady() || importing) return;
        for (const entry of result.items) validate({ version: 1, items: [{ id: entry.asset?.id, name: nameFromFile(entry.source?.name), asset: entry.asset, source: entry.source }] });
        if (result.folders !== undefined && (!Array.isArray(result.folders) || result.folders.some(folder => !validFolder(folder)))) throw new Error("No se pudo verificar la organización de los sonidos.");
        const detectedFolders = result.folders || [];
        const foldersChanged = JSON.stringify(folders) !== JSON.stringify(detectedFolders);
        folders = [...detectedFolders];
        const ignored = new Set((config.ignoredSources || []).map(sourceKey));
        const present = new Set(result.items.map(entry => sourcePath(entry.source)));
        const known = [...config.items.map(item => item.source).filter(Boolean), ...(config.ignoredSources || [])];
        const knownPaths = new Set(known.map(sourcePath));
        let updates = 0, full = false;
        for (const entry of result.items) {
          if (!validSource(entry.source)) throw new Error("No se pudo verificar un sonido detectado.");
          let existing = config.items.filter(item => sameFile(item.source, entry.source));
          // Reconoce un traslado solo si el contenido identifica una única ruta
          // anterior y una única nueva, y el escaneo completo no tuvo errores.
          if (!existing.length && !(result.errors || []).length && !ignored.has(sourceKey(entry.source))) {
            const oldPaths = new Set(known.filter(source => source.digest === entry.source.digest && !present.has(sourcePath(source))).map(sourcePath));
            const newcomers = result.items.filter(candidate => candidate.source.digest === entry.source.digest && !knownPaths.has(sourcePath(candidate.source)));
            if (oldPaths.size === 1 && newcomers.length === 1) {
              const [oldPath] = oldPaths;
              existing = config.items.filter(item => sourcePath(item.source) === oldPath && item.source.digest === entry.source.digest);
              for (const item of existing) {
                item.source = mergeSource(item.source, entry.source);
                updates++;
              }
              for (const source of config.ignoredSources || []) {
                if (sourcePath(source) !== oldPath || source.digest !== entry.source.digest) continue;
                Object.assign(source, mergeSource(source, entry.source));
                if (entry.source.folder === undefined) delete source.folder;
                ignored.add(sourceKey(source));
                updates++;
              }
            }
          }
          if (existing.length) {
            for (const item of existing) {
              if (item.source.digest === entry.source.digest) {
                // Windows admite cambiar las mayúsculas sin cambiar de archivo.
                if (item.source.folder !== entry.source.folder || item.source.name !== entry.source.name) {
                  item.source = mergeSource(item.source, entry.source);
                  updates++;
                }
                continue;
              }
              if (item.asset) media.delete(item.asset.id);
              item.asset = { ...item.asset, ...entry.asset };
              item.source = mergeSource(item.source, entry.source);
              updates++;
            }
          } else {
            if (ignored.has(sourceKey(entry.source))) continue;
            if (config.items.length >= MAX_ITEMS) { full = true; continue; }
            config.items.push({ id: crypto.randomUUID(), name: nameFromFile(entry.source.name), asset: entry.asset, source: entry.source });
            updates++;
          }
        }
        if (updates) {
          changed();
          try { await GlobalSave.flush(); }
          catch (error) {
            if (token === generation) announceFolder(`Sonidos detectados, pendientes de guardado. ${error.message}`, true);
            return;
          }
        } else if (foldersChanged) { revision++; emit(); }
        if (token !== generation || !GlobalSave.isReady()) return;
        const errors = result.errors || [];
        if (errors.length || full) announceFolder([
          ...errors.slice(0, 3).map(entry => `${entry.name}: ${entry.message}`),
          errors.length > 3 ? `Otros ${errors.length - 3} archivos no pudieron cargarse.` : "",
          full ? "La botonera admite hasta 300 sonidos. Quitá alguno para incorporar los restantes." : "",
        ].filter(Boolean).join(" "), true);
        else if (updates) announceFolder(`${updates} ${updates === 1 ? "sonido incorporado" : "sonidos incorporados"} a la botonera.`);
        else if (folderMessage && message === folderMessage && GlobalSave.getStatus().state === "saved") announceFolder("");
      } catch (error) {
        if (token === generation) announceFolder(`No se pudo actualizar la botonera. ${error.message}`, true);
      }
    })().finally(() => { scanning = null; });
    return scanning;
  }

  function add() {
    writable();
    if (config.items.length >= MAX_ITEMS) throw new Error("La botonera admite hasta 300 sonidos.");
    const item = { id: crypto.randomUUID(), name: `Sonido ${config.items.length + 1}`, asset: null };
    config.items.push(item);
    changed();
    return item.id;
  }

  function rename(id, name) {
    writable();
    const item = config.items.find(entry => entry.id === id);
    if (!item) return;
    name = String(name).trim().normalize("NFC");
    if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) throw new Error("Escribí un nombre de 1 a 80 caracteres.");
    if (item.name === name) return;
    item.name = name;
    changed();
  }

  function remove(id) {
    writable();
    const index = config.items.findIndex(entry => entry.id === id);
    if (index < 0) return;
    ignoreSource(config.items[index].source);
    const [removed] = config.items.splice(index, 1);
    if (removed.asset) media.delete(removed.asset.id);
    changed(); // Solo quita la referencia: conserva los archivos anteriores.
  }

  function move(id, targetIndex) {
    writable();
    const index = config.items.findIndex(entry => entry.id === id);
    if (index < 0 || !Number.isInteger(targetIndex)) return;
    targetIndex = Math.max(0, Math.min(config.items.length - 1, targetIndex));
    if (targetIndex === index) return;
    const [item] = config.items.splice(index, 1);
    config.items.splice(targetIndex, 0, item);
    changed();
  }

  function checkAudio(blob) {
    const audio = new Audio();
    const url = URL.createObjectURL(blob);
    audio.preload = "auto";
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = error => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        audio.removeEventListener("canplay", ready);
        audio.removeEventListener("error", invalid);
        audio.pause(); audio.removeAttribute("src"); audio.load(); revoke(url);
        if (error) reject(error); else resolve();
      };
      const ready = () => finish(Number.isFinite(audio.duration) && audio.duration > 0 ? null : new Error("El archivo no contiene un sonido reproducible."));
      const invalid = () => finish(new Error("No se puede reproducir este archivo. Elegí un WAV o MP3 válido."));
      const timer = setTimeout(() => finish(new Error("No se pudo comprobar el sonido. Volvé a elegir el archivo.")), 12000);
      audio.addEventListener("canplay", ready); audio.addEventListener("error", invalid);
      audio.src = url; audio.load();
    });
  }

  async function upload(id, chosen) {
    writable();
    const item = config.items.find(entry => entry.id === id);
    if (!item || !chosen) return;
    const format = /\.(wav|mp3)$/i.exec(chosen.name)?.[1].toLowerCase();
    if (!format) throw new Error("Elegí un archivo .wav o .mp3.");
    if (!chosen.size || chosen.size > MAX_BYTES) throw new Error("El sonido debe tener contenido y ocupar hasta 20 MB.");
    if (chosen.name.length > 160) throw new Error("Usá un nombre de archivo de hasta 160 caracteres.");
    const token = generation;
    importing = true;
    announce("Comprobando y guardando el sonido…");
    try {
      await checkAudio(chosen);
      await GlobalSave.flush();
      if (token !== generation || !GlobalSave.isReady()) throw new Error("La biblioteca cambió. Volvé a elegir el sonido.");
      const asset = { id: crypto.randomUUID(), name: chosen.name, format, size: chosen.size };
      const stored = await EpisodeStorage.request(`${route(asset)}&name=${encodeURIComponent(chosen.name)}`, { method: "PUT", headers: { "Content-Type": format === "wav" ? "audio/wav" : "audio/mpeg" }, body: chosen });
      revoke(stored.url);
      if (token !== generation || !GlobalSave.isReady()) throw new Error("La biblioteca cambió. El sonido no se asignó; volvé a intentarlo.");
      if (stored.id !== asset.id || stored.format !== format || stored.size !== chosen.size) throw new Error("No se pudo verificar el archivo guardado.");
      if (!validSource(stored.source)) throw new Error("No se pudo verificar la copia del sonido.");
      if (item.source && sourceKey(item.source) !== sourceKey(stored.source)) ignoreSource(item.source);
      if (!item.asset && /^Sonido \d+$/.test(item.name)) item.name = nameFromFile(chosen.name);
      if (item.asset) media.delete(item.asset.id);
      item.asset = asset;
      item.source = stored.source;
      // Volver a elegir explícitamente un archivo retirado lo habilita de nuevo.
      if (config.ignoredSources) config.ignoredSources = config.ignoredSources.filter(source => sourceKey(source) !== sourceKey(stored.source));
      media.set(asset.id, Promise.resolve(new Blob([chosen], { type: format === "wav" ? "audio/wav" : "audio/mpeg" })));
      changed();
      try {
        await GlobalSave.flush();
        if (token === generation) announce("Sonido guardado en la botonera.");
      } catch (error) {
        if (token === generation) announce(`Sonido seleccionado, pendiente de guardado. ${error.message}`, true);
      }
    } catch (error) {
      if (token === generation) announce(error.message, true);
      throw error;
    } finally { importing = false; emit(); }
  }

  async function blobFor(asset) {
    if (!media.has(asset.id)) {
      const promise = (async () => {
        let stored;
        try {
          stored = await EpisodeStorage.request(route(asset));
          if (stored.id !== asset.id || stored.format !== asset.format || stored.size !== asset.size) throw new Error("El archivo del sonido no coincide con el guardado global.");
          // En file:// el almacenamiento devuelve una URL blob: en memoria.
          // Nunca se intenta fetch de un archivo local del navegador.
          const url = new URL(stored.url, window.location.href);
          if (!["blob:", "http:", "https:"].includes(url.protocol)) throw new Error("No se pudo abrir el sonido de la biblioteca.");
          const response = await fetch(url.href);
          if (!response.ok) throw new Error("No se pudo leer el archivo del sonido.");
          const blob = await response.blob();
          if (blob.size !== asset.size) throw new Error("El archivo del sonido está incompleto.");
          return blob;
        } finally { revoke(stored?.url); }
      })();
      media.set(asset.id, promise);
      promise.catch(() => { if (media.get(asset.id) === promise) media.delete(asset.id); });
    }
    return media.get(asset.id);
  }

  function getState() {
    return { ...clone(config), folders: [...folders], ready: GlobalSave.isReady(), revision, importing, message, error: failed };
  }

  async function getRemoteState() {
    const state = getState();
    if (!state.ready) return { ...state, items: state.items.map(item => ({ ...item, blob: null, available: false })) };
    const items = await Promise.all(state.items.map(async item => {
      if (!item.asset) return { ...item, blob: null, available: false };
      try { return { ...item, blob: await blobFor(item.asset), available: true }; }
      catch (error) { return { ...item, blob: null, available: false, error: error.message }; }
    }));
    if (state.revision !== revision || !GlobalSave.isReady()) return getRemoteState();
    return { ...state, items };
  }

  function startPanel(panel, { setBusy = () => {} } = {}) {
    panel.innerHTML = `
      <p class="soundboard-availability" role="status"></p>
      <div class="soundboard-heading"><h2>Botonera de sonidos</h2><button type="button" class="episode-action episode-action-primary soundboard-add">+ Agregar sonido</button></div>
      <p class="episode-name-help">Los archivos nuevos se detectan automáticamente y cada subcarpeta aparece como una pestaña. También podés elegir un WAV o MP3 de hasta 20 MB y editar su nombre. Arrastrá desde ⋮⋮ para ordenar los botones del control remoto.</p>
      <div class="soundboard-tabs"></div>
      <div id="soundboard-folder-panel"><ol class="soundboard-list" aria-label="Sonidos del control remoto"></ol>
      <p class="soundboard-empty">Todavía no agregaste sonidos.</p></div>
      <p class="filter-feedback soundboard-feedback" role="status" aria-live="polite"></p>`;
    const list = panel.querySelector(".soundboard-list");
    const addButton = panel.querySelector(".soundboard-add");
    const availability = panel.querySelector(".soundboard-availability");
    const status = panel.querySelector(".soundboard-feedback");
    const empty = panel.querySelector(".soundboard-empty");
    let available = false, rendered = -1, dragging = null;
    const tabs = SoundboardTabs.create(panel.querySelector(".soundboard-tabs"), { panelId: "soundboard-folder-panel", onChange() { rendered = -1; render(); } });
    const make = (tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const act = action => { try { action(); } catch (error) { announce(error.message, true); } };
    function render() {
      const enabled = available && GlobalSave.isReady() && !importing;
      tabs.update(config.items, folders);
      const visibleItems = config.items.filter(item => tabs.includes(item));
      if (rendered !== revision) {
        const focused = document.activeElement;
        const focusId = list.contains(focused) ? focused.closest("[data-sound-id]")?.dataset.soundId : null;
        const focusKind = focused?.dataset?.control;
        const selection = focusKind === "name" ? [focused.selectionStart, focused.selectionEnd] : null;
        list.replaceChildren(...visibleItems.map((item, index) => {
          const row = make("li", "soundboard-row"); row.dataset.soundId = item.id;
          const handle = make("button", "soundboard-drag", "⋮⋮");
          handle.type = "button"; handle.draggable = true; handle.title = "Arrastrar para ordenar";
          handle.setAttribute("aria-label", `Arrastrar ${item.name} para ordenar`); handle.dataset.control = "drag";
          const details = make("div", "soundboard-details");
          const label = make("label", "soundboard-name-label", `Sonido ${index + 1}`);
          const input = make("input", "soundboard-name"); input.type = "text"; input.maxLength = 80;
          input.id = `soundboard-name-${item.id}`; input.value = item.name; input.dataset.control = "name";
          label.htmlFor = input.id; input.autocomplete = "off";
          const fileName = make("span", "soundboard-file-name", item.asset?.name || "Sin archivo");
          const actions = make("div", "soundboard-row-actions");
          const choose = make("button", "episode-action", item.asset ? "Cambiar archivo" : "Elegir archivo");
          choose.type = "button"; choose.dataset.control = "file";
          choose.setAttribute("aria-label", `${item.asset ? "Cambiar" : "Elegir"} archivo de ${item.name}`);
          const file = make("input"); file.type = "file"; file.accept = ".wav,.mp3,audio/wav,audio/x-wav,audio/mpeg"; file.hidden = true;
          const up = make("button", "soundboard-small-action", "↑"), down = make("button", "soundboard-small-action", "↓"), erase = make("button", "soundboard-small-action soundboard-remove", "×");
          [[up, "Subir", "up"], [down, "Bajar", "down"], [erase, "Quitar", "remove"]].forEach(([button, labelText, kind]) => { button.type = "button"; button.dataset.control = kind; button.setAttribute("aria-label", `${labelText} ${item.name}`); button.title = labelText; });
          up.dataset.edge = String(index === 0); down.dataset.edge = String(index === visibleItems.length - 1);
          input.addEventListener("change", () => act(() => rename(item.id, input.value)));
          input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); act(() => rename(item.id, input.value)); } });
          choose.addEventListener("click", () => file.click());
          file.addEventListener("change", async () => {
            const chosen = file.files[0]; file.value = "";
            if (!chosen || !available || !GlobalSave.isReady() || importing) return;
            setBusy(true);
            try { await upload(item.id, chosen); } catch (error) { announce(error.message, true); }
            finally { setBusy(false); }
          });
          up.addEventListener("click", () => act(() => move(item.id, config.items.findIndex(entry => entry.id === visibleItems[index - 1]?.id))));
          down.addEventListener("click", () => act(() => move(item.id, config.items.findIndex(entry => entry.id === visibleItems[index + 1]?.id))));
          erase.addEventListener("click", () => act(() => remove(item.id)));
          handle.addEventListener("dragstart", event => { if (!available || !GlobalSave.isReady() || importing) { event.preventDefault(); return; } dragging = item.id; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", item.id); row.classList.add("is-dragging"); });
          handle.addEventListener("dragend", () => { dragging = null; list.querySelectorAll("li").forEach(entry => entry.classList.remove("is-dragging", "is-drop-target")); });
          row.addEventListener("dragover", event => { if (dragging && available && GlobalSave.isReady() && !importing) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; row.classList.add("is-drop-target"); } });
          row.addEventListener("dragleave", event => { if (!row.contains(event.relatedTarget)) row.classList.remove("is-drop-target"); });
          row.addEventListener("drop", event => { if (!dragging || !available || !GlobalSave.isReady() || importing) return; event.preventDefault(); const id = dragging; dragging = null; act(() => move(id, config.items.findIndex(entry => entry.id === item.id))); });
          actions.append(choose, file, up, down, erase); details.append(label, input, fileName, actions); row.append(handle, details); return row;
        }));
        rendered = revision;
        if (focusId && focusKind) {
          const next = [...list.querySelectorAll("[data-sound-id]")].find(row => row.dataset.soundId === focusId)?.querySelector(`[data-control="${focusKind}"]`);
          next?.focus({ preventScroll: true });
          if (next && selection) next.setSelectionRange(...selection);
        }
      }
      list.querySelectorAll("button,input").forEach(element => { element.disabled = !enabled || element.dataset.edge === "true"; });
      addButton.disabled = !enabled || config.items.length >= MAX_ITEMS;
      empty.hidden = visibleItems.length > 0;
      empty.textContent = tabs.selected !== null ? "Todavía no hay sonidos en esta pestaña." : "Todavía no agregaste sonidos.";
      status.textContent = message; status.classList.toggle("is-error", failed);
      availability.hidden = available;
      availability.textContent = GlobalSave.getStatus().state === "conflict" ? "Cargá la configuración global del disco para modificar la botonera." : "Autorizá el acceso en Permisos Requeridos para configurar la botonera.";
      list.setAttribute("aria-busy", String(importing));
    }
    addButton.addEventListener("click", () => act(() => { tabs.select(null); const id = add(); const input = document.getElementById(`soundboard-name-${id}`); input?.focus(); input?.select(); }));
    listeners.add(render);
    window.addEventListener("focus", () => { void refreshFolder(); });
    setInterval(() => { void refreshFolder(); }, 5000);
    render();
    return Object.freeze({ setAvailable(value) {
      const becameAvailable = !available && Boolean(value);
      available = Boolean(value); render();
      if (becameAvailable) void refreshFolder();
    } });
  }

  return Object.freeze({ register, startPanel, getState, getRemoteState, add, rename, remove, move, upload, refreshFolder, nameFromFile,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
