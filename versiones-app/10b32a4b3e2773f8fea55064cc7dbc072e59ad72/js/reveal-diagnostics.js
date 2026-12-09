"use strict";

// Solo datos de esta sesión y del código de revelado. Nunca se copian mensajes,
// URLs, stacks ni objetos de errores tal como los entrega el navegador.
window.RevealDiagnostics = (() => {
  const version = "1";
  const events = [];
  const startupIssues = new Set();
  let assets = "Pendiente";
  let view, emergency;
  const eventNames = new Map([
    ...["Revelado solicitado", "Test solicitado", "Animación omitida", "Escena iniciada",
      "Impacto", "Escena completada", "Escena cancelada", "Error de reproducción", "Puesto revelado",
      "Certificado solicitado", "Certificados restaurados", "Vuelo iniciado", "Vuelo omitido",
      "Vuelo completado", "Vuelo cancelado", "Error de certificado"]
      .map(name => [name, name]),
    ["assets-start", "Comprobación de archivos iniciada"], ["assets-unavailable", "Comprobación de archivos fallida"],
  ]);
  const reasons = new Map([
    ...["movimiento reducido", "personajes desactivados", "catálogo vacío", "escena desconectada",
      "escena sin tamaño", "catálogo no disponible", "animación no disponible", "módulo no disponible",
      "sin entrada", "página oculta", "cambio de tamaño", "interacción", "conflicto de guardado",
      "copia retirada"].map(reason => [reason, reason]),
    ["catalog-unavailable", "catálogo no disponible"], ["check-failed", "fallo durante la comprobación"],
  ]);
  const modules = [
    "app", "episode-options", "rank-viewer", "reveal-animations", "reveal-effects", "reveal-rotation", "reveal-test",
    "certificate-flight", "certificate-placement", "camera-images",
    "smash-cast-a", "smash-cast-b", "smash-cast-c", "smash-guests-d", "smash-guests-e", "smash-guests-f",
    "smash-cast-fx", "smash-cast", "smash-reveal-art", "smash-reveal-stage", "smash-reveals", "kirby-reveal", "kirby-reveal-fx", "dino-chan-reveal", "confesion-poe-reveal",
  ];
  const programFiles = [...modules.map(name => `js/${name}.js`),
    "css/smash-reveals.css", "css/reveal-animations.css", "css/reveal-test.css", "css/camera-menu.css"];
  const moduleURLs = new Map(programFiles.map(path => [new URL(path, document.baseURI).href, path]));

  function refreshView() {
    if (view && view !== document.activeElement) view.value = report();
  }
  function append(text) {
    if (events.length === 120) events.shift();
    events.push(`[+${(performance.now() / 1000).toFixed(2)} s] ${text}`);
    refreshView();
  }
  function errorLocation(stack) {
    if (typeof stack !== "string") return "";
    for (const line of stack.slice(0, 6000).split("\n")) {
      for (const [url, path] of moduleURLs) {
        const start = line.indexOf(url + ":");
        if (start < 0) continue;
        const position = line.slice(start + url.length).match(/^:(\d{1,7})(:\d{1,7})?\)?$/);
        if (position) return path + position[0].replace(/\)$/, "");
      }
    }
    return "";
  }
  function describeError(error, location = "") {
    const types = ["Error", "TypeError", "ReferenceError", "SyntaxError", "RangeError", "AbortError",
      "EncodingError", "NotSupportedError", "InvalidStateError", "SecurityError", "NetworkError"];
    const type = types.includes(error?.name) ? error.name : "Error";
    const message = typeof error?.message === "string" ? error.message : "";
    let cause = "";
    if (/is not defined/.test(message)) cause = "referencia sin definir";
    else if (/is not a function/.test(message)) cause = "función no disponible";
    else if (/cannot read (properties|property)/i.test(message)) cause = "propiedad inaccesible";
    else if (/decode|EncodingError/i.test(message)) cause = "fallo al decodificar una imagen";
    else if (/keyframe|execute 'animate'/i.test(message)) cause = "instrucciones de animación rechazadas";
    const where = location || errorLocation(error?.stack);
    return [type, cause, where].filter(Boolean).join(" · ");
  }
  function record(event, details = {}) {
    const name = eventNames.get(event);
    if (!name) return;
    const fields = [];
    if (["Test", "Ranking"].includes(details.source)) fields.push(details.source);
    if (window.SmashReveals?.catalog?.some(entry => entry.id === details.id)) fields.push(details.id);
    if (Number.isInteger(details.rank) && details.rank >= 1 && details.rank <= 10) fields.push(`puesto ${details.rank}`);
    if (["personajes", "simple"].includes(details.mode)) fields.push(details.mode);
    if (["cartel", "imagen", "prueba", "vuelo", "colocación"].includes(details.phase)) fields.push(details.phase);
    if (Number.isSafeInteger(details.count) && details.count >= 0) fields.push(`cantidad ${details.count}`);
    if (reasons.has(details.reason)) fields.push(reasons.get(details.reason));
    if (details.error) fields.push(describeError(details.error));
    append([name, ...fields].join(" · "));
  }
  function setAssetResult({ total, found, files = [] }) {
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(found) || found < 0 || total < found) {
      assets = "Comprobación incompleta";
    } else {
      const allowed = new Set([...programFiles, ...(window.SmashReveals?.catalog || []).flatMap(entry => entry.resources || [])]);
      const paths = [...new Set(files)].filter(path => allowed.has(path)).slice(0, 100);
      assets = `${found} de ${total} animaciones encontradas`;
      if (paths.length) assets += "\nArchivos con problemas: " + paths.join(", ");
    }
    append("Resultado de archivos · " + assets.split("\n")[0]);
  }
  function browser() {
    const ua = navigator.userAgent || "";
    const match = ua.match(/(Edg|EdgA|EdgiOS|Firefox|FxiOS|Chrome|CriOS|Version)\/(\d{1,4})\b/g) || [];
    for (const [tokens, name] of [[["Edg", "EdgA", "EdgiOS"], "Edge"], [["Firefox", "FxiOS"], "Firefox"],
      [["Chrome", "CriOS"], "Chrome"], [["Version"], "Safari"]]) {
      const entry = match.find(value => tokens.includes(value.split("/")[0]));
      if (entry) return name + " " + entry.split("/")[1];
    }
    return "Otro";
  }
  function report() {
    const protocol = window.location.protocol;
    const ua = navigator.userAgent || "";
    const system = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" :
      /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Otro";
    const yes = value => value ? "sí" : "no";
    const toggle = document.querySelector("#reveal-characters-toggle")?.getAttribute("aria-pressed");
    const lines = [
      `Mundo N Íntimos · Diagnóstico de animaciones v${version}`,
      `Navegador: ${browser()} · Sistema: ${system} · Apertura: ${["file:", "http:", "https:"].includes(protocol) ? protocol : "otra"}`,
      `Página visible: ${yes(!document.hidden)} · Movimiento reducido: ${yes(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)} · Personajes activados: ${toggle === "true" ? "sí" : toggle === "false" ? "no" : "sin determinar"}`,
      `Web Animations: ${yes(typeof window.Element?.prototype.animate === "function")} · Decodificación de imágenes: ${yes(typeof window.HTMLImageElement?.prototype.decode === "function")}`,
      `Módulos disponibles · Revelado: ${yes(typeof window.SmashRevealStage?.play === "function")} · Vuelo de certificados: ${yes(typeof window.CertificateFlight?.play === "function")} · Colocación de certificados: ${yes(typeof window.CertificatePlacement?.find === "function")}`,
      `Archivos del revelado: ${assets}`,
    ];
    if (startupIssues.size) lines.push("Fallos de carga o ejecución:", ...startupIssues);
    lines.push("", "Eventos recientes", ...events);
    return lines.join("\n");
  }
  function mount(element) {
    if (emergency && !emergency.contains(element)) { emergency.remove(); emergency = null; }
    element.innerHTML = `
      <p>Probá el revelado o entregá un certificado. Después copiá el diagnóstico para compartir lo ocurrido.</p>
      <textarea id="reveal-diagnostics-report" aria-label="Informe de diagnóstico de animaciones" rows="8" readonly></textarea>
      <button type="button" id="reveal-diagnostics-copy" class="episode-action">Copiar diagnóstico</button>
      <span role="status" class="reveal-diagnostics-feedback"></span>`;
    view = element.querySelector("#reveal-diagnostics-report");
    const area = view;
    const feedback = element.querySelector(".reveal-diagnostics-feedback");
    const details = element.closest("details");
    details?.addEventListener("toggle", refreshView);
    area.addEventListener("blur", refreshView);
    refreshView();
    element.querySelector("#reveal-diagnostics-copy").addEventListener("click", async () => {
      const text = report();
      area.value = text;
      try {
        await navigator.clipboard.writeText(text);
        feedback.textContent = "Diagnóstico copiado.";
      } catch {
        if (details) details.open = true;
        area.focus();
        area.select();
        feedback.textContent = "El informe está seleccionado. Usá la opción Copiar de tu equipo.";
      }
    });
  }
  function offerEmergencyView() {
    if (view || !startupIssues.size || document.readyState === "loading" || !document.body) return;
    emergency = document.createElement("details");
    emergency.id = "reveal-diagnostics-emergency";
    emergency.setAttribute("style", "position:fixed;right:1rem;bottom:1rem;z-index:2147483647;padding:12px;background:#20232d;color:white;max-width:min(32rem,90vw);max-height:80vh;overflow:auto;font:14px system-ui;");
    emergency.innerHTML = "<summary>Diagnóstico de animaciones</summary><div></div>";
    document.body.append(emergency);
    mount(emergency.querySelector("div"));
  }
  function issue(text) {
    if (startupIssues.size < 20) startupIssues.add(text);
    append(text);
    offerEmergencyView();
  }
  window.addEventListener("error", event => {
    const element = event.target;
    if (element?.tagName === "SCRIPT" || element?.tagName === "LINK") {
      const path = moduleURLs.get(element.src || element.href);
      if (path) issue("Archivo sin cargar · " + path);
      return;
    }
    const path = moduleURLs.get(event.filename) || moduleURLs.get(document.currentScript?.src);
    const position = path ? path + (Number.isSafeInteger(event.lineno) && event.lineno > 0 ? ":" + event.lineno : "") : errorLocation(event.error?.stack);
    if (position) issue("Error de ejecución · " + describeError(event.error, position));
  }, true);
  window.addEventListener("unhandledrejection", event => {
    const position = errorLocation(event.reason?.stack);
    if (position) issue("Error de ejecución asíncrona · " + describeError(event.reason, position));
  });
  function checkStartup() {
    // Los scripts clásicos de file:// pueden producir un ErrorEvent sin archivo ni
    // excepción. El resultado de su inicialización también es observable localmente.
    const expected = {
      "reveal-animations": window.RevealAnimations, "reveal-test": window.RevealTest,
      "smash-reveals": window.SmashReveals, "smash-reveal-art": window.SmashRevealArt,
      "dino-chan-reveal": window.DinoChanReveal, "confesion-poe-reveal": window.ConfesionPoeReveal,
      "smash-reveal-stage": window.SmashRevealStage, "certificate-flight": window.CertificateFlight,
      "certificate-placement": window.CertificatePlacement, "camera-images": window.CameraImages,
    };
    for (const [name, module] of Object.entries(expected)) {
      if (!module) issue(`Módulo no inicializado · js/${name}.js`);
    }
    if (!view && !startupIssues.size) issue("El panel de diagnóstico de Opciones no llegó a inicializarse.");
    offerEmergencyView();
  }
  document.addEventListener("DOMContentLoaded", checkStartup, { once: true });
  append("Registro iniciado");
  return Object.freeze({ record, report, mount, setAssetResult, checkStartup });
})();
