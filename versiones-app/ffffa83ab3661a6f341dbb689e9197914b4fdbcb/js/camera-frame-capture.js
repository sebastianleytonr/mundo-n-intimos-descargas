"use strict";

// Una captura local dentro del visor: transfiere el bitmap sin codificar PNG.
// El padre valida origen, ventana e identificadores y libera cada fotograma.
window.CameraFrameCapture = (() => {
  async function capture(streamID, cib, resolution) {
    let bitmap = null;
    try {
      // Cada iframe recibe un único view. No depende de variables internas ni
      // de los IDs de elementos que VDO.Ninja puede reemplazar al reconectar.
      const video = [...document.querySelectorAll("video")].find(candidate =>
        candidate.isConnected && candidate.readyState >= 2 && candidate.videoWidth > 0 && candidate.videoHeight > 0);
      if (!video) throw new Error("La cámara todavía no tiene un fotograma disponible.");
      if (typeof video.requestVideoFrameCallback !== "function" || typeof video.cancelVideoFrameCallback !== "function") {
        throw new Error("Este visor no permite esperar el siguiente fotograma.");
      }
      // Copiar el video inmediatamente repetiría su último fotograma cuando la
      // señal se corta, y sin límite de FPS podría procesarlo en un bucle.
      // Esperar una imagen nueva conserva el ritmo de la fuente. La espera se
      // libera aun si el padre canceló la captura o la cámara dejó de emitir.
      await new Promise((resolve, reject) => {
        let finished = false, callbackID;
        const timer = setTimeout(() => {
          if (finished) return;
          finished = true;
          try { video.cancelVideoFrameCallback(callbackID); } catch { /* El video ya fue retirado. */ }
          reject(Object.assign(new Error("La cámara no entregó un fotograma nuevo."), { code: "NO_NEW_FRAME" }));
        }, 350);
        try {
          callbackID = video.requestVideoFrameCallback(() => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            resolve();
          });
        } catch (error) {
          finished = true;
          clearTimeout(timer);
          reject(error);
        }
      });
      if (!video.isConnected || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        throw Object.assign(new Error("La cámara dejó de entregar video."), { code: "NO_NEW_FRAME" });
      }
      const width = video.videoWidth, height = video.videoHeight;
      const longSide = Math.ceil(resolution * 16 / 9);
      const maxWidth = width >= height ? longSide : resolution;
      const maxHeight = width >= height ? resolution : longSide;
      const scale = resolution ? Math.min(1, maxWidth / width, maxHeight / height) : 1;
      // Redondear dentro del límite da 854 × 480 para una fuente 16:9,
      // conservando la proporción con precisión de un píxel.
      const options = scale < 1 ? {
        resizeWidth: Math.max(1, Math.min(maxWidth, Math.ceil(width * scale))),
        resizeHeight: Math.max(1, Math.min(maxHeight, Math.ceil(height * scale))),
        resizeQuality: "high",
      } : undefined;
      bitmap = options ? await createImageBitmap(video, options) : await createImageBitmap(video);
      parent.postMessage({ type: "mundo-n-bitmap-frame", cib, streamID, frame: bitmap }, "*", [bitmap]);
      bitmap = null; // La transferencia entrega su propiedad al padre.
    } catch (error) {
      bitmap?.close();
      try {
        parent.postMessage({ type: "mundo-n-bitmap-frame", cib, streamID,
          error: String(error?.message || "No se pudo capturar el fotograma.").slice(0, 240),
          code: error?.code === "NO_NEW_FRAME" ? "NO_NEW_FRAME" : undefined }, "*");
      } catch { /* El padre ya se cerró o dejó de aceptar mensajes. */ }
    }
  }

  function command(streamID, cib, resolution = 360) {
    if (typeof streamID !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(streamID)) throw new Error("Identificador de cámara inválido.");
    if (typeof cib !== "string" || !/^[a-zA-Z0-9_-]{1,160}$/.test(cib)) throw new Error("Identificador de captura inválido.");
    if (![0, 360, 480, 540, 720, 1080].includes(resolution)) throw new Error("Resolución de cámara no compatible.");
    return { function: "eval", value: `(${capture.toString()})(${JSON.stringify(streamID)},${JSON.stringify(cib)},${resolution});` };
  }

  return Object.freeze({ command });
})();
