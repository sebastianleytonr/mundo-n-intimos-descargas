"use strict";

// El mismo contrato sirve al archivo HTML directo y a las herramientas de desarrollo.
window.EpisodeStorage = (() => {
  const local = location.protocol === "file:";
  async function request(url, options = {}) {
    if (local) {
      // Una ruta /api bajo file:///C:/ conserva la unidad C: en Windows.
      // La base solo analiza el contrato; no realiza ninguna conexión.
      const route = new URL(url, "https://episode.local.invalid");
      const parts = route.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      const method = options.method || "GET";
      if (route.pathname === "/api/admin" && method === "GET") return { admin: await EpisodeFiles.hasAdminFile() };
      if (parts[0] === "api" && parts[1] === "global") {
        if (parts[2] === "state" && parts.length === 3 && method === "GET") return EpisodeFiles.getGlobalState();
        if (parts[2] === "sound-folder" && parts.length === 3 && method === "GET") return EpisodeFiles.listSoundFolder();
        if (parts[2] === "state" && parts.length === 3 && method === "PUT") return EpisodeFiles.saveGlobalState(JSON.parse(options.body));
        if (parts[2] === "migrate-assets" && parts.length === 3 && method === "POST") return EpisodeFiles.migrateGlobalAssets(JSON.parse(options.body));
        if (parts[2] === "filters" && parts.length === 4 && method === "GET") return EpisodeFiles.getGlobalFilterAsset(parts[3]);
        if (parts[2] === "filters" && parts.length === 4 && method === "PUT") return EpisodeFiles.saveGlobalFilterAsset(parts[3], options.body);
        if (parts[2] === "sounds" && parts.length === 4 && method === "GET") return EpisodeFiles.getGlobalSoundAsset(parts[3], route.searchParams.get("format"));
        if (parts[2] === "sounds" && parts.length === 4 && method === "PUT") return EpisodeFiles.saveGlobalSoundAsset(parts[3], route.searchParams.get("format"), options.body, route.searchParams.get("name"));
      }
      if (parts[0] === "api" && parts[1] === "library") {
        if (parts.length === 2 && method === "GET") return EpisodeFiles.listLibrary();
        if (parts.length === 3 && method === "GET") return EpisodeFiles.getLibraryImage(parts[2]);
        if (parts.length === 3 && method === "DELETE") return EpisodeFiles.deleteLibraryImage(parts[2],
          route.searchParams.has("revision") ? Number(route.searchParams.get("revision")) : NaN);
        if (parts.length === 3 && method === "PUT") return EpisodeFiles.saveLibraryImage(parts[2], {
          category: route.searchParams.get("category"), name: route.searchParams.get("name"),
          revision: route.searchParams.has("revision") ? Number(route.searchParams.get("revision")) : NaN,
        }, options.body);
      }
      if (parts[0] !== "api" || parts[1] !== "episodes") throw new Error("Operación de episodio desconocida.");
      if (parts.length === 2 && method === "GET") return { episodes: await EpisodeFiles.listEpisodes() };
      if (parts.length === 3 && method === "GET") return EpisodeFiles.getEpisode(parts[2]);
      if (parts[3] === "state" && method === "PUT") return EpisodeFiles.saveState(parts[2], JSON.parse(options.body));
      if (parts[3] === "filters" && parts.length === 5 && method === "PUT") return EpisodeFiles.saveFilterAsset(parts[2], parts[4], options.body);
      if (parts[3] === "filters" && parts.length === 5 && method === "GET") return EpisodeFiles.getFilterAsset(parts[2], parts[4]);
      if (parts[3] === "instant-images" && parts.length === 5 && method === "PUT") return EpisodeFiles.saveInstantImageAsset(parts[2], parts[4], options.body);
      if (parts[3] === "instant-images" && parts.length === 5 && method === "GET") return EpisodeFiles.getInstantImageAsset(parts[2], parts[4]);
      if (parts[3] === "scene-media" && parts.length === 5 && method === "PUT") return EpisodeFiles.saveSceneMediaAsset(parts[2], parts[4], route.searchParams.get("format"), options.body);
      if (parts[3] === "scene-media" && parts.length === 5 && method === "GET") return EpisodeFiles.getSceneMediaAsset(parts[2], parts[4], route.searchParams.get("format"));
      if (parts[3] === "sounds" && parts.length === 5 && method === "PUT") return EpisodeFiles.saveSoundAsset(parts[2], parts[4], route.searchParams.get("format"), options.body);
      if (parts[3] === "sounds" && parts.length === 5 && method === "GET") return EpisodeFiles.getSoundAsset(parts[2], parts[4], route.searchParams.get("format"));
      if (parts[3] === "streamers" && method === "PUT") {
        return EpisodeFiles.importStreamer(parts[2], Number(parts[4]), options.body, { replace: route.searchParams.get("replace") === "1" });
      }
      throw new Error("Operación de episodio desconocida.");
    }
    let response;
    try { response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(180000), ...options }); }
    catch { throw new Error("No se pudo guardar. Volvé a intentar cuando la conexión esté disponible."); }
    let data;
    try { data = await response.json(); } catch { throw new Error("No se pudo leer el episodio. Abrí index.html directamente para usar la carpeta local."); }
    if (!response.ok) throw Object.assign(new Error(data.error || "No se pudo completar la operación."), { code: data.code, status: response.status });
    return data;
  }
  return Object.freeze({ local, request, getScope: () => local ? EpisodeFiles.getStatus().scope || "sin-carpeta" : "" });
})();
