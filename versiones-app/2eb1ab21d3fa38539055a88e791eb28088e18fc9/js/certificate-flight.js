"use strict";

// Presentación transitoria: el destino ya está registrado por CameraImages.
window.CertificateFlight = (() => {
  const TAU = Math.PI * 2;
  const TRAIL_MS = 360;
  const managers = new WeakMap();
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  function plan({ width, height, imageWidth, imageHeight, destination, entranceScale, random = Math.random }) {
    const range = (min, max) => mix(min, max, random());
    const direction = random() < .5 ? -1 : 1;
    const angle = range(0, TAU);
    const turns = range(1.05, 1.65);
    const entrance = range(1450, 1800), hold = 2000, flight = range(620, 800);
    const departure = entrance + hold, duration = departure + flight;
    const center = { x: width / 2, y: height / 2 };
    const target = { x: destination.x * width, y: destination.y * height };
    const initialWidth = imageWidth * entranceScale, initialHeight = imageHeight * entranceScale;
    const diagonal = Math.hypot(initialWidth, initialHeight);
    // El primer fotograma queda completamente fuera, incluso entrando en diagonal.
    const radius = Math.min(
      (1 + (diagonal + 80) / width) / Math.max(.0001, Math.abs(Math.cos(angle))),
      (1 + (diagonal + 80) / height) / Math.max(.0001, Math.abs(Math.sin(angle))),
    );
    const dx = target.x - center.x, dy = target.y - center.y;
    const distance = Math.hypot(dx, dy);
    // Para un destino en el centro, la curva tiene desplazamiento cero y el sello se achica ahí.
    const ux = dx / (distance || 1), uy = dy / (distance || 1);
    const side = random() < .5 ? -1 : 1;
    const bend = (range(.2, .46) * Math.min(width, height) + distance * .16) * side;
    const secondBend = bend * (random() < .45 ? -range(.4, .95) : range(.45, 1.1));
    const control1 = { x: clamp(center.x + dx * .16 - uy * bend, 24, width - 24),
      y: clamp(center.y + dy * .16 + ux * bend, 24, height - 24) };
    const control2 = { x: clamp(target.x - dx * .24 - uy * secondBend, 24, width - 24),
      y: clamp(target.y - dy * .24 + ux * secondBend, 24, height - 24) };
    const roll = range(12, 28) * side;
    const seed = range(0, TAU);

    function sample(milliseconds) {
      const time = clamp(milliseconds, 0, duration);
      if (time === duration) return { ...target, scale: 1, rotation: 0 };
      if (time < entrance) {
        const t = time / entrance, remaining = (1 - t) ** 2;
        const theta = angle + direction * TAU * turns * t;
        return { x: center.x + Math.cos(theta) * width / 2 * radius * remaining,
          y: center.y + Math.sin(theta) * height / 2 * radius * remaining,
          scale: entranceScale * mix(.72, 1, smooth(t)),
          rotation: direction * (Math.sin(t * TAU) * 20 + 65 * (1 - t)) * (1 - t) };
      }
      if (time <= departure) return { ...center, scale: entranceScale, rotation: 0 };
      const t = smooth((time - departure) / flight), back = 1 - t;
      return { x: back ** 3 * center.x + 3 * back ** 2 * t * control1.x + 3 * back * t ** 2 * control2.x + t ** 3 * target.x,
        y: back ** 3 * center.y + 3 * back ** 2 * t * control1.y + 3 * back * t ** 2 * control2.y + t ** 3 * target.y,
        scale: mix(entranceScale, 1, t ** .8), rotation: Math.sin(t * Math.PI) * roll };
    }

    const times = [0];
    for (let i = 1; i <= 100; i++) times.push(entrance * i / 100);
    times.push(departure);
    for (let i = 1; i <= 60; i++) times.push(departure + flight * i / 60);
    const keyframes = times.map(time => {
      const point = sample(time);
      return { offset: time / duration,
        transform: `translate(-50%, -50%) translate(${point.x - target.x}px, ${point.y - target.y}px) rotate(${point.rotation}deg) scale(${point.scale})` };
    });
    return { width, height, imageWidth, imageHeight, entrance, hold, departure, flight, duration, seed, sample, keyframes };
  }

  function drawTrail(ctx, route, time) {
    if (time < 0 || time > route.duration + TRAIL_MS) return;
    const weight = clamp(route.width / 1600, .5, 1.5);
    const points = Array.from({ length: 33 }, (_, index) => {
      const age = TRAIL_MS * (1 - index / 32), at = time - age;
      return { ...route.sample(at), at, fade: index / 32 };
    }).filter(point => point.at >= 0 && point.at <= route.duration);
    if (points.length < 2) return;
    ctx.lineCap = "round";
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) < .4) continue;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = `rgba(255,177,49,${b.fade ** 2 * .55})`;
      ctx.lineWidth = (3 + b.fade * 8) * weight;
      ctx.shadowColor = "#ffce63"; ctx.shadowBlur = 14 * weight;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(255,249,205,${b.fade ** 1.5 * .95})`;
      ctx.lineWidth = (.5 + b.fade * 2) * weight;
      ctx.stroke();
      if (i % 3 === 0) {
        const scatter = Math.sin(i * 12.7 + route.seed) * (1 - b.fade) * 24 * weight;
        ctx.fillStyle = `rgba(255,225,142,${b.fade * .85})`;
        ctx.beginPath(); ctx.arc(b.x + scatter, b.y + Math.cos(i + route.seed) * scatter, (1 + b.fade) * weight, 0, TAU); ctx.fill();
      }
    }
    if (time >= route.duration || time > route.entrance && time <= route.departure) return;
    const point = route.sample(time), previous = route.sample(Math.max(0, time - 8));
    const dx = point.x - previous.x, dy = point.y - previous.y, speed = Math.hypot(dx, dy);
    if (speed < .5) return;
    const ux = dx / speed, uy = dy / speed;
    const edge = Math.min(route.imageWidth * point.scale / 2 / Math.max(.001, Math.abs(ux)),
      route.imageHeight * point.scale / 2 / Math.max(.001, Math.abs(uy)));
    const x = point.x + ux * (edge + 5), y = point.y + uy * (edge + 5);
    ctx.save(); ctx.translate(x, y); ctx.rotate(time / 220 + route.seed);
    ctx.shadowColor = "#ffdb76"; ctx.shadowBlur = 22 * weight;
    ctx.fillStyle = "#fff8d6";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const radius = (i % 2 ? 3 : 14) * weight, angle = i * Math.PI / 4;
      const px = Math.cos(angle) * radius, py = Math.sin(angle) * radius;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  function managerFor(layer, route) {
    let manager = managers.get(layer);
    if (manager) return manager;
    const canvas = document.createElement("canvas");
    canvas.className = "certificate-flight-trail";
    canvas.setAttribute("aria-hidden", "true");
    const resolution = Math.min(window.devicePixelRatio || 1, 1.5, 1920 / route.width);
    canvas.width = Math.round(route.width * resolution);
    canvas.height = Math.round(route.height * resolution);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(resolution, 0, 0, resolution, 0, 0);
    layer.append(canvas);
    manager = { canvas, records: new Set(), frame: null };
    managers.set(layer, manager);
    manager.tick = now => {
      manager.frame = null;
      ctx.clearRect(0, 0, route.width, route.height);
      for (const record of [...manager.records]) {
        const { animation, route: path } = record;
        let time = Number(animation.currentTime) || 0;
        if (animation.playState === "finished") {
          record.finishedAt ??= now;
          time = path.duration + now - record.finishedAt;
        } else record.finishedAt = null;
        if (time > path.duration + TRAIL_MS) { record.cancel(); continue; }
        drawTrail(ctx, path, time);
      }
      if (manager.records.size) manager.frame = requestAnimationFrame(manager.tick);
    };
    return manager;
  }

  function play({ overlay, layer, ...options }, onfinish = () => {}) {
    if (typeof overlay.animate !== "function") {
      window.RevealDiagnostics?.record("Vuelo omitido", { reason: "animación no disponible" });
      return null;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      window.RevealDiagnostics?.record("Vuelo omitido", { reason: "movimiento reducido" });
      return null;
    }
    const route = plan(options);
    const manager = managerFor(layer, route);
    const animation = overlay.animate(route.keyframes, { duration: route.duration, easing: "linear", fill: "both" });
    overlay.classList.add("is-certificate-flying");
    let ended = false;
    window.RevealDiagnostics?.record("Vuelo iniciado");
    const record = { route, animation, finishedAt: null, cancel(reason) {
      if (ended) return;
      ended = true;
      const arrived = animation.playState === "finished";
      window.RevealDiagnostics?.record(arrived ? "Vuelo completado" : "Vuelo cancelado", { reason: arrived ? undefined : reason });
      animation.oncancel = animation.onfinish = null;
      animation.cancel();
      overlay.classList.remove("is-certificate-flying");
      if (manager) {
        manager.records.delete(record);
        if (!manager.records.size) {
          if (manager.frame !== null) cancelAnimationFrame(manager.frame);
          manager.canvas.remove();
          managers.delete(layer);
        }
      }
      onfinish();
    } };
    animation.oncancel = () => record.cancel();
    if (manager) {
      manager.records.add(record);
      if (manager.frame === null) manager.frame = requestAnimationFrame(manager.tick);
    } else animation.onfinish = () => record.cancel();
    return record;
  }

  return Object.freeze({ plan, play });
})();
