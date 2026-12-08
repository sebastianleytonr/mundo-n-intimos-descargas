"use strict";

window.AppUpdate = (() => {
  const manifestName = "actualizacion.json";
  const activationName = "version-activa.json";
  const revisionPattern = /^[0-9a-f]{40}$/;
  const channelPattern = /^https:\/\/raw\.githubusercontent\.com\/([\w-]+\/[\w.-]+)\/refs\/heads\/main\/actualizacion\.json$/;
  const assetPattern = /^(?:escena\.html|remote\.html|(?:assets|css|js)\/(?:[a-z0-9_-][a-z0-9_.-]*\/)*[a-z0-9_-][a-z0-9_.-]*)$/i;
  const maxFile = 99 * 1024 * 1024;
  const maxManifest = 512 * 1024;
  const maxEnvelope = 4 * Math.ceil(maxManifest / 3) + 1024;
  const maxActivation = 2 * maxEnvelope + 1024;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const meta = name => document.querySelector(`meta[name="${name}"]`)?.content;
  const channel = meta("mundo-update-channel");
  const publicKey = meta("mundo-update-public-key");
  const repository = channelPattern.exec(channel)?.[1];
  const enabled = location.protocol === "file:" && Boolean(repository && publicKey);
  const versionPath = (revision, file = "") => `versiones-app/${revision}/${file}`;
  const bundled = pageBuild();
  let checked = false;

  function pageBuild() {
    const match = /^([1-9][0-9]*):([0-9a-f]{40})$/.exec(meta("mundo-build"));
    if (!match) return null;
    const [, number, revision] = match;
    const sequence = Number(number);
    return Number.isSafeInteger(sequence) ? { revision, sequence } : null;
  }

  function currentBuild() {
    const build = pageBuild();
    const base = document.querySelector("base")?.getAttribute("href");
    if (!build || !base || new URL(base, location.href).href !== new URL(versionPath(build.revision), location.href).href) return null;
    return build;
  }

  function decodeBase64(value, maxBytes) {
    if (typeof value !== "string" || !value.length || value.length > 4 * Math.ceil(maxBytes / 3)
        || value.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
      throw new Error("La codificación de la firma de actualización no es válida.");
    }
    const binary = atob(value);
    if (binary.length > maxBytes || btoa(binary) !== value) {
      throw new Error("La codificación de la firma de actualización no es válida.");
    }
    return Uint8Array.from(binary, character => character.charCodeAt(0));
  }

  const publisherKey = () => crypto.subtle.importKey("spki", decodeBase64(publicKey, 512),
    { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);

  function validateManifest(value) {
    if (value?.format !== 3 || typeof value.revision !== "string" || !revisionPattern.test(value.revision)
        || !Number.isSafeInteger(value.sequence) || value.sequence < 1
        || !Array.isArray(value.files) || value.files.length > 3000) throw new Error("El manifiesto de actualización no es válido.");

    const paths = new Set();
    let bytes = 0;
    for (const item of value.files) {
      if (!Number.isSafeInteger(item?.bytes) || item.bytes < 0 || item.bytes > maxFile
          || typeof item.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(item.sha256)
          || typeof item.path !== "string" || !assetPattern.test(item.path)) {
        throw new Error("El manifiesto contiene un recurso de aplicación inválido.");
      }
      const path = item.path.toLowerCase();
      if (/^js\/app-(?:update|bootstrap)\.js$/.test(path) || paths.has(path)
          || path.split("/").some(part => /\.$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/.test(part))) {
        throw new Error("El manifiesto contiene una ruta de aplicación inválida.");
      }
      paths.add(path);
      bytes += item.bytes;
    }
    if (bytes > 512 * 1024 * 1024 || !["escena.html", "remote.html", "js/app.js", "css/styles.css"]
      .every(path => value.files.some(file => file.path === path))) {
      throw new Error("El manifiesto de actualización está incompleto.");
    }
    return value;
  }

  async function signedManifest(envelope, key) {
    if (envelope?.format !== 3) throw new Error("La actualización requiere un manifiesto firmado por el publicador.");
    const payload = decodeBase64(envelope.payload, maxManifest);
    const signature = decodeBase64(envelope.signature, 64);
    if (signature.length !== 64 || !await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, payload)) {
      throw new Error("La firma de la actualización no coincide con la del publicador.");
    }
    return validateManifest(JSON.parse(decoder.decode(payload)));
  }

  async function readMetadata(url, limit = maxEnvelope) {
    const signal = AbortSignal.timeout(3500);
    const response = await fetch(url, { signal, credentials: "omit", cache: "no-cache", redirect: "error" });
    if (!response.ok) throw new Error(`GitHub devolvió HTTP ${response.status}.`);
    const data = new Uint8Array(limit);
    const reader = response.body.getReader();
    let written = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return data.subarray(0, written);
        if (written + value.length > limit) throw new RangeError("La descarga supera el tamaño indicado.");
        data.set(value, written);
        written += value.length;
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  async function latestManifest(key) {
    const endpoint = new URL(`https://api.github.com/repos/${repository}/git/ref/heads/main`);
    endpoint.searchParams.set("t", String(Date.now()));
    let pinned;
    let bytes;
    try {
      const head = JSON.parse(decoder.decode(await readMetadata(endpoint, 4096)));
      if (head.ref !== "refs/heads/main" || head.object?.type !== "commit" || typeof head.object.sha !== "string"
          || !revisionPattern.test(head.object.sha)) throw new Error("GitHub no devolvió una revisión válida para el canal de actualización.");
      pinned = new URL(`https://raw.githubusercontent.com/${repository}/${head.object.sha}/${manifestName}`);
      bytes = await readMetadata(pinned);
    } catch (error) {
      if (pinned && error instanceof RangeError) throw error;
      const fallback = new URL(channel);
      fallback.searchParams.set("t", String(Date.now()));
      try { bytes = await readMetadata(fallback); }
      catch (error) {
        if (error instanceof RangeError) throw error;
        return null;
      }
    }

    // La ruta alternativa sirve para fallos de red. Una firma inválida detiene el intento.
    return signedManifest(JSON.parse(decoder.decode(bytes)), key);
  }

  async function verified(data, entry) {
    if (!data || data.byteLength !== entry.bytes) return false;
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("") === entry.sha256;
  }

  async function fileAt(folder, path) {
    const parts = path.split("/");
    const name = parts.pop();
    for (const part of parts) folder = await folder.getDirectoryHandle(part);
    return folder.getFileHandle(name);
  }

  async function localBytes(folder, path, entry) {
    try {
      const file = await (await fileAt(folder, path)).getFile();
      if (file.size === entry.bytes) {
        const data = await file.arrayBuffer();
        if (await verified(data, entry)) return data;
      }
    } catch (error) {
      if (error.name !== "NotFoundError") throw error;
    }
    return null;
  }

  async function readActivation(folder, key) {
    let file;
    try { file = await (await folder.getFileHandle(activationName)).getFile(); }
    catch (error) {
      if (error.name === "NotFoundError") return [];
      throw error;
    }
    if (file.size > maxActivation) throw new Error("La referencia de la versión instalada supera el tamaño admitido.");
    const bytes = await file.arrayBuffer();
    let stored;
    try { stored = JSON.parse(decoder.decode(bytes)); }
    catch { return []; }
    if (Number.isInteger(stored?.format) && stored.format > 1) throw new Error("La versión instalada requiere un iniciador más nuevo.");
    if (stored?.format !== 1) return [];
    const [active, previous] = await Promise.all([stored.active, stored.previous].map(envelope => signedManifest(envelope, key).catch(() => null)));
    const latest = active || previous;
    // Un ZIP más reciente puede compartir carpeta con un registro de una instalación anterior.
    if (!bundled || !latest || latest.sequence < bundled.sequence) return [];
    const conflicts = release => release.sequence === bundled.sequence
      ? release.revision !== bundled.revision : release.revision === bundled.revision;
    if (conflicts(latest)) return [];
    if (active && previous && !conflicts(previous) && previous.sequence < active.sequence && previous.revision !== active.revision) {
      return [active, previous];
    }
    return [latest];
  }

  async function getLaunchScene(folder) {
    if (!enabled) return null;
    let manifests;
    try { manifests = await readActivation(folder, await publisherKey()); }
    catch { return null; }
    for (const { revision, sequence, files } of manifests) {
      try {
        const scene = files.find(entry => entry.path === "escena.html");
        const bytes = await localBytes(folder, versionPath(revision, scene.path), scene);
        if (!bytes) continue;
        const executable = files.filter(entry => /(?:\.m?js$|\.wasm$|^remote\.html$)/i.test(entry.path));
        for (let start = 0; start < executable.length; start += 6) {
          const assets = await Promise.all(executable.slice(start, start + 6).map(entry => localBytes(folder, versionPath(revision, entry.path), entry)));
          if (assets.some(asset => !asset)) throw new Error("Falta un recurso de la versión instalada.");
        }
        return { build: { sequence, revision }, html: decoder.decode(bytes) };
      } catch {
        // Un candidato incompleto no impide intentar la versión previa.
      }
    }
    return null;
  }

  function showAnnouncement(current, available) {
    const dialog = document.createElement("dialog");
    dialog.id = "app-update-dialog";
    dialog.setAttribute("aria-labelledby", "app-update-title");
    dialog.setAttribute("aria-describedby", "app-update-versions app-update-instructions");
    Object.assign(dialog.style, {
      boxSizing: "border-box", width: "min(38rem, calc(100% - 2rem))", maxHeight: "calc(100% - 2rem)",
      padding: "clamp(1.25rem, 4vw, 2rem)", border: "2px solid #ffb45e", borderRadius: "1rem",
      background: "#111a30", color: "#f8f7ff", boxShadow: "0 1.5rem 5rem #000b", font: "1rem/1.5 system-ui, sans-serif",
    });

    const title = document.createElement("h2");
    title.id = "app-update-title";
    title.textContent = "Hay una versión nueva";
    Object.assign(title.style, { margin: "0 0 .5rem", fontSize: "clamp(1.6rem, 4vw, 2.1rem)", lineHeight: "1.15" });
    const versions = document.createElement("p");
    versions.id = "app-update-versions";
    versions.textContent = `Está disponible la versión ${available.sequence}. Estás usando la versión ${current.sequence}.`;
    const instructions = document.createElement("p");
    instructions.id = "app-update-instructions";
    const updater = document.createElement("strong");
    updater.textContent = "actualizar.bat";
    const launcher = document.createElement("strong");
    launcher.textContent = "Abrir para OBS.vbs";
    instructions.append("Para instalarla, cerrá la escena y el control remoto. En la carpeta de la escena, hacé doble clic en ", updater,
      ". Cuando termine la actualización, hacé doble clic en ", launcher, " para volver a la escena.");

    const continueButton = document.createElement("button");
    continueButton.id = "app-update-continue";
    continueButton.type = "button";
    continueButton.autofocus = true;
    continueButton.textContent = "Seguir con la versión actual";
    Object.assign(continueButton.style, { marginTop: ".5rem", padding: ".75rem 1rem", border: "1px solid #ffb45e", borderRadius: ".55rem",
      background: "#ffb45e", color: "#121725", font: "600 1rem/1.25 system-ui, sans-serif", cursor: "pointer" });
    continueButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.append(title, versions, instructions, continueButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  async function announceNewVersion() {
    if (!enabled || checked || navigator.onLine === false) return false;
    try {
      const current = currentBuild();
      if (!current) return false;
      checked = true;
      const available = await latestManifest(await publisherKey());
      if (!available || available.sequence <= current.sequence) return false;
      showAnnouncement(current, available);
      return true;
    } catch (error) {
      console.warn("No se pudo verificar si hay una versión nueva de Mundo N Íntimos.", error);
      return false;
    }
  }

  return Object.freeze({ enabled, announceNewVersion, getLaunchScene });
})();
