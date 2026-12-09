"use strict";

// En modo personajes participa todo el catálogo; el episodio conserva su historial.
window.RevealAnimations = (() => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const retired = new Set(["mario", "link", "zelda", "bowser-fire", "smash-ridley"]);
  const animations = new Map();
  let settings = { version: 4 };
  let renderPanel = () => {};

  function define(id, animation) {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(id) || animations.has(id) || retired.has(id)) throw new Error("Animación de revelado inválida o repetida.");
    animations.set(id, animation);
  }
  function register() {
    RevealRotation.register();
    const defaults = { version: 4 };
    settings = clone(defaults);
    GlobalSave.register("revealEffects", {
      defaultValue: clone(defaults),
      capture: () => clone(settings),
      restore(value) {
        if (!value) value = defaults;
        if (Number.isInteger(value.version) && value.version > 4) throw Object.assign(new Error("Las animaciones requieren una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
        const ids = entries => Array.isArray(entries) && entries.length <= (value.version === 3 ? 1000 : 100)
          && entries.every(id => typeof id === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(id)) && new Set(entries).size === entries.length;
        const chance = value.version === 1 ? value.marioChance : value.chance;
        if (![1, 2, 3, 4].includes(value.version) || value.version < 3 && (!Number.isInteger(chance) || chance < 0 || chance > 100)
            || Object.hasOwn(value, "charactersEnabled") && typeof value.charactersEnabled !== "boolean"
            || value.version >= 2 && value.version <= 3 && (!ids(value.enabled) || value.version === 3 && !value.enabled.length)) {
          throw Object.assign(new Error("Las preferencias de animaciones contienen datos inválidos. Se conserva el guardado."), { code: "INVALID_STATE" });
        }
        // v1/v2/v3 -> v4: eliminar selección y probabilidades; todo el catálogo
        // participa en modo personajes. Conservar extensiones sin reescribir durante la carga.
        const { version, chance: oldChance, marioChance, enabled, ...unknown } = clone(value);
        settings = { ...unknown, version: 4 };
        renderPanel();
      },
    });
  }

  async function checkMedia(url) {
    if (!url.pathname.endsWith(".mp4")) {
      const image = new Image();
      image.src = url.href;
      await image.decode();
      return;
    }
    const video = document.createElement("video");
    let timeout;
    try {
      await new Promise((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error("Se agotó la espera del video.")), 20000);
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error("No se pudo leer el video."));
        video.preload = "metadata";
        video.src = url.href;
      });
      if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration) || video.duration <= 0) {
        throw new Error("Falta una pista de video reproducible.");
      }
    } finally {
      clearTimeout(timeout);
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
    }
  }

  async function checkMediaFiles(paths) {
    const missing = new Set();
    const remaining = paths.values();
    const pass = String(Date.now());
    async function checkNext() {
      for (const path of remaining) {
        // Una URL nueva permite detectar un archivo repuesto o quitado en esta misma sesión.
        const url = new URL(path, document.baseURI);
        url.searchParams.set("comprobar", pass);
        try { await checkMedia(url); }
        catch { missing.add(path); }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, paths.size) }, checkNext));
    return missing;
  }

  function startAssetCheck(mount) {
    const button = mount.querySelector("#reveal-assets-check");
    const status = mount.querySelector("#reveal-assets-status");
    const details = mount.querySelector("#reveal-assets-details");
    const list = mount.querySelector("#reveal-assets-files");
    async function check() {
      if (button.disabled) return;
      button.disabled = true;
      window.RevealDiagnostics?.record("assets-start");
      status.dataset.state = "checking";
      status.textContent = "Comprobando archivos de animación…";
      details.hidden = true;
      list.replaceChildren();
      try {
        const catalog = window.SmashReveals?.catalog;
        if (!catalog?.length || !catalog.every(entry => animations.has(entry.id) && entry.resources?.length)) {
          window.RevealDiagnostics?.setAssetResult({ total: null, found: null, files: [] });
          window.RevealDiagnostics?.record("assets-unavailable", { reason: "catalog-unavailable" });
          status.dataset.state = "error";
          status.textContent = "No se pudo comprobar el catálogo de animaciones. Volvé a extraer el ZIP completo y recargá la página.";
          return;
        }
        const paths = new Set(catalog.flatMap(entry => entry.resources));
        const missing = await checkMediaFiles(paths);
        const stylesheet = document.querySelector('link[href="css/smash-reveals.css"]');
        const videoStyles = document.querySelector('link[href="css/reveal-animations.css"]');
        const common = [];
        if (!stylesheet?.sheet || stylesheet.dataset.loadError) common.push("css/smash-reveals.css");
        if (!window.SmashRevealStage?.play) common.push("js/smash-reveal-stage.js");
        const affected = new Map();
        let found = 0;
        for (const entry of catalog) {
          const problems = entry.resources.filter(path => missing.has(path));
          if (entry.id !== "confesion-poe") problems.push(...common);
          if (entry.fighter && !window.SmashRevealArt?.sprite) problems.push("js/smash-reveal-art.js");
          if (entry.id === "confesion-poe") {
            if (!window.ConfesionPoeReveal?.play) problems.push("js/confesion-poe-reveal.js");
            if (!videoStyles?.sheet) problems.push("css/reveal-animations.css");
          } else if (entry.id === "dino-chan") {
            if (!window.DinoChanReveal?.play) problems.push("js/dino-chan-reveal.js");
          } else if (entry.fighter === "kirby") {
            if (!window.KirbyReveal?.play) problems.push("js/kirby-reveal.js");
            if (!window.KirbyRevealFX?.create) problems.push("js/kirby-reveal-fx.js");
          } else if (!window.SmashCastFX?.create) problems.push("js/smash-cast-fx.js");
          if (!problems.length) found++;
          for (const path of problems) {
            if (!affected.has(path)) affected.set(path, []);
            affected.get(path).push(entry.label);
          }
        }
        for (const [path, labels] of affected) {
          const item = document.createElement("li");
          const filename = document.createElement("code");
          filename.textContent = path;
          item.append(filename, " · ", labels.length === catalog.length ? "Todas las animaciones" : labels.join(", "));
          list.append(item);
        }
        window.RevealDiagnostics?.setAssetResult({ total: catalog.length, found, files: [...affected.keys()] });
        details.hidden = !affected.size;
        status.dataset.state = affected.size ? "error" : "ready";
        status.textContent = found === 1
          ? `1 animación encontrada de ${catalog.length}.`
          : `${found} animaciones encontradas de ${catalog.length}.`;
      } catch (error) {
        window.RevealDiagnostics?.setAssetResult({ total: null, found: null, files: [] });
        window.RevealDiagnostics?.record("assets-unavailable", { reason: "check-failed", error });
        status.dataset.state = "error";
        status.textContent = "No se pudieron comprobar los archivos de animación. Volvé a intentarlo.";
      } finally {
        button.disabled = false;
      }
    }
    button.addEventListener("click", check);
    return check;
  }

  function startPanel(mount) {
    mount.innerHTML = `
      <div class="reveal-editor">
        <h2>Animaciones de revelado</h2>
        <div class="reveal-assets">
          <p id="reveal-assets-status" role="status"></p>
          <button type="button" id="reveal-assets-check" class="episode-action">Volver a comprobar</button>
          <button type="button" id="reveal-test" class="episode-action episode-action-primary" title="Probar las animaciones de revelado">Test</button>
          <details id="reveal-assets-details" hidden>
            <summary>Ver archivos con problemas</summary>
            <p>Volvé a extraer estos archivos del ZIP y recargá la página.</p>
            <ul id="reveal-assets-files"></ul>
          </details>
        </div>
        <p>Podés usar las animaciones con personajes o volver a las animaciones simples originales, sin personajes.</p>
        <button type="button" class="episode-action" id="reveal-characters-toggle" aria-pressed="true" aria-describedby="reveal-characters-status" disabled>Desactivar animaciones con personajes</button>
        <p id="reveal-characters-status" role="status" aria-live="polite"></p>
        <details id="reveal-diagnostics">
          <summary>Diagnóstico de animaciones</summary>
          <div id="reveal-diagnostics-panel">Si el diagnóstico no aparece, volvé a extraer el ZIP completo y recargá la página.</div>
        </details>
      </div>`;
    const toggle = mount.querySelector("#reveal-characters-toggle");
    const checkAssets = startAssetCheck(mount);
    window.RevealDiagnostics?.mount(mount.querySelector("#reveal-diagnostics-panel"));
    let available = false;
    renderPanel = () => {
      const enabled = settings.charactersEnabled !== false;
      toggle.disabled = !available || !GlobalSave.isReady();
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.textContent = enabled ? "Desactivar animaciones con personajes" : "Activar animaciones con personajes";
      mount.querySelector("#reveal-characters-status").textContent = enabled
        ? "Activadas: los puestos se revelan con personajes."
        : "Desactivadas: los puestos usan las animaciones simples originales, sin personajes.";
    };
    toggle.addEventListener("click", () => {
      if (toggle.disabled || !GlobalSave.isReady()) return;
      settings.charactersEnabled = settings.charactersEnabled === false;
      GlobalSave.changed();
      renderPanel();
    });
    mount.querySelector("#reveal-test").addEventListener("click", () => RevealTest.open());
    renderPanel();
    return {
      checkAssets,
      setAvailable(value) { available = value; renderPanel(); },
    };
  }

  function prepareCover(rank) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = reduced || settings.charactersEnabled === false ? null : RevealRotation.pick([...animations.keys()]);
    let reason;
    if (reduced) reason = "movimiento reducido";
    else if (settings.charactersEnabled === false) reason = "personajes desactivados";
    else if (!id) reason = "catálogo vacío";
    window.RevealDiagnostics?.record("Revelado solicitado", { source: "Ranking", rank, id, mode: id ? "personajes" : "simple", reason });
    return Object.freeze({ id, requiresMediaEnd: animations.get(id)?.requiresMediaEnd === true });
  }
  async function playCover(context, prepared) {
    const decision = prepared || prepareCover();
    if (!prepared) EpisodeSave.changed();
    if (decision.id && animations.has(decision.id)) await animations.get(decision.id).play(context);
    else { context.onImpact?.(); await RevealEffects.playRandom("cover", context); }
  }
  function cancelFor(root) { animations.forEach(animation => animation.cancelFor?.(root)); }
  function list() { return [...animations].map(([id, item]) => ({ id, label: item.label, group: item.group || "smash", entrance: item.entrance || "" })); }
  async function playTest(id, context) {
    window.RevealDiagnostics?.record("Test solicitado", { source: "Test", id });
    if (!animations.has(id)) throw new Error("Animación de prueba desconocida.");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.RevealDiagnostics?.record("Animación omitida", { source: "Test", id, reason: "movimiento reducido" });
    }
    await animations.get(id).play({ ...context, source: "Test" });
  }
  return Object.freeze({ define, register, startPanel, prepareCover, playCover, playTest, list, cancelFor });
})();
