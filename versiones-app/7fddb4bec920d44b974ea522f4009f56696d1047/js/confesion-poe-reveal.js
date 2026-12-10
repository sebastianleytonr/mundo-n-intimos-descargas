"use strict";

window.ConfesionPoeReveal = (() => {
  const active = new Map();

  async function play({ slot, block, onImpact, source = "Ranking" }, videoPath) {
    if (!slot.isConnected) return;
    const video = document.createElement("video");
    video.className = "confesion-poe-video";
    video.playsInline = true;
    video.disablePictureInPicture = true;
    video.setAttribute("aria-hidden", "true");
    const controller = new AbortController();
    const { signal } = controller;
    const trace = { id: "confesion-poe", source, rank: Number(slot.dataset.rank) };
    active.set(slot, controller);
    let timeout;
    try {
      const ended = await new Promise((resolve, reject) => {
        const guardLoading = () => {
          clearTimeout(timeout);
          timeout = setTimeout(() => reject(new Error("El video de confesion Poe dejó de cargar.")), 12000);
        };
        signal.addEventListener("abort", () => resolve(false), { once: true });
        video.addEventListener("ended", () => resolve(true), { signal });
        video.addEventListener("error", () => reject(new Error("No se pudo reproducir el video de confesion Poe.")), { signal });
        video.addEventListener("waiting", guardLoading, { signal });
        video.addEventListener("playing", () => {
          clearTimeout(timeout);
          block.classList.add("rank-block-video");
        }, { signal });
        block.append(video);
        video.src = videoPath;
        window.RevealDiagnostics?.record("Escena iniciada", trace);
        guardLoading();
        video.play().catch(reject);
      });
      if (!ended || signal.aborted || !slot.isConnected) return;
      window.RevealDiagnostics?.record("Impacto", trace);
      onImpact?.({ uncover: true });
      await RevealEffects.animate(video, slot, "confesion-poe:fade", [{ opacity: 1 }, { opacity: 0 }], 400);
      if (!signal.aborted) window.RevealDiagnostics?.record("Escena completada", trace);
    } finally {
      clearTimeout(timeout);
      if (signal.aborted) window.RevealDiagnostics?.record("Escena cancelada", trace);
      controller.abort();
      active.delete(slot);
      block.classList.remove("rank-block-video");
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
    }
  }

  function cancelFor(root) {
    for (const [slot, controller] of active) {
      if (!root || root.contains(slot)) controller.abort();
    }
  }
  return Object.freeze({ play, cancelFor });
})();
