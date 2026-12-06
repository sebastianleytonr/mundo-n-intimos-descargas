"use strict";

// Filtros de imagen: no necesitan detector facial ni cargar el modelo MediaPipe.
window.CameraImageRenderer = (() => {
  function create(canvas) {
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("No se pudo preparar el filtro de imagen.");
    const channel = document.createElement("canvas");
    const channelContext = channel.getContext("2d");
    const noise = document.createElement("canvas");
    noise.width = noise.height = 64;
    const noiseContext = noise.getContext("2d");
    const pixels = noiseContext.createImageData(64, 64);
    let seed = 9127;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = seed >>> 24;
      pixels.data[i + 3] = 255;
    }
    noiseContext.putImageData(pixels, 0, 0);
    const pattern = context.createPattern(noise, "repeat");
    let closed = false;

    function vhs(image, width, height, time) {
      const phase = time / 1000;
      context.filter = "saturate(0.75) contrast(1.12) brightness(0.94)";
      context.drawImage(image, 0, 0, width, height);
      // Pequeña inestabilidad horizontal por bandas, como una cinta analógica.
      for (let y = 0; y < height; y += 6) {
        const offset = Math.sin(y * 0.045 + phase * 2.2) * width * 0.002;
        context.drawImage(image, 0, y, width, Math.min(6, height - y), offset, y, width, Math.min(6, height - y));
      }
      context.filter = "none";
      context.globalAlpha = 0.13;
      context.globalCompositeOperation = "screen";
      context.drawImage(canvas, width * 0.004, 0);
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
      context.fillStyle = "rgba(0,0,0,0.16)";
      for (let y = 0; y < height; y += 3) context.fillRect(0, y, width, 1);
      context.save();
      context.globalAlpha = 0.09;
      context.fillStyle = pattern;
      context.translate(Math.floor(phase * 17) % 64, Math.floor(phase * 29) % 64);
      context.fillRect(-64, -64, width + 128, height + 128);
      context.restore();
      const band = ((phase * 32) % (height + 35)) - 35;
      const gradient = context.createLinearGradient(0, band, 0, band + 35);
      gradient.addColorStop(0, "#ffffff00");
      gradient.addColorStop(0.5, "#ffffff18");
      gradient.addColorStop(1, "#ffffff00");
      context.fillStyle = gradient;
      context.fillRect(0, band, width, 35);
    }

    function glitch(image, width, height, time) {
      const phase = Math.floor(time / 260);
      const shift = Math.max(2, width * 0.008);
      context.fillStyle = "#000";
      context.fillRect(0, 0, width, height);
      // Separa canales de verdad: conserva textura y detalle del video.
      context.globalCompositeOperation = "screen";
      for (const [tint, offset] of [["#ff0000", -shift], ["#00ff00", 0], ["#0000ff", shift]]) {
        channelContext.globalCompositeOperation = "copy";
        channelContext.drawImage(image, 0, 0, width, height);
        channelContext.globalCompositeOperation = "multiply";
        channelContext.fillStyle = tint;
        channelContext.fillRect(0, 0, width, height);
        context.drawImage(channel, offset, 0);
      }
      context.globalCompositeOperation = "source-over";
      for (let index = 0; index < 5; index++) {
        const fraction = ((phase * 37 + index * 97) % 503) / 503;
        const y = Math.floor(fraction * height);
        const bandHeight = Math.max(2, Math.min(height - y, height * (index % 2 ? 0.035 : 0.012)));
        const offset = Math.sin(phase * 0.8 + index * 2) * width * 0.07;
        context.drawImage(image, 0, y, width, bandHeight, offset, y, width, bandHeight);
        context.fillStyle = index % 2 ? "rgba(255,0,155,0.12)" : "rgba(0,235,255,0.16)";
        context.fillRect(0, y, width, bandHeight);
      }
    }

    return {
      render(image, { filter = "mono", time = performance.now() } = {}) {
        if (closed) throw new Error("El filtro de imagen está cerrado.");
        const width = image.videoWidth || image.naturalWidth || image.width;
        const height = image.videoHeight || image.naturalHeight || image.height;
        if (!(width > 0 && height > 0)) throw new Error("El fotograma está vacío.");
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        if (channel.width !== width || channel.height !== height) {
          channel.width = width;
          channel.height = height;
        }
        context.globalAlpha = 1;
        context.globalCompositeOperation = "source-over";
        context.filter = "none";
        context.clearRect(0, 0, width, height);
        if (filter === "mono") {
          context.filter = "grayscale(1)";
          context.drawImage(image, 0, 0, width, height);
          context.filter = "none";
        } else if (filter === "vhs") vhs(image, width, height, time);
        else if (filter === "glitch") glitch(image, width, height, time);
        else throw new Error("Filtro de imagen desconocido.");
        return true;
      },
      close() {
        if (closed) return;
        closed = true;
        channel.width = channel.height = noise.width = noise.height = 0;
        canvas.width = canvas.height = 0;
      },
    };
  }
  return Object.freeze({ create });
})();
