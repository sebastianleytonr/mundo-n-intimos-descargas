"use strict";

window.EpisodeLayouts = (() => {
  const rankingIds = Object.freeze([1, 2, 3, 4, 5]);
  const hostId = 6;
  const cameraIds = Object.freeze([...rankingIds, hostId]);
  const modes = Object.freeze({
    three: { label: "3 streamers", count: 3 },
    four: { label: "4 streamers", count: 4 },
    "three-host": { label: "3 streamers + host", count: 3, host: true },
    five: { label: "5 streamers", count: 5 },
    "six-media": { label: "6 streamers + pantalla multimedia", count: 0, media: true },
    "three-cameras-vertical": { label: "3 Personas - Solo Camaras Vertical", count: 0, cameraCount: 3 },
    "three-cameras-horizontal": { label: "3 Personas - Solo Camaras Horizontal", count: 0, cameraCount: 3 },
  });
  const initial = { version: 1, mode: "three" };
  let state = initial;

  const activeRankingIds = () => rankingIds.slice(0, modes[state.mode].count);
  function activeCameraIds() {
    const mode = modes[state.mode];
    if (mode.media) return [...cameraIds];
    const ids = rankingIds.slice(0, mode.cameraCount ?? mode.count);
    if (mode.host) ids.push(hostId);
    return ids;
  }

  function notify() {
    window.dispatchEvent(new CustomEvent("episode-layout-change", {
      detail: { mode: state.mode, cameraIds: activeCameraIds(), rankingIds: activeRankingIds() },
    }));
  }

  function register(applyScene) {
    EpisodeSave.register("layout", {
      defaultValue: initial,
      capture: () => state,
      restore(value) {
        if (value?.version > 1) throw Object.assign(new Error("El layout requiere una versión más nueva de la página."), { code: "UNSUPPORTED_STATE_VERSION" });
        if (value?.version !== 1 || !Object.hasOwn(modes, value.mode)) {
          throw Object.assign(new Error("El layout del episodio no es válido."), { code: "INVALID_STATE" });
        }
        state = value;
        applyScene();
      },
    });
  }

  function select(mode) {
    if (!Object.hasOwn(modes, mode) || mode === state.mode) return;
    state = { ...state, mode };
    // El guardado se captura antes de reconectar cámaras o mover el visor.
    EpisodeSave.changed();
    notify();
  }

  return Object.freeze({ rankingIds, cameraIds, hostId, activeRankingIds, activeCameraIds, register, notify, select,
    mode: () => state.mode,
    hasMedia: () => Boolean(modes[state.mode].media),
    hasRankings: () => modes[state.mode].count > 0,
    label: () => modes[state.mode].label,
    options: () => Object.entries(modes).map(([value, mode]) => ({ value, label: mode.label })),
  });
})();
