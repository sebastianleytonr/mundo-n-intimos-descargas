"use strict";

// Lienzo transitorio compartido. Las decisiones durables siguen en app.js.
window.SmashRevealStage = (() => {
  const runs = new Set();
  const cancelled = Symbol("smash-cancelled");
  const focusLayers = new WeakMap();
  function focusScene(surface) {
    let focus = focusLayers.get(surface);
    if (!focus?.shade.isConnected) {
      focus?.animation?.cancel();
      const shade = document.createElement("div");
      shade.className = "smash-scene-shade";
      shade.setAttribute("aria-hidden", "true");
      surface.append(shade);
      focus = { shade, users: new Set(), animation: null };
      focusLayers.set(surface, focus);
    }
    function fade(to) {
      const from = getComputedStyle(focus.shade).opacity;
      focus.animation?.cancel();
      focus.shade.style.opacity = String(to);
      const animation = focus.shade.animate([{ opacity: from }, { opacity: to }], { duration: 450, easing: "ease-in-out" });
      animation.id = "smash-focus:fade";
      focus.animation = animation;
      animation.finished.then(() => {
        if (focus.animation !== animation) return;
        focus.animation = null;
        if (!focus.users.size) {
          focus.shade.remove();
          if (focusLayers.get(surface) === focus) focusLayers.delete(surface);
        }
      }).catch(() => {});
    }
    const token = {};
    focus.users.add(token);
    if (focus.users.size === 1) fade(1);
    return () => {
      if (!focus.users.delete(token) || focus.users.size) return;
      fade(0);
    };
  }
  const symbols = {
    star: '<path fill="#ffe476" stroke="#d89135" stroke-width="3" d="M50 3L62 34L97 37L70 59L79 94L50 75L21 94L30 59L3 37L38 34Z"/>',
    pipe: '<path fill="#268b4c" stroke="#174d36" stroke-width="4" d="M15 25H85V100H15Z"/><path fill="#52cd68" stroke="#174d36" stroke-width="4" d="M5 6H95V35H5Z"/><path stroke="#a6f289" stroke-width="8" d="M22 42V97M18 13H76"/>',
    vacuum: '<rect x="12" y="36" width="40" height="53" rx="8" fill="#cb4942" stroke="#542b31" stroke-width="4"/><path stroke="#b8bdba" stroke-width="12" fill="none" d="M44 43Q68 4 82 40L78 67"/><path fill="#525f68" d="M65 60H96V82H65Z"/><circle cx="25" cy="49" r="6" fill="#c7f1ae"/>',
    egg: '<path fill="#fff9df" stroke="#d7c6a0" stroke-width="3" d="M50 4C18 4 2 65 12 83Q50 111 88 83C98 65 82 4 50 4Z"/><g fill="#67bd60"><ellipse cx="31" cy="38" rx="12" ry="16"/><ellipse cx="70" cy="67" rx="14" ry="17"/><ellipse cx="28" cy="87" rx="12" ry="9"/></g>',
    bike: '<g stroke="#303340" stroke-width="8" fill="#e6decd"><circle cx="23" cy="75" r="18"/><circle cx="80" cy="75" r="18"/></g><path fill="#9145aa" stroke="#4b3359" stroke-width="3" d="M13 61L26 43H60L79 61L66 74H35Z"/><path stroke="#d6c5cf" stroke-width="5" fill="none" d="M81 75L67 31L83 25M36 75L48 47"/><path stroke="#3f3147" stroke-width="8" d="M30 39H58"/>',
    barrel: '<path fill="#a87541" stroke="#4f382a" stroke-width="4" d="M19 6Q4 50 19 94H81Q96 50 81 6Z"/><path stroke="#e7c188" stroke-width="8" d="M13 24H87M13 76H87"/><path stroke="#67472e" stroke-width="3" d="M30 9V91M51 8V92M70 9V91"/>',
    cannon: '<circle cx="27" cy="76" r="20" fill="#5b6168"/><path fill="#717e83" stroke="#303943" stroke-width="5" d="M18 18H91V62H18Z"/><ellipse cx="89" cy="40" rx="11" ry="25" fill="#252e39"/>',
    ball: '<circle cx="50" cy="50" r="43" fill="#3c4654" stroke="#a5b3bf" stroke-width="4"/><ellipse cx="35" cy="31" rx="13" ry="8" fill="#9faebc"/>',
    fist: '<path fill="#d8a56d" stroke="#6b4332" stroke-width="4" d="M15 52V24Q25 10 36 24Q46 10 55 23Q66 14 75 29Q91 28 91 45V73L69 96H28L10 73Z"/><path stroke="#8e5c43" stroke-width="3" d="M35 27V54M55 25V54M74 30V54M20 57L48 63L42 80"/>',
    hammer: '<path stroke="#825133" stroke-width="15" d="M50 38V100"/><rect x="3" y="4" width="94" height="47" rx="10" fill="#b57d3e" stroke="#efd286" stroke-width="6"/><path fill="#e6bf69" d="M42 12L49 23L64 23L54 33L57 44L43 37L31 44L33 30L22 23L38 21Z"/>',
    lightning: '<path fill="#fff7bf" stroke="#f8c94b" stroke-width="4" d="M58 0L17 56L46 52L31 100L85 38L54 42Z"/>',
    bolt: '<ellipse cx="50" cy="50" rx="46" ry="19" fill="#ffccb7"/><ellipse cx="54" cy="50" rx="35" ry="10" fill="#fff9dc"/>',
    orb: '<circle cx="50" cy="50" r="43" fill="#73d6f188" stroke="#bdf5ff" stroke-width="5"/><circle cx="50" cy="50" r="23" fill="#e8fcff"/>',
    sun: '<g stroke="#f6d65c" stroke-width="4"><path d="M50 0V16M50 84V100M0 50H16M84 50H100M14 14L25 25M75 75L86 86M14 86L25 75M75 25L86 14"/></g><circle cx="50" cy="50" r="30" fill="#fff1af" stroke="#edb953" stroke-width="3"/>',
    cloud: '<path fill="#c0ccd4" stroke="#718896" stroke-width="3" d="M11 73Q-5 46 22 39Q18 11 49 17Q73 -1 83 31Q108 34 93 66L88 77H19Z"/>',
    wave: '<path fill="#51bed4aa" d="M0 76Q35 11 68 21Q101 33 79 54Q63 66 54 53Q83 74 100 51V100H0Z"/><path fill="none" stroke="#d5ffff" stroke-width="5" d="M0 76Q35 11 68 21Q101 33 79 54Q63 66 54 53"/>',
    boat: '<path fill="#bd6450" stroke="#704537" stroke-width="3" d="M1 62H99L77 92H24Z"/><path stroke="#ddc18a" stroke-width="4" d="M47 7V65"/><path fill="#fff1c7" d="M50 9L93 54H50ZM43 14L10 55H43Z"/>',
    tongue: '<path stroke="#e68999" stroke-width="18" fill="none" stroke-linecap="round" d="M0 50H89Q110 50 91 38"/>',
    wing: '<path fill="#aa67a8" stroke="#633762" stroke-width="3" d="M0 80L15 0L35 38L65 7L76 43L100 23L91 94L65 68L37 88L27 65Z"/>',
    stone: '<path fill="#8c8c8b" stroke="#505861" stroke-width="3" d="M6 80L18 31L39 9L74 14L96 67L76 94L23 96Z"/><path stroke="#b7b2a4" stroke-width="4" d="M20 34L40 19L73 23M40 19L49 72"/>',
    c4: '<rect x="10" y="24" width="80" height="55" rx="5" fill="#69795c" stroke="#334339" stroke-width="4"/><path stroke="#c94b49" stroke-width="5" fill="none" d="M24 25Q10 2 42 10L65 28"/><rect x="30" y="35" width="40" height="24" fill="#253d3b"/><text x="50" y="53" fill="#f3dc80" font-size="20" text-anchor="middle" font-family="monospace">C4</text>',
    dojo: '<path fill="#7c4b3b" d="M8 16H92V100H8Z"/><path fill="#d7b779" stroke="#5c3a32" stroke-width="4" d="M17 23H47V96H17ZM53 23H83V96H53Z"/><path stroke="#785745" stroke-width="3" d="M17 45H83M17 69H83"/><path fill="#b15c47" d="M0 0H100V19H0Z"/>',
    puzzle: '<path fill="#f2ca54" stroke="#b57c32" stroke-width="4" d="M8 9H36Q27 34 50 34Q72 34 64 9H92V37Q66 27 66 51Q66 75 92 65V92H64Q75 66 50 66Q25 66 36 92H8V65Q32 77 32 51Q32 25 8 37Z"/>',
    spring: '<path stroke="#b0bec6" stroke-width="6" fill="none" d="M12 12L88 24L12 36L88 48L12 60L88 72L12 84L88 94"/>',
    racket: '<ellipse cx="50" cy="35" rx="29" ry="30" fill="none" stroke="#e2b864" stroke-width="6"/><path stroke="#d6e8df" stroke-width="2" d="M25 18H75M21 33H79M25 48H75M36 7V62M50 5V65M64 9V61"/><path stroke="#aa6447" stroke-width="8" d="M50 65V100"/>',
    rope: '<path stroke="#d9c591" stroke-width="6" fill="none" d="M50 0V100"/>',
    portal: '<ellipse cx="50" cy="50" rx="43" ry="30" fill="#2d253de8" stroke="#aa78e7" stroke-width="5"/><ellipse cx="50" cy="50" rx="32" ry="21" fill="none" stroke="#dfbcff" stroke-width="2"/>',
    crack: '<path stroke="#eee7ca" stroke-width="2" fill="none" d="M50 0L43 22L57 35L43 49L61 64L46 77L52 100M46 50L25 44L8 55M58 63L77 52L94 61"/>',
    tracks: '<g stroke="#2b2635" stroke-width="9" stroke-dasharray="6 5"><path d="M0 35H100M0 65H100"/></g>',
    needle: '<path stroke="#e0ecf5" stroke-width="5" d="M4 50H96"/>',
    foam: '<g fill="#d5ffffbb"><circle cx="18" cy="65" r="12"/><circle cx="47" cy="32" r="19"/><circle cx="76" cy="57" r="17"/><circle cx="40" cy="75" r="11"/></g>',
  };
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function create(context, id, trace) {
    const { slot, block } = context;
    const surface = slot.closest(".preview-surface");
    if (!surface || !slot.isConnected) {
      window.RevealDiagnostics?.record("Animación omitida", { ...trace, reason: "escena desconectada" });
      return null;
    }
    const bounds = surface.getBoundingClientRect(), rect = block.getBoundingClientRect();
    if (!bounds.width || !bounds.height || !rect.width || !rect.height) {
      window.RevealDiagnostics?.record("Animación omitida", { ...trace, reason: "escena sin tamaño" });
      return null;
    }
    const W = bounds.width, H = bounds.height;
    const t = { x: rect.left - bounds.left, y: rect.top - bounds.top, w: rect.width, h: rect.height };
    t.cx = t.x + t.w / 2; t.cy = t.y + t.h / 2;
    const stage = document.createElement("div");
    stage.className = "smash-reveal-stage";
    stage.dataset.character = id;
    stage.dataset.phase = "enter";
    stage.setAttribute("aria-hidden", "true");
    surface.append(stage);
    const releaseFocus = focusScene(surface);
    const profile = SmashCast.profiles[id.slice(6)];
    const cast = profile && SmashCast.performance({ stage, W, H, t }, profile);
    const run = { id, slot, stage, releaseFocus, cast, cancelled: false };
    runs.add(run);
    let impacted = false;
    const alive = () => !run.cancelled && slot.isConnected;
    function place(element, x, y, w, h) {
      element._world = { x, y, w, h };
      Object.assign(element.style, { left: `${x / W * 100}%`, top: `${y / H * 100}%`, width: `${w / W * 100}%`, height: `${h / H * 100}%` });
      return element;
    }
    function prop(symbol, x, y, w, h = w, className = "") {
      const node = document.createElement("div");
      node.className = `smash-prop ${className}`;
      if (symbol === "spin-sonic" || symbol === "run-sonic") {
        const sonic = SmashRevealArt.sprite("sonic");
        sonic.dataset.pose = symbol === "spin-sonic" ? "attack" : "ready";
        if (symbol === "run-sonic") sonic.style.transform = "scaleX(-1)";
        node.append(sonic);
      } else if (!SmashCast.paintProp(node, symbol)) {
        node.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${symbols[symbol] || symbol}</svg>`;
      }
      if (profile?.embedded?.includes(symbol)) node.style.visibility = "hidden";
      place(node, x, y, w, h); stage.append(node);
      return node;
    }
    function actor(fighter, options = {}) {
      const base = options.size || t.h * .8;
      const size = profile ? Math.min(base * profile.scale, H * .39) : base;
      const margin = profile ? Math.max(2, size * .11) : 2;
      const x = clamp((options.x ?? t.x + t.w * .05) - (size-base)*.5, margin, W - size - margin);
      const y = clamp((options.y ?? t.y + t.h - base) - (size-base)*.80, margin, H - size - margin);
      const node = document.createElement("div");
      node.className = "smash-actor";
      node.dataset.fighter = fighter;
      const avatar = document.createElement("div");
      avatar.className = "smash-avatar";
      const facesLeft = options.flip ?? (profile && x + size*.5 > t.cx + t.h*.1);
      const flip = Boolean(facesLeft) !== (profile?.facing === -1);
      if (flip) avatar.style.transform = "scaleX(-1)";
      const art = SmashRevealArt.sprite(fighter);
      avatar.append(art);
      node.append(avatar); stage.append(node);
      place(node, x, y, size, size);
      cast?.attach(node, art, flip);
      return node;
    }
    function hand(node) {
      return cast.hand(node);
    }
    function cloneCard(className = "smash-card-copy") {
      const node = document.createElement("div");
      node.className = className;
      const copy = block.cloneNode(true);
      copy.removeAttribute("id");
      copy.querySelectorAll("[id]").forEach(item => item.removeAttribute("id"));
      copy.style.removeProperty("opacity"); copy.style.removeProperty("transform");
      copy.disabled = true; copy.tabIndex = -1;
      node.append(copy); stage.append(node);
      place(node, t.x, t.y, t.w, t.h);
      return node;
    }
    const card = cloneCard();
    block.style.opacity = "0";
    async function tween(element, name, frames, duration = 450, options = {}) {
      if (!alive()) throw cancelled;
      const { persist = true, ...animationOptions } = options;
      const endTrail = cast?.cue(element, name, duration);
      let done;
      try {
        done = await RevealEffects.animate(element, slot, `smash:${id}:${name}`, frames, duration, animationOptions);
      } finally {
        endTrail?.();
      }
      if (!done || !alive()) throw cancelled;
      if (persist) {
        for (const [key, value] of Object.entries(frames.at(-1))) if (!["offset", "easing", "composite"].includes(key)) {
          if (key.startsWith("--")) element.style.setProperty(key, String(value)); else element.style[key] = String(value);
        }
      }
      return element;
    }
    function shift(element, dx, dy) { return `translate(${dx / element._world.w * 100}%,${dy / element._world.h * 100}%)`; }
    function route(element, name, points, duration = 500, options = {}) {
      const end = points.at(-1), old = element._world;
      place(element, end.x, end.y, old.w, old.h);
      return tween(element, name, points.map(point => ({
        transform: `${shift(element, point.x - end.x, point.y - end.y)} rotate(${point.rotate || 0}deg) scale(${point.scale ?? 1})`,
        opacity: point.opacity ?? 1,
        ...(point.offset !== undefined ? { offset: point.offset } : {}),
      })), duration, options);
    }
    async function enter(fighter, mode, options = {}) {
      const node = actor(fighter, options), p = node._world;
      const start = { x: p.x, y: p.y };
      if (mode === "below") start.y = H + p.h;
      if (mode === "above") start.y = -p.h;
      if (mode === "left") start.x = -p.w;
      if (mode === "right") start.x = W + p.w;
      if (mode === "diagonal") { start.x = W; start.y = -p.h; }
      if (mode === "depth") { start.x = W * .52; start.y = H * .1; start.scale = .15; }
      if (mode === "portal") { start.scale = .03; start.opacity = 0; }
      await route(node, "enter", [start, { ...p }], options.duration || 620, { easing: mode === "above" ? "ease-in" : "ease-out" });
      await prepare();
      return node;
    }
    function opposite(fighter, options = {}) {
      const size = options.size || t.h * .58;
      const right = t.cx < W / 2;
      const node = actor(fighter, { size, x: right ? W - size - 10 : 10, y: t.cy - size / 2, flip: right, ...options });
      return node;
    }
    function impact(options) {
      if (impacted || !alive()) return;
      impacted = true;
      stage.dataset.phase = "impact";
      stage.dataset.impact = "true";
      window.RevealDiagnostics?.record("Impacto", trace);
      cast?.impact();
      context.onImpact?.(options);
    }
    function phase(value) { if (!alive()) throw cancelled; stage.dataset.phase = value; }
    function hide() { card.style.opacity = "0"; }
    function wait(ms, name = "wait") {
      const dot = prop('<circle cx="50" cy="50" r="1" fill="transparent"/>', 0, 0, 1);
      return tween(dot, name, [{ opacity: 0 }, { opacity: 0 }], ms);
    }
    async function prepare() {
      phase("prepare-hold");
      await wait(1000, "prepare-pose");
      phase("prepare");
    }
    async function exit(node, direction = "fade") {
      phase("farewell-hold");
      await wait(1000, "farewell-pose");
      phase("leave");
      const p = node._world;
      const end = { x: p.x, y: p.y, opacity: 0, scale: .85 };
      if (direction === "up") end.y = -p.h;
      if (direction === "down") end.y = H + p.h;
      if (direction === "right") end.x += p.w * 1.8;
      return route(node, "leave", [{ ...p }, end], 280);
    }
    function burst(x = t.cx, y = t.cy, color = "#ffe39a", size = t.h, name = "burst") {
      if (cast) return wait(400, name);
      const node = prop(`<circle cx="50" cy="50" r="35" fill="none" stroke="${color}" stroke-width="4"/><path fill="${color}" d="M50 0L59 37L96 13L65 44L100 50L63 57L88 90L57 64L50 100L43 64L10 87L36 57L0 50L37 43L13 12L44 36Z"/>`, x - size / 2, y - size / 2, size);
      return tween(node, name, [{ transform: "scale(.12)", opacity: 1 }, { transform: "scale(.8)", opacity: 1, offset: .22 }, { transform: "scale(1.6)", opacity: 0 }], 400);
    }
    async function projectile(symbol, from, to, options = {}) {
      phase("attack");
      const w = options.w || t.h * .35, h = options.h || w;
      const node = prop(symbol, from.x, from.y, w, h, "smash-projectile");
      await route(node, options.name || "projectile", [from, ...(options.via || []), to], options.duration || 420, { easing: options.easing || "ease-in" });
      node.style.opacity = "0";
      return node;
    }
    async function shatter(options = {}) {
      const base = card.style.transform && card.style.transform !== "none" ? card.style.transform : "";
      hide();
      const rows = options.rows || 3, cols = options.cols || 4;
      function corner(col, row) {
        const bevel = id !== "smash-mega-man";
        const dx = bevel && col > 0 && col < cols ? Math.sin(col*13 + row*37)*.24 : 0;
        const dy = bevel && row > 0 && row < rows ? Math.cos(col*53 + row*9)*.22 : 0;
        return `${(col+dx)/cols*100}% ${(row+dy)/rows*100}%`;
      }
      await Promise.all(Array.from({ length: rows * cols }, (_, index) => {
        const row = Math.floor(index / cols), col = index % cols;
        const piece = cloneCard("smash-fragment");
        piece.style.clipPath = `polygon(${corner(col,row)},${corner(col+1,row)},${corner(col+1,row+1)},${corner(col,row+1)})`;
        if (!base) piece.style.transformOrigin = `${(col + .5) / cols * 100}% ${(row + .5) / rows * 100}%`;
        const dx = (col - (cols - 1) / 2) * (options.scatter || 26);
        const dy = (row - (rows - 1) / 2) * 27 - 12;
        const spin = Math.sin(index*7.4+1)*110;
        return tween(piece, `fragment-${index}`, [
          { transform: base || "none", opacity: 1 },
          { transform: `${base} translate(${dx}%,${dy}%) rotate(${spin*.32}deg) scale(.91)`, opacity: 1, offset: .34 },
          { transform: `${base} translate(${dx*1.65}%,${dy*.7+60}%) rotate(${spin}deg) scale(.28)`, opacity: 0 },
        ], options.duration || 540, { easing: "cubic-bezier(.19,.59,.57,.96)" });
      }));
    }
    async function split(axis = "diagonal", color = "#d5fff3") {
      hide();
      const clips = axis === "horizontal" ? ["inset(0 0 50% 0)", "inset(50% 0 0 0)"] : axis === "vertical" ? ["inset(0 50% 0 0)", "inset(0 0 0 50%)"] : ["polygon(0 0,100% 0,100% 100%)", "polygon(0 0,100% 100%,0 100%)"];
      await Promise.all([
        ...clips.map((clipPath, i) => {
          const piece = cloneCard("smash-fragment"); piece.style.clipPath = clipPath;
          return tween(piece, `cut-${i}`, [{ transform: "none", opacity: 1 }, { transform: `translate(${i ? -30 : 30}%,${i ? 65 : -55}%) rotate(${i ? -22 : 22}deg)`, opacity: 0 }], 480);
        }), burst(t.cx, t.cy, color, t.h * .7, "cut-flash"),
      ]);
    }
    function glow(element, color = "#9ce9ff", ms = 450) {
      return tween(element, "charge", [{ filter: "brightness(1)", transform: "scale(.85)" }, { filter: `brightness(1.4) drop-shadow(0 0 6px ${color})`, transform: "scale(1.05)" }], ms);
    }
    function caption(text) {
      const node = document.createElement("div");
      node.className = "smash-caption";
      node.textContent = text;
      const width = Math.min(W - 20, Math.max(t.w * 2, W * .4));
      Object.assign(node.style, { left: `${clamp(t.cx - width / 2, 10, W - width - 10) / W * 100}%`, width: `${width / W * 100}%` });
      stage.append(node);
      const height = node.getBoundingClientRect().height;
      const above = t.y - height - 10;
      const y = above >= 6 ? above : Math.min(H - height - 6, t.y + t.h + 10);
      node.classList.toggle("smash-caption-below", above < 6);
      node.style.top = `${Math.max(6, y) / H * 100}%`;
      return node;
    }
    function cleanup() {
      cast?.stop();
      runs.delete(run); stage.remove();
      releaseFocus();
      block.style.removeProperty("opacity");
    }
    return { W, H, t, stage, card, slot, block, actor, hand, prop, place, tween, route, enter, opposite, impact, phase, hide, wait, prepare, exit, burst, projectile, shatter, split, glow, caption, cleanup, alive, shift };
  }
  async function play(context, id, sequence) {
    const source = context.source === "Test" ? "Test" : "Ranking";
    const trace = { source, id, rank: source === "Ranking" ? Number(context.slot.dataset.rank) : undefined };
    const scene = create(context, id, trace);
    if (!scene) return;
    window.RevealDiagnostics?.record("Escena iniciada", trace);
    let completed = false;
    try {
      await sequence(scene);
      completed = scene.alive();
    } catch (error) {
      if (error !== cancelled) throw error;
    } finally { scene.cleanup(); }
    window.RevealDiagnostics?.record(completed ? "Escena completada" : "Escena cancelada", trace);
  }
  function cancelFor(root, id) {
    for (const run of runs) if ((!id || run.id === id) && (!root || root === run.slot || root.contains(run.slot))) {
      run.cancelled = true; run.cast?.stop(); run.stage.remove(); run.releaseFocus(); runs.delete(run);
    }
  }
  return Object.freeze({ play, cancelFor });
})();
