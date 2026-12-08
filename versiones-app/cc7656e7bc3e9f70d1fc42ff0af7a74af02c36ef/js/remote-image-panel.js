"use strict";

// El destino del certificado determina dónde aparece cada copia en la escena.
window.RemoteImagePanel = (() => {
  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  function start(container, { category, send, editorMount }) {
    const certificates = category === "certificates";
    let snapshot = null, connected = false, pending = 0, error = "", catalogKey = "", copiesKey = "";
    let result = "";
    const notice = element("p", "remote-camera-notice");
    notice.setAttribute("role", "status");
    const feedback = element("p", "remote-camera-feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    const catalog = element("div", "remote-image-catalog");
    catalog.setAttribute("role", "group");
    catalog.setAttribute("aria-label", certificates ? "Certificados disponibles" : "Imágenes disponibles");
    const cameraMenu = element("div", "remote-certificate-menu");
    cameraMenu.hidden = true;
    cameraMenu.setAttribute("role", "menu");
    cameraMenu.setAttribute("aria-label", "Destino del certificado");
    let choosing = null, cameraMenuKey = "";
    const title = element("h3", "remote-camera-section-title");
    const copies = element("div", "remote-image-instances");
    const clear = choice(certificates ? "Quitar todos los certificados" : "Quitar todas las imágenes", "image-clear", category);
    clear.classList.add("remote-image-clear");
    container.replaceChildren(notice, feedback, catalog, ...(certificates ? [cameraMenu] : []), title, copies, clear);
    const custom = editorMount && CustomCertificateEditor.start(editorMount, async (value, assetId) => {
      await send({ type: "certificate-create", value, assetId });
      const button = [...catalog.querySelectorAll("button")].find(entry => entry.dataset.choiceValue === assetId);
      if (button && editorMount.open && !container.closest("[hidden]")) {
        editorMount.open = false;
        button.click();
      }
    });

    function closeMenu(focus = false) {
      const previous = choosing;
      choosing = null;
      cameraMenu.hidden = true;
      previous?.button.setAttribute("aria-expanded", "false");
      if (focus) previous?.button.focus({ preventScroll: true });
    }

    function dispatch(command, success = "") {
      if (!connected || !snapshot?.ready) return;
      result = error = ""; pending++; status();
      Promise.resolve().then(() => send(command)).then(() => { result = success; }).catch(reason => {
        error = reason?.message || "No se pudo aplicar el cambio. Volvé a intentarlo.";
      }).finally(() => { pending--; status(); });
    }

    function renderMenu() {
      if (!choosing) return;
      const cameras = snapshot?.cameras || [];
      const key = JSON.stringify(cameras.map(camera => [camera.id, camera.name]));
      if (cameraMenuKey === key) return;
      cameraMenuKey = key;
      const focused = [...cameraMenu.querySelectorAll("button")].find(button => button === document.activeElement);
      const heading = element("p", "remote-certificate-question", "¿Dónde querés colocar el certificado?");
      heading.setAttribute("role", "presentation");
      function destinationButton(label, destination) {
        const button = element("button", "remote-camera-choice", label);
        button.type = "button";
        Object.assign(button.dataset, destination);
        button.setAttribute("role", "menuitem");
        button.addEventListener("click", () => {
          const value = choosing?.id;
          if (value) dispatch({ type: "image", value, ...destination });
        });
        return button;
      }
      const buttons = cameras.map(camera => destinationButton(camera.name, { cameraId: camera.id }));
      buttons.push(destinationButton("Centro de Pantalla", { center: true }));
      const close = element("button", "remote-certificate-close", "×");
      close.type = "button";
      close.setAttribute("role", "menuitem");
      close.setAttribute("aria-label", "Cerrar menú de destinos");
      close.title = "Cerrar menú de destinos";
      close.addEventListener("click", () => closeMenu(true));
      cameraMenu.replaceChildren(heading, ...buttons, close);
      if (focused) {
        const sameDestination = buttons.find(button => button.dataset.cameraId === focused.dataset.cameraId && button.dataset.center === focused.dataset.center);
        (sameDestination || close).focus({ preventScroll: true });
      }
    }

    cameraMenu.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.preventDefault(); closeMenu(true); return; }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const buttons = [...cameraMenu.querySelectorAll("button")], index = buttons.indexOf(document.activeElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
        : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    });
    function closeOutside(event) {
      if (choosing && !cameraMenu.contains(event.target) && !choosing.button.contains(event.target)) closeMenu();
    }
    document.addEventListener?.("click", closeOutside);
    document.addEventListener?.("focusin", event => {
      if (event.target.matches(":focus-visible")) closeOutside(event);
    });

    function choice(label, type, value) {
      const button = element("button", "remote-camera-choice", label);
      button.type = "button";
      button.dataset.choiceType = type;
      button.dataset.choiceValue = value;
      if (type === "image") {
        button.title = certificates ? "Elegir dónde colocar el certificado" : "Poner en pantalla; cada clic agrega otra copia";
        if (certificates) { button.setAttribute("aria-haspopup", "menu"); button.setAttribute("aria-expanded", "false"); }
      }
      button.addEventListener("click", () => {
        if (!connected || !snapshot?.ready) return;
        if (certificates && type === "image") {
          const same = choosing?.button === button;
          closeMenu();
          if (same) return;
          choosing = { id: value, button };
          button.setAttribute("aria-expanded", "true");
          renderMenu(); cameraMenu.hidden = false;
          cameraMenu.querySelector("button")?.focus();
        } else { closeMenu(); dispatch({ type, value }); }
      });
      return button;
    }

    function replace(list, nodes) {
      const previous = list.contains(document.activeElement) ? document.activeElement.dataset.choiceValue : null;
      list.replaceChildren(...nodes);
      if (previous) {
        const replacement = [...list.querySelectorAll("button")].find(button => button.dataset.choiceValue === previous);
        // Si se quitó la última copia, devolver el foco a su catálogo.
        (replacement || catalog.querySelector("button"))?.focus({ preventScroll: true });
      }
    }

    function catalogEntry(item) {
      const row = element("div", "remote-image-entry");
      const show = choice(item.name, "image", item.id);
      show.classList.add("remote-image-choice");
      const image = element("img", "remote-image-thumbnail");
      image.alt = "";
      image.decoding = "async";
      image.loading = "lazy";
      row.append(image, show);
      if (!certificates) return row;
      row.classList.add("remote-certificate-entry");
      const remove = element("button", "remote-camera-choice remote-certificate-delete", "Eliminar");
      remove.type = "button";
      remove.setAttribute("aria-label", `Eliminar certificado: ${item.name}`);
      remove.addEventListener("click", () => {
        if (remove.disabled || !window.confirm(`¿Eliminar “${item.name}” de la biblioteca de todos los episodios y quitar sus copias de la escena?`)) return;
        closeMenu();
        dispatch({ type: "certificate-delete", value: item.id }, `“${item.name}” eliminado de la biblioteca y de la escena.`);
      });
      row.append(remove);
      return row;
    }

    function status() {
      if (choosing && (!connected || !snapshot?.ready)) closeMenu();
      notice.textContent = !connected ? "La escena está desconectada. Volvé a abrir el control desde la ventana principal." : snapshot?.message || "";
      notice.hidden = !notice.textContent;
      feedback.textContent = error || snapshot?.screenImages?.message || snapshot?.library?.error || (pending ? "Aplicando…" : result);
      feedback.classList.toggle("is-error", Boolean(error || snapshot?.library?.error) || snapshot?.screenImages?.status === "error");
      container.setAttribute("aria-busy", String(pending > 0));
      container.querySelectorAll("button").forEach(button => { button.disabled = !connected || !snapshot?.ready; });
      const libraryReady = connected && snapshot?.ready && snapshot.library?.ready && !snapshot.library.loading && !snapshot.library.saving;
      custom?.setAvailable(libraryReady);
      catalog.querySelectorAll(".remote-certificate-delete").forEach(button => { button.disabled = !libraryReady || pending > 0; });
      clear.disabled ||= !(snapshot?.screenImages?.items || []).some(item => item.category === category);
    }

    function update(value) {
      snapshot = value;
      const items = (snapshot?.images || []).filter(item => item.category === category);
      const key = JSON.stringify(items.map(item => [item.id, item.name]));
      if (key !== catalogKey) {
        closeMenu();
        catalogKey = key;
        replace(catalog, items.length ? items.map(catalogEntry) : [element("p", "remote-camera-empty",
          certificates ? "Agregá certificados desde Opciones → Certificados." : "Agregá imágenes desde Opciones → Mis Imágenes.")]);
      }
      const previews = new Map(items.map(item => [item.id, item.thumbnail]));
      for (const row of catalog.querySelectorAll(".remote-image-entry")) {
        const image = row.querySelector("img");
        const preview = previews.get(row.querySelector("button").dataset.choiceValue) || "";
        if ((image.getAttribute("src") || "") === preview) continue;
        if (preview) image.setAttribute("src", preview);
        else image.removeAttribute("src");
      }
      renderMenu();
      const names = new Map(items.map(item => [item.id, item.name]));
      for (const item of items) {
        if (item.duplicateId && !names.has(item.duplicateId)) names.set(item.duplicateId, item.name);
      }
      const entries = (snapshot?.screenImages?.items || []).filter(item => item.category === category)
        .map(item => ({ ...item, name: names.get(item.id) || "Imagen no disponible" }));
      title.textContent = `En pantalla (${entries.length})`;
      const nextCopiesKey = JSON.stringify(entries.map(item => [item.instanceId, item.name]));
      if (nextCopiesKey !== copiesKey) {
        copiesKey = nextCopiesKey;
        replace(copies, entries.map((item, index) => choice(`Quitar ${item.name} · copia ${index + 1}`, "image-remove", item.instanceId)));
      }
      clear.hidden = !entries.length;
      status();
    }
    status();
    return Object.freeze({ update, setConnected(value) { connected = Boolean(value); status(); } });
  }
  return Object.freeze({ start });
})();
