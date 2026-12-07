"use strict";

// El control recibe datos y envía decisiones; los efectos y su guardado siguen
// perteneciendo a la escena. Nunca se comparten conexiones ni fotogramas.
window.RemoteCameras = (() => {
  const listeners = new Set();
  const categories = new Set(["certificates", "my-images"]);
  const intensities = new Set(["soft", "bold", "absurd"]);
  const activeCameraIds = () => window.EpisodeLayouts?.activeCameraIds() ?? [1, 2, 3];
  let started = false;
  let notification = null;

  function emit() {
    if (notification !== null) return;
    notification = setTimeout(() => {
      notification = null;
      listeners.forEach(listener => listener());
    }, 0);
  }

  function getState() {
    const ready = GlobalSave.isReady();
    const status = GlobalSave.getStatus();
    return {
      ready,
      message: ready ? "" : status.state === "conflict"
        ? "Cargá la configuración global del disco desde Opciones para continuar."
        : "Habilitá la escena desde Opciones → Permisos Requeridos.",
      cameras: activeCameraIds().map(id => ({
        id,
        name: document.querySelector(`#camera-${id}`)?.closest(".camera-block")?.querySelector(".camera-name")?.textContent || (id === 6 ? "HOST" : `STREAMER 0${id}`),
        ...(id === 6 ? { role: "host" } : {}),
        filter: CameraFilters.get(id),
        animation: window.CameraAnimations?.get(id) || { selected: null, status: "idle" },
      })),
      filters: CameraFilters.list().map(item => ({
        id: item.id, label: item.label, supportsIntensity: Boolean(item.supportsIntensity),
        category: item.category || (item.id === "none" ? "none" : item.group === "custom" || item.group === "powerful" ? item.group : item.id === "pixel-glasses" ? "ornaments" : "effects"),
        ...(item.color ? { color: item.color } : {}),
      })),
      animations: window.CameraAnimations?.list() || [],
      screenAnimations: window.ScreenAnimations?.list() || [],
      screenAnimation: window.ScreenAnimations?.get() || { selected: null, status: "idle", instanceId: null },
      images: ImageLibrary.list().map(item => ({ id: item.id, name: item.name, category: item.category })),
      screenImages: CameraImages.get(),
      library: ImageLibrary.getStatus(),
    };
  }

  async function execute(command) {
    if (!command || typeof command !== "object" || Array.isArray(command)) throw new Error("La acción indicada no es válida.");
    if (!GlobalSave.isReady()) throw new Error(getState().message);
    const id = command.cameraId;
    const activeCamera = activeCameraIds().includes(id);
    if (["filter", "intensity", "filter-color", "animation", "animation-stop"].includes(command.type) && !activeCamera) throw new Error("La cámara indicada no es válida.");
    if (["image-remove", "image-clear"].includes(command.type) && command.cameraId !== undefined) throw new Error("Las imágenes son globales y se quitan por su copia o categoría.");
    if (["screen-animation", "screen-animation-stop"].includes(command.type) && command.cameraId !== undefined) throw new Error("Esta animación utiliza toda la pantalla, sin elegir una cámara.");
    if (command.type === "animation-rename" && command.cameraId !== undefined) throw new Error("El nombre se comparte entre todas las cámaras y episodios.");
    switch (command.type) {
      case "certificate-delete":
        if (id !== undefined) throw new Error("El certificado se elimina de la biblioteca de todos los episodios.");
        await ImageLibrary.deleteCertificate(command.value);
        break;
      case "certificate-create":
        if (id !== undefined || command.center !== undefined) throw new Error("Elegí el destino después de guardar el certificado.");
        await ImageLibrary.createCertificate(command.value, command.assetId);
        break;
      case "animation-rename":
        if (!window.AnimationNames || ![...(window.CameraAnimations?.list() || []), ...(window.ScreenAnimations?.list() || [])].some(item => item.id === command.animationId)) throw new Error("Esa animación ya no está disponible.");
        AnimationNames.rename(command.animationId, command.value);
        await GlobalSave.flush();
        break;
      case "screen-animation":
        if (typeof command.value !== "string" || !window.ScreenAnimations?.list().some(item => item.id === command.value)) throw new Error("Esa animación de pantalla no está disponible.");
        await ScreenAnimations.play(command.value);
        break;
      case "screen-animation-stop":
        window.ScreenAnimations?.cancel();
        break;
      case "animation":
        if (typeof command.value !== "string" || !window.CameraAnimations?.list().some(item => item.id === command.value)) throw new Error("Esa animación ya no está disponible.");
        await CameraAnimations.play(id, command.value);
        break;
      case "animation-stop":
        window.CameraAnimations?.stop(id);
        break;
      case "filter":
        if (typeof command.value !== "string" || !CameraFilters.list().some(item => item.id === command.value)) throw new Error("Ese filtro ya no está disponible.");
        // La suscripción central de app.js registra la selección de inmediato.
        await CameraFilters.set(id, command.value);
        break;
      case "intensity":
        if (command.filterId !== undefined && command.filterId !== CameraFilters.get(id).selected) throw new Error("El filtro de esta cámara cambió.");
        if (!intensities.has(command.value) && !(Number.isFinite(command.value) && command.value >= 0.5 && command.value <= 1.5)) throw new Error("La intensidad indicada no es válida.");
        if (!CameraFilters.list().find(item => item.id === CameraFilters.get(id).selected)?.supportsIntensity) throw new Error("Este filtro no utiliza intensidad.");
        await CameraFilters.setIntensity(id, command.value);
        break;
      case "filter-color":
        if (command.filterId !== CameraFilters.get(id).selected) throw new Error("El filtro de esta cámara cambió.");
        await CameraFilters.setColor(id, command.filterId, command.value);
        break;
      case "image": {
        const item = ImageLibrary.list().find(entry => entry.id === command.value && categories.has(entry.category));
        if (!item) throw new Error("Esa imagen ya no está disponible en la biblioteca.");
        const options = { edit: false };
        if (item.category === "certificates") {
          if (command.center === true && id === undefined) options.center = true;
          else if (command.center === undefined && activeCamera) options.cameraId = id;
          else throw new Error("Elegí una cámara o Centro de Pantalla para colocar el certificado.");
        } else if (id !== undefined || command.center !== undefined) {
          throw new Error("Esta imagen se coloca en la escena sin elegir un destino.");
        }
        await CameraImages.add({ id: item.id, category: item.category }, options);
        break;
      }
      case "image-remove":
        if (typeof command.value !== "string" || !CameraImages.get().items.some(item => item.instanceId === command.value)) throw new Error("Esa copia ya no está en pantalla.");
        await CameraImages.remove(command.value);
        break;
      case "image-clear":
        if (!categories.has(command.value)) throw new Error("La categoría indicada no es válida.");
        CameraImages.removeCategory(command.value);
        break;
      default:
        throw new Error("La acción de cámara indicada no es válida.");
    }
    emit();
    return getState();
  }

  function start() {
    if (started) return;
    started = true;
    CameraFilters.subscribe(emit);
    window.CameraAnimations?.subscribe(emit);
    window.ScreenAnimations?.subscribe(emit);
    window.AnimationNames?.subscribe(emit);
    CameraImages.subscribe(emit);
    ImageLibrary.subscribe(emit);
    window.CustomFilters?.subscribe(emit);
    GlobalSave.subscribe(emit);
    window.EpisodeSave?.subscribe(emit);
    window.addEventListener?.("episode-layout-change", emit);
    // Cambiar un nombre actualiza también las tarjetas, sin persistir UI remota.
    const names = new MutationObserver(emit);
    document.querySelectorAll(".camera-name").forEach(element => names.observe(element, { childList: true, characterData: true, subtree: true }));
  }

  return Object.freeze({ start, getState, execute,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  });
})();
