"use strict";

// Efectos de una sola reproducción. No tienen estado recuperable: ni la
// reproducción ni sus fotogramas se registran en los guardados centrales.
window.CameraAnimations = (() => {
  const sofi = new URL("../assets/camera-animations/sofi.png", document.currentScript.src).href;
  const catalog = window.CameraAnimationCatalog;
  const active = new Map();
  const listeners = new Set();
  let started = false;
  const emit = () => listeners.forEach(listener => listener());

  function get(id) {
    const entry = active.get(id);
    return { selected: entry?.id || null, status: entry?.status || "idle",
      instanceId: entry?.instanceId || null, startedAt: entry?.startedAt ?? null, duration: entry?.duration || null };
  }

  function cancel(id) {
    const entry = active.get(id);
    if (!entry) return;
    active.delete(id);
    clearTimeout(entry.timer);
    entry.layer.remove();
    entry.cleanup?.();
    emit();
  }

  function cancelAll() { [...active.keys()].forEach(cancel); }

  function stop(id) {
    const entry = active.get(id);
    if (entry?.fadeOut) entry.fadeOut();
    else cancel(id);
  }

  function begin(id, animation, layer, cleanup) {
    const entry = { id: animation.id, instanceId: crypto.randomUUID(), startedAt: null,
      duration: animation.duration, status: "loading", layer, cleanup, timer: null };
    active.set(id, entry);
    emit();
    return entry;
  }

  async function playGameplay(id, camera, animation) {
    const area = camera.parentElement;
    let frame = 0, mix = 0;
    let stopFade = null;
    const video = document.createElement("video");
    video.className = "camera-gameplay-video";
    video.setAttribute("aria-hidden", "true");
    video.muted = true;
    video.playsInline = true;
    video.src = animation.video;
    const entry = begin(id, animation, video, () => {
      cancelAnimationFrame(frame);
      area.style.removeProperty("--gameplay-mix");
      camera.classList.remove("is-gameplay-inset");
      video.pause();
      video.removeAttribute("src");
      video.load();
    });
    try {
      // Esperar el primer fotograma reproducible antes de achicar la cámara.
      await video.play();
      if (active.get(id) !== entry) return;
      if (!GlobalSave.isReady()) { cancel(id); return; }
      const finish = () => { if (active.get(id) === entry) cancel(id); };
      video.addEventListener("ended", finish);
      video.addEventListener("error", finish);
      entry.duration = Number.isFinite(video.duration) ? video.duration * 1000 : animation.duration;
      const remaining = () => Math.max(0, entry.duration - video.currentTime * 1000);
      // La opacidad y el tamaño siguen al mismo fotograma, incluso si el video se pausa.
      function updateFade(now) {
        const natural = Math.min(1, video.currentTime * 1000 / animation.fade, remaining() / animation.fade);
        const next = stopFade ? Math.min(natural, stopFade.from * Math.max(0, (stopFade.end - now) / stopFade.duration)) : natural;
        if (next !== mix) {
          mix = next;
          area.style.setProperty("--gameplay-mix", String(mix));
        }
        frame = requestAnimationFrame(updateFade);
      }
      entry.fadeOut = () => {
        if (stopFade) return;
        const duration = Math.min(animation.fade, remaining());
        if (!mix || !duration) { finish(); return; }
        stopFade = { from: mix, end: performance.now() + duration, duration };
        entry.timer = setTimeout(finish, duration);
      };
      camera.before(video);
      camera.classList.add("is-gameplay-inset");
      updateFade(performance.now());
      entry.startedAt = Date.now() - Math.round(video.currentTime * 1000);
      entry.status = "playing";
      emit();
    } catch (error) {
      if (active.get(id) !== entry) return;
      cancel(id);
      throw new Error("No se pudo reproducir el video de Overwatch. Comprobá que overwatch.mp4 esté en assets/camera-animations.", { cause: error });
    }
  }

  async function play(id, animationId) {
    if (!Number.isInteger(id) || id < 1 || id > 6 || window.CameraStreams?.isActive?.(id) === false) throw new Error("La cámara indicada no es válida.");
    const animation = catalog.find(item => item.id === animationId);
    if (!animation) throw new Error("Esa animación ya no está disponible.");
    if (!GlobalSave.isReady()) throw new Error("Habilitá la escena desde Opciones → Permisos Requeridos.");
    const camera = document.querySelector(`#camera-${id}`);
    if (!camera) throw new Error("No se encontró la cámara elegida.");

    // Repetir reemplaza solo esta cámara, incluso si el recurso sigue cargando.
    cancel(id);
    if (animation.video) return playGameplay(id, camera, animation);
    const layer = document.createElement("div");
    layer.className = "camera-animation-layer";
    layer.setAttribute("aria-hidden", "true");
    const entry = begin(id, animation, layer);
    try {
      const walker = await LoveCutouts.buildSofi(layer, sofi);
      if (active.get(id) !== entry) return;
      if (!GlobalSave.isReady()) { cancel(id); return; }
      entry.startedAt = Date.now();
      entry.status = "playing";
      camera.append(layer);
      layer.addEventListener("animationend", event => {
        if (event.target === walker && event.animationName === "camera-sofi-travel"
          && active.get(id) === entry) cancel(id);
      });
      // Respaldo si el navegador no entrega animationend; nunca deja residuos.
      entry.timer = setTimeout(() => { if (active.get(id) === entry) cancel(id); }, animation.duration + 300);
      emit();
    } catch (error) {
      if (active.get(id) !== entry) return;
      cancel(id);
      throw new Error("No se pudo abrir la imagen de Sofi. Conservá la carpeta assets que acompaña a index.html.", { cause: error });
    }
  }

  function start() {
    if (started) return;
    started = true;
    let episode = EpisodeSave.getEpisodeName();
    EpisodeSave.subscribe(status => {
      const name = EpisodeSave.getEpisodeName();
      if (name !== episode || status.state === "conflict") cancelAll();
      episode = name;
    });
    GlobalSave.subscribe(() => { if (!GlobalSave.isReady()) cancelAll(); });
    window.CameraStreams?.subscribe?.((id, stream) => { if (stream.active === false) cancel(id); });
    window.addEventListener("pagehide", cancelAll);
  }

  return Object.freeze({ start, list: () => catalog.map(({ id, duration, label }) => ({ id, duration, label: window.AnimationNames?.get(id, label) ?? label })), get, play, stop, cancel, cancelAll,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
