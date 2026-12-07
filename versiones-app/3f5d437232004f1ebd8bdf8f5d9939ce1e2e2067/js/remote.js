"use strict";

(() => {
  const protocol = "mundo-n-remote-v1";
  const token = location.hash.slice(1);
  const parent = window.opener;
  const connection = document.querySelector("#remote-connection");
  const grid = document.querySelector("#remote-sounds");
  const search = document.querySelector("#sound-search");
  const empty = document.querySelector("#sound-empty");
  const feedback = document.querySelector("#sound-feedback");
  const stopButton = document.querySelector("#stop-sounds");
  const media = new Map(), pending = new Map();
  let connected = false, ready = false, lastSeen = 0, sequence = 0;
  let items = [], currentId = null, playGeneration = 0;
  const clientId = crypto.randomUUID();
  const resultTypes = { "camera-command": "result", "instant-image-command": "instant-image-result", "scene-media-command": "scene-media-result" };
  const normalize = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
  const tabs = SoundboardTabs.create(document.querySelector("#sound-folders"), {
    panelId: "sound-folder-content",
    onChange() { renderSounds(); grid.scrollTop = 0; },
  });

  function send(type, extra = {}) {
    if (!parent || parent.closed) return false;
    try { parent.postMessage({ protocol, token, type, ...extra }, "*"); return true; }
    catch { return false; }
  }

  function announce(message, error = false) {
    feedback.textContent = message;
    feedback.classList.toggle("is-error", error);
  }

  function refreshPlaying() {
    grid.querySelectorAll("[data-sound-id]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.soundId === currentId));
    });
    stopButton.disabled = !currentId;
  }

  function stop() {
    playGeneration++;
    for (const item of media.values()) {
      item.audio.pause();
      try { item.audio.currentTime = 0; } catch { /* Sin metadatos todavía. */ }
    }
    currentId = null;
    refreshPlaying();
  }

  function release(item) {
    item.audio.pause();
    item.audio.removeAttribute("src");
    item.audio.load();
    URL.revokeObjectURL(item.url);
  }

  function play(id) {
    if (!connected || !ready) return;
    const entry = media.get(id);
    if (!entry) { announce("Este sonido no está disponible. Volvé a cargar su archivo en Opciones.", true); return; }
    stop();
    const generation = playGeneration;
    currentId = id;
    refreshPlaying();
    announce(`Reproduciendo: ${items.find(item => item.id === id)?.name || "sonido"}`);
    // La reproducción empieza en el propio clic de esta ventana, sin esperar mensajes.
    try {
      Promise.resolve(entry.audio.play()).catch(error => {
        if (generation !== playGeneration) return;
        currentId = null;
        refreshPlaying();
        announce(error.name === "NotAllowedError" ? "El navegador bloqueó el audio. Volvé a pulsar el sonido." : "No se pudo reproducir este sonido. Volvé a cargar su archivo.", true);
      });
    } catch { currentId = null; refreshPlaying(); announce("No se pudo reproducir este sonido.", true); }
  }

  function renderSounds() {
    const query = normalize(search.value.trim());
    const group = items.filter(item => tabs.includes(item));
    const visible = group.filter(item => normalize(item.name).includes(query));
    const previousScroll = grid.scrollTop;
    const focused = document.activeElement?.dataset.soundId;
    grid.replaceChildren(...visible.map(item => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sound-pad";
      button.dataset.soundId = item.id;
      button.disabled = !connected || !ready || !media.has(item.id);
      button.title = item.error || (item.asset ? item.name : `${item.name} · Falta cargar el archivo`);
      button.setAttribute("aria-pressed", String(currentId === item.id));
      const icon = document.createElement("span");
      icon.className = "sound-pad-icon"; icon.textContent = "▶"; icon.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.className = "sound-pad-label"; label.textContent = item.name;
      button.append(icon, label);
      button.addEventListener("click", () => play(item.id));
      return button;
    }));
    grid.scrollTop = previousScroll;
    if (focused) [...grid.children].find(button => button.dataset.soundId === focused)?.focus({ preventScroll: true });
    document.querySelector("#sound-count").textContent = query ? `${visible.length} / ${group.length}` : String(group.length);
    empty.hidden = visible.length > 0;
    empty.textContent = query ? "No hay sonidos con ese nombre en esta pestaña."
      : tabs.selected !== null ? "Esta carpeta todavía no tiene sonidos."
      : "Agregá tus sonidos en Opciones → Botonera de sonidos.";
  }

  function updateSounds(state) {
    ready = Boolean(state.ready);
    items = Array.isArray(state.items) ? state.items : [];
    for (const [id, entry] of media) {
      const item = items.find(item => item.id === id);
      if (!item || item.asset?.id !== entry.assetId || !item.available) {
        if (id === currentId) stop();
        release(entry); media.delete(id);
      }
    }
    for (const item of items) {
      if (media.has(item.id) || !item.available || !(item.blob instanceof Blob)) continue;
      const url = URL.createObjectURL(item.blob), audio = new Audio(url);
      audio.preload = "auto";
      const entry = { url, audio, assetId: item.asset.id };
      media.set(item.id, entry);
      audio.addEventListener("ended", () => { if (currentId === item.id) { currentId = null; refreshPlaying(); announce(""); } });
      audio.addEventListener("error", () => { if (currentId === item.id) { stop(); announce("No se pudo reproducir este archivo.", true); } });
    }
    // Los Blob quedan en los objetos de audio; no retener otra lista de copias.
    items = items.map(({ blob, ...item }) => item);
    tabs.update(items, Array.isArray(state.folders) ? state.folders : []);
    if (!ready) stop();
    renderSounds();
    if (!currentId) announce(state.message || "", Boolean(state.error));
  }

  function command(command, type = "camera-command") {
    if (!connected) return Promise.reject(new Error("La escena no está conectada. Abrí el control desde su icono."));
    const requestId = `${clientId}-${++sequence}`;
    return new Promise((resolve, reject) => {
      const timeout = type === "camera-command" ? 15000 : 180000;
      const timer = setTimeout(() => { pending.delete(requestId); reject(new Error("La escena tardó en responder. Revisá su conexión antes de reintentar.")); }, timeout);
      pending.set(requestId, { resolve, reject, timer, type });
      if (!send(type, { requestId, command })) {
        clearTimeout(timer); pending.delete(requestId);
        reject(new Error("No se pudo contactar con la escena. Volvé a abrir el control desde su icono."));
      }
    });
  }
  const cameras = RemoteCameraPanel.start(document.querySelector("#remote-cameras"), { send: command });
  const powerfulEffects = RemoteCameraPanel.start(document.querySelector("#remote-powerful-effects"), { send: command, powerful: true });
  const certificates = RemoteImagePanel.start(document.querySelector("#remote-certificates"), {
    category: "certificates", send: command, editorMount: document.querySelector("#remote-custom-certificate"),
  });
  const images = RemoteImagePanel.start(document.querySelector("#remote-images"), { category: "my-images", send: command });
  const screenAnimations = RemoteScreenAnimations.start(document.querySelector("#remote-screen-animations"), { send: command });
  function updateCameras(state) {
    cameras.update(state);
    powerfulEffects.update(state);
    certificates.update(state);
    images.update(state);
    screenAnimations.update(state);
  }
  const navigation = RemoteTabs.start(document.querySelector(".remote-tabs"));
  const instantImage = InstantImagePanel.start(document.querySelector("#remote-instant-image"), { send: value => command(value, "instant-image-command") });
  const sceneMedia = window.RemoteSceneMedia?.start(document.querySelector("#remote-panel-scene-media"), {
    setEnabled: value => navigation.setEnabled(document.querySelector("#remote-tab-scene-media"), value),
    send: value => command(value, "scene-media-command"),
  });

  function setConnected(value) {
    const changed = connected !== value;
    connected = value;
    connection.dataset.state = value ? "connected" : "disconnected";
    connection.textContent = value ? "● Conectado a la escena" : "Escena desconectada · Abrí el control desde el icono junto a la tuerca.";
    cameras.setConnected(value);
    powerfulEffects.setConnected(value);
    certificates.setConnected(value);
    images.setConnected(value);
    screenAnimations.setConnected(value);
    instantImage.setConnected(value);
    sceneMedia?.setConnected(value);
    if (!value) {
      stop();
      for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error("Se perdió la conexión con la escena.")); }
      pending.clear();
    }
    if (changed) renderSounds();
  }

  window.addEventListener("message", event => {
    const data = event.data;
    if (event.source !== parent || !data || data.protocol !== protocol || data.token !== token) return;
    lastSeen = Date.now();
    if (["welcome", "pong", "ping"].includes(data.type)) {
      setConnected(true);
      if (data.type === "ping") send("hello");
    } else if (data.type === "cameras") updateCameras(data.state);
    else if (data.type === "select-tab") {
      if (navigation.selectById(`remote-tab-${data.tab}`)) send("tab-selected", { tab: data.tab });
    }
    else if (data.type === "instant-image") instantImage.update(data.state);
    else if (data.type === "scene-media") sceneMedia?.update(data.state);
    else if (data.type === "sounds") updateSounds(data.state);
    else if (data.type === "sound-error") announce(data.message, true);
    else if (data.type === "disconnect") {
      setConnected(false);
      send("hello");
    }
    else if (Object.values(resultTypes).includes(data.type)) {
      const request = pending.get(data.requestId);
      if (!request) return;
      if (resultTypes[request.type] !== data.type) return;
      clearTimeout(request.timer); pending.delete(data.requestId);
      if (data.ok) { if (data.type === "result") updateCameras(data.state); request.resolve(data.state); }
      else request.reject(new Error(data.message));
    }
  });
  search.addEventListener("input", () => { renderSounds(); grid.scrollTop = 0; });
  stopButton.addEventListener("click", () => { stop(); announce(""); });
  window.addEventListener("pagehide", () => { stop(); media.forEach(release); media.clear(); });
  setConnected(false);
  send("hello");
  setInterval(() => {
    if (!parent || parent.closed || Date.now() - lastSeen > 7000) setConnected(false);
    send(connected ? "heartbeat" : "hello");
  }, 2000);
})();
