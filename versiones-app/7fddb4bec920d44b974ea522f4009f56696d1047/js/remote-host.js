"use strict";

// La escena es la única dueña del estado y del acceso a archivos. La ventana
// auxiliar recibe datos y envía acciones acotadas; nunca abre otro guardado.
window.RemoteControl = (() => {
  const protocol = "mundo-n-remote-v1";
  const shortcuts = [
    ["sounds", "Sonidos", '<path d="M9 18V6l11-3v12M9 10l11-3"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/>'],
    ["cameras", "Cámaras", '<rect x="2.5" y="5.5" width="13" height="13" rx="2.5"/><path d="m15.5 10 6-3.5v11L15.5 14Z"/>'],
    ["powerful", "Efectos potentes", '<path d="M14.5 2 4 14h7l-1.5 8L21 9h-8Z"/>'],
    ["animations", "Animaciones", '<path d="m3 7 16.5-4 1 4L4 11ZM7 6l3 3m4-5 3 3M4 11h16v9H4Z"/><path d="m10.5 13.5 4 2-4 2Z"/>'],
    ["certificates", "Certificados", '<path d="M11 19H3V4h18v6M7 8h10M7 12h4"/><circle cx="17" cy="14" r="3.5"/><path d="m14.5 16.6-.5 5 3-1.6 3 1.6-.5-5"/>'],
    ["images", "Imágenes", '<rect x="6" y="3" width="15" height="15" rx="2"/><path d="M3 7v12a2 2 0 0 0 2 2h12M6 15l4-4 3 3 3-4 5 5"/><circle cx="16.5" cy="7.5" r="1.25"/>'],
    ["instant", "Imagen instantánea", '<path d="M8 6l1.5-3h5L16 6h4a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 17h-2M6 17H4a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 4 6Z"/><circle cx="12" cy="10.5" r="2.5"/><path d="M7.5 15h9v6h-9Z"/>'],
    ["scene-media", "Multimedia", '<rect x="2" y="3.5" width="20" height="14" rx="2"/><path d="m10 7 5.5 3.5L10 14ZM12 17.5v3M8 21h8"/>'],
  ];
  let started = false, remote = null, button = null, connected = false;
  // La ventana puede seguir cargando. Su saludo reenvía el último atajo hasta que lo confirma.
  let requestedTab = null, mediaShortcut = null;
  let token = "", soundGeneration = 0, cameraTimer = null;
  let lastSeen = 0;
  let lastSoundKey = "";

  function send(type, extra = {}) {
    if (!remote || remote.closed) return false;
    try { remote.postMessage({ protocol, token, type, ...extra }, "*"); return true; }
    catch { return false; }
  }

  function mark(state) {
    connected = state === "connected";
    if (!button) return;
    button.dataset.state = state;
    const label = state === "blocked"
      ? "Abrir control remoto · El navegador bloqueó la ventana"
      : state === "connected" ? "Mostrar control remoto" : "Abrir control remoto";
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  function sendCameras() {
    if (connected) send("cameras", { state: RemoteCameras.getState() });
  }

  function sendInstantImage() {
    if (connected) send("instant-image", { state: InstantImage.getState() });
  }

  function sendSceneMedia(state = SceneMedia.getRemoteState()) {
    mediaShortcut.hidden = !state.enabled;
    if (!state.enabled && requestedTab === "scene-media") requestedTab = null;
    if (connected) send("scene-media", { state });
  }

  function scheduleCameras() {
    if (cameraTimer !== null) return;
    cameraTimer = setTimeout(() => { cameraTimer = null; sendCameras(); }, 60);
  }

  async function sendSounds(force = false) {
    if (!connected) return;
    const info = Soundboard.getState();
    const key = JSON.stringify([info.ready, info.revision, info.importing, info.message, info.error]);
    if (!force && key === lastSoundKey) return;
    lastSoundKey = key;
    const generation = ++soundGeneration;
    try {
      const state = await Soundboard.getRemoteState();
      if (generation === soundGeneration && connected) send("sounds", { state });
    } catch (error) {
      lastSoundKey = "";
      if (generation === soundGeneration) send("sound-error", { message: error.message || "No se pudo cargar la botonera." });
    }
  }

  function open(tab = null) {
    if (remote && !remote.closed) {
      if (tab) requestedTab = tab;
      remote.focus();
      if (tab && connected) send("select-tab", { tab });
      else send("ping");
      return remote;
    }
    requestedTab = tab;
    const url = new URL("remote.html", document.baseURI);
    url.hash = token;
    try {
      remote = window.open(url.href, `${window.name}-control`, "popup,width=460,height=740,resizable=yes,scrollbars=yes");
    } catch { remote = null; }
    if (!remote) requestedTab = null;
    mark(remote ? "opening" : "blocked");
    if (remote) remote.focus();
    return remote;
  }

  async function receive(event) {
    const data = event.data;
    if (!data || data.protocol !== protocol || data.token !== token || !event.source || event.source === window) return;
    // Al recargar la escena, el control conserva su opener y la clave efímera.
    // Un saludo o latido con esa clave recupera la referencia aunque el aviso
    // de desconexión de pagehide no haya alcanzado a salir antes de recargar.
    if ((!remote || remote.closed) && ["hello", "heartbeat"].includes(data.type)) remote = event.source;
    if (event.source !== remote) return;
    lastSeen = Date.now();
    if (data.type === "hello") {
      mark("connected");
      send("welcome");
      sendCameras();
      sendInstantImage();
      sendSceneMedia();
      if (requestedTab) send("select-tab", { tab: requestedTab });
      void sendSounds(true);
    } else if (data.type === "tab-selected") {
      if (data.tab === requestedTab) requestedTab = null;
    } else if (data.type === "heartbeat") {
      if (!connected) { mark("connected"); sendCameras(); sendInstantImage(); sendSceneMedia(); void sendSounds(true); }
      send("pong");
    } else if (["instant-image-command", "scene-media-command"].includes(data.type) && connected) {
      if (typeof data.requestId !== "string" || data.requestId.length > 100) return;
      const destination = remote;
      const multimedia = data.type === "scene-media-command";
      const response = multimedia ? "scene-media-result" : "instant-image-result";
      try {
        const state = await (multimedia ? SceneMedia : InstantImage).execute(data.command);
        if (remote === destination) send(response, { requestId: data.requestId, ok: true, state });
      } catch (error) {
        if (remote === destination) send(response, { requestId: data.requestId, ok: false, message: error.message || "No se pudo aplicar el cambio." });
      }
    } else if (data.type === "camera-command" && connected) {
      if (typeof data.requestId !== "string" || data.requestId.length > 100) return;
      const destination = remote;
      try {
        const state = await RemoteCameras.execute(data.command);
        if (remote === destination) send("result", { requestId: data.requestId, ok: true, state });
      } catch (error) {
        if (remote === destination) send("result", { requestId: data.requestId, ok: false, message: error.message || "No se pudo aplicar el cambio." });
      }
    }
  }

  function start() {
    if (started) return;
    started = true;
    // window.name se conserva al recargar; no es una preferencia ni estado del episodio.
    if (!/^mundo-n-scene-[a-f0-9-]{36}$/.test(window.name)) window.name = `mundo-n-scene-${crypto.randomUUID()}`;
    token = window.name.slice("mundo-n-scene-".length);
    button = document.createElement("button");
    button.type = "button";
    button.id = "remote-open-button";
    button.className = "episode-settings-button remote-open-button";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.5"/><path d="M10 12h4M10 16h.01M14 16h.01M10 19h.01M14 19h.01"/></svg>';
    const toolbar = document.querySelector(".scene-shortcuts");
    toolbar.append(button);
    button.addEventListener("click", () => open());
    mark("closed");
    const tabShortcuts = document.createElement("div");
    tabShortcuts.className = "remote-tab-shortcuts";
    toolbar.append(tabShortcuts);
    for (const [tab, label, drawing] of shortcuts) {
      const shortcut = document.createElement("button");
      shortcut.type = "button";
      shortcut.className = "episode-settings-button remote-tab-shortcut";
      shortcut.dataset.remoteTab = tab;
      shortcut.title = label;
      shortcut.setAttribute("aria-label", label);
      shortcut.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round">${drawing}</svg>`;
      shortcut.addEventListener("click", () => open(tab));
      tabShortcuts.append(shortcut);
      if (tab === "scene-media") mediaShortcut = shortcut;
    }
    sendSceneMedia();
    window.addEventListener("message", receive);
    Soundboard.subscribe(() => { void sendSounds(); });
    GlobalSave.subscribe(() => { setTimeout(() => { void sendSounds(); }, 0); });
    RemoteCameras.subscribe(scheduleCameras);
    InstantImage.subscribe(sendInstantImage);
    SceneMedia.subscribe(sendSceneMedia);
    window.addEventListener("pagehide", () => { send("disconnect"); connected = false; soundGeneration++; });
    window.addEventListener("pageshow", event => { if (event.persisted) send("ping"); });
    setInterval(() => {
      if (connected && (!remote || remote.closed || Date.now() - lastSeen > 9000)) {
        mark("closed");
        window.ScreenAnimations?.cancel();
      }
    }, 2500);
  }
  return Object.freeze({ start, open });
})();
