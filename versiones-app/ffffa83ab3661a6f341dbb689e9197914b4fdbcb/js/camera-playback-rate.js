"use strict";

// Este código se ejecuta dentro del visor VDO.Ninja: no intercambia imágenes
// PNG ni modifica la captura del emisor. Limita solamente su presentación.
window.CameraPlaybackRate = (() => {
  function install(fps, streamID) {
    const key = "__mundoNPlaybackRate";
    const previous = window[key];
    if (previous?.fps === fps && previous.streamID === streamID) return;
    previous?.close();
    if (!fps) return;

    let video = null, canvas = null, context = null, originalOpacity = null;
    let timer = null, closed = false, lastFrameTime = null, lastFrameAt = 0;
    const state = { fps, streamID, close };
    window[key] = state;

    function reveal() {
      if (canvas) canvas.hidden = true;
      if (!video || !originalOpacity) return;
      // No pisa un cambio de estilo que haya hecho el visor por su cuenta.
      if (video.style.getPropertyValue("opacity") === "0" && video.style.getPropertyPriority("opacity") === "important") {
        if (originalOpacity.value) video.style.setProperty("opacity", originalOpacity.value, originalOpacity.priority);
        else video.style.removeProperty("opacity");
      }
      originalOpacity = null;
    }

    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      window.removeEventListener("pagehide", close);
      reveal();
      canvas?.remove();
      if (canvas) canvas.width = canvas.height = 0;
      video = canvas = context = null;
      if (window[key] === state) delete window[key];
    }

    function geometry(candidate) {
      if (!candidate?.isConnected || candidate.readyState < 2 || !candidate.videoWidth || !candidate.videoHeight) return null;
      const rect = candidate.getBoundingClientRect();
      const style = getComputedStyle(candidate);
      if (!rect.width || !rect.height || style.display === "none" || style.visibility === "hidden") return null;
      if (style.opacity === "0" && !(candidate === video && originalOpacity)) return null;
      return { rect, style };
    }

    function locate() {
      // Cada iframe de la escena tiene un solo view. No depende de variables
      // internas de VDO.Ninja ni de IDs que cambien al reconectar.
      if (geometry(video)) return video;
      return [...document.querySelectorAll("video")].find(candidate => geometry(candidate)) || null;
    }

    function tick() {
      if (closed) return;
      const began = performance.now();
      let interval = 1000 / fps;
      try {
        // Una captura de OBS sigue necesitando fotogramas cuando otra ventana
        // tapa la escena. La visibilidad no cambia la cadencia de presentación.
        const current = locate();
        if (current !== video) {
          reveal();
          video = current;
          lastFrameTime = null;
          lastFrameAt = 0;
        }
        if (!video) {
          interval = 500;
          return;
        }
        const frameTime = video.currentTime;
        if (frameTime === lastFrameTime) {
          if (began - lastFrameAt > 1200) reveal();
          return;
        }
        const { rect, style } = geometry(video);
        if (!canvas) {
          canvas = document.createElement("canvas");
          canvas.setAttribute("aria-hidden", "true");
          canvas.dataset.mundoNPlayback = "true";
          canvas.hidden = true;
          canvas.style.cssText = "position:fixed;pointer-events:none;z-index:2147483647;margin:0;padding:0;border:0;";
          context = canvas.getContext("2d", { alpha: true });
          if (!context) throw new Error("Canvas unavailable");
          (document.body || document.documentElement).append(canvas);
        }
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        const layout = {
          left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
          objectFit: style.objectFit || "contain", objectPosition: style.objectPosition || "50% 50%",
          borderRadius: style.borderRadius, opacity: originalOpacity?.computed || style.opacity,
        };
        Object.entries(layout).forEach(([name, value]) => {
          if (canvas.style[name] !== value) canvas.style[name] = value;
        });
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        lastFrameTime = frameTime;
        lastFrameAt = began;
        if (!originalOpacity) originalOpacity = { value: video.style.getPropertyValue("opacity"), priority: video.style.getPropertyPriority("opacity"), computed: style.opacity };
        // Nunca ocultar el video antes de tener un fotograma dibujado.
        video.style.setProperty("opacity", "0", "important");
        canvas.hidden = false;
      } catch {
        reveal();
        // Un error gráfico o reemplazo del DOM deja ver el reproductor original.
        interval = 500;
        lastFrameTime = null;
        if (canvas && !context) { canvas.remove(); canvas = null; }
      } finally {
        if (!closed) timer = setTimeout(tick, Math.max(0, interval - (performance.now() - began)));
      }
    }

    window.addEventListener("pagehide", close);
    tick();
  }

  function command(fps, streamID) {
    if (!Number.isInteger(fps) || fps < 0 || fps > 120) throw new Error("Los FPS deben ser un entero entre 0 y 120.");
    if (typeof streamID !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(streamID)) throw new Error("Identificador de cámara inválido.");
    return { function: "eval", value: `(${install.toString()})(${fps},${JSON.stringify(streamID)});` };
  }

  return Object.freeze({ command });
})();
