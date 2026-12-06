"use strict";

window.AppUpdate = (() => {
  const directoryName = "versiones-app";
  const manifestName = "actualizacion.json";
  const revisionPattern = /^[0-9a-f]{40}$/;
  const channelPattern = /^https:\/\/raw\.githubusercontent\.com\/([\w-]+\/[\w.-]+)\/refs\/heads\/main\/actualizacion\.json$/;
  const maxFile = 99 * 1024 * 1024;
  const maxManifest = 512 * 1024;
  const maxEnvelope = 4 * Math.ceil(maxManifest / 3) + 1024;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const meta = (page, name) => page.querySelector(`meta[name="${name}"]`)?.content;
  const channel = meta(document, "mundo-update-channel");
  const publicKey = meta(document, "mundo-update-public-key");
  const repository = channelPattern.exec(channel)?.[1];

  function buildOf(page) {
    const match = /^([1-9][0-9]*):([0-9a-f]{40})$/.exec(meta(page, "mundo-build"));
    if (!match) return null;
    const [, number, revision] = match;
    const sequence = Number(number);
    if (!Number.isSafeInteger(sequence) || meta(page, "mundo-update-channel") !== channel
        || meta(page, "mundo-update-public-key") !== publicKey
        || page.querySelector("base")?.getAttribute("href") !== `./${directoryName}/${revision}/`) return null;
    return { revision, sequence };
  }

  const current = buildOf(document);
  const enabled = location.protocol === "file:" && Boolean(repository && current && publicKey);
  const sameBuild = (left, right) => left?.sequence === right.sequence && left.revision === right.revision;
  const parsePage = bytes => buildOf(new DOMParser().parseFromString(decoder.decode(bytes), "text/html"));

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

  function validateManifest(value) {
    const validFile = item => Number.isSafeInteger(item?.bytes) && item.bytes >= 0 && item.bytes <= maxFile
      && typeof item.sha256 === "string" && /^[0-9a-f]{64}$/.test(item.sha256);
    if (value?.format !== 2 || typeof value.revision !== "string" || !revisionPattern.test(value.revision)
        || !Number.isSafeInteger(value.sequence) || value.sequence < 1 || !validFile(value.index)
        || !Array.isArray(value.files) || value.files.length > 3000) throw new Error("El manifiesto de actualización no es válido.");

    const paths = new Set();
    let bytes = value.index.bytes;
    for (const item of value.files) {
      if (!validFile(item) || typeof item.path !== "string" || !/^(?:remote\.html|(?:assets|css|js)\/(?:[a-z0-9_-][a-z0-9_.-]*\/)*[a-z0-9_-][a-z0-9_.-]*)$/i.test(item.path)
          || item.path.split("/").some(part => /\.$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)) || paths.has(item.path.toLowerCase())) {
        throw new Error("El manifiesto contiene una ruta de aplicación inválida.");
      }
      paths.add(item.path.toLowerCase());
      bytes += item.bytes;
    }
    if (bytes > 512 * 1024 * 1024 || !["remote.html", "js/app.js", "js/app-update.js", "css/styles.css"].every(path => paths.has(path))) {
      throw new Error("El manifiesto de actualización está incompleto.");
    }
    return value;
  }

  async function signedManifest(bytes, key) {
    const envelope = JSON.parse(decoder.decode(bytes));
    if (envelope?.format !== 2) throw new Error("La actualización requiere un manifiesto firmado por el publicador.");
    const payload = decodeBase64(envelope.payload, maxManifest);
    const signature = decodeBase64(envelope.signature, 64);
    if (signature.length !== 64 || !await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, payload)) {
      throw new Error("La firma de la actualización no coincide con la del publicador.");
    }
    return validateManifest(JSON.parse(decoder.decode(payload)));
  }

  async function getBytes(url, limit, signal) {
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

  const readMetadata = (url, limit = maxEnvelope) => getBytes(url, limit, AbortSignal.timeout(3500));
  const repositorySnapshot = ref => new URL(`https://raw.githubusercontent.com/${repository}/${ref}/`);
  const releaseTag = revision => repositorySnapshot(`refs/tags/build-${revision}`);

  async function latestRelease(key) {
    const endpoint = new URL(`https://api.github.com/repos/${repository}/git/ref/heads/main`);
    endpoint.searchParams.set("t", String(Date.now()));
    let snapshot;
    let bytes;
    try {
      const head = JSON.parse(decoder.decode(await readMetadata(endpoint, 4096)));
      if (head.ref !== "refs/heads/main" || head.object?.type !== "commit" || typeof head.object.sha !== "string"
          || !revisionPattern.test(head.object.sha)) {
        throw new Error("GitHub no devolvió una revisión válida para el canal de actualización.");
      }
      snapshot = repositorySnapshot(head.object.sha);
      bytes = await readMetadata(new URL(manifestName, snapshot));
    } catch (error) {
      if (snapshot && error instanceof RangeError) throw error;
      snapshot = null;
      const fallback = new URL(channel);
      fallback.searchParams.set("t", String(Date.now()));
      try { bytes = await readMetadata(fallback); }
      catch (error) {
        if (error instanceof RangeError) throw error;
        return null;
      }
    }

    // Una respuesta recibida con firma inválida detiene el intento completo.
    const manifest = await signedManifest(bytes, key);
    return { manifest, snapshot: snapshot || releaseTag(manifest.revision) };
  }

  async function installedRelease(key, build = current) {
    const snapshot = releaseTag(build.revision);
    const manifest = await signedManifest(await readMetadata(new URL(manifestName, snapshot)), key);
    if (!sameBuild(manifest, build)) throw new Error("El manifiesto no corresponde a la versión instalada.");
    return { manifest, snapshot };
  }

  async function verified(data, entry) {
    if (!data || data.byteLength !== entry.bytes) return false;
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("") === entry.sha256;
  }

  async function fileAt(folder, path, create = false) {
    const parts = path.split("/");
    const name = parts.pop();
    for (const part of parts) folder = await folder.getDirectoryHandle(part, { create });
    return folder.getFileHandle(name, { create });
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

  async function write(handle, bytes, signal) {
    signal.throwIfAborted();
    const stream = await handle.createWritable({ mode: "exclusive" });
    try {
      await stream.write(bytes);
      signal.throwIfAborted();
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => {});
      throw error;
    }
  }

  function progress(controller, repairing = false) {
    const dialog = document.createElement("dialog");
    const text = document.createElement("p");
    text.setAttribute("aria-live", "polite");
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = repairing ? "Omitir reparación por ahora" : "Abrir con la versión instalada";
    cancel.addEventListener("click", () => controller.abort());
    dialog.addEventListener("cancel", event => { event.preventDefault(); controller.abort(); });
    dialog.setAttribute("aria-label", repairing ? "Reparar animaciones" : "Actualización de Mundo N Íntimos");
    dialog.append(text, cancel);
    document.body.append(dialog);
    dialog.showModal();
    return {
      preparing: (done, total) => { text.textContent = `Preparando la actualización… ${done} de ${total} archivos.`; },
      verifying: (done, total) => { text.textContent = `Verificando la instalación… ${done} de ${total} archivos.`; },
      repairing: (done, total) => { text.textContent = `Restaurando animaciones… ${done} de ${total} archivos.`; },
      close: () => dialog.remove(),
    };
  }

  async function inBatches(files, signal, visit, report = () => {}) {
    let done = 0;
    report(done, files.length);
    for (let start = 0; start < files.length; start += 6) {
      signal.throwIfAborted();
      const batch = await Promise.allSettled(files.slice(start, start + 6).map(async entry => {
        await visit(entry);
        report(++done, files.length);
      }));
      const failure = batch.find(result => result.status === "rejected");
      if (failure) throw failure.reason;
    }
  }

  async function download(snapshot, path, entry, signal) {
    const bytes = await getBytes(new URL(path, snapshot), entry.bytes, signal);
    if (!await verified(bytes, entry)) throw new Error(`La descarga de ${path} no coincide con el manifiesto.`);
    return bytes;
  }

  const exceedsWindowsFilePath = path => window.AnimationAssets?.exceedsWindowsFilePath(new URL(path, location.href));

  async function repairAnimations(folder, { manifest, snapshot }) {
    const prefix = `${directoryName}/${manifest.revision}/`;
    const files = manifest.files.filter(entry => /^assets\/(?:screen-animations|camera-animations|reveals)\//.test(entry.path));
    const missing = [];
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
    await inBatches(files, signal, async entry => {
      const target = prefix + entry.path;
      if (!exceedsWindowsFilePath(target) && !await localBytes(folder, target, entry)) missing.push(entry);
    });
    if (!missing.length) return;

    const status = progress(controller, true);
    try {
      await inBatches(missing, signal, async entry => {
        const target = prefix + entry.path;
        const bytes = await download(snapshot, target, entry, signal);
        await write(await fileAt(folder, target, true), bytes, signal);
        if (!await localBytes(folder, target, entry)) throw new Error(`No se pudo verificar ${entry.path} después de restaurarlo.`);
      }, status.repairing);
    } finally {
      status.close();
    }
  }

  async function install(folder, snapshot, manifest, signal, status) {
    const prefix = `${directoryName}/${manifest.revision}/`;
    const html = await download(snapshot, "index.html", manifest.index, signal);
    if (!sameBuild(parsePage(html), manifest)) throw new Error("El HTML no coincide con la versión publicada ni con su canal firmado.");

    await inBatches(manifest.files, signal, async entry => {
      const target = prefix + entry.path;
      if (await localBytes(folder, target, entry)) return;
      const source = await localBytes(folder, `${directoryName}/${current.revision}/${entry.path}`, entry);
      const bytes = source || await download(snapshot, target, entry, signal);
      await write(await fileAt(folder, target, true), bytes, signal);
    }, status.preparing);

    await inBatches(manifest.files, signal, async entry => {
      if (!await localBytes(folder, prefix + entry.path, entry)) {
        throw new Error(`No se pudo verificar ${entry.path} en la instalación. Se mantiene la versión instalada.`);
      }
    }, status.verifying);
    return html;
  }

  async function check(folder) {
    if (!enabled || navigator.onLine === false) return false;
    return navigator.locks.request(`mundo-n-app-update:${location.pathname}`, { ifAvailable: true }, async lock => {
      if (!lock) return false;
      const key = await crypto.subtle.importKey("spki", decodeBase64(publicKey, 512),
        { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      const release = await latestRelease(key) ?? await installedRelease(key);
      const { manifest, snapshot } = release;
      const index = await folder.getFileHandle("index.html");
      const before = await (await index.getFile()).arrayBuffer();
      const installed = parsePage(before);
      if (!installed) return false;
      if (installed.sequence > current.sequence) {
        const active = sameBuild(installed, manifest) ? release : await installedRelease(key, installed);
        return verified(before, active.manifest.index);
      }
      if (!sameBuild(installed, current)) return false;

      if (manifest.sequence <= current.sequence || manifest.revision === current.revision) {
        const active = sameBuild(manifest, current) ? release : await installedRelease(key);
        if (await verified(before, active.manifest.index)) await repairAnimations(folder, active);
        return false;
      }

      if (manifest.files.some(entry => exceedsWindowsFilePath(`${directoryName}/${manifest.revision}/${entry.path}`))) {
        throw new Error(window.AnimationAssets.longPathMessage);
      }

      const controller = new AbortController();
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
      const status = progress(controller);
      try {
        const html = await install(folder, snapshot, manifest, signal, status);
        const after = await (await index.getFile()).arrayBuffer();
        if (await verified(after, manifest.index)) return true;
        if (!sameBuild(parsePage(after), current)) return false;
        await write(index, html, signal);
        return true;
      } finally {
        status.close();
      }
    });
  }

  return Object.freeze({ enabled, check });
})();
