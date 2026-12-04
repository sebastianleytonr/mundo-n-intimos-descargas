"use strict";

window.KirbyRevealFX = (() => {
  const tau = 2 * Math.PI;
  const clamp = value => Math.max(0, Math.min(1, value));
  const noise = index => { const n = Math.sin(index * 71.153 + 9.21) * 43758.5453; return n - Math.floor(n); };

  function glint(ctx, x, y, radius, rotation, color, opacity) {
    if (radius <= 0 || opacity <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.quadraticCurveTo(radius * .13, -radius * .16, radius * .74, 0);
    ctx.quadraticCurveTo(radius * .13, radius * .16, 0, radius);
    ctx.quadraticCurveTo(-radius * .13, radius * .16, -radius * .74, 0);
    ctx.quadraticCurveTo(-radius * .13, -radius * .16, 0, -radius);
    ctx.fill();
    ctx.restore();
  }

  function halo(ctx, x, y, radius, opacity) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, "rgba(255,251,215,.9)");
    light.addColorStop(.30, "rgba(255,219,108,.55)");
    light.addColorStop(1, "rgba(255,163,112,0)");
    ctx.globalAlpha = opacity;
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // Cada banda comparte la tangente del vuelo, incluso al cruzar la escena en espejo.
  function ribbon(ctx, points, lower, upper, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(({ x, y, nx, ny }, i) => {
      if (!i) ctx.moveTo(x + nx * lower, y + ny * lower);
      else ctx.lineTo(x + nx * lower, y + ny * lower);
    });
    for (let i = points.length - 1; i >= 0; i--) {
      const { x, y, nx, ny } = points[i];
      ctx.lineTo(x + nx * upper, y + ny * upper);
    }
    ctx.closePath();
    ctx.fill();
  }

  function comet(ctx, ms, start, end, at, size, duration, direction) {
    if (ms <= start || ms >= end + duration) return;
    const oldest = Math.max(start, ms - duration), newest = Math.min(end, ms);
    const points = [];
    for (let i = 0; i <= 24; i++) {
      const time = oldest + (newest - oldest) * i / 24;
      const point = at(time);
      const before = at(Math.max(start, time - 4)), after = at(Math.min(end, time + 4));
      const dx = after.x - before.x, dy = after.y - before.y, length = Math.hypot(dx, dy) || 1;
      const width = size * .15 * Math.pow(clamp(1 - (ms - time) / duration), .75);
      points.push({ x: point.x, y: point.y, nx: -dy / length * width, ny: dx / length * width });
    }
    const opacity = clamp(1 - (ms - end) / duration);
    ribbon(ctx, points, -.83, .84, "#ffae82", .19 * opacity);
    ribbon(ctx, points, -.56, .30, "#ffc56c", .76 * opacity);
    ribbon(ctx, points, -.23, .02, "#fff6ca", .98 * opacity);
    ribbon(ctx, points, -.91, -.75, "#ffcdde", .72 * opacity);
    ribbon(ctx, points, .49, .59, "#c7fff4", .78 * opacity);

    // Polvo suspendido en la posición que la estrella ya atravesó.
    const step = 53;
    for (let i = Math.max(0, Math.ceil((oldest - start) / step)); start + i * step <= newest; i++) {
      const birth = start + i * step, age = (ms - birth) / duration;
      const p = at(birth), offset = (noise(i) - .5) * size;
      const x = p.x + direction * offset * (.24 + age * .6);
      const y = p.y + (noise(i + 16) - .5) * size * .33 + size * age * age * .32;
      const alpha = .92 * Math.sin(Math.PI * age);
      glint(ctx, x, y, size * (.018 + noise(i + 8) * .028), direction * (i + age), i % 3 ? "#fff5c3" : "#c6fffc", alpha);
    }
  }

  function inhale(ctx, progress, scene, size, mouth, direction) {
    if (progress <= 0 || progress >= 1) return;
    const { t } = scene;
    const dx = t.cx - mouth.x, dy = t.cy - mouth.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    const ax = dx / distance, ay = dy / distance;
    const reach = distance + t.w * .29;
    const open = Math.sin(Math.PI * progress) ** .55;
    // Hélices elípticas: la sección del embudo decrece desde el borde del bloque hasta la boca.
    function point(u, angle) {
      const radius = (t.h * .43 + size * .11) * Math.pow(u, .82);
      const theta = angle + u * 3.9 - progress * 4;
      const along = reach * u + Math.cos(theta) * radius * .28;
      const across = Math.sin(theta) * radius * direction;
      return { x: mouth.x + ax * along - ay * across, y: mouth.y + ay * along + ax * across };
    }
    ctx.lineCap = "round";
    const colors = ["#fff5d3", "#cefffa", "#ffd3e6", "#fff9ee"];
    for (let i = 0; i < 12; i++) {
      const cycle = (progress * 1.58 + i * .382) % 1;
      const head = Math.pow(1 - cycle, 1.45);
      const tail = Math.min(1, head + .13 + .11 * Math.sin(Math.PI * cycle));
      const angle = i * 2.40;
      ctx.strokeStyle = colors[i % colors.length];
      ctx.globalAlpha = open * Math.sin(Math.PI * cycle) * (i % 3 ? .63 : .87);
      ctx.lineWidth = Math.max(.75, size * (.005 + .008 * head));
      ctx.beginPath();
      for (let j = 0; j <= 9; j++) {
        const p = point(head + (tail - head) * j / 9, angle);
        if (j) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
      if (i % 3 === 0) {
        const p = point(head, angle);
        glint(ctx, p.x, p.y, size * (.02 + .031 * head), angle, colors[i % colors.length], open * Math.sin(Math.PI * cycle));
      }
    }
  }

  function create(scene, beats) {
    const canvas = document.createElement("canvas");
    canvas.className = "kirby-magic";
    canvas.setAttribute("aria-hidden", "true");
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1800000 / (scene.W * scene.H)));
    canvas.width = Math.max(1, Math.round(scene.W * ratio));
    canvas.height = Math.max(1, Math.round(scene.H * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) return () => {};
    scene.stage.append(canvas);
    ctx.setTransform(canvas.width / scene.W, 0, 0, canvas.height / scene.H, 0, 0);

    return function draw(ms, { size, direction, mountAt, shotAt, mouth }) {
      ctx.clearRect(0, 0, scene.W, scene.H);
      const mount = mountAt(ms);
      halo(ctx, mount.x, mount.y, size * .69, .55);
      comet(ctx, ms, 0, beats.hover, mountAt, size, 470, direction);
      comet(ctx, ms, beats.leave, beats.end, mountAt, size, 410, direction);
      // Unas motas desfasadas titilan en los bordes de la estrella mientras flota.
      for (let i = 0; i < 6; i++) {
        const phase = (ms / 910 + i * .371) % 1;
        const angle = i * 2.4 + .27 * phase;
        const x = mount.x + direction * Math.cos(angle) * size * (.42 + phase * .22);
        const y = mount.y + Math.sin(angle) * size * .30 - size * phase * .18;
        glint(ctx, x, y, size * (.035 + .021 * (i % 2)), .16 + phase * .4, i % 3 ? "#fff0b9" : "#d1fff7", .90 * Math.sin(phase * Math.PI) ** 3);
      }
      inhale(ctx, (ms - beats.inhale) / (beats.swallow - beats.inhale), scene, size, mouth, direction);
      comet(ctx, ms, beats.spit, beats.farewell, shotAt, size * .62, 260, direction);
      if (ms >= beats.spit && ms < beats.farewell) {
        const shot = shotAt(ms);
        halo(ctx, shot.x, shot.y, size * .27, .82);
      }
      const flash = (ms - beats.spit) / 195;
      if (flash >= 0 && flash < 1) {
        const source = shotAt(beats.spit), opacity = (1 - flash) ** 2;
        halo(ctx, source.x, source.y, size * (.12 + .2 * flash), opacity);
        for (let i = 0; i < 5; i++) {
          const angle = (i / 5) * tau + .25, reach = size * (.07 + .36 * flash);
          glint(ctx, source.x + Math.cos(angle) * reach, source.y + Math.sin(angle) * reach, size * .052 * (1 - flash), angle, "#fffae6", opacity);
        }
      }
      ctx.globalAlpha = 1;
    };
  }
  return Object.freeze({ create });
})();
