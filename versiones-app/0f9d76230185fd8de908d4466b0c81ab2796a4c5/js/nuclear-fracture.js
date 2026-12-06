"use strict";

window.NuclearFracture = (() => {
  const warmAt = 6.86;
  const blastAt = 7.64;
  const rows = ".ranking-row:not([hidden])";
  const cameras = rows + " .camera-block";
  const targets = [rows + " .ranking-block:not([hidden]) .rank-slot", cameras, "#rank-viewer[open]"].join(", ");
  const width = 1280, height = 720;
  const focalLength = 980;

  // Bake a few lighting levels once per panel. Source-atop preserves the
  // original alpha of glass, empty cameras, names and rounded corners.
  function materials(texture) {
    const tinted = color => {
      const canvas = document.createElement("canvas");
      canvas.width = texture.width;
      canvas.height = texture.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(texture, 0, 0);
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    };
    return [tinted("rgba(24,20,25,.62)"), tinted("rgba(37,30,36,.22)"), texture,
      tinted("rgba(255,185,111,.17)"), tinted("rgba(255,218,158,.34)")];
  }

  // Bisect the tile between two impact sites. The resulting polygons share
  // their cut edges, so at the instant of impact they reconstruct the tile.
  function bisect(polygon, site, other) {
    const dx = other.x - site.x, dy = other.y - site.y;
    const midX = (site.x + other.x) / 2, midY = (site.y + other.y) / 2;
    const result = [];
    let from = polygon.at(-1);
    let a = (from.x - midX) * dx + (from.y - midY) * dy;
    for (const to of polygon) {
      const b = (to.x - midX) * dx + (to.y - midY) * dy;
      if ((a > 0) !== (b > 0)) {
        const t = a / (a - b);
        result.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      }
      if (b <= 0) result.push(to);
      from = to;
      a = b;
    }
    return result;
  }

  function breakPanel(panel, texture, index) {
    let seed = (index + 1) * 7919;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const { x, y, w, h, large } = panel;
    const columns = large ? 5 : 3, rows = large ? 3 : 2;
    const sites = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        sites.push({ x: (col + .13 + random() * .74) * w / columns, y: (row + .13 + random() * .74) * h / rows });
      }
    }
    const outline = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
    const faces = materials(texture);
    return sites.map(site => {
      let polygon = outline;
      for (const other of sites) if (other !== site) polygon = bisect(polygon, site, other);
      const path = new Path2D();
      polygon.forEach((p, i) => {
        if (i === 0) path.moveTo(p.x - site.x, p.y - site.y);
        else path.lineTo(p.x - site.x, p.y - site.y);
      });
      path.closePath();
      const left = Math.min(...polygon.map(p => p.x)), top = Math.min(...polygon.map(p => p.y));
      const spanX = Math.max(...polygon.map(p => p.x)) - left, spanY = Math.max(...polygon.map(p => p.y)) - top;
      const ratioX = texture.width / w, ratioY = texture.height / h;
      const originX = x + site.x, originY = y + site.y;
      const angle = Math.atan2(originY - 300, originX - 640) + (random() - .5) * .85;
      const speed = (large ? 245 : 190) + 260 * random();
      const piece = { path, faces, originX, originY, vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * .75 - 105 - random() * 175,
        spin: (random() - .5) * 5.8, tumble: (random() - .5) * 5, gravity: 310 + random() * 170,
        crop: [left * ratioX, top * ratioY, spanX * ratioX, spanY * ratioY, left - site.x, top - site.y, spanX, spanY] };
      piece.vz = 55 + (speed - 190) * .47;
      piece.pitch = 1.7 * Math.sin(site.x * .18 + site.y * .13 + index);
      piece.thickness = Math.min(2.5, Math.min(spanX, spanY) * .038);
      piece.radius = Math.hypot(spanX, spanY);
      return piece;
    });
  }

  function drawPiece(ctx, piece, age, reduced) {
    const travel = reduced ? .16 : 1, turn = age * (reduced ? .18 : 1);
    const x = piece.originX + piece.vx * age * travel;
    const y = piece.originY + (piece.vy * age + piece.gravity * age * age) * travel;
    const distance = focalLength - piece.z;
    const scale = focalLength / distance, rx = (x - width / 2) / distance, ry = (y - height / 2) / distance;
    const screenX = width / 2 + focalLength * rx, screenY = height / 2 + focalLength * ry;
    const margin = piece.radius * scale;
    if (screenX < -margin || screenX > width + margin || screenY < -margin || screenY > height + margin) return;

    // Rotate both in-plane texture axes and their normal in 3D. The
    // differential of the pinhole projection includes the off-axis tilt.
    const cx = Math.cos(piece.pitch * turn), sx = Math.sin(piece.pitch * turn);
    const cy = Math.cos(piece.tumble * turn), sy = Math.sin(piece.tumble * turn);
    const cz = Math.cos(piece.spin * turn), sz = Math.sin(piece.spin * turn);
    const a = scale * (cz * cy - rx * sy), b = scale * (sz * cy - ry * sy);
    const c = scale * (cz * sy * sx - sz * cx + rx * cy * sx);
    const d = scale * (sz * sy * sx + cz * cx + ry * cy * sx);
    const nx = cz * sy * cx + sz * sx, ny = sz * sy * cx - cz * sx, nz = cy * cx;
    const facing = a * d >= b * c ? 1 : -1;

    // The blast is a brief point light near the original point of contact.
    // A turning surface catches it only when the half-vector faces the viewer.
    const lx = 640 - x, ly = 300 - y, lz = 110 - piece.z;
    const lightLength = Math.max(1, Math.hypot(lx, ly, lz)), eyeLength = Math.hypot(rx, ry, 1);
    const hx = lx / lightLength - rx / eyeLength, hy = ly / lightLength - ry / eyeLength;
    const hz = lz / lightLength + 1 / eyeLength;
    const cosine = facing * (nx * hx + ny * hy + nz * hz) / Math.max(.001, Math.hypot(hx, hy, hz));
    const glint = Math.max(0, cosine) ** 7 * Math.min(1, age / .055) * Math.max(0, 1 - age / .59);
    const face = glint > .44 ? 4 : glint > .19 ? 3 : facing < 0 ? 0 : Math.abs(nz) < .55 ? 1 : 2;
    const fade = Math.min(1, (1.82 - age) / .65);
    const depth = facing * piece.thickness * scale;
    const edgeX = depth * (nx + rx * nz), edgeY = depth * (ny + ry * nz);

    // The offset, shaded back contributes the exposed edge of an actual
    // textured shard, including its holes. No polygon outline is painted.
    if (Math.abs(edgeX) + Math.abs(edgeY) > .55 && age > .06) {
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.transform(a, b, c, d, screenX - edgeX, screenY - edgeY);
      ctx.clip(piece.path);
      ctx.drawImage(piece.faces[0], ...piece.crop);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.transform(a, b, c, d, screenX, screenY);
    ctx.clip(piece.path);
    ctx.drawImage(piece.faces[face], ...piece.crop);
    ctx.restore();
  }

  function attach(video, surface, layer) {
    const canvas = document.createElement("canvas");
    canvas.className = "nuclear-fragments";
    canvas.width = width;
    canvas.height = height;
    layer.append(canvas);
    const ctx = canvas.getContext("2d");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const track = video.addTextTrack("metadata");
    track.mode = "hidden";
    const warmCue = new VTTCue(warmAt, video.duration, "fotogramas");
    const blastCue = new VTTCue(blastAt, video.duration, "fractura");
    const frames = new Map();
    let request = null, panels = null, animation = 0;

    function warm() {
      if (request) return;
      request = new AbortController();
      const { signal } = request;
      for (const element of surface.querySelectorAll(cameras)) {
        NuclearTextures.prepareCamera(element, signal).then(frame => {
          if (!frame) return;
          if (signal.aborted) frame.close?.();
          else frames.set(element, frame);
        }).catch(() => { /* An offline camera still has a frame and a nameplate to break. */ });
      }
    }

    function reset() {
      if (animation) cancelAnimationFrame(animation);
      animation = 0;
      request?.abort();
      request = null;
      for (const frame of frames.values()) frame.close?.();
      frames.clear();
      if (panels) {
        for (const panel of panels) panel.element.classList.remove("nuclear-fractured");
        panels = null;
      }
      ctx.clearRect(0, 0, width, height);
    }

    function draw() {
      animation = 0;
      if (!panels) return;
      const time = video.currentTime;
      ctx.clearRect(0, 0, width, height);
      const visible = [];
      const reduced = motion.matches;
      for (const [i, panel] of panels.entries()) {
        const age = time - panel.start;
        if (age < 0) continue;
        if (!panel.pieces) {
          const texture = NuclearTextures.snapshot(panel.element, frames.get(panel.element));
          if (!texture) { panel.pieces = []; continue; }
          panel.pieces = breakPanel(panel, texture, i);
          panel.element.classList.add("nuclear-fractured");
        }
        if (age >= 1.82) continue;
        for (const piece of panel.pieces) {
          piece.age = age;
          piece.z = piece.vz * age * (reduced ? .16 : 1);
          visible.push(piece);
        }
      }
      visible.sort((a, b) => a.z - b.z);
      for (const piece of visible) drawPiece(ctx, piece, piece.age, reduced);
      if (!video.ended && time < video.duration) animation = requestAnimationFrame(draw);
    }

    function begin() {
      if (panels) return;
      warm();
      const scene = surface.getBoundingClientRect();
      if (!scene.width || !scene.height) return;
      const sx = width / scene.width, sy = height / scene.height;
      panels = [];
      for (const element of surface.querySelectorAll(targets)) {
        const rect = NuclearTextures.bounds(element);
        if (!rect.width || !rect.height) continue;
        const x = (rect.left - scene.left) * sx, y = (rect.top - scene.top) * sy;
        const w = rect.width * sx, h = rect.height * sy;
        const distance = Math.hypot(x + w / 2 - 640, y + h / 2 - 300);
        panels.push({ element, x, y, w, h, large: !element.classList.contains("rank-slot"),
          start: blastAt + .12 + distance / 1330 });
      }
      draw();
    }

    function seeked() {
      if (video.currentTime >= warmAt) warm();
      if (video.currentTime >= blastAt) begin();
    }
    warmCue.onenter = warm;
    blastCue.onenter = begin;
    track.addCue(warmCue);
    track.addCue(blastCue);
    video.addEventListener("seeking", reset);
    video.addEventListener("seeked", seeked);
    return () => {
      warmCue.onenter = blastCue.onenter = null;
      track.mode = "disabled";
      video.removeEventListener("seeking", reset);
      video.removeEventListener("seeked", seeked);
      reset();
      canvas.remove();
    };
  }

  return Object.freeze({ attach });
})();
