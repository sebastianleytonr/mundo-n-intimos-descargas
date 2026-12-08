"use strict";

window.PeladoHour = (() => {
  const defaults = { version: 1, enabled: true, minSize: 128, maxSize: 256, chance: 10 };
  const attemptInterval = 15000;
  const messageDuration = 3000;
  const launchDuration = 460;
  const endMinute = 10;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const effects = [
    // Rebote.
    [
      { transform: "translateY(0)", color: "#ffaf5e", easing: "ease-out" },
      { offset: .18, transform: "translateY(-.18em)", color: "#fff299", easing: "ease-in" },
      { offset: .36, transform: "translateY(.05em) scale(.95, .87)", color: "#ffd47f", easing: "ease-out" },
      { offset: .55, transform: "translateY(-.07em)", color: "#ffb963" },
      { transform: "translateY(0)", color: "#fff2ba" },
    ],
    // Neón.
    [
      { transform: "translate(0, 0)", color: "#86f8ff" },
      { offset: .43, transform: "translate(.10em, -.12em)", color: "#e1c8ff" },
      { offset: .76, transform: "translate(-.04em, -.05em)", color: "#ffacdc" },
      { transform: "translate(.07em, .07em)", color: "#a7fff0" },
    ],
    // Tambaleo.
    [
      { transform: "translateX(0) rotate(0deg)", color: "#ffe383" },
      { offset: .22, transform: "translateX(.05em) rotate(6deg)", color: "#ffb296" },
      { offset: .46, transform: "translateX(-.04em) rotate(-4deg)", color: "#bef4ff" },
      { offset: .70, transform: "rotate(3deg)", color: "#ffeeb5" },
      { transform: "rotate(0deg)", color: "#ffdaa1" },
    ],
    // Pulso.
    [
      { transform: "scale(1)", color: "#b4f6bd", easing: "ease-out" },
      { offset: .24, transform: "scale(.74)", color: "#f3ffbf", easing: "ease-in-out" },
      { offset: .51, transform: "scale(1)", color: "#8bffd7", easing: "ease-in-out" },
      { offset: .66, transform: "scale(.86)", color: "#b2ffdd", easing: "ease-in-out" },
      { offset: .83, transform: "scale(1)", color: "#e9ffda", easing: "ease-out" },
      { transform: "scale(.95)", color: "#d7ffef" },
    ],
  ];
  const badge = document.querySelector("#pelado-badge");
  const message = createMessage(document.querySelector("#pelado-message"), badge.querySelector(".pelado-crown"));
  let state = { ...defaults };
  let renderPanel = () => {};
  let attemptTimer = null;
  let badgeTimer = null;

  function launchMessage(layer, flight, ray, crown, travel) {
    const scene = layer.getBoundingClientRect();
    const source = crown.getBoundingClientRect();
    const target = flight.getBoundingClientRect();
    const x = source.left + source.width / 2;
    const y = source.top + source.height / 2;
    const dx = target.left + target.width / 2 - x;
    const dy = target.top + target.height / 2 - y;
    ray.style.left = `${x - scene.left}px`;
    ray.style.top = `${y - scene.top}px`;
    ray.style.width = `${Math.hypot(dx, dy)}px`;
    ray.style.rotate = `${Math.atan2(dy, dx)}rad`;

    const easing = "cubic-bezier(.2, .65, .35, 1)";
    const rayDuration = travel + 165;
    return [
      flight.animate([
        { transform: `translate(${-dx}px, ${-dy}px) scale(.012)`, opacity: .28 },
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
      ], { duration: travel, easing }),
      ray.animate([
        { transform: "scaleX(0)", opacity: .96, easing },
        { offset: travel / rayDuration, transform: "scaleX(1)", opacity: .96, easing: "ease-out" },
        { transform: "scaleX(1)", opacity: 0 },
      ], { duration: rayDuration }),
      crown.animate([
        { opacity: .7, transform: "scale(.85) rotate(-10deg)" },
        { offset: .23, opacity: 1, transform: "scale(1.7) rotate(12deg)" },
        { opacity: 0, transform: "scale(.55) rotate(27deg)" },
      ], { duration: Math.min(415, travel), easing: "ease-out" }),
    ];
  }

  function createMessage(element, crown) {
    const text = element.querySelector(".pelado-text");
    const flight = element.querySelector(".pelado-flight");
    const ray = element.querySelector(".pelado-ray");
    let hideTimer = null;
    let animation = null;
    let launch = [];

    function stopLaunch() {
      for (const part of launch) part.cancel();
      launch = [];
    }
    window.addEventListener("resize", stopLaunch);

    function hide() {
      clearTimeout(hideTimer);
      hideTimer = null;
      stopLaunch();
      animation?.cancel();
      animation = null;
      element.hidden = true;
    }

    return {
      show({ minSize, maxSize }, duration = messageDuration) {
        hide();
        const size = minSize + Math.floor(Math.random() * (maxSize - minSize + 1));
        element.style.setProperty("--pelado-size", `${size}px`);
        element.style.setProperty("--pelado-x", String(Math.random()));
        element.style.setProperty("--pelado-y", String(Math.random()));
        const effect = effects[Math.floor(Math.random() * effects.length)];
        element.hidden = false;
        const travel = reducedMotion.matches ? 0 : Math.min(launchDuration, duration / 2);
        if (travel) launch = launchMessage(element, flight, ray, crown, travel);
        const frames = travel ? effect : [{ color: effect[0].color }, { color: effect[0].color }];
        animation = text.animate(frames, { delay: travel, duration: messageDuration - travel, fill: "both" });
        hideTimer = setTimeout(hide, duration);
      },
      hide,
    };
  }

  function validRange({ minSize, maxSize }) {
    return Number.isInteger(minSize) && Number.isInteger(maxSize)
      && minSize >= 1 && maxSize <= 4096 && minSize <= maxSize;
  }

  function validChance(chance) {
    return Number.isFinite(chance) && chance >= 0 && chance <= 100;
  }

  function syncBadge() {
    clearTimeout(badgeTimer);
    if (!state.enabled) {
      badgeTimer = null;
      badge.hidden = true;
      return 0;
    }
    const now = new Date();
    const minutes = now.getMinutes();
    const remaining = now.getHours() === 0 && minutes < endMinute
      ? ((endMinute - minutes) * 60 - now.getSeconds()) * 1000 - now.getMilliseconds()
      : 0;
    badge.hidden = remaining === 0;
    const nextMidnight = new Date(now);
    nextMidnight.setHours(24, 0, 0, 0);
    // El indicador cambia en el límite del horario, aunque el siguiente sorteo
    // esté varios segundos más lejos.
    badgeTimer = setTimeout(syncBadge, remaining || (nextMidnight - now));
    return remaining;
  }

  function attempt() {
    const remaining = syncBadge();
    if (!remaining || Math.random() >= state.chance / 100) return;
    message.show(state, Math.min(messageDuration, remaining));
  }

  function updateSchedule() {
    syncBadge();
    if (state.enabled) {
      if (attemptTimer === null) attemptTimer = setInterval(attempt, attemptInterval);
    } else {
      clearInterval(attemptTimer);
      attemptTimer = null;
      message.hide();
    }
  }

  function register() {
    GlobalSave.register("pelado", {
      defaultValue: defaults,
      capture: () => state,
      restore(value) {
        if (Number.isInteger(value?.version) && value.version > 1) {
          throw Object.assign(new Error("La hora de los pelados requiere una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
        }
        const restored = { ...defaults, ...value };
        // Un rango antiguo incompleto conserva el límite que ya estaba guardado.
        if (value && restored.minSize > restored.maxSize) {
          if (!Object.hasOwn(value, "minSize")) restored.minSize = restored.maxSize;
          if (!Object.hasOwn(value, "maxSize")) restored.maxSize = restored.minSize;
        }
        if (value?.version !== 1 || typeof value.enabled !== "boolean" || !validRange(restored) || !validChance(restored.chance)) {
          throw Object.assign(new Error("El guardado de la hora de los pelados no es válido."), { code: "INVALID_STATE" });
        }
        state = restored;
        renderPanel();
        updateSchedule();
      },
    });
    updateSchedule();
    window.addEventListener("focus", syncBadge);
    document.addEventListener("visibilitychange", syncBadge);
  }

  function startPanel(panel) {
    const form = panel.querySelector("form");
    const fields = panel.querySelector("fieldset");
    const checkbox = panel.querySelector("#pelado-enabled");
    const minSize = panel.querySelector("#pelado-min-size");
    const maxSize = panel.querySelector("#pelado-max-size");
    const chance = panel.querySelector("#pelado-chance");
    const apply = panel.querySelector("#pelado-apply");
    const badgePreview = panel.querySelector("#pelado-badge-preview");
    const preview = createMessage(panel.querySelector("#pelado-test-message"), badgePreview.querySelector(".pelado-crown"));
    let badgePreviewTimer = null;
    const readRange = () => ({ minSize: minSize.valueAsNumber, maxSize: maxSize.valueAsNumber });

    function hideBadgePreview() {
      clearTimeout(badgePreviewTimer);
      badgePreviewTimer = null;
      badgePreview.hidden = true;
    }

    function showBadgePreview() {
      clearTimeout(badgePreviewTimer);
      badgePreview.hidden = false;
      for (const animation of badgePreview.getAnimations({ subtree: true })) {
        if (animation instanceof CSSAnimation) animation.currentTime = 0;
      }
      badgePreviewTimer = setTimeout(hideBadgePreview, messageDuration);
    }

    renderPanel = () => {
      checkbox.checked = state.enabled;
      minSize.value = state.minSize;
      maxSize.value = state.maxSize;
      chance.value = state.chance;
      maxSize.setCustomValidity("");
    };
    renderPanel();

    checkbox.addEventListener("change", () => {
      if (fields.disabled || !GlobalSave.isReady()) {
        checkbox.checked = state.enabled;
        return;
      }
      if (state.enabled === checkbox.checked) return;
      state = { ...state, enabled: checkbox.checked };
      GlobalSave.changed();
      updateSchedule();
    });

    for (const field of [minSize, maxSize]) {
      field.addEventListener("input", () => maxSize.setCustomValidity(""));
    }
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (fields.disabled || !GlobalSave.isReady()) return;
      const range = readRange();
      if (!validRange(range)) {
        maxSize.setCustomValidity("El tamaño máximo debe ser mayor o igual al mínimo.");
        maxSize.reportValidity();
        return;
      }
      const percentage = chance.valueAsNumber;
      if (!validChance(percentage) || (state.minSize === range.minSize && state.maxSize === range.maxSize && state.chance === percentage)) return;
      state = { ...state, ...range, chance: percentage };
      GlobalSave.changed();
    });
    panel.querySelector("#pelado-test").addEventListener("click", () => {
      const range = readRange();
      showBadgePreview();
      preview.show(validRange(range) ? range : state);
    });
    panel.querySelector("#pelado-test-badge").addEventListener("click", showBadgePreview);
    panel.closest("dialog").addEventListener("close", () => {
      preview.hide();
      hideBadgePreview();
    });

    return available => { fields.disabled = apply.disabled = !available; };
  }

  return Object.freeze({ register, startPanel });
})();
