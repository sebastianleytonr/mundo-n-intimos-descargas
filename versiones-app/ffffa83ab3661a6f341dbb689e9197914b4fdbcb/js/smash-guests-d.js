"use strict";

window.SmashGuestsD = (() => {
  const profiles = {
    pichu: { scale: 1.57, motion: "dash", fx: "electric", color: "#edb329", light: "#fff5b6", cue: "agility-jump", hand: [.77, .57], recovery: 470 },
    squirtle: { scale: 1.65, motion: "cast", fx: "water", color: "#43bde9", light: "#daf9ff", cue: "bubble-breath", hand: [.60, .54], recovery: 510 },
    byleth: { scale: 2.14, motion: "whip", fx: "fire", color: "#ee7446", light: "#fff1a5", cue: "creator-uncoils", hand: [.97, .45], recovery: 580 },
    mythra: { scale: 2.08, motion: "slash", fx: "light", color: "#62e9a2", light: "#fbffcc", cue: "aegis-refraction", hand: [.97, .195], recovery: 540 },
    "pac-man": { scale: 1.70, motion: "dash", fx: "pixel", color: "#ffcb31", light: "#fff1ac", cue: "pellet-chomp", hand: [.82, .56], recovery: 720 },
    "dark-pit": { scale: 2.00, motion: "aim", fx: "aura", color: "#b485ff", light: "#f4e3ff", cue: "silver-bow", hand: [.76, .34], recovery: 580 },
  };
  const definitions = [
    ["pichu", "Pichu", "Agilidad", "Pichu dibuja un zigzag de electricidad con las mejillas y descarga la última chispa contra el cartel."],
    ["squirtle", "Squirtle", "Burbuja", "Squirtle encierra el cartel en una burbuja, lo hace flotar y lo revienta en una lluvia de gotas.", "guest-props.webp"],
    ["byleth", "Byleth", "Espada de la Creación", "Byleth extiende la hoja de vértebras y traza un tajo incandescente que abre el cartel en dos."],
    ["mythra", "Mythra", "Luz de la Égida", "La hoja de Mythra enciende un cristal que refracta tres cortes de luz a través del cartel.", "guest-props.webp"],
    ["pac-man", "PAC-MAN", "Comecocos", "PAC-MAN sigue una hilera de puntos, muerde el cartel por tramos y se lleva las cerezas.", "guest-props.webp"],
    ["dark-pit", "Pit Sombrío", "Arco de Plata", "Pit Sombrío desciende con las alas abiertas y dispara una flecha violeta que se lleva el cartel.", "guest-props.webp"],
  ];

  const bound = (v, min, max) => Math.max(min, Math.min(max, v));
  async function arrive(s, id, entrance, factor, gap) {
    const { t, W, H } = s;
    const dir = t.cx >= W / 2 ? 1 : -1;
    const base = t.h * factor, size = Math.min(base * profiles[id].scale, H * .39);
    const left = dir > 0 ? t.x - size - gap * t.h : t.x + t.w + gap * t.h;
    const actor = await s.enter(id, entrance === "side" ? (dir > 0 ? "left" : "right") : entrance, {
      size: base, flip: dir < 0, x: left + (size - base) * .5,
      y: t.cy - size * .53 + (size - base) * .8, duration: 500,
    });
    s.phase("attack");
    return { actor, dir };
  }
  function ray(s, art, from, to, height) {
    const dx = to.x - from.x, dy = to.y - from.y;
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const node = s.prop(art, from.x, from.y - height / 2, Math.max(1, Math.hypot(dx, dy)), height);
    node.style.transformOrigin = "0% 50%";
    const transform = scale => `rotate(${angle}deg) scaleX(${scale})`;
    node.style.transform = transform(.001);
    return { node, transform };
  }
  function extend(s, beam, cue, duration) {
    return s.tween(beam.node, cue, [
      { transform: beam.transform(.001), opacity: .35 },
      { transform: beam.transform(1), opacity: 1 },
    ], duration, { easing: "cubic-bezier(.22,.63,.36,1)" });
  }
  function afterimage(s, el, name, duration) {
    return s.tween(el, name, [{ opacity: 1 }, { opacity: 0 }], duration);
  }

  const lightning = '<path fill="#ffaf35" d="M0 52L25 28 21 59 53 16 48 51 75 23 70 53 100 44 69 78 71 46 41 83 47 44 14 91 19 49Z"/><path fill="#fffce0" d="M0 52L23 34 20 67 51 24 46 60 74 30 69 62 100 44 69 71 72 39 44 72 49 34 16 80 21 43Z"/>';
  const photon = '<path fill="#19a978" d="M0 51L74 12 100 48 76 79Z"/><path fill="#a8ffac" d="M0 51L77 23 100 48 76 65Z"/><path fill="#ffffe2" d="M0 51L77 38 100 48 77 54Z"/>';
  const silverArrow = '<path fill="#69379b" d="M1 24L18 37 12 15 31 41H72L64 5 100 50 64 95 72 59H31L12 85 18 63 1 76 8 50Z"/><path fill="#c393ff" d="M6 34L23 45H78L71 23 99 50 71 77 78 55H23L6 67 15 51Z"/><path fill="#fff2ff" d="M5 50L81 47 78 38 98 50 78 61 81 53Z"/>';

  const sequences = {
    async pichu(s) {
      const { t } = s, { actor, dir } = await arrive(s, "pichu", "side", .82, .55);
      const start = actor._world, cheek = s.hand(actor);
      // Los dos rebotes caben en la escena incluso en los puestos de los bordes.
      const margin = start.w * .10, yDir = t.cy < s.H / 2 ? 1 : -1;
      const mid = { x: bound(start.x - dir * t.h * .35, margin, s.W - start.w - margin), y: bound(start.y + yDir * t.h * .73, margin, s.H - start.h - margin) };
      const end = { x: bound(start.x + dir * t.h * .40, margin, s.W - start.w - margin), y: start.y };
      function cheekAt(p) { return { x: cheek.x + p.x - start.x, y: cheek.y + p.y - start.y }; }
      const first = ray(s, lightning, cheek, cheekAt(mid), t.h * .19);
      await Promise.all([s.route(actor, "agility-jump", [{ ...start }, mid], 170), extend(s, first, "spark-trail-up", 170)]);
      const second = ray(s, lightning, cheekAt(mid), cheekAt(end), t.h * .22);
      await Promise.all([s.route(actor, "agility-return", [mid, end], 190), extend(s, second, "spark-trail-down", 190), afterimage(s, first.node, "first-trail-fades", 190)]);
      const contact = ray(s, lightning, s.hand(actor), { x: t.cx, y: t.cy }, t.h * .32);
      await Promise.all([extend(s, contact, "cheek-discharge", 155), afterimage(s, second.node, "second-trail-fades", 180),
        s.tween(s.card, "electric-stutter", [{ transform: "none" }, { transform: "translateX(-3%) skewY(4deg)", offset: .32 }, { transform: "translateX(3%) skewY(-3deg)", offset: .65 }, { transform: "none" }], 175)]);
      s.impact();
      await Promise.all([s.shatter({ rows: 3, cols: 5, duration: 490, scatter: 18 }), afterimage(s, contact.node, "residual-spark", 230)]);
      await s.exit(actor);
    },
    async squirtle(s) {
      const { t } = s, { actor, dir } = await arrive(s, "squirtle", "below", .84, .28);
      const mouth = s.hand(actor), w = t.w * 1.17, h = t.h * 1.29;
      const globe = s.prop("bubble", t.cx - w / 2, t.cy - h / 2, w, h);
      Object.assign(globe.firstElementChild.style, { width: "100%", height: "100%" });
      const fromMouth = s.shift(globe, mouth.x - t.cx, mouth.y - t.cy);
      await s.tween(globe, "bubble-breath", [{ transform: fromMouth + " scale(.03)", opacity: .85 }, { transform: "scale(.96,1.06)", opacity: .62, offset: .82 }, { transform: "none", opacity: .65 }], 500);
      const dy = (t.y > t.h * .6 ? -1 : 1) * t.h * .38, dx = dir * t.w * .05;
      const drift = el => [
        { transform: "none" },
        { transform: s.shift(el, dx, dy) + " rotate(-5deg) scale(1.03,.97)", offset: .63 },
        { transform: s.shift(el, 0, dy * .82) + " rotate(3deg)" },
      ];
      await Promise.all([s.tween(globe, "buoyant-shell", drift(globe), 620), s.tween(s.card, "buoyant-cover", drift(s.card), 620)]);
      s.impact();
      const center = { x: t.cx, y: t.cy + dy * .82 };
      const drops = Array.from({ length: 8 }, (_, i) => {
        const a = i * Math.PI / 4 - .22, sz = t.h * (.11 + i % 3 * .036);
        const x = center.x - sz / 2, y = center.y - sz / 2;
        const dot = s.prop("bubble", x, y, sz);
        return s.route(dot, `bubble-droplet-${i}`, [
          { x: x + Math.cos(a) * t.w * .27, y: y + Math.sin(a) * t.h * .28, scale: .45, opacity: .8 },
          { x: x + Math.cos(a) * t.w * .57, y: y + Math.sin(a) * t.h * .7, scale: 1.12, offset: .47 },
          { x: x + Math.cos(a) * t.w * .65, y: y + Math.sin(a) * t.h * .72 + t.h * .24, scale: .2, opacity: 0 },
        ], 490 + i % 3 * 35);
      });
      await Promise.all([ ...drops,
        s.tween(globe, "bubble-pop", [{ transform: drift(globe)[2].transform, opacity: .65 }, { transform: s.shift(globe, 0, dy * .82) + " scale(1.17,.97)", opacity: 0 }], 175),
        s.tween(s.card, "bubble-dissolves-cover", [{ transform: drift(s.card)[2].transform, opacity: 1 }, { transform: s.shift(s.card, 0, dy * .72) + " scale(1.06,.86)", filter: "brightness(1.65)", opacity: .7, offset: .32 }, { transform: s.shift(s.card, 0, dy * .65) + " scale(.74,.25)", opacity: 0 }], 300),
      ]);
      await s.exit(actor, "down");
    },
    async byleth(s) {
      const { t } = s, { actor, dir } = await arrive(s, "byleth", "side", .85, .52);
      const near = { x: t.cx - dir * t.w * .50, y: t.y + t.h * .10 };
      const far = { x: t.cx + dir * t.w * .50, y: t.y + t.h * .90 };
      let links = '<path fill="#c14529" d="M0 34Q48 65 100 32V53Q45 86 0 52Z"/>';
      for (let i = 0; i < 8; i++) {
        const x = i * 12, y = 42 + Math.sin(i / 7 * Math.PI) * 13;
        links += `<path fill="#ae6236" d="M${x} ${y+3}l2 -23 10 13 3 14 -13 17Z"/><path fill="#f1cf85" d="M${x+2} ${y-16}l8 8 3 9 -10 10Z"/><path fill="#fff0b5" d="M${x+2} ${y-16}l8 8 -7 3Z"/>`;
      }
      const from = s.hand(actor);
      const blade = ray(s, links, from, far, t.h * .18);
      const startAngle = Math.atan2(near.y - from.y, near.x - from.x) * 180 / Math.PI;
      const endAngle = Math.atan2(far.y - from.y, far.x - from.x) * 180 / Math.PI;
      const sweep = startAngle + (endAngle - startAngle + 540) % 360 - 180;
      const ratio = Math.hypot(near.x - from.x, near.y - from.y) / blade.node._world.w;
      const raised = `rotate(${startAngle}deg) scaleX(${ratio})`;
      const extended = `rotate(${sweep}deg) scaleX(1)`;
      await s.tween(blade.node, "creator-uncoils", [{ transform: `rotate(${startAngle}deg) scaleX(.01)` }, { transform: raised }], 320);
      const seam = ray(s, '<path fill="#eb4c23" d="M0 41L19 30 28 43 51 24 66 38 80 26 100 43 99 57 79 64 67 54 51 74 27 58 20 73 0 61Z"/><path fill="#fff2ad" d="M0 48L19 42 28 51 51 38 67 46 79 39 100 49 80 54 67 52 50 60 28 54 19 63 0 55Z"/>', near, far, t.h * .10);
      await Promise.all([s.tween(blade.node, "heavenward-cleave", [{ transform: raised }, { transform: extended }], 240), extend(s, seam, "burning-seam", 240)]);
      s.impact();
      const left = dir > 0 ? 10 : 90, right = 100 - left;
      const clips = [`polygon(0 0, 100% 0, 100% ${right}%, 0 ${left}%)`, `polygon(0 ${left}%, 100% ${right}%, 100% 100%, 0 100%)`];
      const halves = clips.map((clip, i) => {
        const half = s.card.cloneNode(true);
        half.style.clipPath = clip;
        half.style.transformOrigin = `${dir > 0 ? 83 : 17}% ${i ? 85 : 15}%`;
        s.stage.append(half);
        const side = i ? 1 : -1;
        return s.tween(half, `cleaved-cover-${i}`, [
          { transform: "none", opacity: 1 },
          { transform: `translate(${dir*side*6}%,${side*12}%) rotate(${dir*side*9}deg)`, opacity: 1, offset: .38 },
          { transform: `translate(${dir*side*25}%,${side*48}%) rotate(${dir*side*30}deg) scale(.72)`, opacity: 0 },
        ], 520);
      });
      s.hide();
      await Promise.all([
        ...halves, afterimage(s, seam.node, "cooling-seam", 290),
        s.tween(blade.node, "creator-retracts", [{ transform: extended, opacity: 1 }, { transform: `rotate(${sweep}deg) scaleX(.018)`, opacity: 0 }], 360),
      ]);
      await s.exit(actor);
    },
    async mythra(s) {
      const { t } = s, { actor, dir } = await arrive(s, "mythra", "depth", .87, .45);
      const prism = { x: t.cx - dir * t.w * .43, y: t.cy + t.h * .04 };
      const gemSize = t.h * .32;
      const gem = s.prop("light-crystal", prism.x - gemSize / 2, prism.y - gemSize / 2, gemSize, gemSize);
      const blade = ray(s, photon, s.hand(actor), prism, t.h * .12);
      await Promise.all([extend(s, blade, "aegis-refraction", 300), s.tween(gem, "prism-ignites", [{ transform: "rotate(-30deg) scale(.08)", opacity: .35 }, { transform: "none", opacity: 1 }], 300)]);
      const rays = [0, 1, 2].map(i => ray(s, photon, prism, { x: t.cx + dir * t.w * .52, y: t.y + t.h * (.09 + i * .42) }, t.h * .105));
      for (let i = 0; i < rays.length; i++) await extend(s, rays[i], `refracted-cut-${i}`, 90);
      s.impact();
      await Promise.all([
        s.shatter({ rows: 3, cols: 2, scatter: 38, duration: 540 }),
        ...rays.map((r, i) => afterimage(s, r.node, `photon-afterglow-${i}`, 260 + i * 35)),
        afterimage(s, blade.node, "aegis-afterglow", 290),
        s.tween(gem, "prism-out", [{ transform: "none", opacity: 1 }, { transform: "rotate(65deg) scale(.06)", opacity: 0 }], 300),
      ]);
      await s.exit(actor);
    },
    async "pac-man"(s) {
      const { t } = s, { actor, dir } = await arrive(s, "pac-man", "side", .82, .62);
      const p = actor._world, mouth = s.hand(actor), edge = t.cx - dir * t.w * .49;
      const pelletSize = t.h * .14;
      const pellets = [.24, .57, .91].map(f => {
        const x = mouth.x + (edge - mouth.x) * f;
        return s.prop("power-pellet", x - pelletSize / 2, mouth.y + (t.cy - mouth.y) * f - pelletSize / 2, pelletSize);
      });
      const near = bound(p.x + edge - mouth.x, 2, s.W - p.w - 2);
      const far = bound(near + dir * t.w * .98, 2, s.W - p.w - 2);
      const y = bound(p.y + t.cy - mouth.y, 2, s.H - p.h - 2);
      await Promise.all([
        s.route(actor, "pellet-chomp", [{ ...p }, { x: near, y }], 400, { easing: "linear" }),
        ...pellets.map((dot, i) => s.tween(dot, `pellet-${i}`, [{ transform: "none", opacity: 1 }, { transform: "none", opacity: 1, offset: .20 + i * .27 }, { transform: "scale(.04)", opacity: 0, offset: .35 + i * .27 }, { transform: "scale(.04)", opacity: 0 }], 400)),
      ]);
      s.impact();
      function bite(f) {
        const edgeX = n => (dir > 0 ? n : 100 - n) + "%";
        const back = edgeX(100);
        return `polygon(${edgeX(f)} 0%,${back} 0%,${back} 100%,${edgeX(f)} 100%,${edgeX(f+3)} 80%,${edgeX(f+6)} 65%,${edgeX(f+7)} 50%,${edgeX(f+6)} 35%,${edgeX(f+3)} 20%)`;
      }
      const cherrySize = t.h * .48, cherryX = t.cx - dir * t.w * .1;
      const cherry = s.prop("arcade-cherry", cherryX - cherrySize / 2, t.cy - cherrySize / 2, cherrySize);
      await Promise.all([
        s.route(actor, "chomp-the-row", [{ x: near, y }, { x: far, y }], 650, { easing: "linear" }),
        s.tween(s.card, "chomped-edge", [0, .22, .31, .52, .61, .81, .90, 1].map((offset, i) => ({ offset, clipPath: bite([-7, 21, 22, 50, 51, 78, 79, 101][i]) })), 650, { easing: "linear" }),
        s.tween(cherry, "bonus-cherries", [{ opacity: 0, transform: "scale(.08)" }, { opacity: 0, transform: "scale(.08)", offset: .48 }, { opacity: 1, transform: "translateY(-84%) scale(1.1)", offset: .70 }, { opacity: 0, transform: "translateY(-115%) scale(.85)" }], 680),
      ]);
      s.hide(); await s.exit(actor);
    },
    async "dark-pit"(s) {
      const { t } = s, { actor, dir } = await arrive(s, "dark-pit", "above", .84, .88);
      const origin = s.hand(actor), target = { x: t.cx, y: t.cy + t.h * .07 };
      const arrowSize = t.h * .68, ah = t.h * .15;
      const angle = Math.atan2(target.y - origin.y, target.x - origin.x) * 180 / Math.PI;
      const tip = (x, y) => ({ x: x - arrowSize / 2, y: y - ah / 2, rotate: angle });
      const arrow = s.prop(silverArrow, origin.x - arrowSize / 2, origin.y - ah / 2, arrowSize, ah, "smash-projectile");
      const point = ray(s, '<path fill="#9465dd" d="M0 48L95 22 100 50 94 74Z"/><path fill="#f5ddff" d="M3 50L98 43 100 50 98 57Z"/>', origin, target, t.h * .065);
      const flight = [0, 1, 2].map(i => {
        const { x, y, w, h } = actor._world;
        const wing = { x: x + w * (dir > 0 ? .25 : .75), y: y + h * (.21 + .085 * i) };
        const size = t.h * (.16 + .025 * i);
        const feather = s.prop("dark-feather", wing.x, wing.y, size, size * 1.12);
        return s.route(feather, `flight-feather-${i}`, [
          { ...wing, rotate: dir * -30, scale: .4, opacity: 0 },
          { x: wing.x - dir * size * (.55 + i), y: wing.y + size / 3, rotate: dir * 10, offset: .4 },
          { x: wing.x - dir * size * (1 + .8 * i), y: wing.y + size * 1.7, rotate: dir * 70, opacity: 0 },
        ], 340);
      });
      await Promise.all([...flight, s.route(arrow, "silver-bow", [{ ...tip(origin.x, origin.y), scale: .15 }, tip(target.x, target.y)], 340, { easing: "ease-in" }), extend(s, point, "silver-arrow-trail", 340)]);
      s.impact();
      const distance = dir * (t.w * .85 + t.h * .65), rise = -t.h * .45;
      const pull = s.shift(s.card, distance, rise);
      s.card.style.transformOrigin = "50% 57%";
      await Promise.all([
        s.tween(s.card, "arrow-pins-cover", [{ transform: "none", opacity: 1 }, { transform: `translateX(${dir*5}%) perspective(450px) rotateY(${dir*41}deg) scaleX(.82)`, opacity: 1, offset: .24 }, { transform: `${pull} rotate(${dir*-17}deg) scale(.25,.75)`, opacity: 0 }], 540),
        s.route(arrow, "carry-cover-on-arrow", [tip(target.x, target.y), { ...tip(target.x + dir * t.w * .06, target.y), offset: .24 }, { ...tip(target.x + distance, target.y + rise), opacity: 0 }], 540),
        afterimage(s, point.node, "violet-wake", 280),
      ]);
      await s.exit(actor, "up");
    },
  };
  return Object.freeze({ profiles, definitions, sequences });
})();
