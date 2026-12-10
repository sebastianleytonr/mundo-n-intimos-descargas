"use strict";

// La selección forma parte del episodio; el DOM y las animaciones son transitorios.
window.RankViewer = (() => {
  let state = { version: 1, selection: null };
  let generation = 0;
  let suspended = false;
  let presentation = 0;
  let motion = null;
  let dialog, image, closeButton, focusLayer, getRevision, getName;
  const clone = value => JSON.parse(JSON.stringify(value));
  const slotFor = selection => selection && document.querySelector(`#streamer-${selection.streamerId}-rank-${selection.rank}`);

  function cancelMotion() {
    const previous = motion;
    motion = null;
    previous?.animation.cancel();
    previous?.source.classList.remove("rank-image-in-flight");
    delete dialog.dataset.motion;
    delete dialog.dataset.effect;
    closeButton.disabled = false;
  }

  function hide() {
    presentation++;
    cancelMotion();
    if (dialog.open) dialog.close();
    focusLayer.hidden = true;
    image.removeAttribute("src");
  }

  // La miniatura usa object-fit: contain: el recorrido sigue sus píxeles,
  // conservando la proporción incluso cuando la casilla es más ancha o alta.
  function thumbnailFrame(source) {
    const thumbnail = source.getBoundingClientRect();
    const expanded = dialog.getBoundingClientRect();
    if (!thumbnail.width || !thumbnail.height || !expanded.width || !expanded.height) return null;
    const scale = Math.min(thumbnail.width / expanded.width, thumbnail.height / expanded.height);
    const x = thumbnail.left + thumbnail.width / 2 - expanded.left - expanded.width / 2;
    const y = thumbnail.top + thumbnail.height / 2 - expanded.top - expanded.height / 2;
    return { x, y, scale, rotation: 0 };
  }

  const expandedPoint = Object.freeze({ x: 0, y: 0, scale: 1, rotation: 0 });
  const motionNames = Object.freeze({
    opening: ["resorte", "arco", "giro", "balanceo", "enfoque"],
    closing: ["encaje", "caida", "espiral", "balanceo", "desenfoque"],
  });

  function frameAt(point, blur = 0) {
    return {
      transform: `translate(-50%, -50%) translate(${point.x}px, ${point.y}px) scale(${point.scale}) rotate(${point.rotation}deg)`,
      filter: `blur(${blur}px)`,
    };
  }

  // Capturar la geometría visible permite invertir incluso un giro a mitad de
  // camino. Todas las variantes usan escala uniforme y rotación en este plano.
  function visibleFrame() {
    const style = getComputedStyle(dialog);
    const values = style.transform.match(/^matrix\(([^)]+)\)$/)?.[1].split(",").map(Number);
    const point = values?.length === 6 && values.every(Number.isFinite) ? {
      x: values[4] + parseFloat(style.width) / 2,
      y: values[5] + parseFloat(style.height) / 2,
      scale: Math.hypot(values[0], values[1]),
      rotation: Math.atan2(values[1], values[0]) * 180 / Math.PI,
    } : expandedPoint;
    return { point, frame: { transform: style.transform, boxShadow: style.boxShadow, filter: style.filter } };
  }

  function motionFrames(name, opening, thumbnail, expanded, from) {
    const start = opening ? thumbnail : from?.point || expandedPoint;
    const end = opening ? expandedPoint : thumbnail;
    const first = opening ? frameAt(start) : from?.frame || frameAt(start);
    const last = frameAt(end);
    first.boxShadow = opening ? "0 0 0 0 transparent, 0 0 0 transparent" : first.boxShadow || expanded.boxShadow;
    last.boxShadow = opening ? expanded.boxShadow : "0 0 0 0 transparent, 0 0 0 transparent";
    first.offset = 0;
    last.offset = 1;
    // Los desvíos se limitan para mantener el viaje cerca de las grillas.
    const lift = Math.min(48, parseFloat(dialog.style.height) * .09);
    function step(progress, offset, { y = 0, zoom = 1, turn = 0, blur = 0 } = {}) {
      return { ...frameAt({
        x: start.x + (end.x - start.x) * progress,
        y: start.y + (end.y - start.y) * progress + y,
        scale: (start.scale + (end.scale - start.scale) * progress) * zoom,
        rotation: start.rotation + (end.rotation - start.rotation) * progress + turn,
      }, blur), offset };
    }
    const variants = {
      resorte: { duration: 680, middle: [step(1, .58, { zoom: 1.035 }), step(1, .82, { zoom: .985 })] },
      arco: { duration: 660, middle: [step(.32, .3, { y: -lift }), step(.76, .68, { y: -lift * .6 })] },
      giro: { duration: 680, middle: [step(.45, .28, { zoom: .6, turn: -65 }), step(.82, .7, { zoom: .9, turn: -10 })] },
      balanceo: { duration: 700, middle: [step(.27, .25, { turn: 16 }), step(.63, .52, { turn: -11 }), step(.9, .78, { turn: 4 })] },
      enfoque: { duration: 600, middle: [step(.3, .3, { blur: 7 }), step(.8, .7, { blur: 2 })] },
      encaje: { duration: 600, middle: [step(.08, .2, { zoom: 1.025 }), step(.94, .78, { zoom: .82 })] },
      caida: { duration: 620, middle: [step(.3, .3, { y: lift }), step(.76, .7, { y: lift * .7 })] },
      espiral: { duration: 660, middle: [step(.42, .38, { turn: 32 }), step(.78, .72, { turn: 105 })] },
      desenfoque: { duration: 580, middle: [step(.25, .28, { blur: 5 }), step(.76, .72, { blur: 7 })] },
    };
    const variant = variants[name];
    return { keyframes: [first, ...variant.middle, last], duration: variant.duration };
  }

  function animate(slot, direction, from, done = () => {}) {
    const source = slot?.querySelector(".rank-image");
    if (!source?.isConnected || !dialog.open || typeof dialog.animate !== "function"
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { done(); return; }
    const thumbnail = thumbnailFrame(source);
    if (!thumbnail) { done(); return; }
    const expanded = { boxShadow: getComputedStyle(dialog).boxShadow };
    const opening = direction === "opening";
    const names = motionNames[direction];
    const name = names[Math.floor(Math.random() * names.length)];
    const { keyframes, duration } = motionFrames(name, opening, thumbnail, expanded, from);
    let animation;
    try {
      animation = dialog.animate(keyframes, {
        duration,
        easing: opening ? "cubic-bezier(.45, 0, .55, 1)" : "cubic-bezier(.4, 0, .2, 1)",
        fill: "both",
      });
    } catch { done(); return; }
    animation.id = `${direction}:${name}`;
    const current = motion = { animation, source, done };
    source.classList.add("rank-image-in-flight");
    dialog.dataset.motion = direction;
    dialog.dataset.effect = name;
    closeButton.disabled = !opening;
    const finish = () => {
      // Una animación cancelada nunca debe cerrar una selección más reciente.
      if (motion !== current) return;
      cancelMotion();
      done();
    };
    animation.finished.then(finish, finish);
  }

  function matches(slot) {
    const selected = state.selection;
    return selected && slot?.isConnected && slot === slotFor(selected)
      && selected.imageRevision === getRevision(selected.streamerId)
      && slot.dataset.state === "revealed" && slot.querySelector(".rank-image");
  }

  function fit() {
    if (!dialog.open || !image.naturalWidth || !image.naturalHeight) return;
    // Al cambiar el tamaño de la ventana se completa el destino actual antes
    // de medir de nuevo, sin dejar una miniatura oculta ni un retorno desviado.
    if (motion) {
      const { done } = motion;
      cancelMotion();
      done();
      if (!dialog.open) return;
    }
    const blocks = [...document.querySelectorAll(".ranking-row:not([hidden]) .ranking-block")].map(node => node.getBoundingClientRect());
    if (!blocks.length) return;
    const scene = document.querySelector("#scene").getBoundingClientRect();
    const left = Math.min(...blocks.map(box => box.left));
    const right = Math.max(...blocks.map(box => box.right));
    const top = Math.min(...blocks.map(box => box.top));
    const bottom = Math.max(...blocks.map(box => box.bottom));
    // El foco visual termina en las grillas: no oscurece cámaras ni nombres.
    focusLayer.style.left = `${left - scene.left}px`;
    focusLayer.style.top = `${top - scene.top}px`;
    focusLayer.style.width = `${right - left}px`;
    focusLayer.style.height = `${bottom - top}px`;
    // 720 px reales si caben. Las imágenes antiguas conservan su resolución.
    const scale = Math.min(1, 720 / image.naturalHeight,
      Math.max(1, right - left - 24) / image.naturalWidth,
      Math.max(1, bottom - top - 24) / image.naturalHeight);
    dialog.style.width = `${image.naturalWidth * scale}px`;
    dialog.style.height = `${image.naturalHeight * scale}px`;
    dialog.style.left = `${(left + right) / 2 - scene.left}px`;
    dialog.style.top = `${(top + bottom) / 2 - scene.top}px`;
  }

  async function present(slot, token = generation, focus = true, expand = false) {
    if (window.EpisodeLayouts && !window.EpisodeLayouts.hasRankings()) return;
    if (suspended || token !== generation || !matches(slot) || slot.closest(".ranking-row").hidden) return;
    const request = ++presentation;
    const source = slot.querySelector(".rank-image");
    image.src = source.src;
    image.alt = `Puesto ${state.selection.rank} de ${getName(state.selection.streamerId)}`;
    // Esperar a la imagen evita un destello a tamaño grande o una medición de
    // la selección anterior. La selección durable ya se registró al confirmar.
    try { await image.decode(); } catch { return; }
    if (request !== presentation || suspended || token !== generation || !matches(slot) || slot.closest(".ranking-row").hidden) return;
    const previousFocus = document.activeElement;
    const preserveFocus = !focus || Boolean(document.querySelector("dialog:modal"));
    cancelMotion();
    if (!dialog.open) dialog.show();
    fit();
    focusLayer.hidden = false;
    if (expand) animate(slot, "opening");
    // show() también mueve el foco por sí mismo; las opciones abiertas y las
    // restauraciones deben conservar el control que la persona estaba usando.
    if (preserveFocus) previousFocus?.focus({ preventScroll: true });
    else closeButton.focus({ preventScroll: true });
  }

  function select(slot) {
    const source = slot.querySelector(".rank-image");
    const streamerId = Number(slot.closest(".ranking-row").dataset.streamer);
    state.selection = source ? {
      streamerId, rank: Number(slot.dataset.rank), imageRevision: getRevision(streamerId),
    } : null;
    generation++;
    hide();
    return generation;
  }

  function open(slot) {
    if (slot.dataset.state !== "revealed" || !slot.querySelector(".rank-image")) return;
    const token = select(slot);
    EpisodeSave.changed();
    present(slot, token, true, true);
  }

  function close() {
    if (!state.selection) return;
    const previousSlot = slotFor(state.selection);
    const returnToSlot = matches(previousSlot);
    // Si se pulsa Esc durante la expansión, volver desde el tamaño visible.
    const current = dialog.open ? visibleFrame() : null;
    const restoreFocus = dialog.contains(document.activeElement) && !document.querySelector("dialog:modal");
    state.selection = null;
    generation++;
    presentation++;
    // Cerrar es durable desde el clic, aunque la contracción siga en pantalla.
    EpisodeSave.changed();
    cancelMotion();
    if (restoreFocus) previousSlot?.querySelector(".rank-image-open")?.focus({ preventScroll: true });
    if (returnToSlot && current) animate(previousSlot, "closing", current, hide);
    else hide();
  }

  function restore(value) {
    generation++;
    suspended = false;
    hide();
    if (value?.version > 1) throw Object.assign(new Error("La vista ampliada requiere una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
    state = value?.version === 1 ? clone(value) : { version: 1, selection: null };
    const slot = slotFor(state.selection);
    // Una referencia jamás revela una imagen cubierta ni de otra versión.
    if (!matches(slot)) state.selection = null;
    else present(slot, generation, false);
  }

  function dismissOutside(event) {
    if (!dialog.open || dialog.contains(event.target) || document.querySelector("dialog:modal")) return;
    // Capturar también el inicio evita enfocar, arrastrar o editar lo que queda
    // debajo. El clic solo cierra; se consume incluso durante la contracción.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "click") close();
  }

  return Object.freeze({
    start(options) {
      ({ getRevision, getName } = options);
      dialog = document.querySelector("#rank-viewer");
      image = document.querySelector("#rank-viewer-image");
      closeButton = document.querySelector("#rank-viewer-close");
      focusLayer = document.querySelector("#rank-viewer-focus");
      closeButton.addEventListener("click", close);
      dialog.addEventListener("cancel", event => { event.preventDefault(); close(); });
      for (const type of ["pointerdown", "click", "dblclick", "contextmenu"]) {
        document.addEventListener(type, dismissOutside, { capture: true });
      }
      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && dialog.open && !event.defaultPrevented && !document.querySelector("dialog:modal")) {
          event.preventDefault();
          close();
        }
      });
      new ResizeObserver(fit).observe(document.querySelector("#rankings"));
      window.addEventListener("resize", fit);
    },
    register() {
      EpisodeSave.register("rankViewer", {
        defaultValue: { version: 1, selection: null },
        capture: () => clone(state), restore,
      });
    },
    // La decisión se captura junto al revelado antes de iniciar su efecto.
    prepareReveal: select,
    finishReveal(slot, token) { return present(slot, token, true, true); },
    open,
    layoutChanged() {
      hide();
      present(slotFor(state.selection), generation, false);
    },
    // Si la carga falla, la animación anterior todavía puede terminar: conserva
    // su token. Aplicar imágenes nuevas o restaurar el episodio sí lo invalida.
    suspend() { suspended = true; hide(); },
    refresh() { suspended = false; present(slotFor(state.selection), generation, false); },
    discardStreamer(id) {
      if (state.selection?.streamerId !== id) {
        // El cierre ya vació selection, pero su miniatura puede estar viajando.
        if (motion?.source.closest(".ranking-row")?.dataset.streamer === String(id)) hide();
        return;
      }
      generation++;
      state.selection = null;
      hide();
    },
  });
})();
