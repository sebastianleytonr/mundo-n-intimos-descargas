"use strict";

// Navegación transitoria: las pestañas nunca forman parte del guardado.
window.RemoteTabs = (() => {
  function start(root) {
    const tabs = [...root.querySelectorAll('[role="tab"]:not([hidden])')];
    const panel = tab => document.getElementById(tab.getAttribute("aria-controls"));
    const enabled = () => tabs.filter(tab => !tab.disabled);
    let selected;
    function select(tab, focus = false) {
      selected = tab;
      tabs.forEach(button => {
        const active = button === tab;
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
        panel(button).hidden = !active;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(tab => {
      tab.addEventListener("click", () => { if (!tab.disabled) select(tab); });
      tab.addEventListener("keydown", event => {
        const choices = enabled(), index = choices.indexOf(tab);
        const next = event.key === "ArrowRight" ? (index + 1) % choices.length
          : event.key === "ArrowLeft" ? (index + choices.length - 1) % choices.length
          : event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1 : null;
        if (next === null) return;
        event.preventDefault();
        select(choices[next], true);
      });
    });
    select(enabled()[0]);
    return {
      selectById(id) {
        const tab = enabled().find(button => button.id === id);
        if (!tab) return false;
        select(tab, true);
        return true;
      },
      setEnabled(tab, value) {
        if (tab.disabled === !value) return;
        const focus = document.activeElement === tab || panel(tab).contains(document.activeElement);
        tab.disabled = !value;
        if (tab.disabled && tab === selected) select(enabled()[0], focus);
      },
    };
  }
  return Object.freeze({ start });
})();
