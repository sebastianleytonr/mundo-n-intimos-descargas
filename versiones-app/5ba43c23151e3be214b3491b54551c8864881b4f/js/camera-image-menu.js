"use strict";

// El menú opera sobre una copia concreta; CameraImages conserva el guardado global.
window.CameraImageMenu = (() => {
  let started = false, layer, menu, button, feedback, target = null;

  function selection(element) {
    const overlay = element.closest?.(".camera-image-overlay");
    if (!overlay) return null;
    const container = overlay.closest(".preview-surface");
    return container && { overlay, container, instanceId: overlay.dataset.instanceId };
  }

  function current(value) {
    return value?.overlay.isConnected
      && CameraImages.get().items.some(item => item.instanceId === value.instanceId);
  }

  function close(restoreFocus = false) {
    const previous = target;
    target = null;
    layer.hidden = true;
    previous?.overlay.classList.remove("is-selected");
    if (restoreFocus && current(previous)) previous.overlay.focus({ preventScroll: true });
  }

  async function remove(value) {
    if (!current(value) || !GlobalSave.isReady()) return;
    try {
      await CameraImages.remove(value.instanceId);
      close();
      value.container.focus({ preventScroll: true });
    } catch (error) {
      feedback.textContent = error.message || "No se pudo eliminar esta copia. Volvé a intentarlo.";
      feedback.hidden = false;
    }
  }

  function open(value, event) {
    close();
    CameraMenu.close();
    value.overlay.focus({ preventScroll: true });
    target = value;
    feedback.textContent = "";
    feedback.hidden = true;
    button.disabled = !GlobalSave.isReady();
    layer.hidden = false;
    const bounds = value.overlay.getBoundingClientRect();
    const x = event.clientX || bounds.left + bounds.width / 2;
    const y = event.clientY || bounds.top + bounds.height / 2;
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`;
    button.focus({ preventScroll: true });
    // El foco pasa al menú, pero la copia elegida continúa identificada.
    value.overlay.classList.add("is-selected");
  }

  function start() {
    if (started) return;
    started = true;
    layer = document.createElement("div");
    layer.id = "camera-image-menu-layer";
    layer.className = "camera-menu-layer";
    layer.hidden = true;
    layer.innerHTML = '<div class="camera-context-menu" role="menu" aria-label="Imagen o certificado"><button type="button" class="camera-menu-item" role="menuitem">Eliminar</button><p class="camera-menu-feedback is-error" role="alert" hidden></p></div>';
    menu = layer.querySelector("[role=menu]");
    button = layer.querySelector("button");
    feedback = layer.querySelector("[role=alert]");
    document.body.append(layer);
    button.addEventListener("click", () => { void remove(target); });

    document.addEventListener("contextmenu", event => {
      const value = selection(event.target);
      if (!value || !current(value)) return;
      event.preventDefault(); event.stopPropagation();
      open(value, event);
    }, true);
    document.addEventListener("pointerdown", event => {
      if (target && !menu.contains(event.target)) close();
    }, true);
    document.addEventListener("focusin", event => {
      if (target && !menu.contains(event.target) && !target.overlay.contains(event.target)) close();
    });
    document.addEventListener("keydown", event => {
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Delete") {
        const value = menu.contains(event.target) ? target : selection(event.target);
        if (!value || event.target.closest("input, textarea, select, [contenteditable]")) return;
        event.preventDefault(); event.stopPropagation();
        void remove(value);
      } else if (target && event.key === "Escape") {
        event.preventDefault(); event.stopPropagation(); close(true);
      } else if (target && event.key === "Tab") {
        close(true);
      } else if (target && ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault(); button.focus({ preventScroll: true });
      } else if (["ContextMenu", "F10"].includes(event.key) && (event.key !== "F10" || event.shiftKey)) {
        const value = selection(event.target);
        if (!value || !current(value)) return;
        event.preventDefault(); event.stopPropagation(); open(value, event);
      }
    }, true);
    window.addEventListener("blur", () => close());
    window.addEventListener("resize", () => close());
    document.addEventListener("scroll", () => close(), true);
    document.addEventListener("visibilitychange", () => { if (document.hidden) close(); });
    CameraImages.subscribe(() => { if (target && !current(target)) close(); });
    GlobalSave.subscribe(() => { if (target && (!GlobalSave.isReady() || !current(target))) close(); });
  }

  return Object.freeze({ start, close });
})();
