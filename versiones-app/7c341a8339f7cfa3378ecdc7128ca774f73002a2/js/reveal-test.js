"use strict";

// Vista efímera: no registra progreso, no guarda y no consume el sorteo.
window.RevealTest = (() => {
  let dialog, surface, select, heading, status, allButton, repeatButton, previousButton, nextButton;
  let entries = [], index = 0, generation = 0, playing = false, automatic = false, queue = [], timer;

  function cancelCurrent() {
    generation++;
    clearTimeout(timer);
    if (surface) RevealEffects.cancelFor(surface);
    playing = false;
  }
  function controls() {
    if (!dialog) return;
    allButton.textContent = automatic ? "Detener" : "Ver todas";
    allButton.setAttribute("aria-pressed", String(automatic));
    repeatButton.textContent = playing ? "Reiniciar" : "Repetir";
    previousButton.disabled = nextButton.disabled = entries.length < 2;
  }
  function buildSlot() {
    surface.replaceChildren();
    delete surface.dataset.impact;
    const slot = document.createElement("div");
    slot.className = "rank-slot reveal-test-slot";
    slot.dataset.state = "revealing";
    slot.dataset.revealStage = "cover";
    const result = document.createElement("div");
    result.className = "rank-image reveal-test-result";
    result.textContent = "¡Revelado!";
    const placeholder = document.createElement("div");
    placeholder.className = "rank-placeholder";
    const block = document.createElement("button");
    block.className = "rank-block";
    block.type = "button";
    block.disabled = true;
    block.tabIndex = -1;
    block.setAttribute("aria-hidden", "true");
    for (const corner of ["top-left", "top-right", "bottom-left", "bottom-right"]) {
      const stud = document.createElement("span");
      stud.className = `rank-block-stud ${corner}`;
      block.append(stud);
    }
    block.append(createRankNumber(10, "rank-block-number"));
    placeholder.append(block);
    slot.append(result, placeholder);
    surface.append(slot);
    return { slot, block, placeholder };
  }
  async function show(nextIndex) {
    cancelCurrent();
    const token = generation;
    if (!dialog.open || !entries.length) return;
    index = (nextIndex + entries.length) % entries.length;
    const entry = entries[index];
    select.value = entry.id;
    heading.textContent = `${index + 1} / ${entries.length} · ${entry.label}`;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    status.textContent = reduced ? "Movimiento reducido activo." : entry.entrance || "Animación de revelado";
    const { slot, block, placeholder } = buildSlot();
    playing = true; controls();
    try {
      await RevealAnimations.playTest(entry.id, { slot, block, onImpact({ uncover = false } = {}) {
        if (token !== generation) return;
        if (uncover) slot.dataset.revealStage = "image";
        surface.dataset.impact = "true";
      } });
      if (token !== generation || !dialog.open) return;
      placeholder.remove();
      slot.dataset.state = "revealed";
      delete slot.dataset.revealStage;
    } catch (error) {
      window.RevealDiagnostics?.record("Error de reproducción", { source: "Test", id: entry.id, phase: "prueba", error });
      if (token !== generation) return;
      status.textContent = `No se pudo mostrar esta animación: ${error.message}`;
    } finally {
      if (token === generation) {
        RevealEffects.cancelFor(surface);
        playing = false; controls();
        if (automatic && dialog.open) {
          if (queue.length) timer = setTimeout(() => { if (token === generation && automatic) show(queue.shift()); }, 450);
          else { automatic = false; status.textContent = "Recorrido completo."; controls(); }
        }
      }
    }
  }
  function manual(nextIndex) { automatic = false; queue = []; show(nextIndex); }
  function create() {
    dialog = document.createElement("dialog");
    dialog.id = "reveal-test-dialog";
    dialog.className = "reveal-test-dialog";
    dialog.setAttribute("aria-labelledby", "reveal-test-title");
    dialog.innerHTML = `
      <div class="reveal-test-heading"><div><h2 id="reveal-test-title">Test de animaciones</h2><p>Vista de prueba. El episodio y el sorteo se mantienen intactos.</p></div><button type="button" id="reveal-test-close" aria-label="Cerrar prueba">×</button></div>
      <label for="reveal-test-select">Animación</label><select id="reveal-test-select"></select>
      <div class="reveal-test-current"><strong id="reveal-test-current" aria-live="polite"></strong><span id="reveal-test-status" role="status"></span></div>
      <div class="preview-surface reveal-test-surface" role="img" aria-label="Escena de prueba del revelado"></div>
      <div class="reveal-test-controls"><button type="button" id="reveal-test-previous">Anterior</button><button type="button" id="reveal-test-repeat">Repetir</button><button type="button" id="reveal-test-next">Siguiente</button><button type="button" id="reveal-test-all" aria-pressed="false">Ver todas</button></div>`;
    document.body.append(dialog);
    surface = dialog.querySelector(".reveal-test-surface");
    select = dialog.querySelector("#reveal-test-select");
    heading = dialog.querySelector("#reveal-test-current");
    status = dialog.querySelector("#reveal-test-status");
    allButton = dialog.querySelector("#reveal-test-all");
    repeatButton = dialog.querySelector("#reveal-test-repeat");
    previousButton = dialog.querySelector("#reveal-test-previous");
    nextButton = dialog.querySelector("#reveal-test-next");
    dialog.querySelector("#reveal-test-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => { automatic = false; queue = []; cancelCurrent(); surface.replaceChildren(); });
    select.addEventListener("change", () => manual(entries.findIndex(entry => entry.id === select.value)));
    previousButton.addEventListener("click", () => manual(index - 1));
    nextButton.addEventListener("click", () => manual(index + 1));
    repeatButton.addEventListener("click", () => manual(index));
    allButton.addEventListener("click", () => {
      if (automatic) { automatic = false; queue = []; cancelCurrent(); controls(); status.textContent = "Recorrido detenido."; return; }
      automatic = true;
      queue = Array.from({ length: entries.length }, (_, offset) => (index + offset) % entries.length);
      show(queue.shift());
    });
  }
  function open() {
    if (!dialog) create();
    entries = RevealAnimations.list();
    if (!entries.length) {
      window.RevealDiagnostics?.record("Animación omitida", { source: "Test", reason: "catálogo vacío" });
      return;
    }
    select.replaceChildren(...entries.map(entry => {
      const option = document.createElement("option");
      option.value = entry.id;
      option.textContent = entry.label;
      return option;
    }));
    automatic = false; queue = [];
    if (!dialog.open) dialog.showModal();
    show(Math.min(index, entries.length - 1));
    select.focus();
  }
  return Object.freeze({ open });
})();
