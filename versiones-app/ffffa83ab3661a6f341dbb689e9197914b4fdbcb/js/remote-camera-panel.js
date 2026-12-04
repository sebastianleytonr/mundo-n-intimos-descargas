"use strict";

// Interfaz de la ventana auxiliar. No necesita acceder al DOM de la escena.
window.RemoteCameraPanel = (() => {
  const groups = [
    { id: "effects", label: "Efectos", type: "filter", empty: "No hay efectos disponibles." },
    { id: "ornaments", label: "Adornos", type: "filter", empty: "No hay adornos disponibles." },
    { id: "custom", label: "Mis adornos", type: "filter", empty: "Agregá adornos desde Opciones → Crear filtro." },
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

  function start(container, { send }) {
    let snapshot = null;
    let connected = true;
    let selected = null;
    let catalogKey = "";
    let intensityDraft = null;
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
      intensityDraft = { cameraId: selected, position: Number(intensitySlider.value) };
      showIntensity(intensityDraft.position);
    });
    // Confirmar al soltar el control (o con cada paso del teclado). Las
    // notificaciones de la escena no deben mover el slider durante el gesto.
    intensitySlider.addEventListener("change", () => {
      if (intensitySlider.disabled) return;
      const draft = intensityDraft || { cameraId: selected, position: Number(intensitySlider.value) };
      intensityDraft = draft;
      action(cards.get(draft.cameraId), "intensity", (50 + draft.position) / 100).finally(() => {
        if (intensityDraft === draft) { intensityDraft = null; updateStatus(); }
      });
    });
    intensitySlider.addEventListener("pointercancel", () => { intensityDraft = null; updateStatus(); });
    clear.append(choice("Sin filtro", "filter", "none"));
    body.append(heading, feedback, clear, intensity, catalog);

    function action(card, type, value) {
      if (!card) return Promise.resolve();
      card.error = "";
      card.pending++;
      updateStatus();
      return Promise.resolve().then(() => send({ type, cameraId: card.id, value })).catch(error => {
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
      button.addEventListener("click", () => action(cards.get(selected), type, value));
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
        selected = id;
        updateStatus();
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
      const key = JSON.stringify(snapshot?.filters || []);
      if (key === catalogKey) return;
      catalogKey = key;
      const previous = document.activeElement;
      const focusType = catalog.contains(previous) ? previous.dataset.choiceType : null;
      const focusValue = focusType ? previous.dataset.choiceValue : null;
      const scroll = new Map([...catalog.children].map(group => [group.dataset.category, group.querySelector(".remote-camera-choices").scrollTop]));
      catalog.replaceChildren(...groups.map(group => {
        const section = element("section", "remote-camera-group");
        section.dataset.category = group.id;
        const options = snapshot?.filters?.filter(item => item.category === group.id) || [];
        const summary = element("h4", "remote-camera-group-title");
        summary.append(element("span", "", group.label), element("span", "remote-camera-count", String(options.length)));
        const list = element("div", "remote-camera-choices");
        if (options.length) options.forEach(item => {
          const button = choice(item.label || item.name, group.type, item.id);
          list.append(button);
        });
        else list.append(element("p", "remote-camera-empty", group.empty));
        section.append(summary, list);
        return section;
      }));
      [...catalog.children].forEach(group => { group.querySelector(".remote-camera-choices").scrollTop = scroll.get(group.dataset.category) || 0; });
      if (focusType) {
        const replacement = [...catalog.querySelectorAll("button")].find(node => node.dataset.choiceType === focusType && node.dataset.choiceValue === focusValue);
        (replacement || cards.get(selected)?.trigger)?.focus({ preventScroll: true });
      }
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
      text(heading, `Opciones de ${card.name.textContent}`);
      const messages = [state?.filter].filter(item => ["loading", "waiting", "error"].includes(item?.status) && item.message).map(item => item.message);
      text(feedback, card.error || messages.join(" ") || (card.pending ? "Aplicando…" : ""));
      feedback.classList.toggle("is-error", Boolean(card.error) || state?.filter?.status === "error");
      feedback.hidden = !feedback.textContent;
      const intensityVisible = Boolean(filter?.supportsIntensity);
      if (!intensityVisible && intensity.contains(document.activeElement)) card.trigger.focus({ preventScroll: true });
      intensity.hidden = !intensityVisible;
      intensitySlider.disabled = !connected || !snapshot?.ready || !state || !intensityVisible;
      if (intensitySlider.disabled) intensityDraft = null;
      const amount = typeof state?.filter?.intensity === "number" ? state.filter.intensity : legacyIntensity[state?.filter?.intensity] ?? 1;
      showIntensity(intensityDraft?.cameraId === selected ? intensityDraft.position : Math.max(0, Math.min(100, Math.round((amount - 0.5) * 100))));
      body.setAttribute("aria-label", heading.textContent);
      body.setAttribute("aria-busy", String(card.pending > 0));
      body.querySelectorAll("button").forEach(button => {
        button.disabled = !connected || !snapshot?.ready || !state;
        const value = button.dataset.choiceValue;
        const pressed = state?.filter?.selected === value;
        button.setAttribute("aria-pressed", String(Boolean(pressed)));
      });
    }

    function update(value) {
      snapshot = value;
      renderSelector();
      renderCatalog();
      updateStatus();
    }
    const controller = Object.freeze({ update, setConnected(value) { connected = Boolean(value); updateStatus(); } });
    panels.add(controller);
    updateStatus();
    return controller;
  }

  return Object.freeze({ start, update(snapshot) { panels.forEach(panel => panel.update(snapshot)); } });
})();
