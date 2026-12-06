"use strict";

window.RatInvasion = (() => {
  const width = 1600, height = 900;
  const biteWidth = 455;
  const biteAt = 5900;
  const radians = Math.PI / 180;
  // Cada pose tiene su propia línea de apoyo, para que las patas toquen el borde.
  const poses = [{ x: 0, feet: 478 }, { x: 627, feet: 496 }, { x: 0, feet: 1077 }, { x: 627, feet: 1063 }];
  const crawl = [0, 1, 2, 1];
  const smooth = value => value * value * (3 - 2 * value);

  function pickCamera(surface) {
    const visible = [...surface.querySelectorAll(".ranking-row:not([hidden]) .camera-block")];
    const live = visible.filter(camera => camera.querySelector('.camera-window[data-stream-state="live"]'));
    const options = live.length ? live : visible;
    return options[Math.floor(Math.random() * options.length)];
  }

  function cameraTarget(surface, camera) {
    if (!camera) return { x: 1430, y: 450, side: 1 };
    const scene = surface.getBoundingClientRect(), frame = camera.getBoundingClientRect();
    const x = (frame.left + frame.width / 2 - scene.left) * width / scene.width;
    const y = (frame.top + frame.height / 2 - scene.top) * height / scene.height;
    return x < width / 2 ? { x: width - x, y, side: -1 } : { x, y, side: 1 };
  }

  function movement(target) {
    const perch = Math.max(565, target.x - 520);
    const x = target.x - biteWidth * .31;
    const y = target.y + biteWidth * .18;
    return [
      { at: 0, x: 1590, y: 1150, angle: -90, size: 345 },
      { at: 1920, x: 1590, y: 225, angle: -90, size: 378 },
      { at: 2170, x: 1560, y: 106, angle: -119, size: 387 },
      { at: 2430, x: 1470, y: 32, angle: -151, size: 387 },
      { at: 2720, x: 1310, y: 12, angle: -180, size: 385 },
      { at: 4070, x: perch, y: 12, angle: -180, size: 385 },
      { at: 4540, x: perch - 34, y: 81, angle: -222, size: 392, ease: smooth },
      { at: 5000, x: perch + 77, y: 178, angle: -279, size: 407 },
      { at: 5480, x: x - 102, y: y - 16, angle: -353, size: 408, ease: smooth },
      { at: 5650, x: x - 127, y: y + 4, angle: -367, size: 397 },
      { at: biteAt, x, y, angle: -360, size: biteWidth },
      { at: 6015, x: x - 15, y: y + 7, angle: -354, size: 436 },
      { at: 6220, x: x - 5, y: y - 4, angle: -361, size: 448 },
      { at: 6500, x: x - 39, y: y + 12, angle: -354, size: 420, ease: smooth },
      { at: 6820, x: x - 48, y: y - 8, angle: -369, size: 408, ease: smooth },
      { at: 7350, x: x + 54, y: y - 12, angle: -371, size: 405 },
      { at: 8040, x: 1530, y: y - 80, angle: -405, size: 375 },
      { at: 8780, x: 1840, y: y - 200, angle: -404, size: 350 },
    ];
  }

  function location(route, time) {
    const nextIndex = route.findIndex(point => point.at > time);
    if (nextIndex === -1) return route.at(-1);
    const previous = route[nextIndex - 1], next = route[nextIndex];
    const progress = (time - previous.at) / (next.at - previous.at);
    const amount = next.ease ? next.ease(progress) : progress;
    const mix = key => previous[key] + (next[key] - previous[key]) * amount;
    return { x: mix("x"), y: mix("y"), angle: mix("angle"), size: mix("size") };
  }

  function swallow(camera, target, duration, reduced) {
    if (!camera) return null;
    const pose = (at, opacity, transform) => ({ offset: at / duration, opacity, transform, transformOrigin: "center" });
    const normal = "translateX(0%) rotate(0deg) scale(1)";
    return camera.animate([
      pose(0, 1, normal),
      pose(5520, 1, normal),
      pose(5780, 1, reduced ? normal : `translateX(${target.side * 3}%) rotate(${target.side * 5}deg) scale(1.06)`),
      pose(biteAt, 1, `translateX(${-target.side * 5}%) rotate(0deg) scale(.92)`),
      pose(6200, .85, `translateX(${-target.side * 13}%) rotate(${-target.side * (reduced ? 0 : 17)}deg) scale(.43)`),
      pose(6460, 0, `translateX(${-target.side * 10}%) rotate(0deg) scale(.03)`),
      pose(8970, 0, normal),
      pose(9310, 1, normal),
      pose(duration, 1, normal),
    ], { duration, fill: "both" });
  }

  function drawImpact(context, target, time) {
    const progress = (time - biteAt) / 620;
    if (progress < 0 || progress >= 1) return;
    context.save();
    context.translate(target.x, target.y - 5);
    for (let index = 0; index < 10; index++) {
      const angle = index * Math.PI / 5 + .19;
      const distance = 34 + (75 + index % 3 * 23) * progress;
      context.save();
      context.rotate(angle);
      context.translate(distance, 0);
      context.rotate(progress * 2);
      context.fillStyle = index % 3 ? "#ffbd70" : "#fff1ce";
      context.globalAlpha = 1 - progress;
      context.fillRect(-8 + progress * 4, -2, 16 - progress * 8, 4);
      context.restore();
    }
    context.restore();
  }

  function drawRat(context, sheet, route, time, reduced) {
    if (time >= route.at(-1).at) return;
    const { x, y, angle, size } = location(route, time);
    const inBite = time >= 5650 && time < 6820;
    const step = Math.floor(time / (time >= 6820 ? 88 : 110)) % crawl.length;
    const chewing = time < 6025 || (time >= 6170 && time < 6300);
    const pose = poses[inBite ? (chewing ? 3 : 1) : reduced ? 0 : crawl[step]];
    const scale = size / 627;
    context.save();
    context.translate(x, y);
    context.rotate(angle * radians);
    context.drawImage(sheet, pose.x, pose.feet - 326, 627, 348, -size / 2, -326 * scale, size, 348 * scale);
    context.restore();
  }

  async function prepare(layer, card, surface) {
    const sheet = new Image();
    sheet.src = card.image;
    await sheet.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar el lienzo de la animación.");
    layer.append(canvas);

    return () => {
      const camera = pickCamera(surface);
      const target = cameraTarget(surface, camera);
      const route = movement(target);
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const effect = swallow(camera, target, card.duration, reduced);
      const started = performance.now();
      let frame;

      function render(now) {
        const time = Math.max(0, now - started);
        context.clearRect(0, 0, width, height);
        context.save();
        if (target.side < 0) {
          context.translate(width, 0);
          context.scale(-1, 1);
        }
        drawRat(context, sheet, route, time, reduced);
        if (camera && !reduced) drawImpact(context, target, time);
        context.restore();
        if (time < route.at(-1).at) frame = requestAnimationFrame(render);
      }

      frame = requestAnimationFrame(render);
      return () => {
        cancelAnimationFrame(frame);
        effect?.cancel();
      };
    };
  }

  return Object.freeze({ prepare });
})();
