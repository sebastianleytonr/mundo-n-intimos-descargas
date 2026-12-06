"use strict";

window.AppUpdate = (() => {
  const directoryName = "versiones-app";
  const revisionPattern = /^[0-9a-f]{40}$/;
  const channelPattern = /^https:\/\/raw\.githubusercontent\.com\/([\w-]+\/[\w.-]+)\/refs\/heads\/main\/actualizacion\.json$/;
  const maxFile = 99 * 1024 * 1024;
  const maxManifest = 512 * 1024;
  const decoder = new TextDecoder();
  const meta = (page, name) => page.querySelector(`meta[name="${name}"]`)?.content;
  const channel = meta(document, "mundo-update-channel");
  const repository = channelPattern.exec(channel)?.[1];

  function buildOf(page) {
    const [number, revision] = (meta(page, "mundo-build") || "").split(":");
    const sequence = Number(number);
    if (!Number.isSafeInteger(sequence) || sequence < 1 || !revisionPattern.test(revision)) return null;
    if (meta(page, "mundo-update-channel") !== channel || page.querySelector("base")?.getAttribute("href") !== `./${directoryName}/${revision}/`) return null;
    return { revision, sequence };
  }

  const current = buildOf(document);
  const enabled = location.protocol === "file:" && Boolean(repository && current);

  function validateManifest(value) {
    const validFile = item => Number.isSafeInteger(item?.bytes) && item.bytes >= 0 && item.bytes <= maxFile && /^[0-9a-f]{64}$/.test(item.sha256);
    if (value?.format !== 1 || typeof value.revision !== "string" || !revisionPattern.test(value.revision) || !Number.isSafeInteger(value.sequence) || value.sequence < 1 || !validFile(value.index)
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
        if (written + value.length > limit) throw new Error("La descarga supera el tamaño indicado.");
        data.set(value, written);
        written += value.length;
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  const readMetadata = async (url, limit = maxManifest) =>
    decoder.decode(await getBytes(url, limit, AbortSignal.timeout(3500)));

  function repositorySnapshot(ref) {
    return new URL(`https://raw.githubusercontent.com/${repository}/${ref}/`);
  }

  const releaseTag = revision => repositorySnapshot(`refs/tags/build-${revision}`);

  async function latestRelease() {
    const endpoint = new URL(`https://api.github.com/repos/${repository}/git/ref/heads/main`);
    endpoint.searchParams.set("t", String(Date.now()));
    let snapshot;
    let manifestText;
    try {
      const head = JSON.parse(await readMetadata(endpoint, 4096));
      if (head?.ref !== "refs/heads/main" || head.object?.type !== "commit" || typeof head.object.sha !== "string" || !revisionPattern.test(head.object.sha)) {
        throw new Error("GitHub no devolvió una revisión válida para el canal de actualización.");
      }
      snapshot = repositorySnapshot(head.object.sha);
      manifestText = await readMetadata(new URL("actualizacion.json", snapshot));
    } catch {
      // The immutable release tag also works when the GitHub API is rate limited.
      const fallback = new URL(channel);
      fallback.searchParams.set("t", String(Date.now()));
      const manifest = validateManifest(JSON.parse(await readMetadata(fallback)));
      return { manifest, snapshot: releaseTag(manifest.revision) };
    }
    return { manifest: validateManifest(JSON.parse(manifestText)), snapshot };
  }

  async function installedRelease() {
    const snapshot = releaseTag(current.revision);
    const manifest = validateManifest(JSON.parse(await readMetadata(new URL("actualizacion.json", snapshot))));
    if (manifest.revision !== current.revision || manifest.sequence !== current.sequence) {
      throw new Error("El manifiesto no corresponde a la versión instalada.");
    }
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

  async function repairAnimations(folder, { manifest, snapshot }) {
    const prefix = `${directoryName}/${manifest.revision}/`;
    const files = manifest.files.filter(entry => /^assets\/(?:screen-animations|camera-animations|reveals)\//.test(entry.path));
    const missing = [];
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
    await inBatches(files, signal, async entry => {
      const target = prefix + entry.path;
      if (window.AnimationAssets?.exceedsWindowsFilePath(new URL(target, location.href))) return;
      if (!await localBytes(folder, target, entry)) missing.push(entry);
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

    await inBatches(manifest.files, signal, async entry => {
      const target = prefix + entry.path;
      if (await localBytes(folder, target, entry)) return;
      const source = await localBytes(folder, `${directoryName}/${current.revision}/${entry.path}`, entry);
      await write(await fileAt(folder, target, true), source || await download(snapshot, target, entry, signal), signal);
    }, status.preparing);

    const html = await download(snapshot, "index.html", manifest.index, signal);
    const next = buildOf(new DOMParser().parseFromString(decoder.decode(html), "text/html"));
    if (next?.revision !== manifest.revision || next.sequence !== manifest.sequence) throw new Error("El HTML no coincide con la versión publicada.");

    // A file blocked or removed after writing must not invalidate the entry point.
    await inBatches(manifest.files, signal, async entry => {
      if (!await localBytes(folder, prefix + entry.path, entry)) {
        throw new Error(`No se pudo verificar ${entry.path} en la instalación. Se mantiene la versión instalada.`);
      }
    }, status.verifying);
    return { html, next };
  }

  async function check(folder) {
    if (!enabled) return false;
    return navigator.locks.request(`mundo-n-app-update:${location.pathname}`, { ifAvailable: true }, async lock => {
      if (!lock) return false;
      const index = await folder.getFileHandle("index.html");
      const installedBuild = async () => buildOf(new DOMParser().parseFromString(await (await index.getFile()).text(), "text/html"));
      const installed = await installedBuild();
      if (!installed || installed.sequence < current.sequence) return false;
      if (installed.sequence > current.sequence) return true;
      if (installed.revision !== current.revision) return false;

      if (navigator.onLine === false) return false;
      const release = await latestRelease().catch(() => installedRelease());
      const { manifest, snapshot } = release;
      const sameBuild = manifest.sequence === current.sequence && manifest.revision === current.revision;
      if (sameBuild || manifest.sequence <= current.sequence || manifest.revision === current.revision) {
        await repairAnimations(folder, sameBuild ? release : await installedRelease());
        return false;
      }

      if (manifest.files.some(entry => window.AnimationAssets?.exceedsWindowsFilePath(
        new URL(`${directoryName}/${manifest.revision}/${entry.path}`, location.href),
      ))) throw new Error(window.AnimationAssets.longPathMessage);

      const controller = new AbortController();
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
      const status = progress(controller);
      try {
        const { html, next } = await install(folder, snapshot, manifest, signal, status);
        const latest = await installedBuild();
        if (!latest) return false;
        if (latest.sequence >= next.sequence) return latest.sequence > current.sequence;
        await write(index, html, signal);
        return true;
      } finally {
        status.close();
      }
    });
  }

  return Object.freeze({ enabled, check });
})();
