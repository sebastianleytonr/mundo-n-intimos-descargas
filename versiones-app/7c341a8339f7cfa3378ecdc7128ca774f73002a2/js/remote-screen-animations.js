"use strict";

// El audio arranca en el clic de esta ventana y se alinea con el inicio que
// confirma la escena. No se necesita activar audio en ninguna cámara.
window.RemoteScreenAnimations = (() => {
  const screenCards = window.ScreenAnimationCatalog;
  const cameraCards = window.CameraAnimationCatalog;
  const cameraIds = [1, 2, 3, 4, 5, 6];
  const seconds = card => (card.duration / 1000).toLocaleString("es-UY", { maximumFractionDigits: 2 });
  // Los registros anteriores al historial disponible comparten una fecha aproximada.
  const firstKnownDate = "2026-12-04T02:08:46-03:00";
  // Las fechas del catálogo usan el mismo formato ISO y zona horaria.
  const cardsByCreation = [...screenCards, ...cameraCards].sort((a, b) =>
    (b.createdAt || firstKnownDate).localeCompare(a.createdAt || firstKnownDate));
  const normalizeSearch = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
  const pathNotice = (...urls) => urls.some(url => url && window.AnimationAssets?.exceedsWindowsFilePath(url))
    ? window.AnimationAssets.longPathMessage : "";

  function cardMarkup(card) {
    const { id, label, emblem } = card;
    const onCamera = cameraCards.includes(card);
    const scope = `${seconds(card)} s · ${onCamera ? "Sobre una cámara" : "Pantalla completa"}`;
    const actions = onCamera
      ? `<button type="button" class="remote-camera-choice" data-animation-picker="${id}" aria-controls="animation-cameras-${id}" aria-expanded="false">▶</button>`
      : `<button type="button" class="remote-camera-choice" data-screen-animation="play">▶</button>
         <button type="button" class="remote-camera-choice" data-screen-animation="stop" title="Detener animación y audio" hidden>■</button>`;
    const cameras = onCamera ? `<div class="animation-streamers" id="animation-cameras-${id}" role="group" aria-label="Elegir cámara" hidden>
      ${cameraIds.map(cameraId => `<div class="animation-streamer" data-animation-destination="${cameraId}" hidden><button class="remote-camera-choice" type="button" data-animation-camera="${cameraId}"></button>
        <button class="remote-camera-choice animation-camera-stop" type="button" data-animation-camera-stop="${cameraId}" title="Detener en esta cámara">■</button></div>`).join("")}</div>` : "";
    return `<section class="screen-animation-card" data-animation-card="${id}">
      <div class="screen-animation-emblem" aria-hidden="true">${emblem}</div>
      <div class="animation-card-body">
        <div class="animation-card-header">
          <h3 class="animation-name-heading"><span data-animation-label="${id}">${label}</span>
            <button type="button" class="animation-name-pencil" data-animation-pencil="${id}" title="Renombrar" aria-label="Renombrar ${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z"/></svg></button>
            <span class="animation-scope">${scope}</span></h3>
          <div class="screen-animation-actions">${actions}</div>
        </div>
        <form class="animation-name-editor" data-animation-rename="${id}" hidden><label class="visually-hidden" for="animation-name-${id}">Nombre de la animación</label><input id="animation-name-${id}" data-animation-name="${id}" type="text" maxlength="80" autocomplete="off"/><button class="remote-camera-choice" data-animation-name-ok="${id}" type="submit">OK</button><button class="remote-camera-choice" data-animation-name-cancel="${id}" type="button">Cancelar</button></form>
        <p class="animation-name-feedback" data-animation-name-feedback="${id}" role="status" aria-live="polite" hidden></p>
        ${cameras}
        <p class="remote-camera-feedback" ${onCamera ? "data-camera-animation-feedback" : "data-screen-feedback"}="${id}" role="status" aria-live="polite"></p>
      </div></section>`;
  }
  function start(container, { send }) {
    let snapshot = null, connected = false, current = null;
    let openPicker = null;
    const editors = [], cameraRows = [], cameraSounds = new Map();
    container.innerHTML = `<label class="search-label" for="animation-search">Buscar animación</label>
      <input id="animation-search" type="search" placeholder="Escribí parte del nombre…" autocomplete="off" />
      <p class="remote-camera-notice" role="status"></p>
      <p id="animation-search-status" class="feedback" role="status"></p>
      ${cardsByCreation.map(cardMarkup).join("")}
      <p class="camera-intro">Para transmitir las animaciones con sonido, incluí el audio de este control remoto en la captura.</p>`;
    const notice = container.querySelector(".remote-camera-notice");
    const search = container.querySelector("#animation-search");
    const searchStatus = container.querySelector("#animation-search-status");
    const screenRows = screenCards.map(card => {
      const scope = `[data-animation-card="${card.id}"]`;
      return { card, error: "", play: container.querySelector(`${scope} [data-screen-animation="play"]`),
        stop: container.querySelector(`${scope} [data-screen-animation="stop"]`), feedback: container.querySelector(`[data-screen-feedback="${card.id}"]`) };
    });
    const labelFor = (id, fallback) => [...(snapshot?.animations || []), ...(snapshot?.screenAnimations || [])].find(item => item.id === id)?.label || fallback;

    function closePicker(restoreFocus = false) {
      if (!openPicker) return;
      const { button, group } = openPicker;
      openPicker = null;
      group.hidden = true;
      button.setAttribute("aria-expanded", "false");
      if (restoreFocus) button.focus({ preventScroll: true });
    }
    const pickers = cameraCards.map(card => {
      const button = container.querySelector(`[data-animation-picker="${card.id}"]`);
      const group = container.querySelector(`#animation-cameras-${card.id}`);
      const picker = { card, button, group };
      button.addEventListener("click", () => {
        const expand = openPicker !== picker;
        closePicker();
        if (expand && !button.disabled) {
          openPicker = picker;
          group.hidden = false;
          button.setAttribute("aria-expanded", "true");
        }
      });
      return picker;
    });
    container.addEventListener("keydown", event => {
      if (event.target !== search && event.key === "Escape" && !event.defaultPrevented && openPicker) {
        event.preventDefault();
        closePicker(true);
      }
    });

    function nameEditor(id, fallback) {
      const element = container.querySelector(`[data-animation-card="${id}"]`);
      const title = container.querySelector(`[data-animation-label="${id}"]`);
      const pencil = container.querySelector(`[data-animation-pencil="${id}"]`);
      const form = container.querySelector(`[data-animation-rename="${id}"]`);
      const input = container.querySelector(`[data-animation-name="${id}"]`);
      const ok = container.querySelector(`[data-animation-name-ok="${id}"]`);
      const cancel = container.querySelector(`[data-animation-name-cancel="${id}"]`);
      const message = container.querySelector(`[data-animation-name-feedback="${id}"]`);
      let pending = false;
      function update() {
        title.textContent = labelFor(id, fallback);
        pencil.setAttribute("aria-label", `Renombrar ${title.textContent}`);
        pencil.disabled = ok.disabled = !connected || !snapshot?.ready || pending;
        input.readOnly = !connected || !snapshot?.ready || pending;
        cancel.disabled = pending;
        form.setAttribute("aria-busy", String(pending));
      }
      function close() {
        form.hidden = true;
        message.hidden = true;
        if (!element.hidden && !pencil.disabled) pencil.focus({ preventScroll: true });
      }
      pencil.addEventListener("click", () => {
        if (pencil.disabled) return;
        closePicker();
        input.value = labelFor(id, fallback); form.hidden = false; message.hidden = true;
        input.focus(); input.select();
      });
      cancel.addEventListener("click", () => { if (!pending) close(); });
      form.addEventListener("keydown", event => {
        if (event.key === "Escape") { event.preventDefault(); if (!pending) close(); }
      });
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (pending || !connected || !snapshot?.ready) return;
        const value = input.value.trim().normalize("NFC");
        if (!value || value.length > 80 || /[\u0000-\u001f\u007f]/.test(value)) {
          message.textContent = "Escribí un nombre de entre 1 y 80 caracteres, sin saltos de línea."; message.hidden = false; input.focus(); return;
        }
        pending = true; message.hidden = true; update();
        Promise.resolve().then(() => send({ type: "animation-rename", animationId: id, value })).then(result => {
          if (result) snapshot = result;
          pending = false; status(); close();
        }).catch(reason => {
          message.textContent = reason?.message || "No se pudo guardar el nombre. Volvé a intentarlo."; message.hidden = false;
        }).finally(() => { pending = false; status(); });
      });
      return { id, element, title, update };
    }
    editors.push(...cardsByCreation.map(card => nameEditor(card.id, card.label)));

    function filterCards() {
      const query = normalizeSearch(search.value.trim());
      let found = false;
      for (const { id, element, title } of editors) {
        const matches = !query || normalizeSearch(title.textContent).includes(query);
        if (!matches && !element.hidden) {
          if (document.activeElement && element.contains(document.activeElement)) search.focus({ preventScroll: true });
          if (openPicker?.card.id === id) closePicker();
        }
        element.hidden = !matches;
        found ||= matches;
      }
      const message = found || !query ? "" : "No hay animaciones con ese nombre.";
      if (searchStatus.textContent !== message) searchStatus.textContent = message;
    }
    search.addEventListener("input", filterCards);

    pickers.forEach(({ card, button }) => cameraIds.forEach(id => {
      const scope = `[data-animation-card="${card.id}"]`;
      const row = { id, card, button, pending: 0, error: "", target: container.querySelector(`${scope} [data-animation-destination="${id}"]`),
        play: container.querySelector(`${scope} [data-animation-camera="${id}"]`), stop: container.querySelector(`${scope} [data-animation-camera-stop="${id}"]`) };
      function action(type) {
        if (row.play.disabled) return;
        closePicker(true);
        if (type === "animation" && pathNotice(card.video)) {
          row.error = window.AnimationAssets.longPathMessage;
          status();
          return;
        }
        silenceCamera(id);
        row.pending++; row.error = "";
        const sound = type === "animation" && card.sound ? prepareCameraSound(row) : null;
        status();
        Promise.resolve().then(() => send({ type, cameraId: id, ...(type === "animation" ? { value: card.id } : {}) })).then(value => {
          if (sound && cameraSounds.get(id) === sound) return alignCameraSound(row, sound, value);
        }).catch(reason => {
          if (sound && cameraSounds.get(id) === sound) silenceCamera(id);
          row.error = reason?.message || "No se pudo aplicar la animación. Volvé a intentarlo.";
        }).finally(() => { row.pending--; status(); });
      }
      row.play.addEventListener("click", () => action("animation"));
      row.stop.addEventListener("click", () => action("animation-stop"));
      cameraRows.push(row);
    }));

    function releaseAudio(audio) {
      audio.pause(); audio.removeAttribute("src"); audio.load();
    }

    function silenceCamera(id) {
      const sound = cameraSounds.get(id);
      if (!sound) return;
      cameraSounds.delete(id);
      clearTimeout(sound.timer);
      releaseAudio(sound.audio);
    }
    function silenceCameras() { [...cameraSounds.keys()].forEach(silenceCamera); }

    function prepareCameraSound(row) {
      const audio = new Audio(row.card.sound);
      audio.preload = "auto"; audio.volume = 0; audio.loop = true;
      const sound = { audio, pending: true, instanceId: null, timer: null, ready: null };
      cameraSounds.set(row.id, sound);
      const fail = reason => {
        if (cameraSounds.get(row.id) !== sound) return;
        silenceCamera(row.id);
        row.error = pathNotice(row.card.sound) || (reason?.name === "NotAllowedError"
          ? `El navegador bloqueó ${row.card.soundLabel}. Volvé a elegir la cámara para reintentar.`
          : `Error al abrir ${row.card.soundLabel}. Conservá la carpeta assets y volvé a elegir la cámara.`);
        status();
      };
      audio.addEventListener("error", fail);
      audio.addEventListener("ended", () => { if (cameraSounds.get(row.id) === sound) silenceCamera(row.id); });
      // Desbloquear en el clic, en silencio; las cámaras siguen silenciadas.
      try { sound.ready = Promise.resolve(audio.play()).then(() => true, reason => { fail(reason); return false; }); }
      catch (reason) { fail(reason); sound.ready = Promise.resolve(false); }
      if (cameraSounds.get(row.id) === sound) sound.timer = setTimeout(() => fail(), 15000);
      return sound;
    }

    async function alignCameraSound(row, sound, value) {
      if (!await sound.ready || cameraSounds.get(row.id) !== sound) return;
      const state = value?.cameras?.find(camera => camera.id === row.id)?.animation;
      if (!connected || !value?.ready || state?.selected !== row.card.id || state?.status !== "playing") { silenceCamera(row.id); return; }
      sound.instanceId = state.instanceId; sound.pending = false;
      const elapsed = Math.max(0, Date.now() - state.startedAt);
      const duration = state.duration ?? row.card.duration;
      if (elapsed >= duration) { silenceCamera(row.id); return; }
      try { sound.audio.currentTime = elapsed / 1000; sound.audio.loop = false; }
      catch { silenceCamera(row.id); row.error = `Error al sincronizar ${row.card.soundLabel}. Volvé a elegir la cámara.`; status(); return; }
      clearTimeout(sound.timer);
      sound.audio.volume = .78;
      sound.timer = setTimeout(() => { if (cameraSounds.get(row.id) === sound) silenceCamera(row.id); }, duration - elapsed);
    }

    function silence() {
      if (!current) return;
      const { audio, danceAudio, timer } = current;
      current = null;
      clearTimeout(timer);
      if (audio) releaseAudio(audio);
      if (danceAudio) releaseAudio(danceAudio);
    }

    function status() {
      const state = snapshot?.screenAnimation;
      const unavailable = !connected || !snapshot?.ready;
      if (unavailable) closePicker();
      notice.textContent = !connected ? "La escena está desconectada. Abrí el control desde la ventana principal." : snapshot?.message || "";
      notice.hidden = !notice.textContent;
      screenRows.forEach(({ card, play, stop, feedback, error }) => {
        const label = labelFor(card.id, card.label);
        const playing = state?.status === "playing" && state.selected === card.id;
        const pending = current?.id === card.id && current.pending;
        play.title = `Reproducir ${label}`;
        play.setAttribute("aria-label", play.title);
        play.disabled = unavailable;
        stop.setAttribute("aria-label", `Detener ${label} y su audio`);
        stop.disabled = unavailable || (current?.id || state?.selected) !== card.id;
        stop.hidden = stop.disabled;
        play.setAttribute("aria-pressed", String(playing));
        feedback.textContent = error || (pending ? "Preparando animación y audio…" : playing ? `${label} en curso.` : "");
        feedback.classList.toggle("is-error", Boolean(error));
      });
      container.setAttribute("aria-busy", String(Boolean(current?.pending)));
      editors.forEach(editor => editor.update());
      filterCards();
      cameraRows.forEach(row => {
        const camera = snapshot?.cameras?.find(item => item.id === row.id);
        row.target.hidden = !camera;
        if (!camera && [row.play, row.stop].includes(document.activeElement)) row.button.focus({ preventScroll: true });
        if (!camera) row.error = "";
        const name = camera?.name || (row.id === 6 ? "HOST" : `STREAMER 0${row.id}`);
        const active = camera?.animation?.selected === row.card.id;
        row.play.textContent = name;
        row.play.setAttribute("aria-label", `Reproducir ${labelFor(row.card.id, row.card.label)} en ${name}`);
        row.play.setAttribute("aria-pressed", String(active));
        row.stop.setAttribute("aria-label", `Detener animación en ${name}`);
        row.play.disabled = !connected || !snapshot?.ready || !camera;
        row.stop.disabled = row.play.disabled || !active;
      });
      pickers.forEach(({ card, button }) => {
        const rows = cameraRows.filter(row => row.card === card && !row.target.hidden);
        button.disabled = rows.every(row => row.play.disabled);
        button.title = `Elegir cámara para ${labelFor(card.id, card.label)}`;
        button.setAttribute("aria-label", button.title);
        const playing = rows.filter(row => snapshot?.cameras?.find(camera => camera.id === row.id)?.animation?.selected === card.id).map(row => row.play.textContent);
        const cameraError = rows.find(row => row.error)?.error;
        const cameraFeedback = container.querySelector(`[data-camera-animation-feedback="${card.id}"]`);
        cameraFeedback.textContent = cameraError || (rows.some(row => row.pending) ? "Aplicando…" : playing.length ? `En cámara: ${playing.join(", ")}` : "");
        cameraFeedback.classList.toggle("is-error", Boolean(cameraError));
      });
    }

    function reconcile() {
      if (current && (!connected || !snapshot?.ready || (!current.pending && snapshot?.screenAnimation?.instanceId !== current.instanceId))) silence();
      if (current && !current.pending) current.syncSceneSound?.(snapshot.screenAnimation);
      cameraSounds.forEach((sound, id) => {
        const camera = snapshot?.cameras?.find(camera => camera.id === id);
        if (!connected || !snapshot?.ready || !camera || (!sound.pending && camera.animation?.instanceId !== sound.instanceId)) silenceCamera(id);
      });
      status();
    }

    function playScreen(row) {
      if (!connected || !snapshot?.ready) return;
      closePicker();
      const { card } = row;
      const unavailable = pathNotice(card.video, card.image, card.background, card.danceSound, ...Object.values(card.images || {}),
        card.optionalSoundLabel ? null : card.sound);
      if (unavailable) { row.error = unavailable; status(); return; }
      silence(); row.error = "";
      const adjustAudioClock = card.video || card.syncSound;
      const audio = new Audio(card.sound);
      const danceAudio = card.danceSound ? new Audio(card.danceSound) : null;
      const tracks = [{ media: audio, clock: card.soundFromVideo ? "videoStartedAt" : "startedAt" }];
      if (danceAudio) tracks.push({ media: danceAudio, clock: "danceStartedAt" });
      const entry = { id: card.id, audio, danceAudio, pending: true, instanceId: null, timer: null };
      current = entry; status();
      for (const { media, clock } of tracks) {
        media.preload = "auto"; media.volume = 0; media.loop = true;
        if (!adjustAudioClock) continue;
        // El dispositivo de audio puede tardar en arrancar. Alinear suavemente
        // los dos relojes durante la música evita saltos y conserva su tono.
        media.preservesPitch = true;
        media.addEventListener("timeupdate", () => {
          const scene = snapshot?.screenAnimation;
          if (current !== entry || entry.pending || scene?.instanceId !== entry.instanceId || media.paused || media.seeking) return;
          const startedAt = scene[clock];
          if (!Number.isFinite(startedAt)) return;
          const drift = (Date.now() - startedAt) / 1000 - media.currentTime;
          const rate = Math.abs(drift) < .025 ? 1 : 1 + Math.max(-.07, Math.min(.07, drift));
          if (Math.abs(rate - media.playbackRate) > .005) media.playbackRate = rate;
        });
      }
      const fail = reason => {
        if (current !== entry) return;
        silence();
        row.error = reason?.name === "NotAllowedError" ? "El navegador bloqueó el audio. Volvé a pulsar la animación." : reason?.message || "No se pudo iniciar la animación con audio. Conservá la carpeta assets y volvé a intentarlo.";
        // Retirar también la imagen si el sonido falla durante la reproducción.
        Promise.resolve(send({ type: "screen-animation-stop" })).catch(() => {});
        status();
      };
      const audioFailure = reason => {
        if (current !== entry || !entry.audio) return;
        if (!card.optionalSoundLabel) { fail(reason); return; }
        row.error = pathNotice(card.sound) || (reason?.name === "NotAllowedError"
          ? `El navegador bloqueó ${card.optionalSoundLabel}. Volvé a pulsar la animación para reintentar.`
          : `Error al abrir ${card.optionalSoundLabel}. Conservá la carpeta assets y volvé a intentarlo.`);
        entry.audio = null;
        releaseAudio(audio);
        if (!entry.pending) silence();
        status();
      };
      if (card.soundFromVideo) {
        entry.syncSceneSound = state => {
          for (const track of tracks) {
            const startedAt = state[track.clock] ?? null;
            if (startedAt === track.lastStart) continue;
            track.lastStart = startedAt;
            const { media } = track;
            media.volume = 0;
            media.loop = false;
            if (!Number.isFinite(startedAt)) { media.pause(); continue; }
            const offset = Math.max(0, Date.now() - startedAt) / 1000;
            if (Number.isFinite(media.duration) && offset >= media.duration) { media.pause(); continue; }
            try {
              media.currentTime = offset;
              media.playbackRate = 1;
              media.volume = card.volume ?? .72;
              Promise.resolve(media.play()).catch(reason => { if (track.lastStart === startedAt) audioFailure(reason); });
            } catch (reason) { audioFailure(reason); return; }
          }
        };
      }
      entry.timer = setTimeout(() => fail(new Error("La escena tardó en responder. Volvé a intentarlo.")), 15000);
      // Desbloquear cada pista en el mismo clic. El reloj de la escena indica cuándo se escucha.
      const soundReady = Promise.all(tracks.map(({ media }) => {
        media.addEventListener("error", () => audioFailure(new Error("No se pudo abrir el audio de la animación. Conservá la carpeta assets junto a index.html y volvé a intentarlo.")));
        try { return Promise.resolve(media.play()).catch(audioFailure); } catch (reason) { audioFailure(reason); }
      }));
      // Los besitos son opcionales. La escena puede empezar mientras se abre el WAV.
      Promise.resolve(card.optionalSoundLabel ? undefined : soundReady).then(async () => {
        if (current !== entry) return;
        const value = await send({ type: "screen-animation", value: card.id });
        if (current !== entry) return;
        snapshot = value;
        const state = value.screenAnimation;
        if (!value.ready || state?.status !== "playing" || state.selected !== card.id) { silence(); status(); return; }
        entry.instanceId = state.instanceId; entry.pending = false;
        clearTimeout(entry.timer);
        if (entry.syncSceneSound) {
          entry.syncSceneSound(state);
          status();
          return;
        }
        const elapsed = Math.max(0, Date.now() - state.startedAt);
        if (!entry.audio || elapsed >= card.duration) { silence(); status(); return; }
        entry.timer = setTimeout(() => { if (current === entry) { silence(); status(); } }, card.duration - elapsed);
        status();
        await soundReady;
        if (current !== entry || !entry.audio) return;
        const offset = Math.max(0, Date.now() - state.startedAt);
        if (offset >= card.duration) { silence(); status(); return; }
        try {
          const targetTime = offset / 1000;
          // Si la animación y la pista ya están cerca, conservar el búfer de audio.
          // timeupdate corrige el pequeño desfase sin interrumpir la primera frase.
          if (!adjustAudioClock || Math.abs(audio.currentTime - targetTime) > .08) audio.currentTime = targetTime;
          audio.loop = false;
          audio.volume = card.volume ?? .72;
        }
        catch (reason) { audioFailure(reason); }
      }).catch(fail);
    }
    screenRows.forEach(row => {
      row.play.addEventListener("click", () => playScreen(row));
      row.stop.addEventListener("click", () => {
        closePicker();
        if (document.activeElement === row.stop) row.play.focus({ preventScroll: true });
        silence(); row.error = ""; status();
        Promise.resolve(send({ type: "screen-animation-stop" })).catch(reason => { row.error = reason.message; }).finally(status);
      });
    });
    window.addEventListener("pagehide", () => {
      silence();
      const activeCameras = new Set(cameraSounds.keys());
      for (const camera of snapshot?.cameras || []) if (camera.animation?.selected) activeCameras.add(camera.id);
      for (const row of cameraRows) if (row.pending) activeCameras.add(row.id);
      silenceCameras();
      if (connected) activeCameras.forEach(cameraId => Promise.resolve(send({ type: "animation-stop", cameraId })).catch(() => {}));
      if (connected) Promise.resolve(send({ type: "screen-animation-stop" })).catch(() => {});
    });
    status();
    return Object.freeze({ update(value) { snapshot = value; reconcile(); },
      setConnected(value) { connected = Boolean(value); if (!connected) { silence(); silenceCameras(); } reconcile(); },
    });
  }
  return Object.freeze({ start });
})();
