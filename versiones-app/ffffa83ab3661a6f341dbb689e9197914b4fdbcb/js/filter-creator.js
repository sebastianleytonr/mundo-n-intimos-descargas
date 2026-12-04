"use strict";

window.FilterCreator = (() => {
  const contacts = [
    { key: "leftEye", id: "eye-left", label: "Ojo a la izquierda", target: "el centro del ojo a la izquierda de la imagen", color: "#ffdb78", x: .35, y: .4 },
    { key: "rightEye", id: "eye-right", label: "Ojo a la derecha", target: "el centro del ojo a la derecha de la imagen", color: "#94abff", x: .65, y: .4 },
    { key: "nose", id: "nose", label: "Nariz", target: "la punta de la nariz", color: "#89e0bc", x: .5, y: .55 },
    { key: "mouth", id: "mouth", label: "Boca", target: "el centro de la boca", color: "#ff9fc6", x: .5, y: .7 },
  ];
  function start(panel, { setBusy = () => {} } = {}) {
    panel.innerHTML = `
      <p class="filter-intro">Creá una imagen que siga tu cara. Elegí qué puntos de contacto querés usar: ojos, nariz o boca.</p>
      <p class="episode-name-help">Para conservar el fondo transparente, usá un PNG o WebP con transparencia.</p>
      <p class="filter-availability" id="filter-availability" role="status"></p>
      <fieldset class="filter-editor" id="filter-editor" disabled>
        <label class="episode-name-label" for="custom-filter-name">Nombre del filtro</label>
        <input class="episode-name-input" id="custom-filter-name" type="text" maxlength="48" placeholder="Ej.: Mi personaje" autocomplete="off" />
        <label class="episode-name-label filter-upload-label" for="custom-filter-image">Imagen del filtro</label>
        <input class="archive-input" id="custom-filter-image" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" aria-describedby="filter-image-help" />
        <p class="episode-name-help" id="filter-image-help">PNG, JPG o WebP · hasta 16 MB. La imagen conserva sus proporciones.</p>
        <div class="filter-workbench" id="filter-workbench" hidden>
          <fieldset class="filter-contact-choices"><legend>Puntos de contacto</legend>
            <p class="episode-name-help">Activá los que quieras usar y marcalos en la imagen. Alcanza con uno solo.</p>
            <div class="filter-contact-grid">${contacts.map((contact, index) => `<div class="filter-contact" style="--contact-color:${contact.color}">
              <label><input id="filter-use-${contact.key}" type="checkbox"${index < 2 ? " checked" : ""} />${index + 1} · ${contact.label}</label>
              <button class="episode-action" id="filter-${contact.id}" type="button" aria-label="Marcar ${contact.label.toLowerCase()}" aria-pressed="${index === 0}"${index >= 2 ? " disabled" : ""}>Marcar</button>
            </div>`).join("")}</div>
          </fieldset>
          <div id="filter-single-size" class="filter-single-size" hidden>
            <label for="filter-single-scale">Tamaño con un solo punto <output id="filter-scale-value" for="filter-single-scale">100 %</output></label>
            <input id="filter-single-scale" type="range" min="25" max="400" step="5" value="100" />
            <p class="episode-name-help">Al 100 %, el ancho de la imagen equivale a la distancia entre los ojos de la cara. El punto elegido fija su posición.</p>
          </div>
          <p class="filter-mark-help" id="filter-mark-help" aria-live="polite"></p>
          <div class="filter-canvas-wrap"><canvas id="filter-eye-canvas" tabindex="0" role="img" aria-label="Imagen para marcar puntos de contacto" aria-describedby="filter-mark-help filter-keyboard-help"></canvas></div>
          <p class="episode-name-help" id="filter-keyboard-help">Usá Marcar para ubicar o corregir un punto. Desactivá su casilla para dejar de usarlo. Con teclado: enfocá la imagen, mové el punto con las flechas y confirmá con Enter.</p>
        </div>
        <div class="filter-create-actions"><button class="episode-action episode-action-primary" id="custom-filter-save" type="button" disabled>Crear filtro</button></div>
      </fieldset>
      <p class="filter-feedback" id="custom-filter-feedback" role="status" aria-live="polite"></p>
      <div class="filter-library"><h2>Adornos para todos los episodios</h2><p class="episode-name-help">Aparecen en el control remoto → tarjeta de la cámara → Mis adornos.</p><ul id="custom-filter-library"></ul><p class="episode-name-help" id="custom-filter-empty">Todavía no creaste adornos.</p></div>`;
    const query = id => panel.querySelector(`#${id}`);
    const fieldset = query("filter-editor");
    const name = query("custom-filter-name");
    const file = query("custom-filter-image");
    const save = query("custom-filter-save");
    const feedback = query("custom-filter-feedback");
    const availability = query("filter-availability");
    const canvas = query("filter-eye-canvas");
    const context = canvas.getContext("2d");
    const workbench = query("filter-workbench");
    const help = query("filter-mark-help");
    const pointButtons = contacts.map(contact => query(`filter-${contact.id}`));
    const choices = contacts.map(contact => query(`filter-use-${contact.key}`));
    const scale = query("filter-single-scale");
    let allowed = false;
    let processing = false;
    let source = null;
    let png = null;
    let points = {};
    let active = 0;
    let cursor = { x: .35, y: .4 };
    let keyboard = false;
    let epoch = 0;

    const announce = (text, error = false) => { feedback.textContent = text; feedback.classList.toggle("is-error", error); };
    const selected = () => contacts.filter((contact, index) => choices[index].checked);
    const anchors = () => Object.fromEntries(selected().map(contact => [contact.key, points[contact.key]]));
    function pointError() {
      const used = selected();
      if (!used.length) return "Elegí al menos un punto de contacto.";
      if (used.some(contact => !points[contact.key])) return "";
      const marked = anchors();
      if (marked.leftEye && marked.rightEye && marked.leftEye.x >= marked.rightEye.x) return "El ojo 1 debe quedar a la izquierda del ojo 2.";
      const values = Object.values(marked);
      if (values.some((point, index) => values.slice(index + 1).some(other => Math.hypot((other.x - point.x) * canvas.width, (other.y - point.y) * canvas.height) < 8))) return "Separá los puntos al menos 8 píxeles para que el filtro pueda seguir la cara.";
      return "";
    }
    function validPoints() {
      return selected().length > 0 && selected().every(contact => points[contact.key]) && !pointError();
    }
    function controls() {
      fieldset.disabled = !allowed || processing;
      save.disabled = !allowed || processing || !png || !name.value.trim() || !validPoints();
      save.textContent = processing ? "Preparando…" : "Crear filtro";
      pointButtons.forEach((button, index) => {
        button.disabled = !choices[index].checked;
        button.setAttribute("aria-pressed", String(index === active && choices[index].checked));
        button.textContent = points[contacts[index].key] && choices[index].checked ? "Corregir ✓" : "Marcar";
      });
      query("filter-single-size").hidden = selected().length !== 1;
      query("filter-scale-value").textContent = `${scale.value} %`;
      canvas.setAttribute("aria-disabled", String(!allowed || processing || !selected().length));
    }
    function draw() {
      if (!source) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const factor = canvas.width / (canvas.getBoundingClientRect().width || Math.min(canvas.width, 480));
      function marker(point, index, pending = false) {
        const x = point.x * canvas.width, y = point.y * canvas.height;
        context.beginPath();
        context.arc(x, y, 11 * factor, 0, Math.PI * 2);
        context.fillStyle = pending ? "#ffffffb0" : contacts[index].color;
        context.fill();
        context.lineWidth = 2 * factor;
        context.strokeStyle = "#171923";
        context.stroke();
        context.fillStyle = "#171923";
        context.font = `bold ${12 * factor}px sans-serif`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(pending ? "+" : String(index + 1), x, y);
      }
      contacts.forEach((contact, index) => { if (choices[index].checked && points[contact.key]) marker(points[contact.key], index); });
      if (keyboard && active >= 0) marker(cursor, active, true);
    }
    function selectPoint(index, focus = false) {
      active = index;
      const contact = contacts[active];
      if (contact) cursor = points[contact.key] ? { ...points[contact.key] } : { x: contact.x, y: contact.y };
      const instruction = contact ? `Hacé clic en ${contact.target}.` : "";
      help.textContent = pointError() || (validPoints()
        ? (focus ? instruction : "Todos los puntos elegidos están marcados. Podés crear el filtro o corregirlos.")
        : instruction);
      if (focus) canvas.focus();
      draw();
      controls();
    }
    function mark(point) {
      if (!allowed || processing || !source || active < 0 || !choices[active].checked) return;
      points[contacts[active].key] = { x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) };
      announce("");
      const next = contacts.findIndex((contact, index) => choices[index].checked && !points[contact.key]);
      selectPoint(next >= 0 ? next : active);
    }
    pointButtons.forEach((button, index) => button.addEventListener("click", () => { keyboard = false; selectPoint(index, true); }));
    choices.forEach((choice, index) => choice.addEventListener("change", () => {
      keyboard = false;
      const next = choice.checked ? index : active === index ? choices.findIndex(input => input.checked) : active;
      selectPoint(next);
    }));
    scale.addEventListener("input", controls);
    canvas.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      const rect = canvas.getBoundingClientRect();
      keyboard = false;
      mark({ x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height });
    });
    canvas.addEventListener("keydown", event => {
      if (!allowed || processing || !source || active < 0) return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        keyboard = true;
        const step = event.shiftKey ? 10 : 1;
        cursor.x = Math.max(0, Math.min(1, cursor.x + (event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0) / canvas.width));
        cursor.y = Math.max(0, Math.min(1, cursor.y + (event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0) / canvas.height));
        draw();
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault(); keyboard = false; mark(cursor);
      }
    });
    name.addEventListener("input", controls);
    function reset() {
      epoch++;
      source?.close?.();
      source = png = null;
      points = {};
      choices.forEach((choice, index) => { choice.checked = index < 2; });
      scale.value = "100";
      selectPoint(0);
      name.value = file.value = "";
      query("filter-image-help").textContent = "PNG, JPG o WebP · hasta 16 MB. La imagen conserva sus proporciones.";
      workbench.hidden = true;
      keyboard = false;
      announce("");
      controls();
    }
    function busy(value) { processing = value; setBusy(value); controls(); }
    file.addEventListener("change", async () => {
      const uploaded = file.files[0];
      file.value = "";
      if (!uploaded || !allowed || processing) return;
      const token = ++epoch;
      busy(true);
      announce("Preparando la imagen…");
      let bitmap;
      try {
        if (!/\.(png|jpe?g|webp)$/i.test(uploaded.name) || (uploaded.type && !["image/png", "image/jpeg", "image/webp"].includes(uploaded.type))) throw new Error("Elegí una imagen PNG, JPG o WebP.");
        if (uploaded.size > 16 * 1024 * 1024) throw new Error("La imagen debe pesar como máximo 16 MB.");
        bitmap = await createImageBitmap(uploaded);
        if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 40000000) throw new Error("La imagen es demasiado grande. Usá una de hasta 40 megapíxeles.");
        const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
        const clean = document.createElement("canvas");
        clean.width = Math.max(1, Math.round(bitmap.width * scale));
        clean.height = Math.max(1, Math.round(bitmap.height * scale));
        clean.getContext("2d").drawImage(bitmap, 0, 0, clean.width, clean.height);
        const blob = await new Promise(resolve => clean.toBlob(resolve, "image/png"));
        if (!blob || blob.size > 16 * 1024 * 1024) throw new Error("No se pudo preparar esta imagen. Probá con una más pequeña.");
        if (token !== epoch) return;
        source?.close?.();
        source = clean;
        png = blob;
        canvas.width = clean.width; canvas.height = clean.height;
        points = {};
        keyboard = false;
        workbench.hidden = false;
        query("filter-image-help").textContent = `${uploaded.name} · ${clean.width} × ${clean.height} px · imagen lista`;
        if (!name.value.trim()) name.value = uploaded.name.replace(/\.[^.]+$/, "").slice(0, 48);
        selectPoint(choices.findIndex(choice => choice.checked));
        announce("Imagen lista. Elegí y marcá los puntos que querés usar para seguir la cara.");
      } catch (error) { if (token === epoch) announce(error.message || "No se pudo abrir la imagen.", true); }
      finally { bitmap?.close(); busy(false); }
    });
    save.addEventListener("click", async () => {
      if (save.disabled) return;
      busy(true);
      announce("Guardando el filtro para todos los episodios…");
      try {
        const result = await CustomFilters.add({ name: name.value, blob: png, width: canvas.width, height: canvas.height, anchors: anchors(), singlePointScale: Number(scale.value) / 100 });
        reset();
        announce(result.saved ? `“${result.record.name}” guardado. Ya aparece en el control remoto → tarjeta de la cámara → Mis adornos.` : `“${result.record.name}” está pendiente de guardado. ${result.message} Usá Reintentar guardado.`, !result.saved);
      } catch (error) { announce(error.message || "No se pudo guardar el filtro. La imagen y los puntos se conservan para reintentar.", true); }
      finally { busy(false); }
    });
    function renderLibrary() {
      const list = query("custom-filter-library");
      list.replaceChildren(...CustomFilters.list().map(item => {
        const row = document.createElement("li");
        const icon = document.createElement("span"); icon.textContent = "✓"; icon.setAttribute("aria-hidden", "true");
        const label = document.createElement("span"); label.textContent = item.name;
        row.append(icon, label); return row;
      }));
      query("custom-filter-empty").hidden = list.childElementCount > 0;
    }
    CustomFilters.subscribe(renderLibrary);
    new ResizeObserver(draw).observe(canvas);
    renderLibrary();
    return {
      setAvailable(value) {
        allowed = Boolean(value);
        availability.textContent = allowed ? "" : "Autorizá el acceso en Permisos Requeridos para crear filtros globales. Si hay una operación pendiente, esperá a que termine.";
        availability.hidden = allowed || processing;
        controls();
      },
    };
  }
  return Object.freeze({ start });
})();
