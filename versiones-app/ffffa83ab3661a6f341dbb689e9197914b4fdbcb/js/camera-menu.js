"use strict";

// El menú vive fuera de la escena para no quedar recortado por las cámaras.
// Los filtros y las imágenes se administran desde el control remoto.
window.CameraMenu = (() => {
  let started = false;
  let layer, menu, trigger;
  let activeCamera = null;

  function close(restoreFocus = false) {
    if (!activeCamera) return;
    const previous = activeCamera;
    activeCamera = null;
    layer.hidden = true;
    previous.element.setAttribute("aria-expanded", "false");
    if (restoreFocus && previous.element.isConnected) previous.element.focus({ preventScroll: true });
  }

  function open(element, x, y) {
    const id = Number(element.id.replace("camera-", ""));
    if (window.CameraStreams?.isActive?.(id) === false || element.closest("[hidden]")) return;
    close();
    activeCamera = { element, id };
    const name = element.closest(".camera-block").querySelector(".camera-name")?.textContent || `Cámara ${activeCamera.id}`;
    const color = getComputedStyle(element).getPropertyValue("--accent").trim();
    layer.style.setProperty("--menu-accent", color || "#ff7d70");
    menu.setAttribute("aria-label", `Opciones de cámara de ${name}`);
    element.setAttribute("aria-expanded", "true");
    layer.hidden = false;
    const margin = 8;
    const bounds = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(margin, Math.min(x, innerWidth - bounds.width - margin))}px`;
    menu.style.top = `${Math.max(margin, Math.min(y, innerHeight - bounds.height - margin))}px`;
    trigger.focus({ preventScroll: true });
  }

  function start() {
    if (started) return;
    started = true;
    layer = document.createElement("div");
    layer.className = "camera-menu-layer";
    layer.hidden = true;
    layer.innerHTML = `
      <div class="camera-context-menu" id="camera-context-menu" role="menu">
        <button class="camera-menu-item camera-framing-trigger" type="button" role="menuitem" tabindex="-1">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v14h14M3 7h14v14M3 3l18 18"/></svg>
          <span>Encuadre</span>
        </button>
      </div>`;
    document.body.append(layer);
    menu = layer.querySelector("#camera-context-menu");
    trigger = layer.querySelector(".camera-framing-trigger");
    trigger.addEventListener("click", () => {
      const id = activeCamera?.id;
      close();
      if (id) window.CameraFraming?.open(id);
    });
    layer.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.key === "Tab") {
        close(true);
      } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        trigger.focus({ preventScroll: true });
      }
    });
    layer.addEventListener("contextmenu", event => event.preventDefault());
    document.querySelectorAll(".camera-window").forEach(element => {
      const id = Number(element.id.replace("camera-", ""));
      element.tabIndex = 0;
      element.setAttribute("role", "button");
      element.setAttribute("aria-label", id === 6 ? "Opciones de la cámara del host" : `Opciones de cámara ${id}`);
      element.setAttribute("aria-haspopup", "menu");
      element.setAttribute("aria-controls", "camera-context-menu");
      element.setAttribute("aria-expanded", "false");
      element.title = "Clic derecho para ajustar el encuadre";
      element.addEventListener("contextmenu", event => {
        // Las imágenes superpuestas administran su propio menú de eliminación.
        if (event.defaultPrevented || event.target.closest(".camera-image-overlay")) return;
        event.preventDefault();
        const bounds = element.getBoundingClientRect();
        open(element, event.clientX || bounds.left + 16, event.clientY || bounds.top + 16);
      });
      element.addEventListener("keydown", event => {
        // No convertir las teclas de imágenes ni del editor de encuadre en menús.
        if (event.target !== element || event.defaultPrevented) return;
        if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10") || event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          const bounds = element.getBoundingClientRect();
          open(element, bounds.left + 16, bounds.top + 16);
        }
      });
    });
    document.addEventListener("pointerdown", event => {
      if (activeCamera && !layer.contains(event.target)) close();
    });
    document.addEventListener("focusin", event => {
      if (activeCamera && !layer.contains(event.target)) close();
    });
    window.addEventListener("episode-layout-change", () => close());
    window.addEventListener("blur", () => close());
    window.addEventListener("resize", () => close(true));
    document.addEventListener("scroll", event => {
      if (activeCamera && !layer.contains(event.target)) close();
    }, { capture: true, passive: true });
    window.CameraStreams?.subscribe?.((id, stream) => { if (activeCamera?.id === id && stream.active === false) close(); });
    GlobalSave.subscribe(status => { if (status.state === "conflict") close(); });
  }

  return Object.freeze({ start, close });
})();
