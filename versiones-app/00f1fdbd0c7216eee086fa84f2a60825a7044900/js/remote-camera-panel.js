"use strict";

// Interfaz de la ventana auxiliar. No necesita acceder al DOM de la escena.
window.RemoteCameraPanel = (() => {
  const groups = [
    { id: "effects", label: "Efectos", type: "filter", empty: "No hay efectos disponibles." },
    { id: "ornaments", label: "Adornos", type: "filter", empty: "No hay adornos disponibles." },
    { id: "custom", label: "Mis adornos", type: "filter", empty: "Agregá adornos desde Opciones → Crear filtro." },
  ];
  const powerfulGroups = [
    { id: "powerful", label: "Transformaciones", type: "filter", empty: "No hay efectos disponibles." },
    { id: "styling", label: "Peinados y barbas", type: "filter", empty: "No hay estilos disponibles." },
  ];
  const legacyIntensity = { soft: 0.5, bold: 1, absurd: 1.5 };
  const panels = new Set();
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  function start(container, { send, powerful = false }) {
    const visibleGroups = powerful ? powerfulGroups : groups;
    let snapshot = null;
    let connected = true;
    let selected = null;
    let catalogKey = "";
    let intensityDraft = null;
    let colorTarget = null;
    let activeGroup = visibleGroups[0].id;
    let cards = new Map();
    const root = element("div", "remote-cameras");
    const notice = element("p", "remote-camera-notice");
    notice.setAttribute("role", "status");
    root.append(notice);
    const selector = element("div", "remote-camera-selector");
    selector.setAttribute("role", "group");
    selector.setAttribute("aria-label", "Elegir cámara");
    const body = element("section", "remote-camera-options");
    const heading = element("h3", "remote-camera-options-title");
    const feedback = element("p", "remote-camera-feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    const clear = element("div", "remote-camera-clear");
    const catalog = element("div", "remote-camera-catalog");
    const catalogTabs = element("div", "remote-camera-catalog-tabs");
    catalogTabs.setAttribute("role", "tablist");
    catalogTabs.setAttribute("aria-label", "Categorías de filtros");
    const groupId = (group, suffix) => container.id + "-" + group.id + "-" + suffix;
    function selectGroup(id, focus = false) {
      activeGroup = id;
      for (const button of catalogTabs.children) {
        const selected = button.dataset.category === id;
        button.setAttribute("aria-selected", String(selected));
        button.tabIndex = selected ? 0 : -1;
        if (selected && focus) button.focus();
      }
      for (const section of catalog.children) section.hidden = section.dataset.category !== id;
    }
    if (powerful) {
      for (const [index, group] of visibleGroups.entries()) {
        const button = element("button", "", group.label);
        button.type = "button";
        button.dataset.category = group.id;
        button.id = groupId(group, "tab");
        button.setAttribute("role", "tab");
        button.setAttribute("aria-controls", groupId(group, "panel"));
        button.addEventListener("click", () => selectGroup(group.id));
        button.addEventListener("keydown", event => {
          const last = visibleGroups.length - 1;
          const next = event.key === "Home" ? 0 : event.key === "End" ? last : event.key === "ArrowRight" ? (index + 1) % visibleGroups.length
            : event.key === "ArrowLeft" ? (index + last) % visibleGroups.length : null;
          if (next === null) return;
          event.preventDefault();
          selectGroup(visibleGroups[next].id, true);
        });
        catalogTabs.append(button);
      }
      selectGroup(activeGroup);
    }
    const intensity = element("div", "remote-camera-intensity");
    intensity.hidden = true;
    intensity.setAttribute("role", "group");
    intensity.setAttribute("aria-label", "Intensidad del filtro");
    const intensityLabel = element("label", "remote-camera-intensity-control");
    const intensityHeader = element("span", "remote-camera-intensity-heading");
    const intensityValue = element("output", "remote-camera-intensity-value");
    intensityHeader.append(element("span", "", "Intensidad"), intensityValue);
    const intensitySlider = element("input", "remote-camera-intensity-slider");
    intensitySlider.type = "range";
    intensitySlider.min = "0";
    intensitySlider.max = "100";
    intensitySlider.step = "1";
    intensitySlider.setAttribute("aria-label", "Intensidad del filtro");
    const intensityScale = element("div", "remote-camera-intensity-scale");
    intensityScale.setAttribute("aria-hidden", "true");
    ["Suave", "Exagerada", "Absurda"].forEach(label => intensityScale.append(element("span", "", label)));
    intensityLabel.append(intensityHeader, intensitySlider);
    intensity.append(intensityLabel, intensityScale);
    intensitySlider.addEventListener("input", () => {
      intensityDraft = { cameraId: selected, filterId: currentFilter()?.selected, position: Number(intensitySlider.value) };
      showIntensity(intensityDraft.position);
    });
    // Confirmar al soltar el control (o con cada paso del teclado). Las
    // notificaciones de la escena no deben mover el slider durante el gesto.
    intensitySlider.addEventListener("change", () => {
      if (intensitySlider.disabled) return;
      const draft = intensityDraft || { cameraId: selected, filterId: currentFilter()?.selected, position: Number(intensitySlider.value) };
      intensityDraft = draft;
      action(cards.get(draft.cameraId), "intensity", (50 + draft.position) / 100, draft.filterId).finally(() => {
        if (intensityDraft === draft) { intensityDraft = null; updateStatus(); }
      });
    });
    intensitySlider.addEventListener("pointercancel", () => { intensityDraft = null; updateStatus(); });
    const colorLabel = element("label", "remote-camera-color");
    const colorName = element("span");
    const colorPicker = element("input");
    colorPicker.type = "color";
    colorLabel.append(colorName, colorPicker);
    const rememberColorTarget = () => { colorTarget = { cameraId: selected, filterId: currentFilter()?.selected }; };
    colorPicker.addEventListener("pointerdown", rememberColorTarget);
    colorPicker.addEventListener("keydown", rememberColorTarget);
    colorPicker.addEventListener("change", () => {
      const target = colorTarget || { cameraId: selected, filterId: currentFilter()?.selected };
      colorTarget = null;
      action(cards.get(target.cameraId), "filter-color", colorPicker.value, target.filterId);
    });
    clear.append(choice("Sin filtro", "filter", "none"));
    body.append(heading, feedback, clear, intensity, colorLabel);
    if (powerful) body.append(catalogTabs);
    body.append(catalog);

    function action(card, type, value, filterId) {
      if (!card) return Promise.resolve();
      card.error = "";
      card.pending++;
      updateStatus();
      return Promise.resolve().then(() => send({ type, cameraId: card.id, value, ...(filterId ? { filterId } : {}) })).catch(error => {
        card.error = error?.message || "No se pudo aplicar el cambio. Volvé a intentarlo.";
      }).finally(() => { card.pending--; updateStatus(); });
    }

    function choice(label, type, value) {
      const button = element("button", "remote-camera-choice", label);
      button.type = "button";
      button.dataset.choiceType = type;
      button.dataset.choiceValue = value === null ? "" : value;
      if (type === "filter") button.setAttribute("aria-pressed", "false");
      // Capturar el destino en el clic: cambiar de cámara mientras se envía
      // una acción pendiente nunca debe redirigir esa acción.
      button.addEventListener("click", () => {
        const next = value === currentFilter()?.selected ? "none" : value;
        action(cards.get(selected), type, next);
      });
      return button;
    }

    function showIntensity(position) {
      intensitySlider.value = String(position);
      const label = position === 0 ? "Suave" : position === 50 ? "Exagerada" : position === 100 ? "Absurda"
        : position < 50 ? "Entre Suave y Exagerada" : "Entre Exagerada y Absurda";
      text(intensityValue, `${position} / 100`);
      intensitySlider.setAttribute("aria-valuetext", `${label}, ${position} de 100`);
    }

    function createCard({ id, name, role }) {
      const card = { id, role, error: "", pending: 0 };
      card.trigger = element("button", "remote-camera-trigger");
      card.trigger.type = "button";
      card.trigger.dataset.camera = String(id);
      card.trigger.setAttribute("aria-pressed", String(selected === id));
      const mark = element("span", "remote-camera-mark", role === "host" ? "H" : String(id).padStart(2, "0"));
      mark.setAttribute("aria-hidden", "true");
      const labels = element("span", "remote-camera-labels");
      card.name = element("span", "remote-camera-name", name);
      card.summary = element("span", "remote-camera-summary", "Sin filtro");
      labels.append(card.name, card.summary);
      card.trigger.append(mark, labels);
      card.trigger.addEventListener("click", () => {
        panels.forEach(panel => panel.selectCamera(id));
      });
      return card;
    }

    root.append(selector, body);
    container.replaceChildren(root);

    function renderSelector() {
      const active = snapshot?.cameras || [];
      const previousIds = [...cards.keys()];
      if (previousIds.length === active.length && active.every((camera, index) => camera.id === previousIds[index])) return;
      const focused = document.activeElement;
      const previousSelection = selected;
      cards = new Map(active.map(camera => [camera.id, cards.get(camera.id) || createCard(camera)]));
      if (!cards.has(selected)) selected = active[0]?.id ?? null;
      const restoreFocus = selector.contains(focused) || (previousSelection !== selected && body.contains(focused));
      selector.replaceChildren(...[...cards.values()].map(card => card.trigger));
      if (restoreFocus) {
        const target = [...cards.values()].find(card => card.trigger === focused) || cards.get(selected);
        target?.trigger.focus({ preventScroll: true });
      }
    }

    function renderCatalog() {
      const optionsByGroup = new Map(visibleGroups.map(group => [group.id, []]));
      for (const option of snapshot?.filters || []) optionsByGroup.get(option.category)?.push(option);
      const key = JSON.stringify([...optionsByGroup.values()]);
      if (key === catalogKey) return;
      catalogKey = key;
      const previous = document.activeElement;
      const focusType = catalog.contains(previous) ? previous.dataset.choiceType : null;
      const focusValue = focusType ? previous.dataset.choiceValue : null;
      const scroll = new Map([...catalog.children].map(group => [group.dataset.category, group.querySelector(".remote-camera-choices").scrollTop]));
      catalog.replaceChildren(...visibleGroups.map(group => {
        const section = element("section", "remote-camera-group");
        section.dataset.category = group.id;
        const options = optionsByGroup.get(group.id);
        if (powerful) {
          section.id = groupId(group, "panel");
          section.setAttribute("role", "tabpanel");
          section.setAttribute("aria-labelledby", groupId(group, "tab"));
          section.hidden = group.id !== activeGroup;
        } else {
          section.append(element("h4", "remote-camera-group-title", group.label));
        }
        const list = element("div", "remote-camera-choices");
        if (options.length) options.forEach(item => {
          const button = choice(item.label || item.name, group.type, item.id);
          list.append(button);
        });
        else list.append(element("p", "remote-camera-empty", group.empty));
        section.append(list);
        return section;
      }));
      [...catalog.children].forEach(group => { group.querySelector(".remote-camera-choices").scrollTop = scroll.get(group.dataset.category) || 0; });
      if (focusType) {
        const replacement = [...catalog.querySelectorAll("button")].find(node => node.dataset.choiceType === focusType && node.dataset.choiceValue === focusValue);
        (replacement || cards.get(selected)?.trigger)?.focus({ preventScroll: true });
      }
    }

    function currentFilter() {
      return snapshot?.cameras?.find(camera => camera.id === selected)?.filter;
    }

    function updateStatus() {
      text(notice, !connected ? "La escena está desconectada. Volvé a abrir el control desde la ventana principal." : snapshot?.message || "");
      notice.hidden = !notice.textContent;
      cards.forEach(card => {
        const state = snapshot?.cameras?.find(camera => camera.id === card.id);
        if (state) {
          text(card.name, state.name);
          const filter = snapshot.filters?.find(item => item.id === state.filter?.selected);
          text(card.summary, filter?.label || "Sin filtro");
        }
        card.trigger.setAttribute("aria-label", `${card.role === "host" ? "Cámara del host" : `Cámara ${card.id}`}: ${card.name.textContent}`);
        card.trigger.setAttribute("aria-pressed", String(selected === card.id));
      });
      const card = cards.get(selected);
      body.hidden = !card;
      if (!card) return;
      const state = snapshot?.cameras?.find(camera => camera.id === selected);
      const filter = snapshot?.filters?.find(item => item.id === state?.filter?.selected);
      const disabled = !connected || !snapshot?.ready || !state;
      text(heading, `Opciones de ${card.name.textContent}`);
      const messages = [state?.filter].filter(item => ["loading", "waiting", "error"].includes(item?.status) && item.message).map(item => item.message);
      text(feedback, card.error || messages.join(" ") || (card.pending ? "Aplicando…" : ""));
      feedback.classList.toggle("is-error", Boolean(card.error) || state?.filter?.status === "error");
      feedback.hidden = !feedback.textContent;
      const intensityVisible = Boolean(filter?.supportsIntensity);
      if (!intensityVisible && intensity.contains(document.activeElement)) card.trigger.focus({ preventScroll: true });
      intensity.hidden = !intensityVisible;
      intensitySlider.disabled = disabled || !intensityVisible;
      if (intensitySlider.disabled) intensityDraft = null;
      intensitySlider.setAttribute("aria-label", filter ? "Intensidad de " + filter.label : "Intensidad del filtro");
      text(intensityHeader.firstElementChild, filter ? "Intensidad de " + filter.label : "Intensidad");
      const amount = typeof state?.filter?.intensity === "number" ? state.filter.intensity : legacyIntensity[state?.filter?.intensity] ?? 1;
      const inDraft = intensityDraft?.cameraId === selected && intensityDraft.filterId === filter?.id;
      showIntensity(inDraft ? intensityDraft.position : Math.max(0, Math.min(100, Math.round((amount - 0.5) * 100))));
      if (!filter?.color && colorLabel.contains(document.activeElement)) card.trigger.focus({ preventScroll: true });
      colorLabel.hidden = !filter?.color;
      colorPicker.disabled = disabled || !filter?.color;
      if (filter?.color) {
        text(colorName, "Color de " + filter.label);
        const picking = document.activeElement === colorPicker && colorTarget?.cameraId === selected && colorTarget.filterId === filter.id;
        if (!picking) colorPicker.value = state.filter.color || filter.color;
      }
      body.setAttribute("aria-label", heading.textContent);
      body.setAttribute("aria-busy", String(card.pending > 0));
      body.querySelectorAll("button[data-choice-value]").forEach(button => {
        button.disabled = disabled;
        const value = button.dataset.choiceValue;
        const pressed = value === state?.filter?.selected;
        button.setAttribute("aria-pressed", String(Boolean(pressed)));
      });
    }

    function update(value) {
      snapshot = value;
      renderSelector();
      renderCatalog();
      updateStatus();
    }
    const controller = Object.freeze({
      update,
      selectCamera(id) {
        if (!cards.has(id) || selected === id) return;
        selected = id;
        intensityDraft = null;
        updateStatus();
      },
      setConnected(value) { connected = Boolean(value); updateStatus(); },
    });
    panels.add(controller);
    updateStatus();
    return controller;
  }

  return Object.freeze({ start, update(snapshot) { panels.forEach(panel => panel.update(snapshot)); } });
})();
