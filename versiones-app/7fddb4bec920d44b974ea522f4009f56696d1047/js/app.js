"use strict";

// Configuración inicial. Cada participante comparte color entre ranking y cámara.
const DEFAULTS = Object.freeze({
  names: ["STREAMER 01", "STREAMER 02", "STREAMER 03", "STREAMER 04", "STREAMER 05", "HOST"],
});
const STORAGE_KEY = "mundo-n-top10-wireframe-v1";
const rankOrder = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
// Glifos de 5 × 7 píxeles dibujados como SVG: nítidos a cualquier escala.
const NUMBER_PIXELS = {
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  6: ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
};
const viewParameters = new URLSearchParams(window.location.search);
const isOverlay = viewParameters.get("overlay") === "1";
const settings = loadSettings();
const imageRevisions = EpisodeLayouts.rankingIds.map(() => null);
let rankingState = {};
let backgroundStarted = false;

const elements = {
  scene: document.querySelector("#scene"),
  rankings: document.querySelector("#rankings"),
  revealStatus: document.querySelector("#reveal-status"),
};
let activeRevealPrompt = null;

function setupAnimatedBackground() {
  if (backgroundStarted) return;
  backgroundStarted = true;
  const surface = document.querySelector(".preview-surface");
  const layer = document.querySelector("#background-tiles");
  let currentLayout = "";

  function fillBackground() {
    const tileSize = parseFloat(getComputedStyle(surface).getPropertyValue("--background-tile-size")) || 1024;
    // Dos teselas extra por eje cubren todo el recorrido de la animación.
    const columns = Math.ceil(surface.clientWidth / tileSize) + 2;
    const rows = Math.ceil(surface.clientHeight / tileSize) + 2;
    const layout = `${columns}x${rows}`;
    if (layout === currentLayout) return;
    currentLayout = layout;
    const tiles = document.createDocumentFragment();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const tile = createElement("div", "background-tile");
        tile.style.setProperty("--tile-flip-x", x % 2 ? "-1" : "1");
        tile.style.setProperty("--tile-flip-y", y % 2 ? "-1" : "1");
        tiles.append(tile);
      }
    }
    layer.style.setProperty("--tile-columns", String(columns));
    // El plano animado se conserva para no reiniciar el ciclo al redimensionar.
    layer.replaceChildren(tiles);
  }

  fillBackground();
  const backgroundResizeObserver = new ResizeObserver(fillBackground);
  backgroundResizeObserver.observe(surface);
}

function cleanText(value, fallback, maxLength) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, maxLength) : fallback;
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      names: DEFAULTS.names.map((name, index) => cleanText(saved?.streamers?.[index], name, 24)),
    };
  } catch {
    return { names: [...DEFAULTS.names] };
  }
}

function compactValues(values, isDefault) {
  while (values.length > 3 && isDefault(values.at(-1), values.length - 1)) values.pop();
  return values;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createIcon(type) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", type === "camera"
    ? "M4 6.5h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm12 3 6-3v11l-6-3"
    : "M12 5v14M5 12h14");
  svg.append(path);
  return svg;
}

function canRevealRank(slot) {
  if (!slot.isConnected) return false;
  for (let previous = slot.previousElementSibling; previous; previous = previous.previousElementSibling) {
    if (previous.dataset.state !== "revealed") return false;
  }
  return true;
}

function cancelRevealPrompt(restoreFocus = true) {
  if (!activeRevealPrompt) return;
  const { slot, block, confirmation } = activeRevealPrompt;
  activeRevealPrompt = null;
  confirmation.hidden = true;
  slot.dataset.state = "covered";
  block.disabled = false;
  block.setAttribute("aria-expanded", "false");
  if (restoreFocus) block.focus({ preventScroll: true });
}

function openRevealPrompt(slot, block, confirmation) {
  if (slot.dataset.state !== "covered" || !canRevealRank(slot)) return;
  cancelRevealPrompt(false);
  activeRevealPrompt = { slot, block, confirmation };
  slot.dataset.state = "confirming";
  block.setAttribute("aria-expanded", "true");
  block.disabled = true;
  confirmation.hidden = false;
  confirmation.querySelector(".reveal-no").focus({ preventScroll: true });
}

async function confirmReveal(slot, block, placeholder, confirmation) {
  // Evita confirmar dos veces o volver a animar una cubierta ya retirada.
  if (activeRevealPrompt?.slot !== slot || slot.dataset.state !== "confirming" || !canRevealRank(slot)) return;
  activeRevealPrompt = null;
  confirmation.hidden = true;
  block.setAttribute("aria-expanded", "false");
  slot.dataset.revealStage = "cover";
  slot.dataset.state = "revealing";
  slot.setAttribute("aria-busy", "true");
  const viewerToken = RankViewer.prepareReveal(slot);
  // Puesto y sorteo quedan en la misma captura antes de cualquier animación.
  const rank = Number(slot.dataset.rank);
  const coverDecision = RevealAnimations.prepareCover(rank);
  EpisodeSave.changed();

  let impactPlayed = false;
  const onImpact = ({ uncover = false } = {}) => {
    if (impactPlayed || !slot.isConnected || slot.closest("[hidden]")) return;
    impactPlayed = true;
    if (uncover) slot.dataset.revealStage = "image";
    EpisodeSounds.playReveal();
  };

  // El foco espera en la casilla mientras el siguiente puesto sigue bloqueado.
  slot.focus({ preventScroll: true });

  try {
    try {
      await RevealAnimations.playCover({ block, slot, onImpact }, coverDecision);
    } catch (error) {
      window.RevealDiagnostics?.record("Error de reproducción", { source: "Ranking", rank, id: coverDecision.id, phase: "cartel", error });
      console.warn("No se pudo completar la salida del cartel:", error);
    }
    if (!slot.isConnected) return;
    if (!coverDecision.requiresMediaEnd) onImpact();
    placeholder.remove();
    const needsImageEntrance = slot.dataset.revealStage === "cover";
    slot.dataset.revealStage = "image";
    try {
      if (needsImageEntrance && !slot.closest("[hidden]")) await RevealEffects.playRandom("image", { image: slot.querySelector(".rank-image"), slot });
    } catch (error) {
      window.RevealDiagnostics?.record("Error de reproducción", { source: "Ranking", rank, id: coverDecision.id, phase: "imagen", error });
      console.warn("No se pudo completar la entrada de la imagen:", error);
    }
  } finally {
    // Una carga nueva puede haber sustituido este puesto mientras se animaba.
    if (!slot.isConnected) return;
    // El puesto se conserva: futuras imágenes pueden vivir debajo de esta cubierta.
    placeholder.remove();
    delete slot.dataset.revealStage;
    slot.querySelector(".rank-image")?.removeAttribute("aria-hidden");
    slot.dataset.state = "revealed";
    window.RevealDiagnostics?.record("Puesto revelado", { source: "Ranking", rank, id: coverDecision.id });
    const imageButton = slot.querySelector(".rank-image-open");
    if (imageButton) imageButton.hidden = false;
    slot.removeAttribute("aria-busy");
    slot.setAttribute("aria-label", `Puesto ${slot.dataset.rank}, revelado`);
    const nextBlock = slot.nextElementSibling?.querySelector(".rank-block");
    if (nextBlock) {
      nextBlock.disabled = false;
      nextBlock.removeAttribute("title");
    }
    // Avanza dentro del mismo top, sin robar el foco si el usuario ya lo movió.
    if (document.activeElement === slot) {
      const nextTarget = nextBlock || slot.closest(".ranking-row").querySelector(".camera-name");
      nextTarget.focus({ preventScroll: true });
    }
    const streamerIndex = Number(slot.closest(".ranking-row").dataset.streamer) - 1;
    elements.revealStatus.textContent = `Puesto ${slot.dataset.rank} de ${settings.names[streamerIndex]} revelado.`;
    RankViewer.finishReveal(slot, viewerToken);
  }
}

function createRankNumber(rank, className) {
  const digits = String(rank).split("");
  const number = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  number.classList.add(className);
  number.setAttribute("viewBox", `0 0 ${digits.length * 6 - 1} 7`);
  number.setAttribute("shape-rendering", "crispEdges");
  number.setAttribute("focusable", "false");
  number.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const pixels = [];
  digits.forEach((digit, position) => {
    NUMBER_PIXELS[digit].forEach((line, y) => {
      [...line].forEach((pixel, x) => {
        if (pixel === "1") pixels.push(`M${position * 6 + x} ${y}h1v1h-1z`);
      });
    });
  });
  path.setAttribute("d", pixels.join(""));
  number.append(path);
  return number;
}

function createRankBlock(rank, slot) {
  const placeholder = createElement("div", "rank-placeholder");
  const block = createElement("button", "rank-block");
  block.type = "button";
  block.disabled = rank !== rankOrder[0];
  if (block.disabled) block.title = "Revelá primero los puestos anteriores de este top (del 10 al 1).";
  block.setAttribute("aria-label", `Revelar puesto ${rank}`);
  block.setAttribute("aria-expanded", "false");
  block.setAttribute("aria-controls", `${slot.id}-confirmation`);
  ["top-left", "top-right", "bottom-left", "bottom-right"].forEach(corner => {
    const stud = createElement("span", `rank-block-stud ${corner}`);
    stud.setAttribute("aria-hidden", "true");
    block.append(stud);
  });
  block.append(createRankNumber(rank, "rank-block-number"));

  const confirmation = createElement("div", "reveal-confirmation");
  confirmation.id = `${slot.id}-confirmation`;
  confirmation.hidden = true;
  confirmation.setAttribute("role", "group");
  confirmation.setAttribute("aria-labelledby", `${slot.id}-question`);
  const question = createElement("p", "reveal-question", "¿Revelar?");
  question.id = `${slot.id}-question`;
  const actions = createElement("div", "reveal-actions");
  const no = createElement("button", "reveal-choice reveal-no", "No");
  const yes = createElement("button", "reveal-choice reveal-yes", "Sí");
  no.type = yes.type = "button";
  actions.append(no, yes);
  confirmation.append(question, actions);
  block.addEventListener("click", () => openRevealPrompt(slot, block, confirmation));
  no.addEventListener("click", () => cancelRevealPrompt());
  yes.addEventListener("click", () => confirmReveal(slot, block, placeholder, confirmation));
  placeholder.append(block, confirmation);
  return placeholder;
}

function fitNameplate(nameplate) {
  nameplate.style.removeProperty("font-size");
  const measure = nameplate.querySelector(".camera-name-measure");
  const available = measure.clientWidth;
  const required = measure.scrollWidth;
  if (available > 0 && required > available) {
    const baseSize = parseFloat(getComputedStyle(nameplate).fontSize);
    nameplate.style.fontSize = `${baseSize * available / required * .98}px`;
  }
  nameplate.querySelector(".camera-name-input").scrollLeft = 0;
}

function fitNameplates() {
  elements.rankings.querySelectorAll(".ranking-row:not([hidden]) .camera-nameplate").forEach(fitNameplate);
}

function defaultParticipantName(index, mode) {
  return index + 1 === EpisodeLayouts.hostId && mode === "six-media" ? "STREAMER 06" : DEFAULTS.names[index];
}

function createNameplate(name, index, row, grid, camera) {
  const role = () => index + 1 === EpisodeLayouts.hostId && !EpisodeLayouts.hasMedia() ? "host" : `streamer ${index + 1}`;
  const nameplate = createElement("div", "camera-nameplate");
  nameplate.dataset.participant = String(index + 1);
  const label = createElement("button", "camera-name", name);
  label.type = "button";
  label.title = "Doble clic para editar el nombre · Enter o F2 con el teclado";
  label.setAttribute("aria-label", `Editar nombre del ${role()}: ${name}`);
  const input = createElement("input", "camera-name-input");
  input.type = "text";
  input.maxLength = 24;
  input.size = 1;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.hidden = true;
  input.setAttribute("aria-label", `Nombre del ${role()}`);
  input.title = "Enter para guardar · Esc para cancelar";
  const measure = createElement("span", "camera-name-measure", name);
  measure.setAttribute("aria-hidden", "true");
  let editing = false;

  function applyName(nextName) {
    settings.names[index] = nextName;
    label.textContent = nextName;
    label.setAttribute("aria-label", `Editar nombre del ${role()}: ${nextName}`);
    measure.textContent = nextName;
    input.value = nextName;
    input.setAttribute("aria-label", `Nombre del ${role()}`);
    row.setAttribute("aria-label", !EpisodeLayouts.hasRankings() ? nextName : grid ? `Ranking de ${nextName}` : `Host: ${nextName}`);
    grid?.setAttribute("aria-label", `Top 10 de ${nextName}`);
    camera.setAttribute("aria-label", `Espacio transparente para la cámara de ${nextName}`);
    input.hidden = true;
    label.hidden = false;
    fitNameplate(nameplate);
  }

  nameplate.addEventListener("restore-name", event => {
    editing = false;
    applyName(cleanText(event.detail, defaultParticipantName(index, EpisodeLayouts.mode()), 24));
  });

  function beginEdit() {
    if (editing) return;
    editing = true;
    input.value = settings.names[index];
    measure.textContent = input.value;
    label.hidden = true;
    input.hidden = false;
    fitNameplate(nameplate);
    input.focus();
    input.select();
  }

  function finishEdit(save, restoreFocus = false) {
    if (!editing) return;
    editing = false;
    const previous = settings.names[index];
    const nextName = save ? cleanText(input.value, previous, 24) : previous;
    applyName(nextName);
    if (save && nextName !== previous) EpisodeSave.changed();
    if (restoreFocus) label.focus();
  }

  nameplate.addEventListener("dblclick", beginEdit);
  label.addEventListener("keydown", event => {
    if (["Enter", " ", "F2"].includes(event.key)) {
      event.preventDefault();
      beginEdit();
    }
  });
  input.addEventListener("input", () => {
    measure.textContent = input.value || " ";
    fitNameplate(nameplate);
  });
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      finishEdit(event.key === "Enter", true);
    }
  });
  input.addEventListener("blur", () => finishEdit(true));
  nameplate.append(measure, label, input);
  return nameplate;
}

function createParticipant(name, index) {
  const id = index + 1;
  const host = id === EpisodeLayouts.hostId;
  const cameraLabel = host ? "HOST" : String(id).padStart(2, "0");
  const row = createElement("section", "ranking-row");
  row.dataset.streamer = String(id);
  row.dataset.side = id % 2 === 0 ? "left" : "right";
  row.style.setProperty("--participant-row", host ? 2 : id);
  row.style.setProperty("--media-row", (index % 3) + 1);
  row.setAttribute("aria-label", host ? `Host: ${name}` : `Ranking de ${name}`);

  let grid = null;
  if (!host) {
    const ranking = createElement("div", "ranking-block");
    grid = createElement("ol", "ranking-grid");
    grid.reversed = true;
    grid.start = 10;
    grid.setAttribute("aria-label", `Top 10 de ${name}`);
    for (const rank of rankOrder) grid.append(createRankSlot(id, rank));
    ranking.append(grid);
    row.append(ranking);
  }

  const camera = createElement("aside", "camera-block");
  camera.setAttribute("aria-label", `Espacio transparente para la cámara de ${name}`);
  const cameraArea = createElement("div", "camera-area");
  cameraArea.id = `camera-area-${id}`;
  const cameraWindow = createElement("div", "camera-window");
  cameraWindow.id = `camera-${id}`;
  ["top-left", "top-right", "bottom-left", "bottom-right"].forEach(position => {
    const corner = createElement("span", `camera-corner ${position}`);
    corner.setAttribute("aria-hidden", "true");
    cameraWindow.append(corner);
  });
  const cameraGuide = createElement("div", "slot-guide camera-guide");
  cameraGuide.setAttribute("aria-hidden", "true");
  cameraGuide.append(createIcon("camera"), createElement("span", "", `CÁMARA ${cameraLabel}`), createElement("small", "", "Espacio transparente"));
  cameraWindow.append(createElement("span", "camera-label", `CAM / ${cameraLabel}`), cameraGuide);
  const nameplate = createNameplate(name, index, row, grid, camera);
  cameraArea.append(cameraWindow);
  camera.append(cameraArea, nameplate);
  row.append(camera);
  return row;
}

function applySceneLayout() {
  const mode = EpisodeLayouts.mode();
  const previousMode = elements.scene.dataset.layout;
  if (previousMode === mode) return false;
  const media = EpisodeLayouts.hasMedia();
  const hasRankings = EpisodeLayouts.hasRankings();
  const visible = new Set(EpisodeLayouts.activeCameraIds());
  for (const row of elements.rankings.querySelectorAll(".ranking-row")) {
    const id = Number(row.dataset.streamer);
    const hidden = !visible.has(id);
    const ranking = row.querySelector(".ranking-block");
    if (ranking) {
      if ((hidden || !hasRankings) && !row.hidden && !ranking.hidden && previousMode) {
        if (row.contains(activeRevealPrompt?.slot)) cancelRevealPrompt(false);
        RevealEffects.cancelFor(row);
      }
      ranking.hidden = !hasRankings;
    }
    if (hidden && !row.hidden && previousMode) CameraAnimations.cancel(id);
    row.hidden = hidden;
    const index = id - 1;
    const name = settings.names[index] === defaultParticipantName(index, previousMode)
      ? defaultParticipantName(index, mode) : settings.names[index];
    if (id === EpisodeLayouts.hostId) {
      const cameraLabel = media ? "06" : "HOST";
      row.querySelector(".camera-label").textContent = `CAM / ${cameraLabel}`;
      row.querySelector(".camera-guide span").textContent = `CÁMARA ${cameraLabel}`;
    }
    row.querySelector(".camera-nameplate").dispatchEvent(new CustomEvent("restore-name", { detail: name }));
  }
  elements.scene.dataset.layout = mode;
  elements.scene.toggleAttribute("data-camera-only", !hasRankings && !media);
  elements.scene.setAttribute("aria-label", hasRankings ? `Top 10 · ${EpisodeLayouts.label()}` : EpisodeLayouts.label());
  SceneMedia.setVisible(media);
  fitNameplates();
  return true;
}

function createRankSlot(streamerId, rank, image) {
  const slot = createElement("li", "rank-slot");
  slot.dataset.rank = String(rank);
  slot.value = rank;
  slot.id = `streamer-${streamerId}-rank-${rank}`;
  slot.tabIndex = -1;
  slot.dataset.state = "covered";
  slot.setAttribute("aria-label", `Puesto ${rank}, sin revelar`);
  if (image) {
    image.className = "rank-image";
    image.alt = `Puesto ${rank} del streamer ${streamerId}`;
    image.setAttribute("aria-hidden", "true");
    image.draggable = false;
    slot.append(image);
    const openImage = createElement("button", "rank-image-open");
    openImage.type = "button";
    openImage.hidden = true;
    openImage.setAttribute("aria-label", `Ampliar imagen del puesto ${rank}`);
    openImage.setAttribute("aria-haspopup", "dialog");
    openImage.setAttribute("aria-controls", "rank-viewer");
    openImage.title = "Ver imagen completa";
    openImage.addEventListener("click", () => RankViewer.open(slot));
    slot.append(openImage);
  }
  slot.append(createRankBlock(rank, slot));
  // La moneda pertenece al puesto y permanece cuando se retira la cubierta.
  const coin = createElement("span", "rank-coin");
  coin.setAttribute("aria-hidden", "true");
  coin.append(createRankNumber(rank, "rank-coin-number"));
  slot.append(coin);
  return slot;
}

async function prepareStreamerImages(streamer) {
  const images = new Map();
  if (streamer.ready) {
    await Promise.all(streamer.images.map(async item => {
      const image = new Image();
      image.src = item.url;
      try {
        await image.decode();
      } catch {
        throw new Error(`No se pudo cargar la imagen ${item.rank} del streamer ${streamer.id}. Volvé a intentar abrir el episodio.`);
      }
      images.set(item.rank, image);
    }));
  }
  return { id: streamer.id, images, revision: streamer.revision || null };
}

function applyStreamerImages({ id, images, revision }) {
  RankViewer.discardStreamer(id);
  const grid = elements.rankings.querySelector(`[data-streamer="${id}"] .ranking-grid`);
  RevealEffects.cancelFor(grid);
  if (activeRevealPrompt?.slot.closest(".ranking-row").dataset.streamer === String(id)) cancelRevealPrompt(false);
  grid.replaceChildren(...rankOrder.map(rank => createRankSlot(id, rank, images.get(rank))));
  imageRevisions[id - 1] = revision;
}

async function loadEpisodeImages(episode) {
  CameraAnimations.cancelAll();
  ScreenAnimations.cancel();
  RankViewer.suspend();
  try {
    const streamers = await Promise.all(EpisodeLayouts.rankingIds.map(id =>
      prepareStreamerImages(episode.streamers.find(streamer => streamer.id === id) || { id, ready: false })));
    // Al publicar otro episodio, sus conexiones se recuperan junto con su layout.
    CameraStreams.setActiveIds([]);
    streamers.forEach(applyStreamerImages);
  } catch (error) {
    RankViewer.refresh();
    throw error;
  }
}

async function loadStreamerImages(streamer) {
  applyStreamerImages(await prepareStreamerImages(streamer));
}

function captureRanking() {
  const revealed = EpisodeLayouts.rankingIds.map(id => [...elements.rankings.querySelectorAll(`[data-streamer="${id}"] .rank-slot`)]
    .filter(slot => ["revealing", "revealed"].includes(slot.dataset.state))
    .map(slot => Number(slot.dataset.rank)));
  let count = Math.max(3, EpisodeLayouts.activeRankingIds().length, rankingState.revealed?.length || 0, rankingState.imageRevisions?.length || 0);
  for (const id of EpisodeLayouts.rankingIds) {
    if (revealed[id - 1].length || imageRevisions[id - 1]) count = Math.max(count, id);
  }
  return {
    ...rankingState,
    revealed: revealed.slice(0, count),
    imageRevisions: imageRevisions.slice(0, count),
  };
}

function restoreRanking(value) {
  rankingState = value || {};
  cancelRevealPrompt(false);
  // Las imágenes se reutilizan; retirar sus efectos antes de moverlas al DOM nuevo.
  RevealEffects.cancelAll();
  for (const id of EpisodeLayouts.rankingIds) {
    const grid = elements.rankings.querySelector(`[data-streamer="${id}"] .ranking-grid`);
    // Una copia pendiente del navegador nunca revela imágenes recién reemplazadas.
    const matchingImages = value?.imageRevisions?.[id - 1] === imageRevisions[id - 1];
    const revealed = new Set(matchingImages && Array.isArray(value?.revealed?.[id - 1]) ? value.revealed[id - 1] : []);
    let previousRevealed = true;
    const slots = rankOrder.map(rank => {
      const image = grid.querySelector(`[data-rank="${rank}"] .rank-image`);
      const slot = createRankSlot(id, rank, image);
      if (previousRevealed && revealed.has(rank)) {
        slot.querySelector(".rank-placeholder").remove();
        image?.removeAttribute("aria-hidden");
        slot.dataset.state = "revealed";
        const imageButton = slot.querySelector(".rank-image-open");
        if (imageButton) imageButton.hidden = false;
        slot.setAttribute("aria-label", `Puesto ${rank}, revelado`);
      } else {
        const block = slot.querySelector(".rank-block");
        block.disabled = !previousRevealed;
        if (previousRevealed) block.removeAttribute("title");
        previousRevealed = false;
      }
      return slot;
    });
    grid.replaceChildren(...slots);
  }
}

function registerEpisodeFeatures() {
  AnimationNames.register();
  CameraPerformance.register();
  // La biblioteca debe restaurarse antes que las conexiones y sus selecciones.
  CustomFilters.register();
  EpisodeSounds.register();
  RevealAnimations.register();
  Soundboard.register();
  PeladoHour.register();
  EpisodeLayouts.register(applySceneLayout);
  EpisodeSave.register("names", {
    defaultValue: DEFAULTS.names.slice(0, 3),
    capture: () => compactValues([...settings.names], (name, index) => name === defaultParticipantName(index, elements.scene.dataset.layout)),
    restore(value) {
      elements.rankings.querySelectorAll(".camera-nameplate").forEach(plate => {
        const index = Number(plate.dataset.participant) - 1;
        plate.dispatchEvent(new CustomEvent("restore-name", { detail: value?.[index] }));
      });
    },
  });
  EpisodeSave.register("ranking", { defaultValue: {}, capture: captureRanking, restore: restoreRanking });
  RankViewer.register();
  InstantImage.register();
  SceneMedia.register();
  EpisodeSave.register("cameras", {
    defaultValue: [{}, {}, {}],
    capture: CameraStreams.capture,
    restore(value) {
      CameraStreams.restore(value, { activeIds: EpisodeLayouts.activeCameraIds() });
      EpisodeLayouts.notify();
    },
  });
  CameraImages.register();
  CameraFraming.register();
  let appearance = {};
  GlobalSave.register("appearance", {
    defaultValue: { overlay: false },
    capture: () => ({ ...appearance, overlay: document.documentElement.classList.contains("overlay") }),
    restore(value) {
      appearance = JSON.parse(JSON.stringify(value || {}));
      // Un enlace explícito de OBS conserva su modo de composición.
      const overlay = viewParameters.has("overlay") ? isOverlay : value?.overlay === true;
      document.documentElement.classList.toggle("overlay", overlay);
      if (!overlay) setupAnimatedBackground();
    },
  });
  if (window.CameraFilters) {
    const ids = EpisodeLayouts.cameraIds;
    let extraFields = {};
    const captureFilters = () => compactValues(ids.map(id => CameraFilters.captureEffect(id)?.id ?? "none"), filter => filter === "none");
    const captureIntensity = () => compactValues(ids.map(id => CameraFilters.get(id).intensity), intensity => intensity === 1);
    const captureEffects = () => ({
      ...extraFields, version: 2,
      cameras: compactValues(ids.map(id => {
        const effect = CameraFilters.captureEffect(id);
        return effect ? [effect] : [];
      }), records => !records.length),
    });
    const restoreCamera = (id, effect, intensity) => {
      // La selección cambia antes de la primera captura o carga de recursos.
      CameraFilters.restoreEffect(id, effect, intensity).catch(error => console.warn("No se pudo reactivar el filtro de la cámara", id, error));
    };
    const isRetired = id => /^(?:costume|model|headwear)-/.test(id);
    const cameraList = value => Array.isArray(value) && value.length >= 3 && value.length <= ids.length;
    const validId = value => typeof value === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(value);
    function invalidEffects() {
      throw Object.assign(new Error("No se pudieron leer los efectos guardados."), { code: "INVALID_STATE" });
    }
    GlobalSave.register("cameraFilters", {
      defaultValue: ["none", "none", "none"],
      capture: captureFilters,
      restore(value) {
        if (GlobalSave.getFeatures().cameraEffectLayers) return;
        if (!cameraList(value) || !value.every(validId)) invalidEffects();
        ids.forEach((id, index) => {
          const filter = value[index] ?? "none";
          restoreCamera(id, filter === "none" || isRetired(filter) ? null : { id: filter, intensity: 1 }, 1);
        });
      },
    });
    GlobalSave.register("cameraFilterIntensity", {
      defaultValue: [1, 1, 1],
      capture: captureIntensity,
      restore(value) {
        if (GlobalSave.getFeatures().cameraEffectLayers) return;
        if (!cameraList(value) || value.some(amount => CameraFilters.normalizeIntensity(amount) === null)) invalidEffects();
        ids.forEach((id, index) => {
          const intensity = CameraFilters.normalizeIntensity(value[index]) ?? 1;
          const effect = CameraFilters.captureEffect(id);
          restoreCamera(id, effect && { ...effect, intensity }, intensity);
        });
      },
    });
    GlobalSave.register("cameraEffectLayers", {
      defaultValue: null,
      capture: captureEffects,
      restore(value) {
        if (value === null) { extraFields = {}; return; }
        if (value.version > 2) throw Object.assign(new Error("Los efectos guardados requieren otra versión de la escena."), { code: "UNSUPPORTED_STATE_VERSION" });
        const { version, cameras, ...extra } = value;
        if (![1, 2].includes(version) || !cameraList(cameras)) invalidEffects();
        for (const records of cameras) {
          if (!Array.isArray(records) || records.length > (version === 1 ? 360 : 1)
            || new Set(records.map(record => record?.id)).size !== records.length) invalidEffects();
          for (const record of records) {
            if (!validId(record?.id) || record.id === "none" || typeof record.intensity !== "number"
              || CameraFilters.normalizeIntensity(record.intensity) === null
              || (record.color !== undefined && (typeof record.color !== "string" || !/^#[0-9a-f]{6}$/i.test(record.color)))) invalidEffects();
          }
        }
        extraFields = extra;
        const legacyAmounts = GlobalSave.getFeatures().cameraFilterIntensity || [];
        const available = new Set(CameraFilters.list().map(effect => effect.id));
        ids.forEach((id, index) => {
          // v1 combinaba efectos por orden de selección. Recuperar el último
          // disponible junto con su intensidad, su color y sus campos adicionales.
          const records = cameras[index] || [];
          const effect = records.findLast(record => available.has(record.id))
            ?? records.findLast(record => !isRetired(record.id));
          restoreCamera(id, effect, CameraFilters.normalizeIntensity(legacyAmounts[index]) ?? 1);
        });
      },
    });
    CameraFilters.subscribe((_id, _state, change) => {
      if (change.selection || change.intensity || change.color) GlobalSave.changed();
    });
  }
}

if (isOverlay) document.documentElement.classList.add("overlay");
if (!isOverlay) setupAnimatedBackground();
elements.rankings.prepend(...settings.names.map(createParticipant));
SceneMedia.start();
applySceneLayout();
RankViewer.start({ getRevision: id => imageRevisions[id - 1], getName: id => settings.names[id - 1] });
CameraStreams.start();
CameraFilters.start();
CameraImages.start();
CameraAnimations.start();
ScreenAnimations.start();
CameraMenu.start();
CameraImageMenu.start();
CameraFraming.start();
InstantImage.start();
registerEpisodeFeatures();
window.addEventListener("episode-layout-change", event => {
  if (!applySceneLayout()) return;
  CameraStreams.setActiveIds(event.detail.cameraIds);
  RankViewer.layoutChanged();
});
EpisodeOptions.start({ onEpisode: loadEpisodeImages, onStreamer: loadStreamerImages });
RemoteCameras.start();
RemoteControl.start();
document.addEventListener("pointerdown", event => {
  if (activeRevealPrompt && !activeRevealPrompt.slot.contains(event.target)) cancelRevealPrompt();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && activeRevealPrompt) {
    event.preventDefault();
    cancelRevealPrompt();
  }
});
document.addEventListener("focusin", event => {
  if (activeRevealPrompt && !activeRevealPrompt.slot.contains(event.target)) cancelRevealPrompt(false);
});
fitNameplates();
document.fonts.ready.then(fitNameplates);
const sceneResizeObserver = new ResizeObserver(fitNameplates);
sceneResizeObserver.observe(elements.rankings);
