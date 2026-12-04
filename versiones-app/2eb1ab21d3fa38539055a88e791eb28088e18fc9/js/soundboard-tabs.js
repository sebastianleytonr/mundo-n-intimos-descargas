"use strict";

// Navegación transitoria, compartida por las opciones y el control remoto.
window.SoundboardTabs = (() => {
  const folderOf = item => typeof item?.source?.folder === "string" ? item.source.folder : "";

  function create(container, { panelId, onChange = () => {} }) {
    const panel = document.getElementById(panelId);
    let selected = null, groups = [], signature = "";
    container.classList.add("soundboard-tabs");
    container.setAttribute("role", "tablist");
    container.setAttribute("aria-label", "Carpetas de sonidos");
    panel?.setAttribute("role", "tabpanel");

    function paint() {
      [...container.children].forEach((button, index) => {
        const active = groups[index].key === selected;
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
        if (active) panel?.setAttribute("aria-labelledby", button.id);
      });
    }

    function choose(key, focus = false) {
      if (!groups.some(group => group.key === key)) return;
      const changed = selected !== key;
      selected = key;
      paint();
      const button = container.children[groups.findIndex(group => group.key === key)];
      if (focus) button?.focus({ preventScroll: true });
      button?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      if (changed) onChange();
    }

    function update(items, folders = []) {
      const paths = new Set(folders.filter(folder => typeof folder === "string" && folder));
      items.forEach(item => { const folder = folderOf(item); if (folder) paths.add(folder); });
      groups = [{ key: null, label: "Todos" }];
      if (paths.size) {
        if (items.some(item => !folderOf(item))) groups.push({ key: "", label: "General" });
        [...paths].sort((a, b) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" }))
          .forEach(folder => groups.push({ key: folder, label: folder.split("/").join(" / ") }));
      }
      if (!groups.some(group => group.key === selected)) selected = null;
      container.hidden = !paths.size;
      const nextSignature = JSON.stringify(groups);
      if (signature !== nextSignature) {
        const focused = container.contains(document.activeElement);
        container.replaceChildren(...groups.map((group, index) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "soundboard-folder-tab";
          button.id = `${panelId}-folder-${index}`;
          button.textContent = group.label;
          button.title = group.label;
          button.setAttribute("role", "tab");
          button.setAttribute("aria-controls", panelId);
          button.addEventListener("click", () => choose(group.key));
          button.addEventListener("keydown", event => {
            let next = index;
            if (event.key === "ArrowRight") next = (index + 1) % groups.length;
            else if (event.key === "ArrowLeft") next = (index + groups.length - 1) % groups.length;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = groups.length - 1;
            else return;
            event.preventDefault();
            choose(groups[next].key, true);
          });
          return button;
        }));
        signature = nextSignature;
        paint();
        if (focused && !container.hidden) container.children[groups.findIndex(group => group.key === selected)]?.focus({ preventScroll: true });
      } else paint();
      // Sin carpetas no hay pestañas visibles que puedan nombrar el contenido.
      if (container.hidden) {
        panel?.removeAttribute("aria-labelledby");
        panel?.removeAttribute("role");
      } else panel?.setAttribute("role", "tabpanel");
    }

    return Object.freeze({ update, select: value => choose(value), includes: item => selected === null || folderOf(item) === selected,
      get selected() { return selected; },
      get label() { return groups.find(group => group.key === selected)?.label || "Todos"; },
    });
  }

  return Object.freeze({ create });
})();
