"use strict";

window.SmashGuestsF = (() => {
  const profiles = {
    kazuya: { scale: 1.9, motion: "heavy", fx: "electric", color: "#8e70ff", light: "#f6ebff", hand: [.76, .08], cue: "electric-uppercut", lean: 9, recovery: 620 },
    jigglypuff: { scale: 1.75, motion: "hover", fx: "aura", color: "#e886b9", light: "#fff2cc", hand: [.53, .68], cue: "sing-first-note", lean: 5, recovery: 570 },
    rob: { scale: 1.9, motion: "aim", fx: "steel", color: "#f35c42", light: "#fff1bf", hand: [.72, .29], cue: "gyro-launch", lean: 3, recovery: 560 },
    sephiroth: { scale: 2.08, motion: "slash", fx: "wind", color: "#9da5d9", light: "#f3edff", hand: [.97, .20], cue: "octaslash-0", lean: 8, recovery: 480 },
    robin: { scale: 1.94, motion: "cast", fx: "aura", color: "#b363d8", light: "#ffebc2", hand: [.44, .395], cue: "nosferatu-seal", lean: 5, recovery: 760 },
  };
  const definitions = [
    ["kazuya", "Kazuya", "Paso Mishima", "Entra en guardia y lanza el cartel por el aire con un gancho eléctrico.", "magic.webp"],
    ["jigglypuff", "Jigglypuff", "A saltitos", "Canta tres notas y el cartel se queda dormido hasta resbalar de su puesto.", "guest-props.webp"],
    ["rob", "R.O.B.", "Sobre su base", "Lanza una peonza y la acelera con su láser hasta hacer girar el cartel.", "guest-props.webp"],
    ["sephiroth", "Sephiroth", "Entre plumas oscuras", "Ocho tajos de Masamune parten el cartel en diagonal.", "guest-props.webp"],
    ["robin", "Robin", "Entre páginas", "Abre el grimorio y conjura Nosferatu para absorber el cartel.", "guest-props.webp"],
  ];

  // El cuerpo se coloca junto al borde del cartel que mira al centro de la escena.
  function beside(s, id, height, overlap = .22) {
    const { t } = s;
    const base = t.h * height, size = Math.min(base * profiles[id].scale, s.H * .39);
    const dir = t.cx >= s.W / 2 ? 1 : -1;
    const edge = dir === 1 ? t.x : t.x + t.w;
    const x = edge - dir * size * (.5 - overlap) - base * .5;
    const y = t.cy - size * .52 + (size - base) * .8;
    const actor = s.actor(id, { x, y, size: base, flip: dir < 0 });
    return { actor, p: actor._world, dir, edge };
  }

  function beam(s, name, from, to, color, width, ms) {
    const dx = to.x - from.x, dy = to.y - from.y;
    const ray = s.prop('<path fill="white" d="M0 47L83 20L100 50L83 80L0 53Z"/>', from.x, from.y - width / 2, Math.max(1, Math.hypot(dx, dy)), width);
    ray.style.transformOrigin = "0 50%";
    ray.style.filter = `drop-shadow(0 0 2px ${color}) drop-shadow(0 0 5px ${color})`;
    const rotate = `rotate(${Math.atan2(dy, dx)}rad)`;
    return s.tween(ray, name, [
      { transform: `${rotate} scale(.02,.15)`, opacity: 0 },
      { transform: `${rotate} scale(1,1.3)`, opacity: 1, offset: .25 },
      { transform: `${rotate} scale(1,.17)`, opacity: 0 },
    ], ms);
  }

  const sequences = {
    async kazuya(s) {
      const { t } = s, { actor, p, dir, edge } = beside(s, "kazuya", .92, .25);
      await s.route(actor, "mishima-step", [
        { x: dir > 0 ? -p.w : s.W, y: p.y, rotate: -dir * 6 },
        { x: p.x - dir * p.w * .20, y: p.y - p.h * .04, offset: .55 },
        { x: p.x - dir * p.w * .13, y: p.y + p.h * .04, offset: .73 },
        p,
      ], 650);
      await s.prepare();
      s.phase("attack");
      const contact = { x: edge + dir * t.w * .11, y: t.cy - t.h * .18 };
      const hand = s.hand(actor);
      const lunge = { x: p.x + contact.x - hand.x, y: p.y + contact.y - hand.y };
      await s.route(actor, "electric-uppercut", [
        p, { x: p.x - dir * p.w * .08, y: p.y + p.h * .13, rotate: -dir * 6, offset: .42 }, lunge,
      ], 290, { easing: "cubic-bezier(.36,.02,.83,.32)" });
      s.impact();
      const lightningSize = t.h * .94;
      const bolt = s.prop("lightning", contact.x - lightningSize / 2, contact.y - lightningSize * .64, lightningSize);
      bolt.style.filter = "hue-rotate(205deg) drop-shadow(0 0 3px #ad7bff)";
      await Promise.all([
        s.tween(bolt, "purple-discharge", [
          { transform: "scale(.22)", opacity: .7 }, { transform: "scale(1.12)", opacity: 1, offset: .22 },
          { transform: "scale(1.35,.8)", opacity: 0 },
        ], 330),
        s.route(actor, "set-down", [lunge, { ...p, y: p.y - p.h * .08 }, p], 420),
        s.tween(s.card, "sign-launched", [
          { transform: "none", opacity: 1 },
          { transform: `translate(${dir * 3}%,-6%) rotate(${dir * -7}deg) scale(1.02,.88)`, opacity: 1, offset: .10 },
          { transform: `translate(${dir * 20}%,-92%) rotate(${dir * 34}deg) scale(.94)`, opacity: 1, offset: .44 },
          { transform: `translate(${dir * 61}%,-166%) rotate(${dir * 126}deg) scale(.38)`, opacity: 0 },
        ], 650, { easing: "ease-out" }),
      ]);
      await s.exit(actor);
    },

    async jigglypuff(s) {
      const { t } = s, { actor, p, dir } = beside(s, "jigglypuff", .90, .12);
      await s.route(actor, "balloon-hops", [
        { x: p.x - dir * p.w * .90, y: -p.h, rotate: -16 * dir, opacity: 0 },
        { x: p.x - dir * p.w * .32, y: p.y + p.h * .03, rotate: 10 * dir, offset: .49 },
        { x: p.x - dir * p.w * .15, y: p.y - p.h * .23, rotate: -8 * dir, offset: .71 }, p,
      ], 730);
      await s.prepare();
      const mouth = s.hand(actor);
      const sing = (i) => {
        const size = t.h * [.29, .36, .43][i];
        const x = mouth.x - size / 2, y = mouth.y - size / 2;
        const endX = t.cx + dir * t.w * (i - 1) * .13 - size / 2;
        const endY = t.cy - size * .5 + (i - 1) * t.h * .06;
        return s.projectile("music-note", { x, y, rotate: -dir * 15, scale: .32 }, { x: endX, y: endY, rotate: dir * 10, scale: .53 }, {
          name: i === 0 ? "sing-first-note" : `sing-note-${i}`, w: size, duration: 290,
          via: [{ x: (x + endX) / 2, y: Math.max(0, (y + endY) / 2 - t.h * (.32 + i * .06)), rotate: -dir * 8, scale: 1.05 }],
          easing: "ease-in-out",
        });
      };
      await sing(0);
      s.card.style.transformOrigin = dir > 0 ? "15% 83%" : "85% 83%";
      await Promise.all([
        (async () => { await sing(1); await sing(2); })(),
        s.tween(s.card, "doze-to-the-song", [
          { transform: "none", opacity: 1 },
          { transform: `rotate(${-dir * 6}deg) translateY(2%)`, offset: .28 },
          { transform: `rotate(${dir * 4}deg) translateY(5%)`, offset: .56 },
          { transform: `rotate(${-dir * 12}deg) translateY(12%)`, opacity: 1 },
        ], 580),
      ]);
      s.impact();
      await s.tween(s.card, "sleepy-slide", [
        { transform: s.card.style.transform, opacity: 1 },
        { transform: `translate(${-dir * 5}%,32%) rotate(${-dir * 17}deg)`, opacity: .85, offset: .42 },
        { transform: `translate(${-dir * 12}%,86%) rotate(${-dir * 21}deg) scale(.86)`, opacity: 0 },
      ], 450);
      await s.exit(actor, "up");
    },

    async rob(s) {
      const { t } = s, { actor, p, dir } = beside(s, "rob", .87, .08);
      await s.route(actor, "base-glide", [
        { x: dir > 0 ? -p.w : s.W, y: p.y, rotate: dir * 5 },
        { x: p.x + dir * p.w * .06, y: p.y, rotate: -dir * 3, offset: .77 }, p,
      ], 610);
      await s.prepare();
      s.phase("attack");
      const size = t.h * .53, lens = s.hand(actor);
      const release = { x: p.x + p.w * (dir > 0 ? .80 : .20) - size / 2, y: p.y + p.h * .60 - size / 2 };
      const target = { x: t.cx - size / 2, y: t.cy + t.h * .13 };
      const gyro = s.prop("gyro", release.x, release.y, size, size, "smash-projectile");
      await s.route(gyro, "gyro-launch", [
        { ...release, scale: .40, rotate: -dir * 18 },
        { x: (release.x + target.x) / 2, y: Math.min(s.H - size, t.cy + t.h * .45), scale: .9, rotate: dir * 14, offset: .50 },
        { ...target, rotate: -dir * 8 },
      ], 440);
      s.impact();
      await Promise.all([
        beam(s, "optic-lock", lens, { x: t.cx, y: target.y + size * .35 }, "#ff5840", Math.max(3, t.h * .065), 380),
        s.tween(gyro, "gyro-spins-down", [
          { transform: `rotate(${-dir * 8}deg)`, opacity: 1 },
          { transform: `rotateY(${dir * 360}deg) rotate(${dir * 7}deg)`, opacity: 1, offset: .45 },
          { transform: `translateY(25%) rotateY(${dir * 780}deg) rotate(${dir * 27}deg) scale(.3)`, opacity: 0 },
        ], 830),
        s.tween(s.card, "spin-on-gyro", [
          { transform: "none", opacity: 1 },
          { transform: `perspective(400px) rotateY(${dir * 55}deg) rotate(${dir * 7}deg)`, opacity: 1, offset: .23 },
          { transform: `perspective(400px) rotateY(${dir * 280}deg) rotate(${-dir * 8}deg) scale(.85)`, opacity: .95, offset: .54 },
          { transform: `translateY(27%) perspective(400px) rotateY(${dir * 760}deg) scale(.06)`, opacity: 0 },
        ], 760, { easing: "ease-in" }),
      ]);
      await s.exit(actor);
    },

    async sephiroth(s) {
      const { t } = s, { actor, p, dir } = beside(s, "sephiroth", .99, .26);
      const featherSize = t.h * .36;
      const feathers = [0, 1, 2].map(i => {
        const x = p.x + p.w * (.20 + i * .24);
        const node = s.prop("dark-feather", x, p.y, featherSize, featherSize);
        return s.route(node, `feather-falls-${i}`, [
          { x, y: p.y - p.h * .22, rotate: i * 40 - 28, opacity: 0 },
          { x: x - dir * p.w * .12, y: p.y + p.h * .22, rotate: i * 30, opacity: .95, offset: .38 },
          { x: x + dir * p.w * .09, y: p.y + p.h * (.72 + i * .06), rotate: i * 40 + 70, opacity: 0 },
        ], 640 + i * 65);
      });
      await Promise.all([s.route(actor, "one-wing-descent", [
        { x: p.x - dir * p.w * .23, y: p.y - p.h * .60, opacity: 0, scale: .85 },
        { x: p.x - dir * p.w * .07, y: p.y - p.h * .10, opacity: 1, offset: .65 }, p,
      ], 700), ...feathers]);
      await s.prepare();
      s.phase("attack");
      // Dos ráfagas de cuatro trazos. El último une las dos esquinas del corte real.
      const cuts = [[.04,.18,.85,.72], [.08,.76,.96,.35], [.24,-.02,.72,.96], [.28,.95,.82,.08],
        [.96,.59,.03,.27], [.82,.92,.16,.10], [.98,.16,.13,.75], [0,0,1,1]];
      const spot = (u,v) => ({ x: t.x + t.w * u, y: t.y + t.h * v });
      for (let i = 0; i < cuts.length; i += 2) {
        const pair = cuts.slice(i, i + 2).map(([u,v,a,b], j) => beam(s, `octaslash-${i+j}`, spot(u,v), spot(a,b), "#b0a7ff", Math.max(3, t.h * .07), 105));
        if (i === 0) pair.push(s.route(actor, "masamune-lunge", [p, { x: p.x + dir * p.w * .12, y: p.y }], 105));
        if (i === 6) s.impact();
        await Promise.all(pair);
      }
      await Promise.all([s.split("diagonal", "#e8e2ff"), s.route(actor, "blade-settles", [actor._world, p], 315)]);
      await s.exit(actor);
    },

    async robin(s) {
      const { t } = s, { actor, p, dir, edge } = beside(s, "robin", .92, .08);
      const bookSize = t.h * .53;
      const bookX = edge - dir * bookSize * .12 - bookSize / 2;
      const bookY = Math.min(s.H - bookSize, Math.max(0, t.cy + t.h * .14 - bookSize / 2));
      const book = s.prop("spellbook", bookX, bookY, bookSize, bookSize * .78);
      await Promise.all([
        s.route(actor, "tactician-appears", [
          { x: p.x - dir * p.w * .22, y: p.y + p.h * .18, opacity: 0 },
          { x: p.x, y: p.y - p.h * .025, opacity: 1, offset: .79 }, p,
        ], 620),
        s.tween(book, "open-grimoire", [
          { transform: "rotateY(80deg) scale(.2)", opacity: 0 },
          { transform: `rotate(${dir * -8}deg) scale(1)`, opacity: 1 },
        ], 620),
      ]);
      await s.prepare();
      s.phase("attack");
      const sigilSize = t.h * .93;
      const sigil = s.prop('<g fill="none" stroke="#deb3ff"><circle cx="50" cy="50" r="45" stroke-width="2"/><circle cx="50" cy="50" r="36" stroke-width="1.5" stroke-dasharray="15 4 2 4"/><path d="M50 7L88 72H12ZM50 93L12 28H88Z" stroke-width="2"/></g>', t.cx - sigilSize / 2, t.cy - sigilSize / 2, sigilSize);
      sigil.style.filter = "drop-shadow(0 0 3px #9b4bda)";
      const sink = s.hand(actor);
      await Promise.all([
        s.tween(sigil, "nosferatu-seal", [
          { transform: "rotate(-80deg) scale(.08)", opacity: 0 },
          { transform: "rotate(5deg) scale(1.05)", opacity: 1, offset: .76 },
          { transform: "rotate(24deg) scale(1)", opacity: .92 },
        ], 370),
        s.route(book, "grimoire-in-hand", [
          { ...book._world, rotate: dir * -8 },
          { x: sink.x - bookSize / 2, y: sink.y - bookSize * .39, scale: .58, opacity: 0 },
        ], 230),
      ]);
      s.impact();
      const motes = [-1,0,1].map((lane, i) => {
        const w = t.h * (.12 + i * .025);
        const origin = { x: t.cx + dir * lane * t.w * .22 - w / 2, y: t.cy + lane * t.h * .25 - w / 2 };
        const star = s.prop('<path fill="#ffe4ff" d="M50 0Q54 39 90 50Q54 56 50 100Q46 56 10 50Q45 39 50 0Z"/>', origin.x, origin.y, w, w, "smash-projectile");
        return s.route(star, `drain-glyph-${i}`, [
          { ...origin, scale: .1, opacity: 0 },
          { ...origin, scale: 1, opacity: 1, offset: .16 + i * .06 },
          { x: (origin.x + sink.x) / 2, y: t.cy + lane * t.h * .30 - w / 2, scale: .85, rotate: lane * 65, offset: .62 },
          { x: sink.x - w / 2, y: sink.y - w / 2, scale: .06, opacity: 0 },
        ], 600 + i * 60);
      });
      await Promise.all([
        ...motes,
        s.tween(sigil, "seal-contracts", [{ transform: "rotate(24deg)", opacity: .92 }, { transform: "rotate(160deg) scale(.08)", opacity: 0 }], 560),
        s.tween(s.card, "nosferatu-drain", [
          { transform: "none", opacity: 1 },
          { transform: `skewY(${dir * -6}deg) scale(.9,.76)`, filter: "sepia(.7) hue-rotate(225deg)", opacity: .95, offset: .3 },
          { transform: `${s.shift(s.card, sink.x - t.cx, sink.y - t.cy)} rotate(${dir * -26}deg) scale(.03,.07)`, opacity: 0 },
        ], 710, { easing: "ease-in" }),
      ]);
      await s.exit(actor);
    },
  };

  return Object.freeze({ profiles, definitions, sequences });
})();
