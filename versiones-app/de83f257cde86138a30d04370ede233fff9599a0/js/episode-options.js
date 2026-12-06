"use strict";

// La escena permanece independiente de la carga y del almacenamiento de episodios.
window.EpisodeOptions = (() => {
  const STORAGE_KEY = "mundo-n-top10-episode-v1";
  let started = false;
  let showPermissionsPanel = () => {};

  function emptyEpisode(name = "") {
    return { name, streamers: [1, 2, 3].map(id => ({ id, ready: false, images: [] })) };
  }

  function validateName(name) {
    if (!name) return "Escribí un nombre para el episodio.";
    if (name.length > 80) return "El nombre del episodio puede tener hasta 80 caracteres.";
    if (/[<>:"/\\|?*\u0000-\u001f\u007f]/.test(name) || /[. ]$/.test(name) || /^\./.test(name)) {
      return "Usá un nombre sin barras ni estos caracteres: < > : \" | ? *. Tampoco puede empezar o terminar en un punto.";
    }
    if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name)) {
      return "Ese nombre está reservado por Windows. Elegí otro nombre para el episodio.";
    }
    return "";
  }

  async function request(url, options = {}) {
    return EpisodeStorage.request(url, options);
  }

  function start({ onEpisode = () => {}, onStreamer = () => {} } = {}) {
    if (started) return;
    started = true;
    const mount = document.createElement("div");
    mount.className = "episode-options";
    mount.innerHTML = `
      <button type="button" class="episode-settings-button" id="episode-settings-button" aria-label="Opciones del episodio" title="Opciones del episodio" aria-haspopup="dialog" aria-controls="episode-options-dialog">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.2 3-.6 2.1a8 8 0 0 0-1.5.9L5 5.5 2.7 9.4l1.5 1.5a9 9 0 0 0 0 2.2l-1.5 1.5L5 18.5l2.1-.5a8 8 0 0 0 1.5.9l.6 2.1h4.6l.6-2.1a8 8 0 0 0 1.5-.9l2.1.5 2.3-3.9-1.5-1.5a9 9 0 0 0 0-2.2l1.5-1.5L18 5.5l-2.1.5a8 8 0 0 0-1.5-.9L13.8 3Z"/><circle cx="11.5" cy="12" r="3"/></svg>
      </button>
      <dialog class="episode-dialog" id="episode-options-dialog" aria-labelledby="episode-options-title" aria-describedby="episode-options-description">
        <div class="episode-dialog-heading">
          <div><p class="episode-eyebrow">TOP 10 · CONFIGURACIÓN</p><h1 id="episode-options-title">Opciones</h1></div>
          <button type="button" class="episode-close" id="episode-options-close" aria-label="Cerrar opciones">×</button>
        </div>
        <p class="episode-description" id="episode-options-description">Elegí el layout y configurá las cámaras del episodio.</p>
        <div class="episode-tabs" role="tablist" aria-label="Opciones">
          <button class="episode-tab" id="episode-tab-setup" type="button" role="tab" aria-selected="true" aria-controls="episode-panel-setup">Episodio</button>
          <button class="episode-tab" id="episode-tab-reveal" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-reveal" tabindex="-1">Revelado</button>
          <button class="episode-tab" id="episode-tab-sounds" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-sounds" tabindex="-1">Sonidos</button>
          <button class="episode-tab" id="episode-tab-soundboard" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-soundboard" tabindex="-1">Botonera de sonidos</button>
          <button class="episode-tab" id="episode-tab-create-filter" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-create-filter" tabindex="-1">Crear filtro</button>
          <button class="episode-tab" id="episode-tab-certificates" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-certificates" tabindex="-1">Certificados</button>
          <button class="episode-tab" id="episode-tab-my-images" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-my-images" tabindex="-1">Mis Imágenes</button>
          <button class="episode-tab" id="episode-tab-performance" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-performance" tabindex="-1">Rendimiento</button>
          <button class="episode-tab" id="episode-tab-pelado" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-pelado" tabindex="-1">Pelado</button>
          <button class="episode-tab" id="episode-tab-permissions" type="button" role="tab" aria-selected="false" aria-controls="episode-panel-permissions" tabindex="-1">Permisos Requeridos</button>
        </div>
        <div id="episode-context">
        <label class="episode-name-label" for="episode-existing">Episodios existentes</label>
        <select class="episode-existing" id="episode-existing" aria-describedby="episode-existing-help" disabled>
          <option value="">Cargando episodios…</option>
        </select>
        <p class="episode-name-help episode-existing-help" id="episode-existing-help">Elegí un episodio y confirmalo con OK o Enter. También podés escribir un nombre nuevo abajo.</p>
        <label class="episode-name-label" for="episode-name">Nombre del episodio</label>
        <div class="episode-name-row">
          <input class="episode-name-input" id="episode-name" name="episode" type="text" maxlength="80" placeholder="Ej.: Los mejores juegos de terror" autocomplete="off" aria-describedby="episode-name-help episode-message" />
          <button type="button" class="episode-action episode-action-primary episode-name-ok" id="episode-name-ok" aria-label="Confirmar nombre del episodio">OK</button>
        </div>
        <p class="episode-name-help" id="episode-name-help">Escribí el nombre y pulsá OK para crear o recuperar el episodio.</p>
        <p class="episode-message" id="episode-message" role="status" aria-live="polite"></p>
        <div class="episode-save-info">
          <p id="episode-save-status" role="status" aria-live="polite"></p>
          <button type="button" class="episode-action" id="episode-save-retry" hidden>Reintentar guardado</button>
          <button type="button" class="episode-action" id="episode-save-reload" hidden>Cargar guardado del disco</button>
        </div>
        </div>
        <div id="global-context" hidden>
          <p class="episode-name-help">Configuración global · Se comparte entre todos los episodios.</p>
          <p id="global-save-status" role="status" aria-live="polite"></p>
          <button type="button" class="episode-action" id="global-save-retry" hidden>Reintentar guardado global</button>
          <button type="button" class="episode-action" id="global-save-reload" hidden>Cargar configuración global del disco</button>
        </div>
        <section id="episode-panel-setup" role="tabpanel" aria-labelledby="episode-tab-setup">
        <div class="episode-layout-field">
          <label class="episode-name-label" for="episode-layout">Layout del episodio</label>
          <select class="episode-existing" id="episode-layout" aria-describedby="episode-layout-help" disabled>
            ${EpisodeLayouts.options().map(({ value, label }) => `<option value="${value}">${label}</option>`).join("")}
          </select>
          <p class="episode-name-help" id="episode-layout-help">Confirmá el nombre del episodio para elegir el layout.</p>
        </div>
        <div class="episode-streamers">
          ${EpisodeLayouts.cameraIds.map(id => {
            const host = id === EpisodeLayouts.hostId;
            return `
            <section class="episode-streamer" id="episode-streamer-${id}" data-streamer="${id}" data-state="idle" aria-labelledby="episode-streamer-title-${id}">
              <div class="archive-heading"><h2 id="episode-streamer-title-${id}">${host ? "Host" : `<span class="archive-number">0${id}</span> Streamer ${id}`}</h2>${host ? "" : '<span class="archive-status" role="status" aria-live="polite">Sin imágenes</span>'}</div>
              ${host ? "" : `
              <div class="episode-ranking-picker">
                <label class="archive-picker-label" for="streamer-archive-${id}">Archivo del ranking</label>
                <input class="archive-input" id="streamer-archive-${id}" type="file" accept=".zip,.rar,application/zip,application/x-rar-compressed,application/vnd.rar" aria-describedby="archive-feedback-${id}" disabled />
                <p class="archive-feedback" id="archive-feedback-${id}" role="status" aria-live="polite"></p>
              </div>`}
              <div class="camera-source-options" id="camera-source-options-${id}" data-state="idle">
                <label class="camera-url-label" for="streamer-camera-url-${id}">URL de cámara (VDO.Ninja)</label>
                <div class="camera-url-row">
                  <input class="camera-url-input" id="streamer-camera-url-${id}" type="url" placeholder="https://vdo.ninja/?view=…" autocomplete="off" spellcheck="false" aria-describedby="camera-source-status-${id} camera-input-feedback-${id}" />
                  <button type="button" class="camera-source-button camera-connect" id="streamer-camera-connect-${id}">Conectar</button>
                </div>
                <div class="camera-source-actions">
                  <button type="button" class="camera-source-remove" id="streamer-camera-remove-${id}" hidden>Quitar cámara</button>
                </div>
                <p class="camera-source-status" id="camera-source-status-${id}" role="status" aria-live="polite">Sin cámara</p>
                <p class="camera-input-feedback" id="camera-input-feedback-${id}" role="alert"></p>
              </div>
            </section>`;
          }).join("")}
        </div>
        <div class="episode-footnote" id="episode-ranking-help"><span aria-hidden="true">↳</span><p>Un ZIP o RAR con archivos <strong>1 a 10</strong> (ej.: 1.jpg), o una imagen de cualquier nombre en cada carpeta padre <strong>1 a 10</strong> (ej.: 1/foto.jpg), a cualquier profundidad. Se guardan como PNG a <strong>720 px de alto</strong>, sin deformarlas.</p></div>
        <p class="episode-name-help" id="episode-media-help" hidden>Cerrá las opciones para cargar una imagen o un MP4 desde la pantalla central.</p>
        </section>
        <section id="episode-panel-create-filter" role="tabpanel" aria-labelledby="episode-tab-create-filter" hidden></section>
        <section id="episode-panel-sounds" role="tabpanel" aria-labelledby="episode-tab-sounds" hidden></section>
        <section id="episode-panel-reveal" role="tabpanel" aria-labelledby="episode-tab-reveal" hidden></section>
        <section id="episode-panel-soundboard" role="tabpanel" aria-labelledby="episode-tab-soundboard" hidden></section>
        <section id="episode-panel-certificates" role="tabpanel" aria-labelledby="episode-tab-certificates" hidden></section>
        <section id="episode-panel-my-images" role="tabpanel" aria-labelledby="episode-tab-my-images" hidden></section>
        <section id="episode-panel-performance" role="tabpanel" aria-labelledby="episode-tab-performance" hidden>
          <h2>Rendimiento de las cámaras</h2>
          <p class="camera-performance-intro">Todas las cámaras usan 24 FPS, con y sin efectos. La resolución se comparte entre todos los episodios.</p>
          <fieldset class="camera-performance-editor" id="camera-performance-editor" disabled>
            <legend class="visually-hidden">Resolución de todas las cámaras</legend>
            <div class="camera-performance-grid">
              <div>
                <label for="camera-performance-effect-resolution">Resolución con efectos</label>
                <select id="camera-performance-effect-resolution" aria-describedby="camera-performance-resolution-help camera-performance-feedback">
                  <option value="720">1280 × 720</option>
                  <option value="540">960 × 540</option>
                  <option value="480">854 × 480</option>
                  <option value="360" selected>640 × 360</option>
                </select>
                <p id="camera-performance-resolution-help">Una resolución menor reduce el trabajo de los efectos. Se conserva la proporción, sin ampliar fuentes pequeñas ni cambiar la señal recibida.</p>
              </div>
            </div>
            <p class="episode-name-help" id="camera-performance-help">La fluidez real depende de la señal y del equipo.</p>
            <div class="camera-performance-actions"><button type="button" class="episode-action episode-action-primary" id="camera-performance-apply">Aplicar</button></div>
            <p class="episode-name-help">Confirmá la resolución con Aplicar o Enter.</p>
          </fieldset>
          <p class="camera-performance-feedback" id="camera-performance-feedback" role="status" aria-live="polite"></p>
        </section>
        <section id="episode-panel-pelado" role="tabpanel" aria-labelledby="episode-tab-pelado" hidden>
          <form class="pelado-editor">
            <fieldset class="pelado-fields" disabled>
              <legend class="visually-hidden">Ajustes de la hora de los pelados</legend>
              <label class="pelado-toggle"><input id="pelado-enabled" type="checkbox" /> Activar la hora de los pelados</label>
              <div class="pelado-number-fields">
                <label>Tamaño mínimo (px)<input id="pelado-min-size" type="number" min="1" max="4096" step="1" required /></label>
                <label>Tamaño máximo (px)<input id="pelado-max-size" type="number" min="1" max="4096" step="1" required /></label>
                <label>Probabilidad (%)<input id="pelado-chance" type="number" min="0" max="100" step="any" required /></label>
              </div>
            </fieldset>
            <p class="episode-name-help">El texto se reduce si hace falta para entrar en la escena. Usá <strong>Aplicar</strong> para guardar o <strong>Test</strong> para ver el aviso al instante con el rango ingresado.</p>
            <div class="pelado-actions">
              <button type="button" class="episode-action" id="pelado-test">Test</button>
              <button type="button" class="episode-action" id="pelado-test-badge">Test calva</button>
              <button type="submit" class="episode-action episode-action-primary" id="pelado-apply" disabled>Aplicar</button>
            </div>
          </form>
          <div class="pelado-scene-preview pelado-badge-preview" id="pelado-badge-preview" aria-hidden="true" hidden>
            <div class="pelado-badge"><span class="pelado-crown"></span></div>
          </div>
          <div class="pelado-message pelado-scene-preview pelado-test-message" id="pelado-test-message" aria-hidden="true" hidden>
            <div class="pelado-ray"></div>
            <div class="pelado-placement"><div class="pelado-flight"><span class="pelado-text">Pelado!!</span></div></div>
          </div>
        </section>
        <section id="episode-panel-permissions" role="tabpanel" aria-labelledby="episode-tab-permissions" hidden>
          <div class="episode-permission-card">
            <p class="episode-permission-status" id="episode-permission-status" role="status" aria-live="polite"></p>
            <h2>Guardar en esta computadora</h2>
            <p class="episode-permission-note" id="episode-app-version" hidden></p>
            <p id="episode-permission-help"></p>
            <div id="episode-permission-instructions">
              <ol class="episode-permission-steps" id="episode-permission-steps">
                <li>Pulsá <strong>Autorizar acceso</strong>.</li>
                <li>En la ventana que se abre, seleccioná <strong id="episode-permission-folder">la carpeta que contiene index.html</strong> y confirmá la selección.</li>
                <li>Permití que el navegador vea y guarde archivos en esa carpeta.</li>
              </ol>
              <p class="episode-permission-location" id="episode-permission-location"></p>
              <p class="episode-permission-note" id="episode-permission-note">Seleccioná la carpeta que contiene index.html, no el archivo ni la subcarpeta episodios. Recordaremos el acceso cuando el navegador lo permita.</p>
            </div>
            <p class="episode-permission-note">Si el navegador avisa que una ruta es demasiado larga, extraé el ZIP en una carpeta corta, como Descargas/Mundo, y abrí el nuevo index.html. Para recuperar tus datos, copiá las carpetas episodios, biblioteca-global y sonidos junto al nuevo archivo y autorizá la carpeta.</p>
            <div class="episode-permission-actions">
              <button type="button" class="episode-action episode-action-primary" id="episode-permission-authorize">Autorizar acceso</button>
              <button type="button" class="episode-action episode-action-primary" id="episode-permission-continue" hidden>Ir a Episodio</button>
            </div>
            <p class="episode-permission-feedback" id="episode-permission-feedback" role="status" aria-live="polite"></p>
            <p class="episode-save-path" id="episode-save-path"></p>
          </div>
        </section>
      </dialog>
      <dialog class="episode-dialog episode-replace-dialog" id="episode-replace-dialog" aria-labelledby="episode-replace-title" aria-describedby="episode-replace-description">
        <p class="episode-eyebrow">IMÁGENES EXISTENTES</p>
        <h2 id="episode-replace-title">¿Reemplazar este ranking?</h2>
        <p class="episode-description" id="episode-replace-description"></p>
        <div class="episode-replace-actions"><button type="button" class="episode-action" id="episode-replace-cancel" autofocus>Conservar imágenes</button><button type="button" class="episode-action episode-action-primary" id="episode-replace-confirm">Borrar y reemplazar</button></div>
      </dialog>`;
    document.body.append(mount);

    const gear = mount.querySelector("#episode-settings-button");
    const dialog = mount.querySelector("#episode-options-dialog");
    const input = mount.querySelector("#episode-name");
    const confirmName = mount.querySelector("#episode-name-ok");
    const message = mount.querySelector("#episode-message");
    const existingEpisodes = mount.querySelector("#episode-existing");
    const layoutSelect = mount.querySelector("#episode-layout");
    const layoutHelp = mount.querySelector("#episode-layout-help");
    const eyebrow = mount.querySelector(".episode-eyebrow");
    const rankingHelp = mount.querySelector("#episode-ranking-help");
    const mediaHelp = mount.querySelector("#episode-media-help");
    const sixthTitle = mount.querySelector(`#episode-streamer-title-${EpisodeLayouts.hostId}`);
    const savePath = mount.querySelector("#episode-save-path");
    const replacement = mount.querySelector("#episode-replace-dialog");
    const episodeContext = mount.querySelector("#episode-context");
    const permissionTab = mount.querySelector("#episode-tab-permissions");
    const permissionHelp = mount.querySelector("#episode-permission-help");
    const permissionStatus = mount.querySelector("#episode-permission-status");
    const permissionInstructions = mount.querySelector("#episode-permission-instructions");
    const permissionSteps = mount.querySelector("#episode-permission-steps");
    const permissionFolder = mount.querySelector("#episode-permission-folder");
    const permissionLocation = mount.querySelector("#episode-permission-location");
    const permissionNote = mount.querySelector("#episode-permission-note");
    const permissionAuthorize = mount.querySelector("#episode-permission-authorize");
    const permissionContinue = mount.querySelector("#episode-permission-continue");
    const permissionFeedback = mount.querySelector("#episode-permission-feedback");
    const appVersion = document.querySelector('meta[name="mundo-build"]')?.content.split(":")[0];
    if (appVersion) {
      const versionNote = mount.querySelector("#episode-app-version");
      versionNote.textContent = `Versión instalada ${appVersion}`;
      versionNote.hidden = false;
    }
    if (EpisodeStorage.local) {
      const folderUrl = new URL(".", location.href);
      permissionLocation.textContent = decodeURIComponent(folderUrl.pathname).replace(/^\/([A-Za-z]:\/)/, "$1");
    }
    const cards = EpisodeLayouts.rankingIds.map(id => {
      const node = mount.querySelector(`#episode-streamer-${id}`);
      return { id, node, picker: node.querySelector(".episode-ranking-picker"), input: node.querySelector(".archive-input"), status: node.querySelector(".archive-status"), feedback: node.querySelector(".archive-feedback") };
    });

    // Las cámaras se administran por separado: no necesitan un episodio ni el servidor de archivos.
    const cameraControls = EpisodeLayouts.cameraIds.map(id => ({
      id,
      card: mount.querySelector(`#episode-streamer-${id}`),
      node: mount.querySelector(`#camera-source-options-${id}`),
      input: mount.querySelector(`#streamer-camera-url-${id}`),
      connect: mount.querySelector(`#streamer-camera-connect-${id}`),
      remove: mount.querySelector(`#streamer-camera-remove-${id}`),
      status: mount.querySelector(`#camera-source-status-${id}`),
      feedback: mount.querySelector(`#camera-input-feedback-${id}`),
    }));
    const cameraMessages = {
      idle: "Sin cámara",
      connecting: "Conectando con la cámara…",
      live: "Recibiendo video",
      waiting: "Esperando señal de la cámara…",
      error: "No se pudo conectar con la cámara.",
    };

    let busy = false;
    let checkedAppUpdate = false;
    const reveal = RevealAnimations.startPanel(mount.querySelector("#episode-panel-reveal"));
    const sounds = EpisodeSounds.startPanel(mount.querySelector("#episode-panel-sounds"), {
      setBusy(value) { busy = value; controls(); },
    });
    const soundboard = Soundboard.startPanel(mount.querySelector("#episode-panel-soundboard"), {
      setBusy(value) { busy = value; controls(); },
    });
    const filterCreator = FilterCreator.start(mount.querySelector("#episode-panel-create-filter"), {
      setBusy(value) { busy = value; controls(); },
    });
    const imageLibraries = ["certificates", "my-images"].map(category => ImageLibrary.startPanel(mount.querySelector(`#episode-panel-${category}`), category, {
      setBusy(value) { busy = value; controls(); },
    }));
    const setPeladoAvailable = PeladoHour.startPanel(mount.querySelector("#episode-panel-pelado"));
    const performanceEditor = mount.querySelector("#camera-performance-editor");
    const performanceFields = {
      effectResolution: mount.querySelector("#camera-performance-effect-resolution"),
    };
    const performanceFeedback = mount.querySelector("#camera-performance-feedback");
    const resolutionLabels = { 720: "1280 × 720", 540: "960 × 540", 480: "854 × 480", 360: "640 × 360", 1080: "1920 × 1080", 0: "Original" };
    function renderPerformance() {
      const values = CameraPerformance.get();
      // Conserva los ajustes anteriores sin convertirlos al abrir las opciones.
      const resolutionField = performanceFields.effectResolution;
      resolutionField.querySelector('[data-legacy-resolution]')?.remove();
      if (values.effectResolution === 0 || values.effectResolution === 1080) {
        const legacy = document.createElement("option");
        legacy.value = String(values.effectResolution);
        legacy.textContent = `${resolutionLabels[values.effectResolution]} (guardado anterior)`;
        legacy.disabled = true;
        legacy.dataset.legacyResolution = "true";
        resolutionField.append(legacy);
      }
      Object.entries(performanceFields).forEach(([key, field]) => { field.value = values[key]; });
      performanceFeedback.textContent = "";
      performanceFeedback.classList.remove("is-error");
    }
    function applyPerformance() {
      if (performanceEditor.disabled) return;
      performanceFeedback.classList.remove("is-error");
      try {
        const values = {};
        for (const [key, field] of Object.entries(performanceFields)) {
          const value = field.value.trim() === "" ? NaN : Number(field.value);
          if (key === "effectResolution" && ![0, 360, 480, 540, 720, 1080].includes(value)) {
            field.focus();
            throw new Error("Elegí una resolución de 1280 × 720, 960 × 540, 854 × 480 o 640 × 360 para los efectos.");
          }
          values[key] = value;
        }
        CameraPerformance.set(values);
        const resolution = values.effectResolution === 0 ? "resolución original" : `hasta ${resolutionLabels[values.effectResolution]}`;
        performanceFeedback.textContent = `Aplicado a todas las cámaras: ${resolution} con efectos. 24 FPS con y sin efectos.`;
      } catch (error) {
        performanceFeedback.textContent = error.message || "No se pudo aplicar la configuración de las cámaras.";
        performanceFeedback.classList.add("is-error");
      }
    }
    mount.querySelector("#camera-performance-apply").addEventListener("click", applyPerformance);
    Object.values(performanceFields).forEach(field => {
      field.addEventListener("input", () => {
        performanceFeedback.textContent = "";
        performanceFeedback.classList.remove("is-error");
      });
      field.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          applyPerformance();
        }
      });
    });
    CameraPerformance.subscribe(renderPerformance);
    renderPerformance();
    const tabs = [...mount.querySelectorAll(".episode-tab")];
    mount.querySelector("#certificate-diagnostics").addEventListener("click", () => {
      selectTab(mount.querySelector("#episode-tab-reveal"));
      const diagnostics = mount.querySelector("#reveal-diagnostics");
      diagnostics.open = true;
      diagnostics.querySelector("summary").focus();
    });
    function selectTab(tab) {
      if (tab.hidden) return;
      tabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
        mount.querySelector(`#${item.getAttribute("aria-controls")}`).hidden = !selected;
      });
      episodeContext.hidden = tab.id !== "episode-tab-setup";
      mount.querySelector("#global-context").hidden = tab === permissionTab || tab.id === "episode-tab-setup";
      const descriptions = {
        "episode-tab-setup": "Elegí el layout y configurá las cámaras del episodio.",
        "episode-tab-sounds": "Elegí los sonidos y su volumen para todos los episodios.",
        "episode-tab-reveal": "Elegí animaciones con personajes o las animaciones simples originales. Se comparte entre todos los episodios.",
        "episode-tab-soundboard": "Nombrá, cargá y ordená los sonidos del control remoto. Se comparten entre todos los episodios.",
        "episode-tab-create-filter": "Diseñá tus propios filtros de cámara para usarlos en cualquier episodio.",
        "episode-tab-certificates": "Creá un sello con tu texto o cargá una imagen para certificar a un streamer.",
        "episode-tab-my-images": "Cargá y nombrá imágenes para mostrarlas en las cámaras de cualquier episodio.",
        "episode-tab-performance": "Ajustá la resolución de los efectos para mejorar el rendimiento de las cámaras.",
        "episode-tab-pelado": "De 00:00 a 00:10, según tu hora local, una calva brillante marca la esquina superior izquierda. Cada 15 segundos se sortea si dispara un rayo del que sale «Pelado!!» hacia una posición al azar.",
        "episode-tab-permissions": "Autorizá el guardado para conservar tus episodios y tus imágenes.",
      };
      mount.querySelector("#episode-options-description").textContent = descriptions[tab.id];
      if (tab.id === "episode-tab-reveal") reveal.checkAssets();
      if (tab.id === "episode-tab-certificates" || tab.id === "episode-tab-my-images") {
        if (!busy) ImageLibrary.refresh().catch(() => {});
      }
    }

    function showPermissions() {
      selectTab(permissionTab);
      if (!dialog.open) dialog.showModal();
      gear.setAttribute("aria-expanded", "true");
      permissionTab.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    }
    showPermissionsPanel = showPermissions;

    function showEpisodeSetup() {
      selectTab(mount.querySelector("#episode-tab-setup"));
      if (!dialog.open) dialog.showModal();
      gear.setAttribute("aria-expanded", "true");
      input.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    }
    tabs.forEach(tab => {
      tab.addEventListener("click", () => selectTab(tab));
      tab.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const visible = tabs.filter(item => !item.hidden), index = visible.indexOf(tab);
        const target = visible[event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1 : (index + (event.key === "ArrowLeft" ? -1 : 1) + visible.length) % visible.length];
        selectTab(target); target.focus();
      });
    });

    function renderCamera(id, state, updateInput = false) {
      const control = cameraControls.find(item => item.id === id);
      if (!control || !state) return;
      control.node.dataset.state = state.status || "idle";
      control.status.textContent = state.message || cameraMessages[state.status] || cameraMessages.idle;
      control.remove.hidden = !state.url;
      // Un cambio de conexión nunca pisa una URL que la persona está escribiendo.
      if (updateInput) control.input.value = state.url || "";
    }

    cameraControls.forEach(control => {
      renderCamera(control.id, CameraStreams.get(control.id), true);
      const connect = () => {
        control.feedback.textContent = "";
        try {
          CameraStreams.connect(control.id, control.input.value);
          renderCamera(control.id, CameraStreams.get(control.id), true);
        } catch (error) {
          control.feedback.textContent = error.message || "Revisá la URL de la cámara.";
          control.input.focus();
        }
      };
      control.connect.addEventListener("click", connect);
      control.input.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          connect();
        }
      });
      control.input.addEventListener("input", () => { control.feedback.textContent = ""; });
      control.remove.addEventListener("click", () => {
        CameraStreams.disconnect(control.id);
        renderCamera(control.id, CameraStreams.get(control.id), true);
        control.feedback.textContent = "";
        control.input.focus();
      });
    });
    CameraStreams.subscribe((id, state, restoring) => renderCamera(id, state, restoring));
    let current = emptyEpisode();
    let online = false;
    let changing = false;
    let episodeNames = [];
    let namesRequest = 0;
    let pendingConfirmation = null;
    const saveStatus = mount.querySelector("#episode-save-status");
    const retrySave = mount.querySelector("#episode-save-retry");
    const reloadSave = mount.querySelector("#episode-save-reload");

    EpisodeSave.subscribe(status => {
      saveStatus.textContent = status.message;
      saveStatus.dataset.state = status.state;
      updateSaveIndicator();
      retrySave.hidden = status.state !== "error";
      reloadSave.hidden = status.state !== "conflict";
      if (status.state === "saved" && current.name && EpisodeSave.getEpisodeName() === current.name && !episodeNames.includes(current.name)) {
        refreshNames().catch(() => {});
      }
      controls();
    });
    retrySave.addEventListener("click", () => EpisodeSave.flush().catch(() => {}));
    GlobalSave.subscribe(status => {
      mount.querySelector("#global-save-status").textContent = status.state === "idle" ? "Autorizá el acceso para guardar la configuración global." : status.message;
      mount.querySelector("#global-save-retry").hidden = status.state !== "error";
      mount.querySelector("#global-save-reload").hidden = status.state !== "conflict";
      updateSaveIndicator();
      controls();
    });
    function updateSaveIndicator() {
      const states = [EpisodeSave.getStatus(), GlobalSave.getStatus()];
      const urgent = states.find(status => status.state === "conflict") || states.find(status => status.state === "error") || states.find(status => status.state === "saving") || states[0];
      gear.dataset.saveState = urgent.state;
      gear.title = `Opciones · ${urgent.message}`;
    }
    mount.querySelector("#global-save-retry").addEventListener("click", async () => {
      try { await GlobalSave.initialize(); await GlobalSave.flush(); } catch (error) { mount.querySelector("#global-save-status").textContent = error.message; }
      controls();
    });
    mount.querySelector("#global-save-reload").addEventListener("click", async () => {
      if (!window.confirm("¿Cargar la configuración global del disco? Se descartará la copia global pendiente de esta ventana.")) return;
      GlobalSave.discardPending();
      try { await GlobalSave.initialize({ reload: true }); } catch (error) { mount.querySelector("#global-save-status").textContent = error.message; }
      controls();
    });
    reloadSave.addEventListener("click", () => {
      if (!window.confirm("¿Cargar el guardado del disco? Se descartará la copia pendiente de esta ventana y se conservará el archivo del episodio.")) return;
      EpisodeSave.discardPending();
      location.reload();
    });

    function announce(text, error = false) {
      message.textContent = text;
      message.classList.toggle("is-error", error);
    }

    function renderPermissions() {
      const local = EpisodeStorage.local;
      const folder = local ? EpisodeFiles.getStatus() : null;
      const supported = !local || EpisodeFiles.supported;
      const granted = !local || folder.ready;
      permissionStatus.dataset.state = !local ? "server" : !supported ? "unsupported" : granted ? "ready" : "required";
      permissionStatus.textContent = !local ? "Guardado disponible" : !supported ? "Usá Chrome o Edge" : granted ? "Acceso autorizado" : "Permiso pendiente";
      permissionHelp.textContent = !local
        ? "El guardado está gestionado por el servidor local. No necesitás autorizar una carpeta desde el navegador."
        : !supported
          ? "Abrí este index.html con Google Chrome o Microsoft Edge para autorizar el guardado de tus episodios."
          : granted
            ? "Ya podés guardar tus episodios y tus imágenes. Los episodios quedan en la subcarpeta episodios, junto a index.html."
            : folder.needsPermission
              ? "La carpeta ya está recordada. Solo falta que renueves el permiso para recuperar y guardar tus episodios."
              : "Para recuperar y guardar tus episodios y tus imágenes, autorizá la carpeta donde está esta página. Solo necesitás seleccionarla la primera vez, mientras el navegador recuerde el acceso.";
      if (local && granted && !folder.remembered) permissionHelp.textContent += " El navegador no pudo recordar la carpeta; puede pedirte seleccionarla de nuevo al abrir la página.";
      permissionInstructions.hidden = !local || !supported || granted;
      permissionSteps.hidden = Boolean(folder?.needsPermission);
      permissionFolder.textContent = folder?.expectedFolderName ? `“${folder.expectedFolderName}” (donde está index.html)` : "la carpeta que contiene index.html";
      permissionNote.textContent = folder?.needsPermission
        ? "Pulsá Renovar permiso y elegí Permitir cuando lo pida el navegador. No hace falta volver a seleccionar la carpeta."
        : "Seleccioná la carpeta que contiene index.html, no el archivo ni la subcarpeta episodios. Recordaremos el acceso cuando el navegador lo permita.";
      permissionAuthorize.textContent = folder?.needsPermission ? "Renovar permiso" : "Autorizar acceso";
      permissionAuthorize.hidden = !local || !supported || granted;
      permissionAuthorize.disabled = busy;
      permissionContinue.hidden = !granted;
      permissionContinue.disabled = busy;
      savePath.textContent = (current.name ? `Rankings, progreso y archivos del episodio: episodios/${current.name}/` : "Rankings, progreso y archivos del episodio: episodios/Nombre del episodio/") + " · Imágenes, sonidos, filtros y ajustes compartidos: biblioteca-global/ · Audios para la botonera: sonidos/, junto a index.html. Copiá WAV o MP3 allí y organizalos en subcarpetas: cada una aparece como una pestaña, incluso si está dentro de otra. Los audios elegidos desde las opciones se copian directamente en sonidos/.";
    }

    function controls() {
      // Solo lectura bloquea cambios durante la operación sin sacar el foco ni el cursor.
      input.readOnly = busy;
      confirmName.disabled = busy || (EpisodeStorage.local && !EpisodeFiles.supported);
      const accessible = online && (!EpisodeStorage.local || EpisodeFiles.getStatus().ready);
      existingEpisodes.disabled = busy || !accessible || !episodeNames.length;
      const valid = accessible && !busy && !changing && current.name && current.name === input.value.trim().normalize("NFC");
      cards.forEach(card => { card.input.disabled = !valid; });
      dialog.setAttribute("aria-busy", String(busy));
      const blocked = EpisodeSave.getStatus().state === "conflict";
      layoutSelect.disabled = !valid || blocked || EpisodeSave.getEpisodeName() !== current.name;
      layoutHelp.textContent = current.name && !changing
        ? "El layout se guarda en este episodio."
        : "Confirmá el nombre del episodio para elegir el layout.";
      window.InstantImage?.setAvailable(accessible && !busy && !blocked);
      window.SceneMedia?.setAvailable(accessible && !busy && !blocked && !changing && Boolean(current.name)
        && EpisodeSave.getEpisodeName() === current.name);
      const globalAvailable = accessible && !busy && GlobalSave.isReady();
      setPeladoAvailable(globalAvailable);
      performanceEditor.disabled = !globalAvailable;
      reveal.setAvailable(globalAvailable);
      filterCreator.setAvailable(globalAvailable);
      sounds.setAvailable(globalAvailable);
      soundboard.setAvailable(globalAvailable);
      imageLibraries.forEach(library => library.setAvailable(accessible && !busy));
      document.querySelector("#rankings").inert = busy || blocked;
      cameraControls.forEach(control => {
        control.input.disabled = control.connect.disabled = control.remove.disabled = busy || blocked || (Boolean(current.name) && !valid);
      });
      if (blocked) cards.forEach(card => { card.input.disabled = true; });
      renderPermissions();
    }

    function renderLayout() {
      layoutSelect.value = EpisodeLayouts.mode();
      const media = EpisodeLayouts.hasMedia();
      eyebrow.textContent = media ? "MUNDO N ÍNTIMOS · CONFIGURACIÓN" : "TOP 10 · CONFIGURACIÓN";
      const cameraIds = EpisodeLayouts.activeCameraIds();
      cameraControls.forEach(control => { control.card.hidden = !cameraIds.includes(control.id); });
      cards.forEach(card => { card.picker.hidden = card.status.hidden = media; card.node.classList.toggle("camera-only", media); });
      sixthTitle.textContent = media ? "Streamer 6" : "Host";
      rankingHelp.hidden = media;
      mediaHelp.hidden = !media;
    }

    layoutSelect.addEventListener("change", () => {
      if (layoutSelect.disabled) return;
      EpisodeLayouts.select(layoutSelect.value);
    });
    window.addEventListener("episode-layout-change", renderLayout);
    renderLayout();

    function renderCards() {
      cards.forEach(card => {
        const streamer = current.streamers.find(item => item.id === card.id);
        card.node.dataset.state = streamer?.ready ? "ready" : "idle";
        card.status.textContent = streamer?.ready ? "✓ 10 imágenes listas" : "Sin imágenes";
        card.feedback.textContent = "";
        card.feedback.classList.remove("is-error");
      });
      renderPermissions();
    }

    function remember() {
      try {
        if (current.name) localStorage.setItem(episodePreferenceKey(), current.name);
        else localStorage.removeItem(episodePreferenceKey());
      } catch { /* La carga funciona aunque el navegador no guarde preferencias. */ }
    }

    function episodePreferenceKey() {
      return STORAGE_KEY + (EpisodeStorage.local ? ":" + EpisodeStorage.getScope() : "");
    }

    async function refreshNames() {
      const requestId = ++namesRequest;
      const scope = EpisodeStorage.getScope();
      const data = await request("/api/episodes");
      if (requestId !== namesRequest || scope !== EpisodeStorage.getScope()) return;
      episodeNames = data.episodes;
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = episodeNames.length ? "Elegí un episodio…" : "Todavía no hay episodios";
      existingEpisodes.replaceChildren(placeholder, ...episodeNames.map(name => {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        return option;
      }));
      syncExistingEpisode();
      controls();
    }

    function syncExistingEpisode() {
      const name = input.value.trim().normalize("NFC");
      existingEpisodes.value = episodeNames.includes(name) ? name : "";
    }

    async function selectEpisode({ restoreOnly = false } = {}) {
      if (busy) return;
      const name = input.value.trim().normalize("NFC");
      const error = validateName(name);
      if (error) {
        announce(error, true);
        if (restoreOnly) showEpisodeSetup();
        input.focus();
        return;
      }
      if (EpisodeStorage.local && !EpisodeFiles.getStatus().ready) {
        showPermissions();
        return;
      }
      busy = true;
      controls();
      input.value = name;
      try {
        if (EpisodeStorage.local) {
          // Comprueba el permiso sin abrir un selector fuera de su pestaña.
          const folder = await EpisodeFiles.initialize();
          online = folder.ready;
          if (!online) { showPermissions(); return; }
        } else if (!online) throw new Error("No se pudo acceder al guardado. Volvé a abrir la página.");
        await GlobalSave.initialize();
        ImageLibrary.refresh().catch(() => {});
        // Nunca abandona un episodio con cambios todavía pendientes en el disco.
        await EpisodeSave.flush();
        if (name === current.name && !changing) {
          remember();
          refreshNames().catch(() => {});
          announce("Episodio listo.");
          if (restoreOnly && dialog.open) dialog.close();
          return;
        }
        announce("Recuperando el episodio y su guardado…");
        EpisodeSounds.stop();
        const data = await request(`/api/episodes/${encodeURIComponent(name)}`);
        // El arranque recupera un guardado real; solo OK/Enter puede crear uno.
        // La lectura conserva la recuperación de copias y deja propagar errores.
        if (restoreOnly && !data.state) {
          announce(`“${name}” no tiene un guardado. Configurá el episodio y pulsá OK, o elegí uno existente.`);
          showEpisodeSetup();
          return;
        }
        await onEpisode(data);
        current = data;
        changing = false;
        renderCards();
        await EpisodeSave.open(name, data.state);
        if (EpisodeSave.getStatus().state === "conflict") {
          showEpisodeSetup();
          return;
        }
        remember();
        const rankingIds = EpisodeLayouts.activeRankingIds();
        const loaded = data.streamers.filter(streamer => streamer.ready && rankingIds.includes(streamer.id)).length;
        announce(EpisodeLayouts.hasMedia() ? "Episodio listo. Podés cargar archivos en la pantalla central."
          : loaded ? `Episodio cargado · ${loaded} de ${rankingIds.length} rankings listos.` : "Episodio listo. Podés cargar los rankings.");
        refreshNames().catch(() => {});
        if (restoreOnly && dialog.open) dialog.close();
      } catch (error) {
        // Una restauración válida puede dejar una escritura pendiente. Conserva
        // la selección confirmada para recuperar su journal al volver a abrir.
        if (current.name === name && EpisodeSave.getEpisodeName() === name && EpisodeSave.getStatus().state === "error") remember();
        announce(error.message, true);
        if (EpisodeStorage.local) {
          online = EpisodeFiles.getStatus().ready;
          if (!online) showPermissions();
          else showEpisodeSetup();
        } else showEpisodeSetup();
      } finally {
        busy = false;
        controls();
      }
    }

    async function applyAppUpdate() {
      if (checkedAppUpdate) return false;
      checkedAppUpdate = true;
      const updated = await EpisodeFiles.checkAppUpdate().catch(error => {
        console.warn("No se pudo completar la actualización de Mundo N Íntimos.", error);
        return false;
      });
      if (!updated || changing || EpisodeSave.getEpisodeName()) return false;
      location.reload();
      return true;
    }

    async function authorizeAccess() {
      if (busy || !EpisodeStorage.local) return;
      busy = true;
      permissionFeedback.textContent = "";
      permissionFeedback.classList.remove("is-error");
      controls();
      let authorized = false;
      try {
        // Primera espera del clic: mantiene la activación que exige el navegador.
        const folder = await EpisodeFiles.ensureAppFolder();
        online = folder.ready;
        if (online && await applyAppUpdate()) return;
        await GlobalSave.initialize();
        await refreshNames();
        ImageLibrary.refresh().catch(() => {});
        try { if (!input.value && !changing) input.value = localStorage.getItem(episodePreferenceKey()) || ""; } catch { /* Preferencia opcional. */ }
        authorized = true;
        announce("Acceso autorizado. Escribí el nombre del episodio y pulsá OK para continuar.");
      } catch (error) {
        online = EpisodeFiles.getStatus().ready;
        permissionFeedback.textContent = error.name === "AbortError"
          ? "Selección cancelada. Podés volver a pulsar Autorizar acceso cuando quieras continuar."
          : error.message;
        permissionFeedback.classList.toggle("is-error", error.name !== "AbortError");
      } finally {
        busy = false;
        controls();
      }
      // Recupera el último episodio confirmado; autorizar no confirma un borrador.
      if (authorized) await resumeEpisode();
    }

    permissionAuthorize.addEventListener("click", authorizeAccess);
    permissionContinue.addEventListener("click", () => {
      showEpisodeSetup();
    });

    function confirmReplacement(id, name) {
      mount.querySelector("#episode-replace-description").textContent = `Streamer ${id} ya tiene imágenes guardadas en “${name}”. ¿Querés borrarlas y reemplazarlas por las del archivo elegido? Las actuales se conservan si el nuevo archivo no se puede procesar.`;
      return new Promise(resolve => {
        pendingConfirmation = resolve;
        replacement.showModal();
        mount.querySelector("#episode-replace-cancel").focus();
      });
    }

    function finishConfirmation(confirmed) {
      if (!pendingConfirmation) return;
      const resolve = pendingConfirmation;
      pendingConfirmation = null;
      replacement.close();
      resolve(confirmed);
    }

    async function upload(card) {
      const file = card.input.files[0];
      card.input.value = "";
      if (!file || busy || changing || !current.name) return;
      if (!/\.(zip|rar)$/i.test(file.name)) {
        card.feedback.textContent = "Elegí un archivo .zip o .rar.";
        card.feedback.classList.add("is-error");
        return;
      }
      busy = true;
      controls();
      const name = current.name;
      const previous = current.streamers.find(item => item.id === card.id);
      let saved = false;
      let uploadAttempted = false;
      try {
        await EpisodeSave.flush();
        let replace = Boolean(previous?.ready);
        if (replace && !await confirmReplacement(card.id, name)) return;
        card.node.dataset.state = "processing";
        card.status.textContent = "Procesando…";
        card.feedback.classList.remove("is-error");
        card.feedback.textContent = `${file.name} · Buscando y convirtiendo las 10 imágenes…`;
        const send = () => request(`/api/episodes/${encodeURIComponent(name)}/streamers/${card.id}${replace ? "?replace=1" : ""}`, {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream", "X-Archive-Name": encodeURIComponent(file.name) },
          body: file,
        });
        let streamer;
        try {
          uploadAttempted = true;
          streamer = await send();
        } catch (error) {
          // Otra ventana pudo guardar imágenes después de cargar este episodio.
          if (error.status !== 409 || error.code !== "ALREADY_EXISTS" || replace) throw error;
          card.status.textContent = "Imágenes existentes";
          if (!await confirmReplacement(card.id, name)) {
            const data = await request(`/api/episodes/${encodeURIComponent(name)}`);
            await onEpisode(data);
            current = data;
            await EpisodeSave.open(name, data.state);
            renderCards();
            return;
          }
          replace = true;
          card.status.textContent = "Procesando…";
          streamer = await send();
        }
        // El tick solo aparece tras completar el guardado y la carga en la escena.
        await onStreamer(streamer);
        current.streamers = [...current.streamers.filter(item => item.id !== card.id), streamer].sort((a, b) => a.id - b.id);
        current.state = streamer.state;
        await EpisodeSave.open(name, streamer.state);
        saved = true;
        card.node.dataset.state = "ready";
        card.status.textContent = "✓ 10 imágenes listas";
        card.feedback.textContent = `${file.name} · Guardado. Los 10 puestos están cubiertos.`;
        announce(`Streamer ${card.id} listo para revelar.`);
        refreshNames().catch(() => {});
      } catch (error) {
        // El servidor pudo guardar aunque la respuesta se haya perdido o la imagen
        // no se haya decodificado. Recupera primero su revisión antes de continuar.
        if (uploadAttempted) try {
          const data = await request(`/api/episodes/${encodeURIComponent(name)}`);
          await onEpisode(data);
          current = data;
          await EpisodeSave.open(name, data.state);
          renderCards();
        } catch { /* El aviso original y la copia pendiente siguen disponibles. */ }
        card.node.dataset.state = previous?.ready ? "ready" : "error";
        card.status.textContent = previous?.ready ? "✓ 10 imágenes listas" : "No se pudo cargar";
        card.feedback.textContent = error.message;
        card.feedback.classList.add("is-error");
      } finally {
        if (!saved && card.node.dataset.state === "processing") {
          card.node.dataset.state = previous?.ready ? "ready" : "idle";
          card.status.textContent = previous?.ready ? "✓ 10 imágenes listas" : "Sin imágenes";
        }
        busy = false;
        controls();
      }
    }

    gear.addEventListener("click", () => {
      dialog.showModal();
      gear.setAttribute("aria-expanded", "true");
      if (!mount.querySelector("#episode-panel-reveal").hidden) reveal.checkAssets();
      if (episodeContext.hidden) tabs.find(tab => tab.getAttribute("aria-selected") === "true")?.focus();
      else input.focus();
      if (!busy) initialize({ restoreEpisode: false });
    });
    mount.querySelector("#episode-options-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      gear.setAttribute("aria-expanded", "false");
      gear.focus({ preventScroll: true });
    });
    replacement.addEventListener("cancel", event => {
      event.preventDefault();
      finishConfirmation(false);
    });
    mount.querySelector("#episode-replace-cancel").addEventListener("click", () => finishConfirmation(false));
    mount.querySelector("#episode-replace-confirm").addEventListener("click", () => finishConfirmation(true));
    cards.forEach(card => card.input.addEventListener("change", () => upload(card)));
    input.addEventListener("input", () => {
      changing = true;
      syncExistingEpisode();
      controls();
    });
    existingEpisodes.addEventListener("change", () => {
      if (busy || !existingEpisodes.value) return;
      input.value = existingEpisodes.value;
      changing = true;
      announce("Pulsá OK para abrir el episodio elegido.");
      controls();
    });
    confirmName.addEventListener("click", () => selectEpisode());
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        selectEpisode();
      }
    });

    async function initialize({ restoreEpisode = true } = {}) {
      busy = true;
      controls();
      announce("Abriendo el guardado local…");
      try {
        if (EpisodeStorage.local) {
          const folder = await EpisodeFiles.initialize();
          online = folder.ready;
          try { if (!input.value && !changing) input.value = localStorage.getItem(episodePreferenceKey()) || ""; } catch { /* Preferencia opcional. */ }
          if (!online) {
            announce("");
            showPermissions();
            return;
          }
          if (restoreEpisode && await applyAppUpdate()) return;
        } else {
          const health = await request("/api/health", { signal: AbortSignal.timeout(5000) });
          if (!health.ok || health.stateVersion !== 1) throw new Error("Abrí index.html directamente para usar el guardado en una carpeta.");
        }
        online = true;
        await GlobalSave.initialize();
        ImageLibrary.refresh().catch(() => {});
        await refreshNames();
        try { if (!input.value && !changing) input.value = localStorage.getItem(episodePreferenceKey()) || ""; } catch { /* Preferencia opcional. */ }
        announce("Escribí el nombre del episodio y pulsá OK para continuar.");
        syncExistingEpisode();
      } catch (error) {
        announce(error.message, true);
        if (EpisodeStorage.local && !EpisodeFiles.getStatus().ready) {
          online = false;
          permissionFeedback.textContent = error.message;
          permissionFeedback.classList.add("is-error");
          showPermissions();
        } else showEpisodeSetup();
        return;
      } finally {
        busy = false;
        controls();
      }
      if (restoreEpisode && online) await resumeEpisode();
    }

    async function resumeEpisode() {
      if (!changing && input.value) await selectEpisode({ restoreOnly: true });
      else {
        announce(changing ? "Confirmá el nombre con OK para continuar." : "Elegí un episodio existente o escribí un nombre nuevo y pulsá OK.");
        showEpisodeSetup();
      }
    }
    initialize();
  }

  return Object.freeze({ start, showPermissions: () => showPermissionsPanel() });
})();
