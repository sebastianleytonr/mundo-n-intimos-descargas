"use strict";

// Los archivos y sus preferencias se comparten mediante el guardado global.
// Audio usa URLs Blob en file://, sin fetch ni dependencias externas.
window.EpisodeSounds = (() => {
  const defaults = { version: 1, reveal: { enabled: true, volume: .8, asset: null } };
  const clone = value => JSON.parse(JSON.stringify(value));
  const listeners = new Set();
  let config = clone(defaults);
  let generation = 0;
  let playback = 0;
  let registered = false;
  let current = null;
  let playing = false;
  let message = "";
  let failed = false;
  const emit = () => listeners.forEach(listener => listener());
  const route = asset => `/api/global/sounds/${asset.id}?format=${asset.format}`;
  const revoke = url => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); };

  function announce(text, error = false) { message = text; failed = error; emit(); }

  function stop() {
    playback++;
    if (current) {
      current.audio.pause();
      try { current.audio.currentTime = 0; } catch { /* Aún no hay metadatos. */ }
    }
    playing = false;
    emit();
  }

  function release(media) {
    if (!media) return;
    media.audio.pause();
    media.audio.removeAttribute("src");
    media.audio.load();
    revoke(media.url);
  }

  function prepare(url) {
    const audio = new Audio();
    audio.preload = "auto";
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("No se pudo cargar el sonido. Volvé a elegir el archivo.")), 12000);
      const cleanup = () => {
        clearTimeout(timer);
        audio.removeEventListener("canplay", ready);
        audio.removeEventListener("error", error);
      };
      const finish = cause => {
        cleanup();
        if (cause) { release({ audio, url }); reject(cause); }
        else resolve({ audio, url });
      };
      const ready = () => finish(Number.isFinite(audio.duration) && audio.duration > 0 ? null : new Error("El archivo no contiene un sonido reproducible."));
      const error = () => finish(new Error("No se puede reproducir este archivo. Elegí un WAV o MP3 válido."));
      audio.addEventListener("canplay", ready);
      audio.addEventListener("error", error);
      audio.src = url;
      audio.load();
    });
  }

  function install(media) {
    stop();
    release(current);
    current = media;
    current.audio.volume = config.reveal.volume;
    current.audio.addEventListener("ended", () => {
      if (current !== media) return;
      playing = false;
      emit();
    });
    current.audio.addEventListener("error", () => {
      if (current !== media) return;
      playing = false;
      announce("No se pudo reproducir el sonido. Volvé a cargar el archivo en Sonidos.", true);
    });
  }

  function register() {
    if (registered) return;
    registered = true;
    GlobalSave.register("sounds", {
      defaultValue: defaults,
      capture: () => clone(config),
      async restore(value) {
        const token = ++generation;
        stop();
        release(current);
        current = null;
        // Conserva también campos que pertenezcan a extensiones futuras.
        config = clone(value);
        if (value?.version !== 1 || !value.reveal || typeof value.reveal.enabled !== "boolean" || !Number.isFinite(value.reveal.volume) || value.reveal.volume < 0 || value.reveal.volume > 1) {
          throw new Error("No se puede abrir esta versión de la configuración de sonidos.");
        }
        announce(config.reveal.asset ? "Cargando el sonido global…" : "");
        if (!config.reveal.asset) return;
        let stored;
        try {
          const asset = config.reveal.asset;
          stored = await EpisodeStorage.request(route(asset));
          if (token !== generation) { revoke(stored.url); return; }
          if (stored.id !== asset.id || stored.format !== asset.format || stored.size !== asset.size) throw new Error("El archivo del sonido no coincide con el guardado global.");
          const media = await prepare(stored.url);
          if (token !== generation) { release(media); return; }
          install(media);
          announce("");
        } catch (error) {
          revoke(stored?.url);
          if (token === generation) announce(`${error.message} Se conserva la selección; podés volver a cargarla o quitarla.`, true);
        }
      },
    });
  }

  function play(preview = false) {
    if (!config.reveal.asset || (!preview && !config.reveal.enabled)) return;
    if (!current) {
      announce("El sonido no está disponible. Volvé a cargar el archivo en Sonidos.", true);
      return;
    }
    stop();
    const media = current;
    const token = playback;
    media.audio.volume = config.reveal.volume;
    playing = true;
    // play se llama dentro del clic de confirmación, antes de cualquier await.
    const onError = error => {
      if (token !== playback || current !== media) return;
      playing = false;
      announce(error.name === "NotAllowedError"
        ? "El navegador bloqueó el sonido. Pulsá Probar para habilitarlo."
        : "No se pudo reproducir el sonido. Volvé a cargar un WAV o MP3 válido.", true);
    };
    try {
      const pending = media.audio.play();
      announce("");
      Promise.resolve(pending).catch(onError);
    } catch (error) { onError(error); }
  }

  function change(values) {
    config.reveal = { ...config.reveal, ...values };
    GlobalSave.changed();
    emit();
  }

  function startPanel(panel, { setBusy = () => {} } = {}) {
    panel.innerHTML = `
      <p class="sound-availability" id="sound-availability" role="status"></p>
      <fieldset class="sound-editor" disabled>
        <legend class="visually-hidden">Sonido al revelar un puesto</legend>
        <div class="sound-heading"><h2>Revelar puesto</h2><label class="sound-toggle"><input id="sound-reveal-enabled" type="checkbox" checked /> Activado</label></div>
        <p class="episode-name-help">Suena al confirmar «Sí» en cualquiera de los tres rankings.</p>
        <p class="episode-name-label" id="sound-file-label">Archivo de sonido</p>
        <button class="episode-action" id="sound-reveal-choose" type="button" aria-describedby="sound-file-help sound-reveal-filename">Elegir WAV o MP3</button>
        <input id="sound-reveal-file" type="file" accept=".wav,.mp3,audio/wav,audio/x-wav,audio/mpeg" aria-labelledby="sound-file-label" hidden />
        <p class="episode-name-help" id="sound-file-help">WAV o MP3 · hasta 20 MB. Se guarda una copia para todos los episodios.</p>
        <p class="sound-filename" id="sound-reveal-filename">Sin sonido seleccionado</p>
        <div class="sound-volume-heading"><label for="sound-reveal-volume">Volumen</label><output id="sound-reveal-volume-value" for="sound-reveal-volume">80 %</output></div>
        <input class="sound-volume" id="sound-reveal-volume" type="range" min="0" max="100" step="1" value="80" aria-valuetext="80 %" />
        <div class="sound-actions"><button class="episode-action episode-action-primary" id="sound-reveal-test" type="button" disabled>Probar</button><button class="episode-action" id="sound-reveal-remove" type="button" disabled>Quitar sonido</button></div>
      </fieldset>
      <p class="filter-feedback" id="sound-reveal-status" role="status" aria-live="polite"></p>
      <p class="episode-name-help">Elegí un efecto corto para acompañar la revelación. Las cámaras siguen silenciadas.</p>`;
    const query = id => panel.querySelector(`#${id}`);
    const fieldset = panel.querySelector("fieldset");
    const file = query("sound-reveal-file");
    const choose = query("sound-reveal-choose");
    const enabled = query("sound-reveal-enabled");
    const volume = query("sound-reveal-volume");
    const output = query("sound-reveal-volume-value");
    const test = query("sound-reveal-test");
    const remove = query("sound-reveal-remove");
    const status = query("sound-reveal-status");
    const availability = query("sound-availability");
    let available = false;
    let importing = false;
    let volumeDraft = null;
    let renderedGeneration = generation;

    function render() {
      if (renderedGeneration !== generation) {
        renderedGeneration = generation;
        volumeDraft = null;
      }
      fieldset.disabled = !available || importing;
      enabled.checked = config.reveal?.enabled === true;
      // Los eventos del reproductor no deben mover el control mientras se arrastra.
      volume.value = volumeDraft ?? Math.round((config.reveal?.volume ?? .8) * 100);
      output.value = `${volume.value} %`;
      volume.setAttribute("aria-valuetext", output.value);
      query("sound-reveal-filename").textContent = config.reveal?.asset?.name || "Sin sonido seleccionado";
      choose.textContent = config.reveal?.asset ? "Cambiar archivo" : "Elegir WAV o MP3";
      test.disabled = !available || importing || !current;
      test.textContent = playing ? "Detener" : "Probar";
      remove.disabled = !available || importing || !config.reveal?.asset;
      status.textContent = message;
      status.classList.toggle("is-error", failed);
      availability.hidden = available || importing;
      availability.textContent = GlobalSave.getStatus().state === "conflict"
        ? "Cargá el guardado global del disco para modificar los sonidos."
        : "Autorizá el acceso en Permisos Requeridos para configurar los sonidos globales.";
    }

    choose.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const chosen = file.files[0];
      file.value = "";
      if (!chosen || !available || importing) return;
      const format = /\.(wav|mp3)$/i.exec(chosen.name)?.[1].toLowerCase();
      if (!format) { announce("Elegí un archivo .wav o .mp3.", true); return; }
      if (!chosen.size || chosen.size > 20 * 1024 * 1024) { announce("El sonido debe tener contenido y ocupar hasta 20 MB.", true); return; }
      if (chosen.name.length > 160) { announce("Usá un nombre de archivo de hasta 160 caracteres.", true); return; }
      const token = generation;
      if (!GlobalSave.isReady()) return;
      importing = true;
      stop();
      setBusy(true);
      announce("Comprobando y guardando el sonido…");
      let candidate;
      try {
        candidate = await prepare(URL.createObjectURL(chosen));
        await GlobalSave.flush();
        if (token !== generation || !GlobalSave.isReady()) throw new Error("La biblioteca cambió. Volvé a elegir el sonido.");
        const asset = { id: crypto.randomUUID(), name: chosen.name, format, size: chosen.size };
        const stored = await EpisodeStorage.request(`${route(asset)}&name=${encodeURIComponent(chosen.name)}`, {
          method: "PUT", headers: { "Content-Type": format === "wav" ? "audio/wav" : "audio/mpeg" }, body: chosen,
        });
        revoke(stored.url);
        if (token !== generation || !GlobalSave.isReady()) throw new Error("La biblioteca cambió. El sonido no se asignó; volvé a intentarlo.");
        if (stored.id !== asset.id || stored.format !== format || stored.size !== chosen.size) throw new Error("No se pudo verificar el archivo guardado.");
        change({ asset });
        install(candidate);
        candidate = null;
        try {
          await GlobalSave.flush();
          if (token === generation) announce("Sonido guardado. Pulsá Probar para escucharlo.");
        } catch (error) {
          if (token === generation) announce(`Sonido seleccionado, pendiente de guardado. ${error.message}`, true);
        }
        if (token === generation) await window.Soundboard?.refreshFolder();
      } catch (error) {
        if (token === generation) announce(error.message, true);
      } finally {
        release(candidate);
        importing = false;
        setBusy(false);
        render();
      }
    });
    enabled.addEventListener("change", () => {
      if (!available || importing) return;
      change({ enabled: enabled.checked });
      if (!config.reveal.enabled) stop();
    });
    volume.addEventListener("input", () => {
      volumeDraft = Number(volume.value);
      output.value = `${volume.value} %`;
      volume.setAttribute("aria-valuetext", output.value);
      if (current) current.audio.volume = Number(volume.value) / 100;
    });
    volume.addEventListener("change", () => {
      const value = Number(volume.value) / 100;
      volumeDraft = null;
      if (available && !importing) change({ volume: value });
    });
    test.addEventListener("click", () => { if (playing) stop(); else play(true); });
    remove.addEventListener("click", () => {
      if (!available || importing) return;
      stop();
      release(current);
      current = null;
      change({ asset: null });
      announce("Sonido quitado para todos los episodios.");
    });
    listeners.add(render);
    render();
    return Object.freeze({ setAvailable(value) { available = Boolean(value); render(); } });
  }

  window.addEventListener("pagehide", stop);
  return Object.freeze({ register, startPanel, playReveal: () => play(), stop, state: () => clone(config) });
})();
