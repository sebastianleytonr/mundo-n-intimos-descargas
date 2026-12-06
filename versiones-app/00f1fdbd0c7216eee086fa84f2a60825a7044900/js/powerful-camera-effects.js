"use strict";

window.PowerfulCameraEffects = (() => {
  const oval = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  const leftEye = [33, 160, 159, 158, 133, 153, 145, 144];
  const rightEye = [362, 385, 386, 387, 263, 373, 374, 380];
  const lips = [61, 40, 37, 0, 267, 270, 291, 321, 314, 17, 84, 91];
  const insideMouth = [78, 191, 81, 13, 311, 415, 308, 324, 318, 14, 88, 95];
  const materialBounds = Object.freeze({
    hair: [0.014, 0.037, 0.484, 0.353],
    beard: [0.519, 0.019, 0.465, 0.448],
    linen: [0.026, 0.541, 0.449, 0.420],
    leftEar: [0.502, 0.572, 0.245, 0.345],
    rightEar: [0.751, 0.573, 0.248, 0.345],
  });
  const styleBounds = Object.freeze({
    "hair-style-a": [0.020, 0.110, 0.310, 0.269],
    "hair-style-b": [0.342, 0.109, 0.316, 0.277],
    "hair-style-c": [0.666, 0.104, 0.325, 0.351],
    "beard-style-a": [0.038, 0.596, 0.280, 0.220],
    "beard-style-b": [0.342, 0.581, 0.317, 0.316],
    "beard-style-c": [0.679, 0.613, 0.290, 0.258],
  });
  const clamp = (number, min, max) => Math.min(max, Math.max(min, number));
  const ellipse = (cx, cy, rx, ry, angle = 0) => {
    const path = new Path2D();
    path.ellipse(cx, cy, rx, ry, angle, 0, Math.PI * 2);
    return path;
  };
  function surface() {
    const canvas = document.createElement("canvas");
    return { canvas, ctx: canvas.getContext("2d") };
  }
  function clear(layer, width, height) {
    if (layer.canvas.width !== width || layer.canvas.height !== height) {
      layer.canvas.width = width;
      layer.canvas.height = height;
    } else layer.ctx.clearRect(0, 0, width, height);
    return layer.ctx;
  }
  function outline(points, indices, expand = 1) {
    const result = new Path2D();
    const vertices = indices.map(index => points[index]);
    const [x, y] = vertices.reduce(([cx, cy], p) => [cx + p[0] / vertices.length, cy + p[1] / vertices.length], [0, 0]);
    vertices.forEach(([px, py], index) => {
      const method = index ? "lineTo" : "moveTo";
      result[method](x + (px - x) * expand, y + (py - y) * expand);
    });
    result.closePath();
    return result;
  }
  function geometry(landmarks, face) {
    const points = landmarks.map(({ x, y }) => [x * face.width, y * face.height]);
    const origin = face.forehead;
    const scale = face.distance;
    const local = ([x, y]) => {
      const dx = x - origin[0], dy = y - origin[1];
      return [(dx * face.right[0] + dy * face.right[1]) / scale, (dx * face.down[0] + dy * face.down[1]) / scale];
    };
    const temples = [local(points[234])[0], local(points[454])[0]];
    const across = (temples[0] + temples[1]) / 2;
    const yaw = clamp((local(points[1])[0] - across) * 2, -0.85, 0.85);
    const spread = clamp((temples[1] - temples[0]) / 2, 0.60, 1.02);
    const jaw = Math.hypot(points[13][0] - points[14][0], points[13][1] - points[14][1]) / scale;
    const mouth = local(face.mouthCenter);
    return {
      ...face, points, origin, scale, local, yaw, spread, jaw, mouth, across, angle: Math.atan2(face.right[1], face.right[0]),
      skin: outline(points, oval), lipLine: outline(points, lips, 1.05),
      eyes: [outline(points, leftEye, 1.22), outline(points, rightEye, 1.22)],
    };
  }
  function onHead(ctx, head) {
    ctx.transform(head.right[0] * head.scale, head.right[1] * head.scale, head.down[0] * head.scale, head.down[1] * head.scale, ...head.origin);
  }
  function material(ctx, atlas, name, x, y, width, height, bend = 0, bounds = materialBounds[name]) {
    const [left, top, w, h] = bounds;
    const sx = left * atlas.width, sy = top * atlas.height, sw = w * atlas.width, sh = h * atlas.height;
    if (bend === 0) {
      ctx.drawImage(atlas, sx, sy, sw, sh, x, y, width, height);
      return;
    }
    // Cada tira sigue una sección curvada del volumen al girar la cabeza.
    const strips = 16;
    const project = u => u + bend * u * (1 - u) * 0.46;
    for (let i = 0; i < strips; i++) {
      const u = i / strips, v = (i + 1) / strips;
      const change = bend * (u - 0.5);
      ctx.drawImage(atlas, sx + u * sw, sy, sw / strips + (i + 1 < strips ? 0.9 : 0), sh,
        x + width * project(u), y + height * change * 0.11, width * (project(v) - project(u)) + 0.003, height * (1 - change * 0.14));
    }
  }

  function createMasks(segmenter) {
    const layers = { body: surface(), skin: surface(), hair: surface() };
    const needs = {
      "green-skin": ["skin"], aging: ["hair"], mummy: ["body", "hair"], "super-saiyan": ["body"], ghost: ["body"],
    };
    let next = 0, active = null;
    return {
      update(image, filter, head, time) {
        if (!segmenter) return;
        const channels = needs[filter] || [];
        if (!channels.length) return;
        const key = channels.join(" ");
        const moved = active && (Math.hypot(active.x - head.origin[0], active.y - head.origin[1]) > head.scale * 0.28
          || Math.abs(active.scale - head.scale) > head.scale * 0.26);
        if (key === active?.key && time < next && (!moved || time - active.time < 160)) return;
        const began = performance.now();
        active = null;
        segmenter.segment(image, result => {
          const probabilities = result.confidenceMasks;
          if (!probabilities || probabilities.length < 4) throw new Error("No se pudo obtener el recorte de la persona.");
          const { width, height } = probabilities[0];
          for (const channel of channels) {
            const layer = layers[channel];
            const ctx = clear(layer, width, height);
            const mask = ctx.createImageData(width, height);
            const first = probabilities[channel === "body" ? 0 : channel === "skin" ? 2 : 1].getAsFloat32Array();
            const second = channel === "skin" ? probabilities[3].getAsFloat32Array() : null;
            for (let i = 0; i < first.length; i++) {
              const confidence = channel === "body" ? 1 - first[i] : first[i] + (second?.[i] ?? 0);
              const edge = clamp((confidence - 0.22) / 0.60, 0, 1);
              mask.data[i * 4 + 3] = 255 * edge * edge * (3 - 2 * edge);
            }
            ctx.putImageData(mask, 0, 0);
          }
          active = { key, time, x: head.origin[0], y: head.origin[1], scale: head.scale, channels };
        });
        // Dejar tiempo para dibujar y procesar otras cámaras si el modelo tarda.
        next = time + Math.max(240, performance.now() - began + 140);
      },
      use(ctx, kind, head, operation = "destination-in", dx = 0, dy = 0, soften = 1.65) {
        if (!active?.channels.includes(kind)) return;
        ctx.save();
        ctx.globalCompositeOperation = operation;
        ctx.filter = "blur(" + soften + "px)";
        ctx.drawImage(layers[kind].canvas, dx, dy, head.width, head.height);
        ctx.restore();
      },
      reset() { active = null; next = 0; },
      close() { Object.values(layers).forEach(({ canvas }) => { canvas.width = canvas.height = 1; }); },
    };
  }

  function tint(ctx, image, head, path, color) {
    ctx.save();
    if (path) ctx.clip(path);
    ctx.drawImage(image, 0, 0, head.width, head.height);
    ctx.globalCompositeOperation = "color";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, head.width, head.height);
    ctx.restore();
  }

  function green({ ctx, image, head, amount, masks, layer }) {
    const work = clear(layer, head.width, head.height);
    tint(work, image, head, null, "#3aa649");
    masks.use(work, "skin", head);
    work.globalCompositeOperation = "destination-out";
    for (const path of [...head.eyes, head.lipLine]) work.fill(path);
    work.globalCompositeOperation = "source-over";
    ctx.globalAlpha = clamp(0.34 + amount * 0.38, 0, 0.97);
    ctx.drawImage(layer.canvas, 0, 0);
  }

  function hair({ ctx, head, amount, texture, filter }) {
    onHead(ctx, head);
    const long = filter === "hair-style-c";
    const height = long ? 2.31 + 0.72 * amount : 0.91 + 0.27 * amount;
    const half = head.spread * (long ? 1.65 + amount * 0.12 : 1.08 + amount * 0.11);
    ctx.shadowColor = "rgba(34, 18, 12, .48)";
    ctx.shadowBlur = head.scale * 0.036;
    ctx.shadowOffsetY = head.scale * 0.018;
    material(ctx, texture.atlas, "hair", head.across - half - 0.06 * head.yaw, -height * (long ? 0.27 : 0.77), half * 2, height, head.yaw, texture.bounds);
  }

  function beardShape(ctx, head, texture, amount, filter) {
    const [mx, my] = head.mouth;
    const chin = head.local(head.points[152])[1];
    const long = filter === "beard-style-b";
    const pointed = filter === "beard-style-c";
    const height = clamp((chin - my) * 1.50 + 0.45, 0.84, 1.60) * (0.91 + amount * 0.10) * (long ? 1.53 : pointed ? 0.91 : 1);
    const half = head.spread * (0.89 + 0.13 * amount);
    onHead(ctx, head);
    material(ctx, texture.atlas, "beard", mx - half - head.yaw * 0.12, my - height * (long ? 0.29 : pointed ? 0.36 : 0.465), half * 2, height, head.yaw, texture.bounds);
  }
  function beard({ ctx, head, atlas, amount, layer, texture, filter }) {
    const work = clear(layer, head.width, head.height);
    work.save();
    beardShape(work, head, texture || { atlas, bounds: materialBounds.beard }, amount, filter);
    work.restore();
    work.globalCompositeOperation = "destination-out";
    work.fill(head.lipLine);
    work.globalCompositeOperation = "source-over";
    ctx.drawImage(layer.canvas, 0, 0);
  }

  function linenShade(ctx, left, top, width, height) {
    const shade = ctx.createLinearGradient(left, 0, left + width, 0);
    shade.addColorStop(0, "rgba(31,21,15,.67)");
    shade.addColorStop(0.20, "rgba(40,28,20,.25)");
    shade.addColorStop(0.51, "rgba(255,242,200,.10)");
    shade.addColorStop(0.77, "rgba(47,32,24,.13)");
    shade.addColorStop(1, "rgba(28,18,14,.65)");
    ctx.fillStyle = shade;
    ctx.fillRect(left, top, width, height);
  }
  function mummy({ ctx, head, atlas, amount, layer, masks }) {
    const work = clear(layer, head.width, head.height);
    const collar = head.points[152][1] - head.scale * 0.12;
    const lowerHeight = Math.max(1, head.height - collar);
    const bodyWidth = head.scale * (4.7 + amount * 0.59);
    const bodyLeft = head.points[152][0] - bodyWidth / 2;
    material(work, atlas, "linen", bodyLeft, collar, bodyWidth, lowerHeight);
    linenShade(work, bodyLeft, collar, bodyWidth, lowerHeight);
    masks.use(work, "body", head, "destination-in", 0, 0, 1.45);

    const half = head.spread * 1.20, top = -0.52;
    const bottom = head.local(head.points[152])[1] + 0.10;
    const center = head.across + head.yaw * 0.04;
    work.save();
    onHead(work, head);
    const path = ellipse(center, (bottom + top) / 2, half, (bottom - top) / 2);
    work.clip(path);
    material(work, atlas, "linen", center - half, top, half * 2, bottom - top, head.yaw * 0.48);
    linenShade(work, center - half, top, half * 2, bottom - top);
    work.restore();

    const peekingEye = head.yaw < -0.41 ? head.eyeCenters.slice(2) : head.eyeCenters.slice(0, 2);
    const [ex, ey] = peekingEye, [mx, my] = head.mouthCenter;
    work.save();
    work.globalCompositeOperation = "destination-out";
    work.fillStyle = "#000";
    work.fill(ellipse(ex, ey, head.scale * 0.235, head.scale * 0.122, head.angle - 0.10));
    work.fill(ellipse(mx, my, head.scale * 0.33, head.scale * (0.105 + head.jaw * 0.60), head.angle + 0.035));
    work.restore();

    // Dejar que el pelo real asome por una abertura entre dos vueltas.
    const hairSlit = new Path2D();
    hairSlit.moveTo(center - half * 0.63, -0.44);
    hairSlit.quadraticCurveTo(center - 0.04, -0.29, center + half * 0.68, -0.39);
    hairSlit.quadraticCurveTo(center + half * 0.39, -0.11, center - half * 0.56, -0.17);
    hairSlit.closePath();
    work.save();
    const transform = work.getTransform();
    onHead(work, head);
    work.clip(hairSlit);
    work.setTransform(transform);
    masks.use(work, "hair", head, "destination-out", 0, 0, 0.8);
    work.restore();
    ctx.drawImage(layer.canvas, 0, 0);
  }

  function fangs(ctx, head, length, color) {
    if (head.jaw < 0.045) return;
    ctx.save();
    ctx.clip(outline(head.points, insideMouth, 1.06));
    onHead(ctx, head);
    ctx.fillStyle = color;
    const [mx, my] = head.mouth;
    for (const sign of [-1, 1]) {
      const x = mx + sign * 0.20, y = my - head.jaw * 0.6;
      ctx.beginPath();
      ctx.moveTo(x - 0.063, y);
      ctx.quadraticCurveTo(x + sign * 0.02, y + length, x + 0.063, y);
      ctx.fill();
    }
    ctx.restore();
  }
  function iris(ctx, head, index, color, strength, light = false) {
    const pupil = head.points[index ? 473 : 468] || head.eyeCenters.slice(index * 2, index * 2 + 2);
    ctx.save();
    ctx.clip(head.eyes[index]);
    const radius = head.scale * 0.083;
    ctx.globalAlpha = clamp(strength, 0, 1);
    if (light) {
      ctx.shadowColor = color;
      ctx.shadowBlur = radius * 1.2;
    }
    ctx.fillStyle = color;
    ctx.fill(ellipse(...pupil, radius, radius * 0.88));
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#121019";
    ctx.fill(ellipse(...pupil, radius * 0.30, radius * 0.57));
    ctx.fillStyle = "#fff8e8";
    ctx.fill(ellipse(pupil[0] - radius * 0.28, pupil[1] - radius * 0.34, radius * 0.18, radius * 0.13));
    ctx.restore();
  }
  function wolf(frame) {
    const { ctx, head, atlas, amount } = frame;
    ctx.save();
    onHead(ctx, head);
    const earScale = 0.80 + 0.25 * amount;
    const far = 1 - Math.abs(head.yaw) * 0.39;
    material(ctx, atlas, "leftEar", head.across - head.spread * 1.14, -0.78 * earScale, 0.65 * earScale * (head.yaw > 0 ? far : 1), 0.99 * earScale);
    material(ctx, atlas, "rightEar", head.across + head.spread * 0.45, -0.79 * earScale, 0.65 * earScale * (head.yaw < 0 ? far : 1), 0.99 * earScale);
    ctx.restore();
    beard({ ...frame, amount: amount * 1.15 });

    ctx.save();
    onHead(ctx, head);
    const [nx, ny] = head.local(head.points[1]);
    const fur = ctx.createRadialGradient(nx, ny + 0.12, 0.11, nx, ny + 0.12, 0.51);
    fur.addColorStop(0, "#cdb495");
    fur.addColorStop(0.51, "rgba(101,76,59,.90)");
    fur.addColorStop(1, "rgba(74,52,42,0)");
    ctx.fillStyle = fur;
    ctx.fill(ellipse(nx, ny + 0.14, 0.54, 0.22));
    const nose = ctx.createLinearGradient(nx, ny - 0.09, nx, ny + 0.16);
    nose.addColorStop(0, "#77665e");
    nose.addColorStop(0.32, "#372a26");
    nose.addColorStop(1, "#141013");
    ctx.fillStyle = nose;
    ctx.beginPath();
    ctx.moveTo(nx - 0.21, ny - 0.03);
    ctx.bezierCurveTo(nx - 0.21, ny - 0.16, nx + 0.21, ny - 0.16, nx + 0.21, ny - 0.03);
    ctx.bezierCurveTo(nx + 0.19, ny + 0.05, nx + 0.05, ny + 0.15, nx, ny + 0.15);
    ctx.bezierCurveTo(nx - 0.045, ny + 0.14, nx - 0.18, ny + 0.05, nx - 0.21, ny - 0.03);
    ctx.fill();
    ctx.restore();
    iris(ctx, head, 0, "#e9ac44", amount * 0.8);
    iris(ctx, head, 1, "#e9ac44", amount * 0.8);
    fangs(ctx, head, 0.19, "#f2dfbd");
  }

  function stroke(ctx, points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    for (const [index, point] of points.entries()) {
      if (!index) ctx.moveTo(...point);
      else ctx.lineTo(...point);
    }
    ctx.stroke();
  }
  function wrinkle(ctx, from, mid, to, scale, depth, amount) {
    ctx.lineCap = "round";
    for (const [offset, color, weight] of [[scale * 0.010, "rgba(255,218,188,.40)", 1.15], [0, "rgba(56,34,30,.62)", 1]]) {
      ctx.save();
      ctx.globalAlpha = amount * depth;
      ctx.strokeStyle = color;
      ctx.lineWidth = scale * 0.013 * weight;
      ctx.beginPath();
      ctx.moveTo(from[0], from[1] + offset);
      ctx.quadraticCurveTo(mid[0], mid[1] + offset, to[0], to[1] + offset);
      ctx.stroke();
      ctx.restore();
    }
  }
  function aging({ ctx, head, amount, image, masks, layer }) {
    const work = clear(layer, head.width, head.height);
    tint(work, image, head, null, "#a8a7a2");
    work.globalCompositeOperation = "screen";
    work.fillStyle = "rgba(170,174,180,.21)";
    work.fillRect(0, 0, head.width, head.height);
    work.globalCompositeOperation = "source-over";
    masks.use(work, "hair", head, "destination-in", 0, 0, 1.1);
    ctx.save();
    ctx.globalAlpha = clamp(amount * 0.64, 0, 0.94);
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = amount * 0.26;
    tint(ctx, image, head, head.skin, "#927a6e");
    ctx.restore();
    ctx.save();
    ctx.clip(head.skin);
    const strength = Math.min(1, 0.08 + amount * 0.60);
    onHead(ctx, head);
    const shift = head.yaw * 0.12;
    for (let line = 0; line < 4; line++) {
      const y = 0.12 + line * 0.094;
      const width = 0.46 - Math.abs(line - 1) * 0.07;
      wrinkle(ctx, [shift - width, y + 0.075], [shift + 0.05, y - 0.08], [shift + width, y + 0.071], 1, 0.56 - line * 0.05, strength);
    }
    for (const [sign, eye, cheek, nose, lip] of [[-1, 33, 145, 98, 61], [1, 263, 374, 327, 291]]) {
      const [ex, ey] = head.local(head.points[eye]);
      const [cx, cy] = head.local(head.points[cheek]);
      const [nx, ny] = head.local(head.points[nose]);
      const [lx, ly] = head.local(head.points[lip]);
      for (let line = 0; line < 3; line++) {
        const n = line * 0.047;
        wrinkle(ctx, [ex + sign * 0.07, ey + n], [ex + sign * (0.16 + n), ey + n * 0.44], [ex + sign * 0.23, ey + (line - 0.5) * 0.125], 1, 0.58, strength);
      }
      wrinkle(ctx, [cx - 0.19, cy + 0.04], [cx, cy + 0.17], [cx + 0.18, cy + 0.05], 1, 0.68, strength);
      wrinkle(ctx, [nx + sign * 0.057, ny], [lx + sign * 0.23, (ny + ly) / 2 - 0.02], [lx + sign * 0.09, ly + 0.17], 1, 0.91, strength);
      for (let i = 0; i < 19; i++) {
        const seed = i * 2.399963 + sign;
        const radius = 0.015 + i * 0.011;
        const px = cx + sign * 0.18 + Math.cos(seed) * radius;
        const py = cy + 0.24 + Math.sin(seed) * radius * 0.71;
        const r = 0.009 + (i % 4) * 0.003;
        const spot = ctx.createRadialGradient(px, py, 0, px, py, r);
        spot.addColorStop(0, "rgba(91,49,37," + (0.41 * strength) + ")");
        spot.addColorStop(1, "rgba(91,49,37,0)");
        ctx.fillStyle = spot;
        ctx.fill(ellipse(px, py, r, r * 0.79));
      }
    }
    ctx.restore();
  }

  function vampire({ ctx, head, image, amount }) {
    ctx.save();
    ctx.globalAlpha = clamp(amount * 0.34, 0, 0.52);
    tint(ctx, image, head, head.skin, "#a19ba7");
    ctx.restore();
    iris(ctx, head, 0, "#d24351", amount * 0.80);
    iris(ctx, head, 1, "#d24351", amount * 0.80);
    fangs(ctx, head, 0.25, "#fcf5e8");
  }

  function cyborg({ ctx, head, image, amount }) {
    ctx.save();
    ctx.clip(head.skin);
    const cut = new Path2D();
    const points = [head.points[10], head.points[9], head.points[1], head.points[94], head.points[17], head.points[152]];
    points.forEach((p, i) => i ? cut.lineTo(...p) : cut.moveTo(...p));
    cut.lineTo(head.width * 2, head.height * 2);
    cut.lineTo(head.width * 2, -head.height);
    cut.closePath();
    ctx.clip(cut);
    ctx.globalAlpha = 0.69 + amount * 0.19;
    tint(ctx, image, head, null, "#8596a0");
    onHead(ctx, head);
    const [ex, ey] = head.local(head.eyeCenters.slice(2));
    const metal = ctx.createLinearGradient(-0.06, 0, 1.05, 1.04);
    metal.addColorStop(0, "rgba(10,18,23,.61)");
    metal.addColorStop(0.28, "rgba(221,245,255,.30)");
    metal.addColorStop(0.39, "rgba(27,40,47,.34)");
    metal.addColorStop(0.65, "rgba(159,200,212,.27)");
    metal.addColorStop(1, "rgba(5,14,18,.59)");
    ctx.fillStyle = metal;
    ctx.fillRect(-0.5, 0, 1.7, 2.35);
    const seams = [
      [[ex - 0.38, ey - 0.20], [ex - 0.14, ey - 0.31], [ex + 0.24, ey - 0.28], [ex + 0.44, ey - 0.13]],
      [[ex - 0.24, ey + 0.10], [ex - 0.13, ey + 0.24], [ex + 0.16, ey + 0.39], [ex + 0.50, ey + 0.23]],
      [[ex - 0.33, ey + 0.58], [ex + 0.06, ey + 0.80], [ex + 0.13, ey + 1.08]],
    ];
    for (const seam of seams) {
      stroke(ctx, seam, "#253039", 0.035);
      stroke(ctx, seam.map(([x, y]) => [x, y - 0.013]), "#b7d0db", 0.010);
    }
    ctx.restore();
    iris(ctx, head, 1, "#ff4534", 0.90, true);
  }

  function lava({ ctx, head, amount, image, time }) {
    ctx.save();
    ctx.clip(head.skin);
    ctx.globalAlpha = clamp(amount * 0.64, 0.20, 0.94);
    tint(ctx, image, head, null, "#53302c");
    ctx.globalAlpha *= 0.45;
    ctx.fillStyle = "#1f1718";
    ctx.fill(head.skin);
    ctx.globalAlpha = (0.66 + Math.sin(time / 325) * 0.15) * Math.min(1, amount);
    onHead(ctx, head);
    const [mx, my] = head.mouth;
    const paths = [
      [[-0.28, -0.05], [-0.22, 0.16], [-0.39, 0.30], [-0.36, 0.48], [-0.65, 0.60]],
      [[-0.39, 0.30], [-0.58, 0.29], [-0.69, 0.45]],
      [[0.55, 0.02], [0.35, 0.25], [0.42, 0.44], [0.76, 0.52], [0.83, 0.73]],
      [[0.81, 0.90], [0.57, 0.94], [mx + 0.32, my + 0.08], [mx + 0.28, my + 0.34], [mx + 0.03, my + 0.51]],
      [[-0.77, 0.89], [-0.55, 0.95], [mx - 0.43, my + 0.10], [mx - 0.55, my + 0.33]],
    ];
    for (const path of paths) {
      stroke(ctx, path, "#281618", 0.062);
      stroke(ctx, path, "#f74d19", 0.037);
      stroke(ctx, path, "#ffbc5d", 0.011);
    }
    ctx.restore();
    iris(ctx, head, 0, "#ff9b36", amount * 0.88, true);
    iris(ctx, head, 1, "#ff9b36", amount * 0.88, true);
  }

  function ki({ ctx, head, amount, time, masks, layer }) {
    const work = clear(layer, head.width, head.height);
    const [cx, cy] = head.origin;
    const radius = head.scale * (3.1 + amount * 0.90);
    const charge = Math.min(0.42, head.jaw);
    const aura = work.createRadialGradient(cx, cy + radius * 0.37, radius * 0.13, cx, cy + radius * 0.31, radius);
    aura.addColorStop(0, "rgba(255,249,190,0)");
    aura.addColorStop(0.42, "rgba(255,222,82,.32)");
    aura.addColorStop(0.75, "rgba(255,167,33,.23)");
    aura.addColorStop(1, "rgba(255,143,20,0)");
    work.fillStyle = aura;
    work.fillRect(0, 0, head.width, head.height);
    for (let i = 0; i < 47; i++) {
      const wave = i * 2.399963;
      const px = cx + Math.cos(wave) * radius * (0.23 + (i % 8) * 0.088);
      const rise = ((time / (690 + i * 13) + i * 0.061) % 1 + 1) % 1;
      const py = cy + radius * (0.98 - rise * 1.7);
      work.globalAlpha = Math.sin(Math.PI * rise) * (0.48 + charge);
      stroke(work, [[px, py], [px + head.scale * 0.06, py - radius * (0.04 + (i % 5) * 0.025)]],
        i % 3 ? "#ffca52" : "#fff4ba", Math.max(1, head.scale * (i % 3 ? 0.015 : 0.027)));
    }
    work.globalAlpha = 1;
    for (let side = -1; side <= 1; side += 2) {
      const phase = time / 440 + side * 1.4;
      const x = cx + side * radius * (0.33 + Math.cos(phase) * 0.07);
      const y = cy + radius * (0.30 + Math.sin(phase) * 0.24);
      const bolt = [[x, y], [x + side * radius * 0.15, y - radius * 0.15], [x + side * radius * 0.06, y - radius * 0.18],
        [x + side * radius * 0.23, y - radius * 0.35], [x + side * radius * 0.20, y - radius * 0.44]];
      work.globalAlpha = (0.39 + charge) * (0.52 + Math.cos(phase * 2.7) * 0.38);
      stroke(work, bolt, "#ff9e20", Math.max(1.5, head.scale * 0.036));
      stroke(work, bolt, "#fff8cf", Math.max(0.65, head.scale * 0.016));
    }
    work.globalAlpha = 1;
    masks.use(work, "body", head, "destination-out", 0, 0, 2.25);
    ctx.drawImage(layer.canvas, 0, 0);

    ctx.save();
    ctx.clip(head.skin);
    const faceLight = ctx.createRadialGradient(cx, cy - head.scale * 0.37, 0, cx, cy, head.scale * 1.32);
    faceLight.addColorStop(0, "rgba(255,227,146," + (0.11 + charge * 0.35) + ")");
    faceLight.addColorStop(1, "rgba(255,184,65,0)");
    ctx.fillStyle = faceLight;
    ctx.fill(head.skin);
    ctx.restore();
    ctx.save();
    onHead(ctx, head);
    const half = head.spread * (1.09 + amount * 0.14), height = 0.86 + amount * 0.47;
    const drift = 0.017 * Math.sin(time * 0.009) + head.yaw * 0.19;
    const x = head.across, shift = (value, y) => [x + value * half + drift * Math.abs(y), y * height];
    const tufts = [
      [[-0.94, 0.15], [-0.99, -0.35], [-1.05, -0.80], [-0.48, -0.39], [-0.32, 0.04]],
      [[0.32, 0.04], [0.48, -0.42], [1.11, -0.73], [1.02, -0.28], [0.85, 0.18]],
      [[-0.56, 0.09], [-0.71, -0.51], [-0.76, -1.02], [-0.12, -0.63], [0.12, 0.07]],
      [[0.02, 0.02], [0.07, -0.62], [0.61, -1.15], [0.68, -0.58], [0.65, 0.1]],
      [[-0.28, 0.13], [-0.36, -0.56], [-0.10, -1.29], [0.21, -0.65], [0.23, 0.10]],
      [[-0.07, 0.14], [0.17, -0.43], [0.57, -0.83], [0.66, -0.36], [0.35, 0.13]],
    ];
    for (const tuft of tufts) {
      const [root, edge, tip, farEdge, farRoot] = tuft.map(([u, v]) => shift(u, v));
      const color = ctx.createLinearGradient(farRoot[0], farRoot[1], tip[0], tip[1]);
      color.addColorStop(0, "#8a420d");
      color.addColorStop(0.35, "#d78720");
      color.addColorStop(0.71, "#ffcf55");
      color.addColorStop(1, "#fff6b4");
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(...root);
      ctx.quadraticCurveTo(...edge, ...tip);
      ctx.quadraticCurveTo(...farEdge, ...farRoot);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,246,186,.62)";
      ctx.lineWidth = 0.014;
      ctx.beginPath();
      ctx.moveTo((root[0] + farRoot[0]) / 2, (root[1] + farRoot[1]) / 2);
      ctx.quadraticCurveTo(edge[0] * 0.52 + farEdge[0] * 0.48, edge[1], ...tip);
      ctx.stroke();
    }
    ctx.restore();
    iris(ctx, head, 0, "#81e6c3", amount * 0.70);
    iris(ctx, head, 1, "#81e6c3", amount * 0.70);
  }

  function ghost({ ctx, head, image, amount, masks, layer, time, motion }) {
    const work = clear(layer, head.width, head.height);
    tint(work, image, head, null, "#b5d8e7");
    work.globalCompositeOperation = "screen";
    work.fillStyle = "rgba(119,161,183,.25)";
    work.fillRect(0, 0, head.width, head.height);
    work.globalCompositeOperation = "source-over";
    masks.use(work, "body", head, "destination-in", 0, 0, 2);
    const sway = Math.sin(time / 540) * head.scale * 0.11;
    for (const [delay, alpha] of [[1.0, 0.16], [0.56, 0.23], [0, 0.67]]) {
      ctx.globalAlpha = clamp(alpha * amount, 0, 0.93);
      ctx.drawImage(layer.canvas, (sway - motion[0]) * delay, (-head.scale * 0.13 - motion[1]) * delay);
    }
  }

  const painters = {
    "green-skin": green, "natural-hair": hair, "super-saiyan": ki, werewolf: wolf, mummy,
    aging, "natural-beard": beard, vampire, cyborg, "lava-demon": lava, ghost,
  };
  function isStyling(filter) {
    return filter === "natural-hair" || filter === "natural-beard" || Object.hasOwn(styleBounds, filter);
  }
  function create({ atlas, styles, segmenter }) {
    const layer = surface();
    const masks = createMasks(segmenter);
    const tinted = new Map();
    let previous;
    function textureFor(filter, color) {
      const style = styleBounds[filter];
      const bitmap = style ? styles : atlas;
      const bounds = style || materialBounds[filter === "natural-hair" ? "hair" : "beard"];
      if (!color) return { atlas: bitmap, bounds };
      const known = tinted.get(filter);
      if (known?.color === color) return known;
      const material = known?.material || surface();
      const [x, y, w, h] = bounds.map((value, index) => value * (index % 2 ? bitmap.height : bitmap.width));
      const width = Math.ceil(w), height = Math.ceil(h);
      const work = clear(material, width, height);
      work.drawImage(bitmap, x, y, w, h, 0, 0, width, height);
      const pixels = work.getImageData(0, 0, width, height);
      const rgb = [1, 3, 5].map(start => Number.parseInt(color.slice(start, start + 2), 16));
      for (let i = 0; i < pixels.data.length; i += 4) {
        const light = 0.2126 * pixels.data[i] + 0.7152 * pixels.data[i + 1] + 0.0722 * pixels.data[i + 2];
        const shade = 0.28 + light / 155;
        const reflection = Math.max(0, light - 85) * 0.27;
        for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] = rgb[channel] * shade + reflection;
      }
      work.putImageData(pixels, 0, 0);
      const result = { atlas: material.canvas, bounds: [0, 0, 1, 1], color, material };
      tinted.set(filter, result);
      return result;
    }
    return {
      has: filter => isStyling(filter) || ["baby-face", "head-small", "head-large"].includes(filter) || Object.hasOwn(painters, filter),
      draw(ctx, image, detectionImage, landmarks, face, filter, amount, time, color) {
        const head = geometry(landmarks, face);
        masks.update(detectionImage, filter, head, time);
        const motion = previous && time - previous.time < 280 ? head.origin.map((value, i) =>
          clamp((value - previous.origin[i]) * 2.6 + previous.motion[i] * 0.57, -head.scale * 0.53, head.scale * 0.53)) : [0, 0];
        previous = { origin: head.origin, motion, time };
        const style = isStyling(filter) ? textureFor(filter, color) : null;
        const paint = painters[filter] || (filter.startsWith("hair-") ? hair : beard);
        ctx.save();
        try { paint({ head, motion, time, ctx, image, atlas, masks, amount, layer, filter, texture: style }); }
        finally { ctx.restore(); }
      },
      reset() {
        previous = null;
        masks.reset();
      },
      close() {
        masks.close();
        tinted.forEach(({ atlas }) => { atlas.width = atlas.height = 1; });
        tinted.clear();
        layer.canvas.width = layer.canvas.height = 1;
      },
    };
  }
  return Object.freeze({ create });
})();
