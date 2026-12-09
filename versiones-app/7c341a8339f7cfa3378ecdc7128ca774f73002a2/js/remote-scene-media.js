"use strict";

window.RemoteSceneMedia = (() => {
  function start(root, { send, setEnabled }) {
    const feedback = root.querySelector("#remote-media-feedback");
    const current = root.querySelector("#remote-media-current");
    const active = root.querySelector("#remote-media-active");
    const pause = root.querySelector("#remote-media-pause");
    const stop = root.querySelector("#remote-media-stop");
    const fullscreen = root.querySelector("#remote-media-fullscreen");
    const clear = root.querySelector("#remote-media-clear");
    const sections = [...root.querySelectorAll("[data-media-format]")].map(panel => ({
      format: panel.dataset.mediaFormat,
      picker: panel.querySelector(".remote-media-add"),
      input: panel.querySelector("input"),
      empty: panel.querySelector(".remote-media-empty"),
      list: panel.querySelector(".remote-media-list"),
      rows: new Map(),
    }));
    const emptyState = { enabled: false, ready: false, session: "", items: [], active: null };
    let state = emptyState, connected = false, pending = null;
    const usable = () => connected && state.ready && !state.busy && !pending;

    RemoteTabs.start(root.querySelector(".remote-media-tabs"));

    function announce(message = "", error = false) {
      feedback.textContent = message;
      feedback.classList.toggle("is-error", error);
    }

    function button(text, action, label) {
      const control = document.createElement("button");
      control.type = "button";
      control.textContent = text;
      if (label) {
        control.setAttribute("aria-label", label);
        control.title = label;
      }
      control.addEventListener("click", action);
      return control;
    }

    function createRow(item) {
      const video = item.format === "mp4";
      const row = document.createElement("li");
      const show = button("", () => apply({ action: "show", id: item.id }));
      show.className = "remote-media-show";
      const icon = document.createElement("span");
      icon.textContent = video ? "▶" : "↗";
      icon.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "remote-media-name";
      show.append(icon, name);
      row.append(show);
      const loop = video ? button("Loop", () => apply({
        action: "loop", id: item.id, loop: loop.getAttribute("aria-pressed") !== "true",
      }), `Loop de ${item.name}`) : null;
      if (loop) row.append(loop);
      const expand = video ? button("⛶", () => apply({
        action: "show", id: item.id, fullscreen: true,
      }), `Abrir ${item.name} en pantalla completa`) : null;
      if (expand) {
        expand.className = "remote-media-expand";
        row.append(expand);
      }
      const remove = button("×", () => apply({ action: "remove", id: item.id }), `Quitar ${item.name} de la lista`);
      row.append(remove);
      return { row, show, name, loop, expand, remove };
    }

    function renderList(section, allowed) {
      const items = state.items.filter(item => item.format === section.format);
      const ids = new Set(items.map(item => item.id));
      for (const [id, entry] of section.rows) {
        if (ids.has(id)) continue;
        entry.row.remove();
        section.rows.delete(id);
      }
      for (const item of items) {
        if (!section.rows.has(item.id)) {
          const entry = createRow(item);
          section.rows.set(item.id, entry);
          section.list.append(entry.row);
        }
        const { show, name, loop, expand, remove } = section.rows.get(item.id);
        name.textContent = item.name;
        show.setAttribute("aria-label", `${loop ? "Reproducir" : "Mostrar"} ${item.name}`);
        show.title = item.name;
        show.setAttribute("aria-pressed", String(state.active?.id === item.id));
        show.disabled = remove.disabled = !allowed;
        if (loop) {
          loop.disabled = !allowed;
          expand.disabled = !allowed;
          loop.setAttribute("aria-pressed", String(item.loop));
        }
      }
      section.picker.disabled = !allowed;
      section.empty.hidden = !state.ready || items.length > 0;
    }

    function render() {
      setEnabled(connected && state.enabled);
      const allowed = usable();
      const asset = state.active;
      current.hidden = !asset;
      active.textContent = asset?.name || "";
      pause.hidden = stop.hidden = fullscreen.hidden = asset?.format !== "mp4";
      pause.disabled = !allowed || !state.playing;
      stop.disabled = fullscreen.disabled = clear.disabled = !allowed;
      fullscreen.textContent = state.fullscreen ? "Volver al marco" : "Pantalla completa";
      sections.forEach(section => renderList(section, allowed));
    }

    async function perform(action) {
      if (!usable()) return;
      const origin = state.session;
      const task = pending = {};
      const isCurrent = () => pending === task && connected && state.ready && state.session === origin;
      const dispatch = command => send({ ...command, session: origin });
      announce();
      render();
      try { await action(dispatch, isCurrent); }
      catch (error) { if (isCurrent()) announce(error.message, true); }
      finally {
        if (pending === task) { pending = null; render(); }
      }
    }

    function apply(command) {
      void perform(sendCommand => sendCommand(command));
    }

    for (const section of sections) {
      section.picker.addEventListener("click", () => section.input.click());
      section.input.addEventListener("change", () => {
        const files = [...section.input.files];
        section.input.value = "";
        if (!files.length) return;
        void perform(async (sendCommand, isCurrent) => {
          const failures = [];
          let added = 0;
          for (const [index, file] of files.entries()) {
            if (!isCurrent()) return;
            announce(`Cargando ${index + 1} de ${files.length} · ${file.name}`);
            try { await sendCommand({ action: "add", file, format: section.format }); added++; }
            catch (error) { failures.push(`${file.name} · ${error.message}`); }
          }
          if (!isCurrent()) return;
          const count = added ? (added === 1 ? "1 archivo listo." : `${added} archivos listos.`) : "";
          announce([count, ...failures].filter(Boolean).join("\n"), failures.length > 0);
        });
      });
    }
    pause.addEventListener("click", () => apply({ action: "pause" }));
    stop.addEventListener("click", () => apply({ action: "stop" }));
    fullscreen.addEventListener("click", () => apply({
      action: "fullscreen", id: state.active?.id, value: !state.fullscreen,
    }));
    root.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.defaultPrevented || !state.fullscreen || !usable()) return;
      event.preventDefault();
      apply({ action: "fullscreen", id: state.active?.id, value: false });
    });
    clear.addEventListener("click", () => apply({ action: "clear" }));
    return {
      update(next) {
        if (next.session !== state.session || !next.ready) {
          pending = null;
          announce();
        }
        state = next;
        render();
      },
      setConnected(value) {
        if (value === connected) return;
        connected = value;
        if (!value) {
          state = emptyState;
          pending = null;
          announce();
        }
        render();
      },
    };
  }

  return Object.freeze({ start });
})();
