"use strict";

// Una reproducción transitoria sobre el lienzo completo; nunca se recupera
// desde los guardados. El sonido se reproduce en el control que recibe el clic.
window.ScreenAnimations = (() => {
  const catalog = window.ScreenAnimationCatalog;
  const listeners = new Set();
  let active = null, started = false;
  const emit = () => listeners.forEach(listener => listener());
  const get = () => ({ selected: active?.id || null, instanceId: active?.instanceId || null,
    status: active?.status || "idle", startedAt: active?.startedAt || null, duration: active?.duration || 0,
    ...(active && Object.hasOwn(active, "videoStartedAt") ? { videoStartedAt: active.videoStartedAt } : {}),
    ...(active && Object.hasOwn(active, "danceStartedAt") ? { danceStartedAt: active.danceStartedAt } : {}) });

  function cancel() {
    if (!active) return;
    const previous = active;
    active = null;
    clearTimeout(previous.timer);
    previous.cleanup?.();
    previous.layer.remove();
    emit();
  }

  function wings() {
    // Plumas vectoriales: las alas se mueven independientemente del personaje.
    const feathers = Array.from({ length: 12 }, (_, index) => {
      const x = 40 + index * 24, y = 60 + index * 23;
      return `<path d="M490 417 Q${245 + index * 11} ${220 + index * 15} ${x} ${y} Q${x + 18} ${y + 112} ${170 + index * 24} ${323 + index * 7} Q365 463 490 417Z" fill="url(#divine-feather)" stroke="#d9c899" stroke-width="1.6"/>`;
    }).join("");
    const wing = `<g class="divine-wing-flap"><path d="M496 403C405 339 390 208 286 151C187 98 115 101 34 48C51 149 87 234 159 309C244 407 352 455 496 432Z" fill="#fff9e5"/>${feathers}<path d="M491 413Q403 305 310 279Q355 365 491 433Z" fill="#fffdf2" stroke="#ead8a8" stroke-width="2"/></g>`;
    return `<svg class="divine-wings" viewBox="0 0 1000 600" aria-hidden="true"><defs><linearGradient id="divine-feather" x1="0" y1="0" x2=".7" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#ffffff"/><stop offset=".6" stop-color="#fffbef"/><stop offset="1" stop-color="#e7d5a8"/></linearGradient></defs>${wing}<g transform="translate(1000 0) scale(-1 1)">${wing}</g></svg>`;
  }

  function buildDescent(layer, image) {
    layer.innerHTML = `<div class="divine-sky"></div><div class="divine-rays"></div><div class="divine-shaft"></div><div class="divine-aura"></div>
      <div class="divine-arrival"><div class="divine-figure">${wings()}<div class="divine-halo"></div></div></div>
      <div class="divine-cloud divine-cloud-left"></div><div class="divine-cloud divine-cloud-right"></div>`;
    image.className = "divine-character";
    layer.querySelector(".divine-figure").append(image);
    for (let index = 0; index < 36; index++) {
      const star = document.createElement("span");
      star.className = "divine-spark"; star.textContent = index % 4 === 0 ? "✧" : "✦";
      star.style.setProperty("--x", `${(index * 37 + 13) % 100}%`);
      star.style.setProperty("--y", `${(index * 23 + 7) % 100}%`);
      star.style.setProperty("--delay", `${(index % 9) * .27}s`);
      star.style.setProperty("--size", `${index % 4 === 0 ? 2.2 : 1.2}cqh`);
      layer.append(star);
    }
  }

  function buildWesker(layer, image) {
    layer.innerHTML = '<div class="wesker-shade"></div><div class="wesker-backlight"></div>';
    image.className = "wesker-character";
    layer.append(image);
  }

  function buildKrabs(layer, image) {
    const edges = ["top", "right", "bottom", "left"];
    layer.setAttribute("data-edge", edges[Math.floor(Math.random() * edges.length)]);
    layer.style.setProperty("--peek-position", `${28 + Math.random() * 44}%`);
    const peek = document.createElement("div");
    peek.className = "krabs-peek";
    image.className = "krabs-character";
    peek.append(image);
    layer.append(peek);
  }

  function buildBatman(layer, image) {
    image.className = "batman-character";
    layer.append(image);
  }

  function buildLiten(layer, image) {
    layer.setAttribute("data-edge", Math.random() < .5 ? "left" : "right");
    image.className = "liten-character";
    layer.append(image);
  }

  function buildCandyCelebration(layer, sprite) {
    layer.style.setProperty("--candy-sprite", `url("${sprite.src}")`);
    const colors = ["#ffe486", "#ff85c6", "#8ff3ef", "#fff6ed", "#f1a2ff"];
    const wind = Array.from({ length: 9 }, (_, index) => `<i class="candy-wind" style="
      --reach:${24 + index % 4 * 3}cqw; --drift:${(index - 4) * 3.1}cqh;
      --tilt:${(index - 4) * 4}deg; --delay:${1710 + index % 3 * 45}ms"></i>`).join("");
    const confetti = Array.from({ length: 32 }, (_, index) => `<i class="candy-confetti" style="
        --x:${(index * 37 + 7) % 96 + 2}%;
        --drift:${(index % 7 - 3) * 3}cqw; --spin:${(index % 5 - 2) * 140}deg;
        --size:${.85 + index % 4 * .36}cqh; --color:${colors[index % colors.length]};
        --delay:${7000 + index % 8 * 47}ms"></i>`).join("");
    layer.innerHTML = `
      <div class="candy-floor"></div><div class="candy-spotlight"></div>
      <div class="candy-kirby"><span class="kirby-sprite"></span></div>
      ${wind}
      <div class="candy-treat"><span class="candy-twist"></span><span class="candy-center"></span><span class="candy-twist"></span></div>
      <div class="candy-gulp"></div><div class="candy-fireworks">${confetti}</div>
      <div class="candy-thanks">GRACIAS CANDY!</div>`;
  }

  const builders = {
    "divine-descent": buildDescent,
    "mario-figueroa": buildWesker,
    "don-cangrejo": buildKrabs,
    "batman-eduardo": buildBatman,
    liten: buildLiten,
    "gracias-candy": buildCandyCelebration,
  };

  function buildDiabla(layer, video, card) {
    video.className = "diabla-character";
    const fire = document.createElement("div");
    fire.className = "diabla-fire";
    layer.append(fire);
    layer.style.setProperty("--diabla-outro", `${card.outro}ms`);

    // El cuadro 88 (5,87 s) es el primero en que el halo se vuelve rojo.
    const phases = video.addTextTrack("metadata");
    phases.mode = "hidden";
    const infernal = new VTTCue(5.87, video.duration, "infernal");
    infernal.onenter = () => layer.classList.add("is-infernal");
    phases.addCue(infernal);
  }

  async function prepareVideo(entry, card, surface) {
    const { layer } = entry;
    let detachSceneEffect;
    const video = document.createElement("video");
    video.muted = true; // La pista de la animación sale una sola vez por el control.
    video.playsInline = true;
    video.preload = "auto";
    layer.append(video);
    const videoReady = new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(video.error);
      entry.cleanup = () => {
        detachSceneEffect?.();
        video.onloadeddata = video.onplaying = video.onwaiting = video.onended = video.onerror = null;
        video.pause();
        video.removeAttribute("src");
        video.load();
        resolve();
      };
      video.src = card.video;
    });
    const stageReady = card.id === "confesion-poe" ? ConfesionPoeStage.build(layer, video, card) : null;
    await Promise.all([videoReady, stageReady]);

    return () => {
      if (card.id === "aii-chan-diabla") buildDiabla(layer, video, card);
      if (card.id === "a-la-caza") detachSceneEffect = HuntFootsteps.attach(video, surface);
      if (card.id === "peladas-nucleares") detachSceneEffect = NuclearFracture.attach(video, surface, layer);
      const intro = card.intro || 0;
      const stop = () => { if (active === entry) cancel(); };
      video.onerror = stop;
      video.onplaying = () => {
        if (active !== entry) return;
        const clipStart = Date.now() - Math.round(video.currentTime * 1000);
        entry.startedAt = clipStart - intro;
        if (card.soundFromVideo) entry.videoStartedAt = clipStart;
        emit();
      };
      // El control remoto abre el audio del MP4 solo mientras corre el clip.
      const silenceVideo = () => {
        if (active !== entry || entry.videoStartedAt == null) return;
        entry.videoStartedAt = null;
        emit();
      };
      if (card.soundFromVideo) video.onwaiting = silenceVideo;
      const startDance = () => {
        if (active !== entry) return;
        entry.danceStartedAt = Date.now();
        layer.classList.add("is-dancing");
        entry.timer = setTimeout(stop, card.danceDuration);
        emit();
      };
      video.onended = () => {
        if (active !== entry) return;
        silenceVideo();
        if (!card.outro) { cancel(); return; }
        clearTimeout(entry.timer);
        layer.classList.add("is-leaving");
        entry.timer = setTimeout(card.danceDuration ? startDance : stop, card.outro);
      };
      const startPlayback = () => {
        if (active !== entry) return;
        if (intro) layer.classList.add("is-revealed");
        // ended marca el final real. Retirar también la capa si el video se traba.
        entry.timer = setTimeout(stop, card.duration - intro - (card.danceDuration || 0) + 3000);
        video.play().catch(stop);
      };
      if (intro) entry.timer = setTimeout(startPlayback, intro);
      else startPlayback();
    };
  }

  async function play(id) {
    const card = catalog.find(item => item.id === id);
    if (!card) throw new Error("Esa animación de pantalla no está disponible.");
    if (!GlobalSave.isReady()) throw new Error("Habilitá la escena desde Opciones → Permisos Requeridos.");
    const surface = document.querySelector(".preview-surface");
    if (!surface) throw new Error("No se encontró el lienzo de la escena.");
    cancel();
    const layer = document.createElement("div");
    layer.className = `screen-animation-layer ${id}`;
    layer.setAttribute("aria-hidden", "true");
    layer.style.setProperty("--screen-duration", `${card.duration}ms`);
    const entry = { id, duration: card.duration, instanceId: crypto.randomUUID(), status: "loading", startedAt: null, layer, timer: null };
    if (card.soundFromVideo) entry.videoStartedAt = null;
    if (card.danceDuration) entry.danceStartedAt = null;
    active = entry; emit();
    let startVideo, startEffect;
    try {
      if (card.video) {
        startVideo = await prepareVideo(entry, card, surface);
      } else if (id === "gracias-jean-carlos") {
        startEffect = await JeanCarlos.prepare(layer, card);
      } else if (id === "rat-invasion") {
        startEffect = await RatInvasion.prepare(layer, card, surface);
      } else if (id === "love-chain" || id === "kevin-dan-samus") {
        const animation = id === "love-chain" ? LoveChain : DanSamus;
        await animation.preload(card.images);
        startEffect = () => {
          const playback = animation.play(layer, entry.startedAt);
          return () => playback.stop();
        };
      } else if (card.images) {
        await LoveCutouts.buildDuo(layer, card);
      } else {
        const image = new Image();
        image.alt = ""; image.draggable = false; image.src = card.image;
        builders[id](layer, image);
        await image.decode();
      }
    } catch (error) {
      if (active !== entry) return get();
      cancel();
      const resource = card.video ? `el video${card.image ? " o el avatar" : ""} de ${card.label}`
        : id === "gracias-jean-carlos" ? "las ilustraciones del duelo"
          : card.images ? `una de las imágenes de ${card.castLabel}` : "el personaje";
      throw new Error(`No se pudo abrir ${resource}. Conservá la carpeta assets que acompaña a index.html.`, { cause: error });
    }
    if (active !== entry) return get();
    if (!GlobalSave.isReady()) { cancel(); return get(); }
    entry.startedAt = Date.now(); entry.status = "playing";
    surface.append(layer);
    if (startVideo) {
      startVideo();
    } else {
      try {
        if (startEffect) entry.cleanup = startEffect();
      } catch (error) {
        cancel();
        throw new Error(`No se pudo iniciar ${card.label}. Volvé a intentar la animación.`, { cause: error });
      }
      layer.addEventListener("animationend", event => {
        if (event.target === layer && active === entry) cancel();
      });
      entry.timer = setTimeout(() => { if (active === entry) cancel(); }, card.duration);
    }
    emit();
    return get();
  }

  function start() {
    if (started) return;
    started = true;
    let episode = EpisodeSave.getEpisodeName();
    EpisodeSave.subscribe(status => {
      const name = EpisodeSave.getEpisodeName();
      if (name !== episode || status.state === "conflict") cancel();
      episode = name;
    });
    GlobalSave.subscribe(() => { if (!GlobalSave.isReady()) cancel(); });
    window.addEventListener("episode-layout-change", () => {
      if (active?.id === "rat-invasion" || active?.id === "peladas-nucleares") cancel();
    });
    window.addEventListener("pagehide", cancel);
  }
  return Object.freeze({ start, play, cancel, get, list: () => catalog.map(({ id, label, duration }) => ({ id, duration, label: window.AnimationNames?.get(id, label) ?? label })),
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
