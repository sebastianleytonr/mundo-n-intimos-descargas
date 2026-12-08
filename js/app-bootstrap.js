"use strict";

// El iniciador firmado conserva la escena que abre sin permiso de carpeta.
(() => {
  const status = document.querySelector("#mundo-launch-status");
  const buildPattern = /^([1-9][0-9]*):([a-f0-9]{40})$/;
  const displayedBuild = () => buildPattern.exec(document.querySelector('meta[name="mundo-build"]')?.content || "");
  const packageBuild = displayedBuild();
  const packageScene = document.querySelector("#mundo-bundled-scene");
  const settingsKey = "app-folder-v2:" + location.pathname;

  function rememberedSettings() {
    // Solo leemos la selección que creó EpisodeFiles. En el primer inicio,
    // EpisodeFiles sigue siendo quien abre el selector y guarda la carpeta.
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("mundo-n-top10-folders-v1", 1);
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = () => reject(request.error);
      request.onblocked = () => resolve(null);
      request.onsuccess = () => {
        const database = request.result;
        try {
          const setting = database.transaction("settings", "readonly").objectStore("settings").get(settingsKey);
          setting.onsuccess = () => resolve(setting.result);
          setting.onerror = () => reject(setting.error);
        } catch (error) {
          reject(error);
        } finally {
          database.close();
        }
      };
    });
  }

  async function installedScene() {
    const selection = await rememberedSettings();
    const folder = selection?.handle;
    const folderName = decodeURIComponent(location.pathname.split("/").at(-2));
    if (selection?.layoutVersion !== 2 || folder?.kind !== "directory" || folder.name !== folderName
        || await folder.queryPermission({ mode: "read" }) !== "granted") return null;
    return window.AppUpdate.getLaunchScene(folder);
  }

  function scriptUrl(source, base) {
    const url = new URL(source, base);
    if (!url.href.startsWith(base.href) || !/\.js$/.test(url.pathname)) {
      throw new Error("La escena contiene un script fuera de la versión instalada.");
    }
    return url;
  }

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url.href;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`No se pudo cargar ${url.pathname.split("/").at(-1)}.`));
      document.head.append(script);
    });
  }

  async function mount({ build, html }) {
    const scene = new DOMParser().parseFromString(html, "text/html");
    const base = document.createElement("base");
    base.href = `./versiones-app/${build.revision}/`;
    const baseUrl = new URL(base.href, location.href);
    const scripts = Array.from(scene.querySelectorAll("script"));
    const urls = scripts.map(script => {
      const source = script.getAttribute("src");
      if (!source || script.getAttribute("type")) throw new Error("La escena requiere scripts locales clásicos.");
      script.remove();
      return scriptUrl(source, baseUrl);
    });
    const properties = Array.from(document.querySelectorAll('meta[name^="mundo-"]'), node => node.cloneNode());
    const version = properties.find(node => node.name === "mundo-build");
    version.content = `${build.sequence}:${build.revision}`;
    document.head.replaceChildren(base, ...properties, ...Array.from(scene.head.childNodes, node => document.importNode(node, true)));
    document.documentElement.lang = scene.documentElement.lang || "es";
    document.body.replaceChildren(...Array.from(scene.body.childNodes, node => document.importNode(node, true)));
    for (const url of urls) await loadScript(url);
    window.RevealDiagnostics?.checkStartup();
  }

  async function start() {
    try {
      if (!packageBuild || !packageScene) throw new Error("Faltan los datos del ZIP inicial.");
      const bundled = {
        build: { sequence: Number(packageBuild[1]), revision: packageBuild[2] },
        html: JSON.parse(packageScene.textContent),
      };
      const installed = await installedScene().catch(() => null);
      await mount(installed || bundled);
      void window.AppUpdate?.announceNewVersion();
    } catch (error) {
      console.error("No se pudo abrir Mundo N Íntimos.", error);
      const feedback = document.createElement("p");
      feedback.setAttribute("role", "alert");
      feedback.textContent = "No se pudo abrir la escena. Extraé el ZIP completo de Mundo N Íntimos en una carpeta corta. Para volver a la escena con OBS en Windows, hacé doble clic en «Abrir para OBS.vbs» de esa carpeta.";
      if (status?.isConnected) status.replaceWith(feedback);
      else document.body.prepend(feedback);
    }
  }

  window.AppBootstrap = Object.freeze({
    async reopenInstalled() {
      const installed = await installedScene().catch(() => null);
      const current = displayedBuild();
      if (!current || !installed || (installed.build.sequence === Number(current[1]) && installed.build.revision === current[2])) return false;
      location.reload();
      return true;
    },
  });

  if (document.readyState === "complete") void start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
})();
