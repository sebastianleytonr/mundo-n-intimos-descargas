"use strict";

window.NuclearTextures = (() => {
  // The fragments use the existing faces of the board. Nothing is reconnected
  // or persisted, and canvases may be drawn even when pixel readback is denied.
  const frameOwners = new WeakMap();
  const rect = element => element.getBoundingClientRect();

  function visible(element) {
    if (!element || element.hidden || !element.getClientRects().length) return false;
    const style = getComputedStyle(element);
    return style.visibility === "visible" && Number(style.opacity) > 0;
  }

  function bounds(element) {
    const box = rect(element);
    const name = element.matches(".camera-block") && element.querySelector(".camera-nameplate");
    if (!name || !visible(name)) return box;
    const plate = rect(name);
    const left = Math.min(box.left, plate.left), top = Math.min(box.top, plate.top);
    return new DOMRect(left, top, Math.max(box.right, plate.right) - left, Math.max(box.bottom, plate.bottom) - top);
  }

  function rounded(ctx, box, radius, inset = 0) {
    ctx.beginPath();
    ctx.roundRect(box.x + inset, box.y + inset, Math.max(0, box.width - inset * 2),
      Math.max(0, box.height - inset * 2), Math.max(0, radius - inset));
  }

  function panel(ctx, element, fill) {
    const box = rect(element), style = getComputedStyle(element);
    const radius = parseFloat(style.borderTopLeftRadius) || 0;
    rounded(ctx, box, radius);
    ctx.fillStyle = fill || style.backgroundColor;
    ctx.fill();
    const line = parseFloat(style.borderTopWidth);
    if (line > 0) {
      rounded(ctx, box, radius, line / 2);
      ctx.lineWidth = line;
      ctx.strokeStyle = style.borderTopColor;
      ctx.stroke();
    }
  }

  function gradient(ctx, box, colors, diagonal = false) {
    const grad = ctx.createLinearGradient(box.x, box.y, diagonal ? box.right : box.x, box.bottom);
    for (const [stop, color] of colors) grad.addColorStop(stop, color);
    return grad;
  }

  function text(ctx, element) {
    if (!visible(element)) return;
    const box = rect(element), style = getComputedStyle(element);
    const value = element.matches("input") ? element.value : element.textContent;
    if (!value) return;
    ctx.save();
    ctx.globalAlpha *= Number(style.opacity);
    ctx.fillStyle = style.color;
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const label = style.textTransform === "uppercase" ? value.toUpperCase() : value;
    ctx.fillText(label, box.x + box.width / 2, box.y + box.height / 2, box.width);
    ctx.restore();
  }

  function svg(ctx, element, shadow = null) {
    if (!visible(element)) return;
    const box = rect(element), style = getComputedStyle(element), view = element.viewBox.baseVal;
    const scale = Math.min(box.width / view.width, box.height / view.height);
    ctx.save();
    ctx.translate(box.x + (box.width - view.width * scale) / 2, box.y + (box.height - view.height * scale) / 2);
    ctx.scale(scale, scale);
    const path = new Path2D(element.querySelector("path").getAttribute("d"));
    if (shadow) {
      ctx.save();
      ctx.translate(shadow.x / scale, shadow.y / scale);
      ctx.fillStyle = shadow.color;
      ctx.fill(path);
      ctx.restore();
    }
    if (style.fill !== "none") {
      ctx.fillStyle = style.fill;
      ctx.fill(path);
    }
    if (style.stroke !== "none") {
      ctx.lineWidth = parseFloat(style.strokeWidth);
      ctx.strokeStyle = style.stroke;
      ctx.stroke(path);
    }
    ctx.restore();
  }

  function media(ctx, element, source = element, fitted = "") {
    if (!visible(element) || !source) return false;
    const w = source.videoWidth || source.naturalWidth || source.width;
    const h = source.videoHeight || source.naturalHeight || source.height;
    if (!w || !h || source.readyState < 2) return false;
    const box = rect(element), style = getComputedStyle(element);
    ctx.save();
    try {
      rounded(ctx, box, parseFloat(style.borderTopLeftRadius) || 0);
      ctx.clip();
      // Framing is already translated/scaled in the measured rectangle.
      // Percentage crops are applied to the media box before object-fit.
      if (element.matches(".camera-stream,.camera-filter-canvas")) {
        const crop = side => (parseFloat(style.getPropertyValue(`--framing-${side}`)) || 0) / 100;
        const left = crop("left"), right = crop("right"), top = crop("top"), bottom = crop("bottom");
        ctx.beginPath();
        ctx.rect(box.x + left * box.width, box.y + top * box.height,
          box.width * (1 - left - right), box.height * (1 - top - bottom));
        ctx.clip();
      }
      ctx.globalAlpha *= Number(style.opacity);
      if (style.filter !== "none") ctx.filter = style.filter;
      const fit = fitted || style.objectFit;
      let width = box.width, height = box.height;
      if (fit === "contain" || fit === "cover" || fit === "scale-down") {
        const scale = fit === "cover" ? Math.max(width / w, height / h) : Math.min(width / w, height / h, fit === "scale-down" ? 1 : Infinity);
        width = w * scale;
        height = h * scale;
      }
      ctx.drawImage(source, box.x + (box.width - width) / 2, box.y + (box.height - height) / 2, width, height);
      return true;
    } catch {
      // A decoder or WebGL context may be lost between measuring and drawing.
      return false;
    } finally {
      ctx.restore();
    }
  }

  function rank(ctx, element) {
    const box = rect(element);
    ctx.save();
    rounded(ctx, box, parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0);
    ctx.clip();
    ctx.translate(box.x + box.width / 2, box.y + box.height / 2);
    ctx.scale(box.width / 2, box.height / 2);
    const gray = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2);
    gray.addColorStop(0, "#80808047"); gray.addColorStop(.55, "#8080802e"); gray.addColorStop(1, "#8080800f");
    ctx.fillStyle = gray; ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    panel(ctx, element);

    const placeholder = element.querySelector(".rank-placeholder");
    const opened = element.dataset.state === "revealed" ||
      (element.dataset.state === "revealing" && element.dataset.revealStage === "image");
    // A covered or confirming tile can already contain its final PNG in DOM.
    // Only read the image after the cover has actually been removed.
    if (opened && !placeholder) {
      const image = element.querySelector(".rank-image");
      if (image) media(ctx, image);
    }
    const coin = element.querySelector(".rank-coin");
    if (visible(coin)) {
      const b = rect(coin);
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2, r = Math.min(b.width, b.height) / 2;
      ctx.beginPath(); ctx.arc(cx, cy, r - .5, 0, 2 * Math.PI);
      ctx.fillStyle = gradient(ctx, b, [[0, "#fff5a6"], [.35, "#ffdc42"], [.65, "#ffc21c"], [1, "#de8a09"]], true);
      ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#894608"; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * .71, 0, 2 * Math.PI); ctx.lineWidth = 1; ctx.strokeStyle = "#bf780c"; ctx.stroke();
      svg(ctx, coin.querySelector("svg"), { x: 0, y: 1, color: "#fff2a4" });
    }
    if (!placeholder) return;
    const block = placeholder.querySelector(".rank-block");
    if (visible(block)) {
      const b = rect(block), h = b.height, inset = Math.max(1, h * .032);
      ctx.save();
      ctx.globalAlpha *= Number(getComputedStyle(block).opacity);
      panel(ctx, block, gradient(ctx, b, [[0, "#ffdb62"], [.48, "#ffc133"], [1, "#f5a316"]], true));
      rounded(ctx, b, h * .05, inset); ctx.lineWidth = inset;
      ctx.strokeStyle = "#d77b0d"; ctx.stroke();
      ctx.save();
      ctx.beginPath(); ctx.moveTo(b.left, b.bottom); ctx.lineTo(b.left, b.top); ctx.lineTo(b.right, b.top); ctx.closePath(); ctx.clip();
      rounded(ctx, b, h * .05, inset); ctx.strokeStyle = "#fff1a5"; ctx.stroke();
      ctx.restore();
      rounded(ctx, b, h * .09, h * .08); ctx.lineWidth = 1; ctx.strokeStyle = "#fff4a94d"; ctx.stroke();
      for (const stud of block.querySelectorAll(".rank-block-stud")) panel(ctx, stud);
      svg(ctx, block.querySelector("svg"), { x: .008 * h, y: .012 * h, color: "#984707" });
      ctx.restore();
    }
    const confirmation = placeholder.querySelector(".reveal-confirmation");
    if (visible(confirmation)) {
      panel(ctx, confirmation);
      text(ctx, confirmation.querySelector(".reveal-question"));
      for (const choice of confirmation.querySelectorAll("button")) { panel(ctx, choice); text(ctx, choice); }
    }
  }

  async function prepareCamera(element, signal) {
    const frame = element.querySelector("iframe.camera-stream");
    const id = Number(element.querySelector(".camera-window")?.id.replace("camera-", ""));
    if (!frame || !id || signal?.aborted || visible(element.querySelector(".camera-filter-canvas"))) return null;
    let image;
    try {
      image = await window.CameraStreams.captureFrame(id, { signal, resolution: 360 });
      if (typeof image === "string") {
        const picture = new Image();
        picture.src = image;
        await picture.decode();
        image = picture;
      }
      if (!image || signal?.aborted || !frame.isConnected || frame !== element.querySelector(".camera-stream")) {
        image?.close?.();
        return null;
      }
      frameOwners.set(image, frame);
      return image;
    } catch {
      image?.close?.();
      return null;
    }
  }

  function fallbackCamera(ctx, box, accent) {
    // An unavailable iframe stays attached and playing behind the effect.
    // Its texture uses a neutral portrait glyph inside the real frame.
    ctx.fillStyle = gradient(ctx, box, [[0, "#303344"], [1, "#111421"]]);
    ctx.fillRect(box.x, box.y, box.width, box.height);
    const size = Math.min(box.width, box.height);
    ctx.save(); ctx.translate(box.x + box.width / 2, box.y + box.height * .45);
    ctx.globalAlpha *= .6; ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(0, -size * .045, size * .085, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, size * .14, size * .16, size * .10, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function camera(ctx, element, frame) {
    const box = rect(element), style = getComputedStyle(element);
    const glass = !document.documentElement.classList.contains("overlay") && style.backgroundImage !== "none";
    panel(ctx, element, glass ? gradient(ctx, box, [[0, "#3b071928"], [1, "#33051374"]]) : style.backgroundColor);
    const cameraWindow = element.querySelector(".camera-window");
    const game = element.querySelector(".camera-gameplay-video");
    if (visible(game)) { panel(ctx, game); media(ctx, game); }
    if (visible(cameraWindow)) {
      const win = rect(cameraWindow);
      ctx.save();
      rounded(ctx, win, parseFloat(getComputedStyle(cameraWindow).borderTopLeftRadius) || 0); ctx.clip();
      panel(ctx, cameraWindow);
      const filtered = cameraWindow.querySelector(".camera-filter-canvas");
      const iframe = cameraWindow.querySelector("iframe.camera-stream");
      const direct = cameraWindow.querySelector("video");
      const active = (filtered && media(ctx, filtered)) || (direct && media(ctx, direct)) ||
        (iframe && frame && frameOwners.get(frame) === iframe && media(ctx, iframe, frame, "contain"));
      if (iframe && !active) fallbackCamera(ctx, win, style.getPropertyValue("--accent").trim());
      for (const corner of cameraWindow.querySelectorAll(".camera-corner")) {
        if (!visible(corner)) continue;
        const b = rect(corner), cs = getComputedStyle(corner);
        ctx.save(); ctx.globalAlpha *= Number(cs.opacity); ctx.fillStyle = cs.color;
        for (const side of ["Top", "Bottom", "Left", "Right"]) {
          const stroke = parseFloat(cs[`border${side}Width`]);
          if (!stroke) continue;
          ctx.fillStyle = cs[`border${side}Color`];
          const vertical = side === "Left" || side === "Right";
          ctx.fillRect(side === "Right" ? b.right - stroke : b.left, side === "Bottom" ? b.bottom - stroke : b.top,
            vertical ? stroke : b.width, vertical ? b.height : stroke);
        }
        ctx.restore();
      }
      svg(ctx, cameraWindow.querySelector(".camera-guide svg"));
      for (const label of cameraWindow.querySelectorAll(".camera-label,.camera-guide span,.camera-guide small")) text(ctx, label);
      ctx.restore();
    }
    const animation = element.querySelector(".camera-animation-layer");
    if (visible(animation)) {
      ctx.save(); rounded(ctx, rect(animation), parseFloat(style.borderTopLeftRadius) || 0); ctx.clip();
      for (const image of animation.querySelectorAll("img,video,canvas")) media(ctx, image);
      for (const glyph of animation.querySelectorAll(".camera-animation-particle")) text(ctx, glyph);
      ctx.restore();
    }
    const nameplate = element.querySelector(".camera-nameplate");
    if (visible(nameplate)) {
      const b = rect(nameplate);
      panel(ctx, nameplate, gradient(ctx, b, [[0, "#242630"], [1, "#101116"]]));
      text(ctx, nameplate.querySelector(".camera-name:not([hidden]),.camera-name-input:not([hidden])"));
    }
  }

  function snapshot(element, cameraFrame) {
    const b = bounds(element);
    if (!b.width || !b.height) return null;
    const scale = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / Math.max(b.width, b.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(b.width * scale));
    canvas.height = Math.max(1, Math.round(b.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(canvas.width / b.width, canvas.height / b.height);
    ctx.translate(-b.x, -b.y);
    if (element.matches(".rank-slot")) rank(ctx, element);
    else if (element.matches(".camera-block")) camera(ctx, element, cameraFrame);
    else if (element.matches("#rank-viewer[open]")) {
      panel(ctx, element);
      media(ctx, element.querySelector("#rank-viewer-image"));
      const close = element.querySelector("#rank-viewer-close");
      if (visible(close)) { panel(ctx, close); text(ctx, close); }
    }
    return canvas;
  }

  return Object.freeze({ bounds, prepareCamera, snapshot });
})();
