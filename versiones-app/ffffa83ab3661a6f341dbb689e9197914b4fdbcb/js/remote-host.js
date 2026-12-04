"use strict";

// La escena es la única dueña del estado y del acceso a archivos. La ventana
// auxiliar recibe datos y envía acciones acotadas; nunca abre otro guardado.
window.RemoteControl = (() => {
  const protocol = "mundo-n-remote-v1";
  let started = false, remote = null, button = null, connected = false;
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

  function open() {
    if (remote && !remote.closed) {
      remote.focus();
      send("ping");
      return remote;
    }
    const url = new URL("remote.html", document.baseURI);
    url.hash = token;
    try {
      remote = window.open(url.href, `${window.name}-control`, "popup,width=460,height=740,resizable=yes,scrollbars=yes");
    } catch { remote = null; }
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
      void sendSounds(true);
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
    document.querySelector("#episode-settings-button").before(button);
    button.addEventListener("click", () => open());
    mark("closed");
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
    // El control se abre únicamente desde su botón; iniciar la escena no abre ventanas.
  }
  return Object.freeze({ start, open });
})();
