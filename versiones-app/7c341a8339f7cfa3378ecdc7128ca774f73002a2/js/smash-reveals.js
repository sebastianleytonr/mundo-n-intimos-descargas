"use strict";

window.SmashReveals = (() => {
  try { window.CSS?.registerProperty?.({ name: "--smash-hole", syntax: "<percentage>", inherits: false, initialValue: "0%" }); } catch { /* Ya registrado por otra vista. */ }
  try { window.CSS?.registerProperty?.({ name: "--smash-bite", syntax: "<percentage>", inherits: false, initialValue: "0%" }); } catch { /* Ya registrado por otra vista. */ }
  const aim = (from, to) => Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
  async function arriveFar(s, fighter, options) {
    const a = s.opposite(fighter, options);
    await s.tween(a, "distant-appearance", [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "scale(1)" }], 350);
    await s.prepare(); return a;
  }
  async function shoot(s, symbol, from, to, options = {}) {
    const width = options.w || s.t.h * .35, height = options.h || width;
    const start = { x: from.x - width / 2, y: from.y - height / 2 };
    const rotate = aim(start, to);
    return s.projectile(symbol, { ...start, rotate, scale: options.startScale ?? 1 }, { ...to, rotate, scale: options.endScale ?? 1 }, options);
  }
  async function hole(s, color, duration = 550) {
    s.card.style.maskImage = "radial-gradient(circle, transparent var(--smash-hole), #000 calc(var(--smash-hole) + 2%))";
    const glow = s.prop(`<circle cx="50" cy="50" r="35" stroke="${color}" stroke-width="3" fill="none"/>`, s.t.x, s.t.y, s.t.w, s.t.h);
    await Promise.all([
      s.tween(s.card, "melt-hole", [{ "--smash-hole": "0%", filter: "brightness(1.5)" }, { "--smash-hole": "100%", filter: "brightness(.6)" }], duration),
      s.tween(glow, "hole-rim", [{ transform: "scale(.05)", opacity: 1 }, { transform: "scale(1.8)", opacity: 0 }], duration),
    ]); s.hide();
  }
  async function swallow(s, point, name = "swallow") {
    const { t } = s;
    await s.tween(s.card, name, [
      { transform: "none", opacity: 1 },
      { transform: `${s.shift(s.card, (point.x - t.cx) * .35, (point.y - t.cy) * .35)} scale(1.06,.7) skewY(12deg)`, opacity: 1, offset: .25 },
      { transform: `${s.shift(s.card, point.x - t.cx, point.y - t.cy)} scale(.02) rotate(25deg)`, opacity: 0 },
    ], 750);
  }
  const sequences = {
    async mario(s) {
      const { t } = s;
      const a = s.actor("mario", { size: t.h * .58, x: t.cx - t.h * .29, y: t.y + t.h * .37 });
      const p = a._world;
      await Promise.all([
        s.route(a, "jump-from-below", [{ x: p.x, y: s.H + p.h }, { x: p.x, y: p.y + t.h * .18, offset: .65 }, { ...p }], 650),
        s.tween(s.card, "make-room", [{ transform: "none" }, { transform: "translateY(-13%) scale(.62)" }], 450),
      ]);
      await s.prepare();
      s.impact();
      const coins = [0, 1, 2].map(i => {
        const coin = s.prop("coin", t.cx + (i - 1) * t.w * .15, t.y, t.h * .18);
        return s.route(coin, `coin-${i}`, [{ ...coin._world }, { x: coin._world.x, y: t.y - t.h * .35, opacity: 0, scale: .4 }], 450);
      });
      await Promise.all([s.shatter({ rows: 2, cols: 3 }), ...coins, s.burst(t.cx, t.cy, "#ffe995", t.h * .7)]);
      await s.exit(a, "down");
    },
    async luigi(s) {
      const { t } = s;
      const pipe = s.prop("pipe", t.x + t.w * .02, t.y + t.h * .73, t.w * .35, t.h * .4);
      await s.tween(pipe, "pipe-rises", [{ transform: "translateY(100%) scaleY(.1)", opacity: 0 }, { transform: "none", opacity: 1 }], 280);
      const a = s.actor("luigi", { size: t.h * .66, x: t.x, y: t.y + t.h * .18 });
      const p = a._world;
      await s.route(a, "pipe-emergence", [{ x: p.x, y: p.y + p.h, opacity: 0 }, { ...p }], 500);
      await s.prepare();
      const vacuum = s.prop("vacuum", p.x + p.w * .5, p.y + p.h * .35, p.w * .65, p.h * .7);
      s.phase("attack");
      await s.tween(vacuum, "vacuum-starts", [{ transform: "rotate(-8deg)" }, { transform: "rotate(5deg)" }, { transform: "none" }], 250);
      const nozzle = vacuum.style.visibility === "hidden" ? s.hand(a) : { x: p.x + p.w * 1.10, y: p.y + p.h * .68 };
      s.impact(); await swallow(s, nozzle, "vacuum-suction");
      await Promise.all([s.exit(a, "down"), s.tween(vacuum, "vacuum-leaves", [{ opacity: 1 }, { opacity: 0 }], 280), s.tween(pipe, "pipe-leaves", [{ opacity: 1 }, { opacity: 0 }], 280)]);
    },
    async bowser(s) {
      const { t } = s, a = await arriveFar(s, "bowser", { size: t.h * .7 });
      const c = s.hand(a), right = c.x > t.cx;
      await s.glow(a, "#ff9c3d", 350);
      const far = { x: right ? t.x : t.x + t.w, y: t.cy };
      const angle = aim(c, far);
      const fire = s.prop("flame", c.x, c.y - t.h * .42, Math.hypot(far.x - c.x, far.y - c.y), t.h * .84);
      fire.style.transformOrigin = "0% 50%";
      await s.tween(fire, "long-flame-reaches-target", [{ transform: `rotate(${angle}deg) scaleX(.02)`, opacity: 0 }, { transform: `rotate(${angle}deg) scaleX(1)`, opacity: 1 }], 450);
      s.impact();
      const smoke = s.prop("cloud", t.x, t.y - t.h * .25, t.w, t.h);
      await Promise.all([
        s.tween(s.card, "char-and-consume", [{ filter: "brightness(1)", clipPath: "inset(0 0 0 0)", opacity: 1 }, { filter: "brightness(.2) sepia(1)", clipPath: right ? "inset(0 45% 0 0)" : "inset(0 0 0 45%)", opacity: 1, offset: .55 }, { filter: "brightness(.1)", clipPath: right ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)", opacity: 0 }], 950),
        s.tween(fire, "flame-dies", [{ opacity: 1 }, { opacity: .8, offset: .6 }, { opacity: 0 }], 1000),
        s.tween(smoke, "smoke-rises", [{ opacity: 0, transform: "scale(.5)" }, { opacity: .65, transform: "translateY(-15%) scale(.9)", offset: .5 }, { opacity: 0, transform: "translateY(-80%) scale(1.2)" }], 1050),
      ]); await s.exit(a);
    },
    async "piranha-plant"(s) {
      const { t } = s;
      const crack = s.prop("crack", t.x + t.w * .35, t.y, t.w * .3, t.h);
      await s.tween(crack, "crack-opens", [{ opacity: 0, transform: "scaleY(.05)" }, { opacity: 1, transform: "scaleY(1)" }], 420);
      const a = await s.enter("piranha-plant", "portal", { x: t.cx - t.h * .43, size: t.h * .86 });
      s.impact();
      const bites = [], contacts = ["4% 15%", "85% 7%", "60% 93%"];
      s.card.style.maskComposite = "intersect";
      for (let bite = 0; bite < 3; bite++) {
        const radius = bite === 2 ? "105%" : "47%";
        const mask = r => `radial-gradient(ellipse at ${contacts[bite]}, transparent ${r}, #000 calc(${r} + .8%))`;
        s.card.style.maskImage = [...bites, mask("var(--smash-bite)")].join(",");
        await Promise.all([
          s.tween(a, `bite-${bite}`, [{ transform: "none" }, { transform: `translateX(${bite === 1 ? 18 : -12}%) rotate(${bite === 1 ? 14 : -12}deg) scale(1.08,.90)`, offset: .4 }, { transform: "none" }], 280),
          s.tween(s.card, `missing-bite-${bite}`, [{ "--smash-bite": "0%", opacity: 1 }, { "--smash-bite": radius, opacity: bite === 2 ? 0 : 1 }], 280),
        ]);
        bites.push(mask(radius));
      }
      await s.exit(a, "down");
    },
    async yoshi(s) {
      const { t } = s, size = t.h * .66;
      const egg = s.prop("egg", t.x, t.y + t.h * .32, size, size);
      await s.route(egg, "egg-falls", [{ x: t.x, y: -size, rotate: -25 }, { x: t.x, y: t.y + t.h * .32, rotate: 15, offset: .75 }, { x: t.x, y: t.y + t.h * .25 }], 600);
      await s.tween(egg, "egg-opens", [{ transform: "none", opacity: 1 }, { transform: "scale(1.35,.7)", opacity: 0 }], 220);
      const a = await s.enter("yoshi", "portal", { size, x: t.x, duration: 230 });
      const mouth = s.hand(a), tip = { x: t.cx + t.w * .28, y: t.cy };
      const angle = aim(mouth, tip);
      const tongue = s.prop("tongue", mouth.x, mouth.y - size * .085, Math.hypot(tip.x - mouth.x, tip.y - mouth.y), size * .17);
      tongue.style.transformOrigin = "0% 50%";
      await s.tween(tongue, "tongue-extends", [{ transform: `rotate(${angle}deg) scaleX(.01)` }, { transform: `rotate(${angle}deg) scaleX(1)` }], 250);
      s.impact();
      await Promise.all([swallow(s, mouth), s.tween(tongue, "tongue-retracts", [{ transform: `rotate(${angle}deg) scaleX(1)` }, { transform: `rotate(${angle}deg) scaleX(.01)`, opacity: 0 }], 700)]);
      await s.exit(a);
    },
    async wario(s) {
      const { t } = s, size = t.h * .68;
      const ramp = s.prop('<path fill="#886046" stroke="#c39a60" stroke-width="3" d="M0 100L100 8V100Z"/>', t.x - t.w * .12, t.y + t.h * .67, t.w * .3, t.h * .3);
      const a = s.actor("wario", { size, x: t.x, y: t.y + t.h * .05 });
      const bike = s.prop("bike", t.x, t.y + t.h * .47, size * 1.25, size * .7);
      await Promise.all([s.route(a, "bike-approach", [{ x: -size, y: a._world.y }, { ...a._world }], 550), s.route(bike, "motorcycle-approach", [{ x: -size, y: bike._world.y }, { ...bike._world }], 550)]);
      await s.prepare();
      s.impact();
      const tracks = s.prop("tracks", t.x, t.y + t.h * .5, t.w, t.h * .35);
      await Promise.all([s.shatter({ duration: 1500 }), s.route(a, "ramp-jump", [{ ...a._world }, { x: t.x + t.w * .7, y: t.y - size * .15, rotate: -18, offset: .5 }, { x: t.x + t.w * 1.4, y: t.y, opacity: 0 }], 1600), s.route(bike, "bike-jump", [{ ...bike._world }, { x: t.x + t.w * .7, y: t.y + size * .3, rotate: -18, offset: .5 }, { x: t.x + t.w * 1.4, y: t.y + size * .6, opacity: 0 }], 1600), s.tween(tracks, "tire-marks", [{ opacity: .9 }, { opacity: 0 }], 1650)]);
      ramp.style.opacity = "0";
    },
    async "donkey-kong"(s) {
      const { t } = s, size = t.h * .7;
      const barrel = s.prop("barrel", t.cx - size / 2, t.y, size);
      await s.route(barrel, "barrel-launch", [{ x: t.cx - size / 2, y: -size, rotate: -100 }, { x: t.cx - size / 2, y: t.y + t.h * .08, rotate: 0 }], 500);
      await s.tween(barrel, "barrel-bursts", [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.4)", opacity: 0 }], 180);
      const a = await s.enter("donkey-kong", "above", { size: t.h * .9, x: t.cx - t.h * .45, duration: 350 });
      const fist = s.prop("fist", t.cx - size * .25, t.y, size * .7);
      await s.route(fist, "heavy-punch", [{ x: fist._world.x, y: t.y - size }, { x: fist._world.x, y: t.cy - size * .3 }], 220);
      s.impact(); await Promise.all([s.split("vertical", "#ffe1a3"), s.tween(a, "landing-shock", [{ transform: "scale(1.12,.8)" }, { transform: "scale(.96,1.05)" }, { transform: "none" }], 400)]);
      fist.style.opacity = "0"; await s.exit(a);
    },
    async "king-k-rool"(s) {
      const { t } = s, size = t.h * .5;
      const a = await s.enter("king-k-rool", "depth", { size, x: s.W * .55, y: s.H * .08 });
      const grip = s.hand(a), angle = aim(grip, { x: t.cx, y: t.cy });
      const cannon = s.prop("cannon", grip.x, grip.y - size * .31, size * .92, size * .62);
      cannon.style.transformOrigin = "0% 50%";
      cannon.style.transform = `rotate(${angle}deg)`;
      if (t.cx < grip.x) cannon.firstElementChild.style.transform = "scaleY(-1)";
      const radians = angle * Math.PI / 180;
      const muzzle = { x: grip.x + size*.88*Math.cos(radians), y: grip.y + size*.88*Math.sin(radians) };
      await s.wait(220, "aim-cannon");
      await shoot(s, "ball", muzzle, { x: t.cx - t.h * .4, y: t.cy - t.h * .4 }, { w: t.h * .8, duration: 650, startScale: .08, endScale: 1.2 });
      s.impact(); await Promise.all([s.tween(s.card, "card-toward-camera", [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(3.2) rotate(30deg)", opacity: 0 }], 500), s.burst(t.cx, t.cy, "#dbe2e8", t.h)]);
      cannon.style.opacity = "0"; await s.exit(a);
    },
    async link(s) {
      const { t } = s, a = s.actor("link", { x: t.cx - t.h * .36, size: t.h * .72 });
      const p = a._world;
      await s.route(a, "ascending-spin", [{ x: p.x - p.w * .3, y: s.H + p.h, rotate: -240 }, { x: p.x + p.w * .04, y: p.y - p.h * .13, rotate: -14, offset: .77 }, { ...p, rotate: 0 }], 700);
      await s.prepare();
      s.impact(); await s.split("diagonal", "#b5ffdf"); await s.exit(a, "up");
    },
    async zelda(s) {
      const { t } = s, a = await arriveFar(s, "zelda", { size: t.h * .65, x: s.W - t.h * .65 - 10, flip: true });
      const c = s.hand(a), orb = s.prop("sun", c.x - t.h * .15, c.y - t.h * .15, t.h * .3);
      await s.glow(orb, "#ffe8a0", 700);
      orb.style.opacity = "0";
      const arrow = '<path fill="#ffc664" d="M4 18L26 41H70L59 10L100 50L59 90L70 59H26L4 82L13 50Z"/><path fill="#fff8d6" d="M7 31L26 46H78L65 28L99 50L65 70L78 54H26L7 68L18 50Z"/>';
      await shoot(s, arrow, c, { x: t.cx - t.h * .25, y: t.cy - t.h * .06 }, { w: t.h * .65, h: t.h * .16, duration: 600 });
      s.impact(); await Promise.all([s.shatter(), s.burst(t.cx, t.cy, "#fff2bd", t.h * 1.3)]); await s.exit(a);
    },
    async "toon-link"(s) {
      const { t } = s, a = s.actor("toon-link", { size: t.h * .65, x: t.x + t.w * .12, y: t.y + t.h * .06 });
      const boat = s.prop("boat", t.x, t.y + t.h * .48, t.w * .6, t.h * .4);
      const wave = s.prop("wave", t.x, t.y + t.h * .43, t.w, t.h * .65);
      await Promise.all([s.route(a, "surf-from-below", [{ x: a._world.x, y: s.H }, { ...a._world }], 700), s.route(boat, "boat-rises", [{ x: boat._world.x, y: s.H }, { ...boat._world }], 700), s.route(wave, "wave-rises", [{ x: t.x, y: s.H }, { ...wave._world }], 700)]);
      await s.prepare();
      s.impact();
      const foam = s.prop("foam", t.x, t.y, t.w, t.h);
      await Promise.all([s.tween(s.card, "wash-into-foam", [{ opacity: 1, clipPath: "inset(0 0 0 0)" }, { opacity: 0, clipPath: "inset(0 0 100% 0)" }], 650), s.tween(a, "sword-spin", [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], 400), s.tween(foam, "foam-disperses", [{ transform: "scale(.2)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: .45 }, { transform: "scale(1.5)", opacity: 0 }], 700)]);
      await Promise.all([s.exit(a), s.tween(wave, "wave-fades", [{ opacity: 1 }, { opacity: 0 }], 280), s.tween(boat, "boat-fades", [{ opacity: 1 }, { opacity: 0 }], 280)]);
    },
    async ganondorf(s) {
      const { t } = s, size = t.h * .65;
      const portal = s.prop("portal", t.cx - size / 2, Math.max(0, t.y - size * .3), size, size * .5);
      await s.tween(portal, "dark-portal", [{ transform: "scale(.01)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 400);
      const fist = s.prop("fist", t.cx - size / 2, t.y, size);
      fist.style.filter = "drop-shadow(0 0 8px #ad66e6)";
      await s.route(fist, "portal-punch", [{ x: t.cx - size / 2, y: -size }, { x: t.cx - size / 2, y: t.cy - size / 2 }], 360);
      fist.style.opacity = "0";
      const a = s.actor("ganondorf", { size: t.h * .75, x: t.x + t.w * .03 });
      await s.prepare();
      s.impact();
      const crack = s.prop("crack", t.x, t.y, t.w, t.h);
      crack.style.filter = "drop-shadow(0 0 5px #b08bea)";
      await s.tween(s.card, "dark-cracks", [{ filter: "brightness(1)" }, { filter: "brightness(.3) sepia(1) hue-rotate(210deg)" }], 250);
      await Promise.all([s.shatter(), s.burst(t.cx, t.cy, "#c19bee", t.h)]);
      crack.style.opacity = "0"; portal.style.opacity = "0"; await s.exit(a);
    },
    async samus(s) {
      const { t } = s, a = await s.enter("samus", "depth", { size: t.h * .48, x: s.W * .61, y: s.H * .05 });
      const c = s.hand(a), orb = s.prop("orb", c.x-t.h*.125, c.y-t.h*.125, t.h * .25);
      await s.glow(orb, "#8bf6d1", 650); orb.style.opacity = "0";
      await shoot(s, "orb", c, { x: t.cx - t.h * .4, y: t.cy - t.h * .4 }, { w: t.h * .8, startScale: .1, endScale: 1.2, duration: 650 });
      s.impact(); await hole(s, "#b1f9d4"); await s.exit(a);
    },
    async "zero-suit-samus"(s) {
      const { t } = s, a = s.actor("zero-suit-samus", { size: t.h * .75, x: t.x + t.w * .05, y: t.y + t.h * .05 });
      const p = a._world;
      const rope = s.prop("rope", p.x + p.w * .45, 0, p.w * .08, p.y + p.h * .2);
      await s.route(a, "rope-descent", [{ x: p.x, y: -p.h, rotate: -15 }, { ...p }], 600);
      await s.prepare();
      const grip = s.hand(a), target = { x: t.x + t.w*.91, y: t.y + t.h*.23 };
      const angle = aim(grip, target);
      const whip = s.prop('<path fill="none" stroke="#3e91ff" stroke-width="8" d="M0 50Q45 5 72 62T100 50"/><path fill="none" stroke="#c8fbff" stroke-width="2.5" d="M0 50Q45 5 72 62T100 50"/>', grip.x, grip.y - t.h*.16, Math.hypot(target.x-grip.x,target.y-grip.y), t.h*.32);
      whip.style.transformOrigin = "0% 50%";
      await s.tween(whip, "whip-hooks-frame", [{ transform: `rotate(${angle}deg) scaleX(.02)` }, { transform: `rotate(${angle}deg) scaleX(1)` }], 250);
      s.impact();
      await Promise.all([s.route(s.card, "frame-pulled-up", [{ ...s.card._world }, { x: t.x + t.w * .1, y: -t.h, rotate: 35, opacity: 0 }], 600), s.tween(a, "hanging-kick", [{ transform: "rotate(0deg)" }, { transform: "rotate(-65deg)", offset: .4 }, { transform: "rotate(0deg)" }], 500)]);
      whip.style.opacity = "0"; rope.style.opacity = "0"; await s.exit(a, "up");
    },

  };

  Object.assign(sequences, {
    kirby(s) { return KirbyReveal.play(s); },
    async dedede(s) {
      const { t } = s, a = await s.enter("dedede", "diagonal", { size: t.h * .85, x: t.x + t.w * .15 });
      const hammer = s.prop("hammer", t.cx - t.h * .25, t.y - t.h * .3, t.h * .65, t.h * .9);
      await s.route(hammer, "hammer-down", [{ x: hammer._world.x, y: -t.h, rotate: -45 }, { x: t.cx - t.h * .25, y: t.y + t.h * .15, rotate: 10 }], 280);
      s.impact();
      await s.tween(s.card, "flatten-sign", [{ transform: "none" }, { transform: "translateY(43%) scaleY(.08)" }], 240);
      await s.tween(s.card, "pancake-slides-away", [{ transform: "translateY(43%) scaleY(.08)", opacity: 1 }, { transform: "translate(-150%,43%) scaleY(.08)", opacity: 0 }], 450);
      hammer.style.opacity = "0"; await s.exit(a);
    },
    async fox(s) {
      const { t } = s, a = await arriveFar(s, "fox", { size: t.h * .45 });
      const c = s.hand(a);
      for (let i = 0; i < 3; i++) {
        const point = { x: t.x + t.w * (.25 + i * .22), y: t.y + t.h * (.28 + i * .15) };
        await shoot(s, "bolt", c, point, { w: t.h * .56, h: t.h * .085, duration: 260, name: `blaster-${i}` });
        if (i === 0) s.impact();
        const crack = s.prop("crack", point.x - t.h * .17, point.y - t.h * .2, t.h * .35, t.h * .4);
        crack.style.filter = "drop-shadow(0 0 3px #f6d18d)";
        if (i < 2) await s.tween(s.card, `blaster-shock-${i}`, [{ transform: "translateX(-2%)" }, { transform: "translateX(2%)" }, { transform: "none" }], 110);
      }
      await s.shatter(); await s.exit(a);
    },
    async ness(s) {
      const { t } = s, a = await s.enter("ness", "below", { size: t.h * .65, x: t.x - t.h * .05 });
      const c = s.hand(a), w = t.h * .2;
      const thunder = s.prop("orb", c.x, c.y, w);
      s.phase("attack");
      await s.route(thunder, "pk-thunder-loop", [
        c, { x: t.x + t.w, y: t.y + t.h, offset: .2 }, { x: t.x + t.w, y: t.y - t.h * .3, offset: .45 },
        { x: t.x - w, y: t.y - t.h * .3, offset: .65 }, { x: t.cx - w / 2, y: t.y - t.h * .5, offset: .8 }, { x: t.cx - w / 2, y: t.cy - w / 2 },
      ], 1050, { easing: "linear" });
      thunder.style.opacity = "0"; s.impact();
      const bolt = s.prop("lightning", t.cx - t.w * .13, t.y - t.h * .2, t.w * .26, t.h * .8);
      await Promise.all([s.shatter(), s.burst(t.cx, t.cy, "#c3e4ff", t.h)]);
      bolt.style.opacity = "0"; await s.exit(a);
    },
    async pikachu(s) {
      const { t } = s, cloud = s.prop("cloud", t.cx - t.h * .45, Math.max(0, t.y - t.h * .4), t.h * .9, t.h * .55);
      await s.route(cloud, "storm-cloud-arrives", [{ x: cloud._world.x, y: -t.h }, { ...cloud._world }], 450);
      const a = await s.enter("pikachu", "above", { x: t.cx - t.h * .3, size: t.h * .6, duration: 330 });
      const lightning = s.prop("lightning", t.cx - t.h * .18, Math.max(0, t.y - t.h * .3), t.h * .36, t.h * 1.15);
      lightning.style.transformOrigin = "50% 0%";
      await s.tween(lightning, "thunder-strike", [{ transform: "scaleY(.01)", opacity: 0 }, { transform: "scaleY(1)", opacity: 1 }], 250);
      s.impact(); await Promise.all([s.shatter({ cols: 5 }), s.burst(t.cx, t.cy, "#fff6a8", t.h)]);
      cloud.style.opacity = "0"; lightning.style.opacity = "0"; await s.exit(a);
    },
    async charizard(s) {
      const { t } = s, a = await s.enter("charizard", "diagonal", { size: t.h * .9, x: t.cx - t.h * .45 });
      const p = a._world;
      s.phase("attack");
      await Promise.all([s.route(a, "grab-and-lift", [{ ...p }, { x: p.x, y: -p.h }], 500), s.route(s.card, "lift-sign", [{ ...s.card._world }, { x: t.x, y: -t.h, rotate: -12 }], 500)]);
      a.style.opacity = "0";
      await s.route(s.card, "seismic-drop", [{ x: t.x, y: -t.h, rotate: -12 }, { x: t.x, y: t.y, rotate: 360 }], 1480, { easing: "ease-in" });
      s.impact();
      await Promise.all([s.shatter({ rows: 2 }), s.burst(t.cx, t.cy, "#ffd292", t.h),
        s.route(a, "winged-landing", [{ x:p.x, y:-p.h, rotate:14 }, { x:p.x, y:p.y }], 530)]);
      await s.exit(a, "up");
    },
    async lucina(s) {
      const { t } = s, a = s.actor("lucina", { size: t.h * .82, x: t.cx - t.h * .41 });
      a.style.zIndex = "0";
      await s.tween(a, "silhouette-behind-sign", [{ opacity: 0, filter: "brightness(.25)" }, { opacity: .8, filter: "brightness(.4)" }], 450);
      await s.prepare();
      const line = s.prop('<path stroke="#d8f2ff" stroke-width="4" d="M0 50H100"/>', t.x, t.cy - t.h * .1, t.w, t.h * .2);
      await s.tween(line, "horizontal-sword-flash", [{ transform: "scaleX(.01)", opacity: 0 }, { transform: "scaleX(1.2)", opacity: 1 }], 220);
      s.impact(); a.style.zIndex = "4"; a.style.filter = ""; a.style.opacity = "1";
      await s.split("horizontal", "#d2edff"); line.style.opacity = "0"; await s.exit(a);
    },
    async ike(s) {
      const { t } = s, a = await s.enter("ike", "above", { size: t.h * .95, x: t.x + t.w * .05, duration: 650 });
      s.impact();
      const stones = [-1, 1].map((side, i) => {
        const stone = s.prop("stone", t.cx + side * t.w * .1 - t.h * .15, t.y + t.h * .7, t.h * .4, t.h * .5);
        return s.route(stone, `stone-wave-${i}`, [{ ...stone._world, scale: .1 }, { x: stone._world.x + side * t.w * .35, y: t.y + t.h * .25, scale: 1, offset: .5 }, { x: stone._world.x + side * t.w * .5, y: t.y + t.h, opacity: 0, rotate: side * 40 }], 650);
      });
      await Promise.all([s.tween(s.card, "shockwave-launch", [{ transform: "none", opacity: 1 }, { transform: "perspective(600px) rotateX(-40deg) scale(1.45)", opacity: .9, offset: .4 }, { transform: "perspective(600px) rotateX(-90deg) scale(2)", opacity: 0 }], 650), ...stones, s.burst(t.cx, t.y + t.h, "#e7d2a6", t.h)]);
      await s.exit(a);
    },
    async "wii-fit"(s) {
      const { t } = s, a = await s.enter("wii-fit", "depth", { size: t.h * .52, x: s.W * .56, y: s.H * .08 });
      const p = a._world, platform = s.prop('<ellipse fill="#b2d8dd" stroke="#568b95" stroke-width="3" cx="50" cy="50" rx="48" ry="25"/>', p.x - p.w * .2, p.y + p.h * .85, p.w * 1.4, p.h * .2);
      const c = s.hand(a), sun = s.prop("sun", c.x - t.h * .15, c.y - t.h * .15, t.h * .3);
      await s.glow(sun, "#fff0a3", 650);
      s.phase("attack");
      await s.route(sun, "sun-salutation", [{ ...sun._world, scale: .5 }, { x: t.cx - t.h * .4, y: t.cy - t.h * .4, scale: 1.3 }], 650);
      s.impact(); sun.style.opacity = "0";
      await hole(s, "#fff0a0", 650); platform.style.opacity = "0"; await s.exit(a);
    },
    async snake(s) {
      const { t } = s, a = s.actor("snake", { size: t.h * .75, x: t.x + t.w * .05 });
      const p = a._world, rope = s.prop("rope", p.x + p.w * .4, 0, p.w * .06, p.y + p.h * .3);
      await s.route(a, "rappel-down", [{ x: p.x, y: -p.h }, { ...p }], 600);
      await s.prepare();
      const c4 = s.prop("c4", t.cx - t.h * .18, t.cy - t.h * .18, t.h * .36);
      await s.tween(c4, "plant-c4", [{ transform: "scale(.01)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 250);
      s.phase("attack");
      const perch = { x: Math.max(2, p.x - p.w*.65), y: Math.max(2, p.y - p.h*.82) };
      await s.route(a, "rappel-retreat", [{ ...p }, perch], 450);
      rope.style.opacity = "0";
      await s.tween(c4, "remote-detonation-countdown", [{ filter: "brightness(1)" }, { filter: "brightness(2)" }], 1250);
      s.impact(); c4.style.opacity = "0";
      await Promise.all([s.shatter(), s.burst(t.cx, t.cy, "#ffd195", t.h * 1.4)]);
      await s.exit(a, "up");
    },
    async sonic(s) {
      const { t } = s, size = t.h * .76;
      const runner = s.prop("run-sonic", s.W - size*1.75, t.cy-size*.75, size*1.5);
      await s.route(runner, "sonic-run-up", [{ x: s.W, y: runner._world.y }, { ...runner._world }], 290);
      runner.style.opacity = "0";
      const ball = s.prop("spin-sonic", s.W, t.cy - size / 2, size);
      s.phase("attack");
      await s.route(ball, "spin-dash-orbit", [{ x: runner._world.x + size*.25, y: t.cy - size / 2 }, { x: t.x - size * .5, y: t.y - size * .4, rotate: 180, offset: .3 }, { x: t.x + t.w, y: t.y - size * .4, rotate: 360, offset: .5 }, { x: t.x + t.w, y: t.y + t.h - size * .3, rotate: 540, offset: .7 }, { x: t.x - size * .5, y: t.y + t.h - size * .3, rotate: 720, offset: .85 }, { x: t.cx - size / 2, y: t.cy - size / 2, rotate: 900 }], 2400, { easing: "linear" });
      s.impact(); ball.style.opacity = "0";
      const a = s.actor("sonic", { size: t.h * .75, x: t.cx - t.h * .3 });
      const speech = s.caption("Todos mis juegos son una verga-chan!!!!!!");
      const speechDuration = 3800, fadeOffset = 180 / speechDuration;
      await Promise.all([
        s.shatter(), s.burst(t.cx, t.cy, "#a9ddff", t.h),
        s.tween(speech, "sonic-speech", [{ opacity: 0, transform: "scale(.85)" }, { opacity: 1, transform: "scale(1)", offset: fadeOffset }, { opacity: 1, transform: "scale(1)", offset: 1 - fadeOffset }, { opacity: 0, transform: "scale(.96)" }], speechDuration, { easing: "linear" }),
      ]); await s.exit(a, "right");
    },
    async "mega-man"(s) {
      const { t } = s, a = await arriveFar(s, "mega-man", { size: t.h * .48 });
      const c = s.hand(a), orb = s.prop("orb", c.x-t.h*.1, c.y-t.h*.1, t.h * .2);
      await s.glow(orb, "#9cddff", 600); orb.style.opacity = "0";
      await shoot(s, "orb", c, { x: t.cx - t.h * .3, y: t.cy - t.h * .3 }, { w: t.h * .6, duration: 550 });
      s.impact(); await hole(s, "#9cdcff", 320);
      await s.shatter({ cols: 6, rows: 4, scatter: 15, duration: 500 }); await s.exit(a);
    },
    async ryu(s) {
      const { t } = s, size = t.h * .75;
      const dojo = s.prop("dojo", t.x, t.y + t.h * .12, size, size);
      await s.route(dojo, "dojo-from-below", [{ x: t.x, y: s.H }, { ...dojo._world }], 450);
      await s.tween(dojo, "dojo-doors-open", [{ transform: "scaleX(1)", opacity: 1 }, { transform: "scaleX(.05)", opacity: 0 }], 300);
      const a = await s.enter("ryu", "below", { size, x: t.x, duration: 350 });
      const c = s.hand(a), charge = s.prop("orb", c.x-t.h*.15, c.y-t.h*.15, t.h * .3);
      await s.glow(charge, "#a1edff", 450); charge.style.opacity = "0";
      await shoot(s, "orb", c, { x: t.cx, y: t.cy - t.h * .2 }, { w: t.h * .45, duration: 360 });
      s.impact(); await Promise.all([s.split("vertical", "#a6edff"), s.burst(t.cx, t.cy, "#b3f1ff", t.h)]); await s.exit(a);
    },
    async ken(s) {
      const { t } = s, a = s.actor("ken", { size: t.h * .75, x: t.cx - t.h * .35 });
      const p = a._world;
      const fire = s.prop("rising-flame", t.cx - t.h * .32, t.y, t.h * .64, t.h);
      fire.style.transformOrigin = "50% 100%";
      fire.style.opacity = "0";
      const crouch = { x: p.x, y: Math.min(s.H-p.h*1.11, t.cy - p.h*.24) };
      await s.route(a, "ken-steps-in", [{ x: p.x, y: s.H + p.h }, crouch], 420);
      await s.prepare();
      const top = Math.max(p.h*.14, t.y - p.h*.2);
      await Promise.all([s.route(a, "shoryuken-from-below", [crouch, { x: p.x, y: top, rotate: 7 }], 320),
        s.tween(fire, "rising-flame", [{ transform: "scaleY(.01)", opacity: 0 }, { transform: "scaleY(1)", opacity: 1 }], 320)]);
      s.impact();
      await Promise.all([s.route(s.card, "uppercut-rips-sign", [{ ...s.card._world }, { x: t.x, y: -t.h, rotate: -40, opacity: 0 }], 1450), s.burst(t.cx, t.cy, "#ffe49b", t.h), s.exit(a, "up"), s.tween(fire, "flame-fades", [{ opacity: 1 }, { opacity: 0 }], 1450)]);
    },
    async banjo(s) {
      const { t } = s, spring = s.prop("spring", t.cx - t.h * .2, t.y + t.h * .55, t.h * .4, t.h * .45);
      await s.tween(spring, "spring-compresses", [{ transform: "scaleY(.3)" }, { transform: "scaleY(1.1)" }], 320);
      const a = s.actor("banjo", { size: t.h * .75, x: t.cx - t.h * .38 });
      await s.route(a, "spring-jump", [{ x: a._world.x, y: s.H, rotate: -15 }, { x: a._world.x, y: t.y + t.h * .03, rotate: 8 }], 600);
      await s.prepare();
      s.impact(); s.hide();
      const pieces = Array.from({ length: 9 }, (_, i) => {
        const row = Math.floor(i / 3), col = i % 3;
        const piece = s.prop("puzzle", t.x + col * t.w / 3, t.y + row * t.h / 3, t.w / 3, t.h / 3);
        return s.route(piece, `jigsaw-${i}`, [{ ...piece._world }, { x: piece._world.x + (col - 1) * t.w * .2, y: t.y + t.h * 1.8, rotate: (i - 4) * 25, opacity: 0 }], 650, { delay: i * 25 });
      });
      await Promise.all(pieces); spring.style.opacity = "0"; await s.exit(a);
    },
  });
  Object.assign(sequences, {
    async "little-mac"(s) {
      const { t } = s, size = t.h * .78;
      const ropes = s.prop('<g fill="none" stroke-width="4"><path stroke="#ef7770" d="M2 20H98M2 50H98M2 80H98"/><path stroke="#ccd9e1" d="M5 0V100M95 0V100"/></g>', t.x - t.w * .05, t.y + t.h * .55, t.w * 1.1, t.h * .4);
      await s.route(ropes, "ring-rises", [{ x: ropes._world.x, y: s.H }, { ...ropes._world }], 350);
      const a = await s.enter("little-mac", "below", { size, x: t.x + t.w * .03, duration: 480 });
      for (let i = 0; i < 3; i++) {
        const glove = s.prop('<path fill="#50b86b" stroke="#276846" stroke-width="5" d="M12 30Q10 5 43 9Q78 0 88 30V65L70 91H25L10 65Z"/><path fill="#e7e2c4" d="M20 66H76V80H20Z"/>', t.x + t.w * .3, t.y + t.h * .2, size * .6, size * .6);
        await s.route(glove, `boxing-hit-${i}`, [{ x: a._world.x + size * .3, y: a._world.y + size * .3, scale: .4 }, { x: t.cx - size * .25, y: t.cy - size * .3, scale: 1 }], 200);
        if (i === 0) s.impact();
        await s.tween(s.card, `boxing-shock-${i}`, [{ transform: "translateX(-3%)" }, { transform: "translateX(3%)" }, { transform: "none" }], 100);
        glove.style.opacity = "0";
      }
      await Promise.all([hole(s, "#a9edb3", 350), s.burst(t.cx, t.cy, "#daf6bb", t.h * .8)]);
      ropes.style.opacity = "0"; await s.exit(a, "down");
    },
    async olimar(s) {
      const { t } = s, size = t.h * .6;
      const a = await s.enter("olimar", "right", { size, x: t.x + t.w * .76, duration: 700 });
      const pikmin = Array.from({ length: 4 }, (_, i) => {
        const kind = ["red-pikmin", "blue-pikmin", "yellow-pikmin", "red-pikmin"][i];
        const x = t.x + (i % 2 ? .82 : .04) * t.w, y = t.y + (i < 2 ? .1 : .78) * t.h;
        const node = s.prop(kind, x, y, t.h * .38, t.h * .46);
        return node;
      });
      await Promise.all(pikmin.map((node, i) => s.route(node, `pikmin-arrives-${i}`, [{ x: s.W + node._world.w, y: node._world.y }, { ...node._world }], 550 + i * 60)));
      s.impact();
      await Promise.all([
        s.route(s.card, "pikmin-lift-and-carry", [{ ...s.card._world }, { x: t.x, y: t.y - t.h * .13, rotate: -4, offset: .22 }, { x: s.W + t.w, y: t.y - t.h * .13, rotate: 4 }], 2000, { easing: "linear" }),
        ...pikmin.map((node, i) => s.route(node, `pikmin-carries-${i}`, [{ ...node._world }, { x: node._world.x, y: node._world.y - t.h * .13, offset: .22 }, { x: s.W + t.w + node._world.x - t.x, y: node._world.y - t.h * .13 }], 2000, { easing: "linear" })),
        s.route(a, "olimar-leads", [{ ...a._world }, { x: s.W + size, y: a._world.y }], 2000, { easing: "linear" }),
      ]);
    },
    async "game-watch"(s) {
      const { t } = s, size = t.h * .72;
      const a = s.actor("game-watch", { size, x: t.x + t.w * .08 });
      const p = a._world;
      const parachute = s.prop('<path fill="#303946" stroke="#d6e3df" stroke-width="2" d="M1 40Q50 -10 99 40Q75 25 65 40Q48 23 34 40Q17 25 1 40Z"/><path stroke="#cddcda" stroke-width="2" fill="none" d="M1 40L43 97M99 40L58 97M34 40L43 97M65 40L58 97"/>', p.x - size * .2, p.y - size * .75, size * 1.3, size * .8);
      await Promise.all([s.route(a, "parachute-descent", [{ x: p.x, y: -size }, { ...p }], 850), s.route(parachute, "parachute-canopy", [{ x: parachute._world.x, y: -size * 1.8 }, { ...parachute._world }], 850)]);
      await s.prepare();
      parachute.style.opacity = "0";
      const nine = s.prop('<rect fill="#333c47" stroke="#e0e7df" stroke-width="2" x="7" y="3" width="86" height="74"/><text x="50" y="64" fill="#fff4bf" font-family="monospace" font-size="64" font-weight="bold" text-anchor="middle">9</text><path stroke="#c2cbc5" stroke-width="8" d="M50 77V100"/>', t.cx - size * .15, t.y, size * .65, size * .8);
      await s.tween(nine, "judge-nine", [{ transform: "rotate(-65deg) scale(.6)" }, { transform: "rotate(8deg) scale(1.15)" }], 300);
      s.impact(); await s.shatter({ rows: 2, cols: 4 }); nine.style.opacity = "0"; await s.exit(a);
    },
    async inkling(s) {
      const { t } = s, size = t.h * .75;
      const ink = s.prop("ink", t.x, t.y, t.w, t.h);
      await s.tween(ink, "ink-puddle", [{ transform: "scale(.01)", opacity: 0 }, { transform: "scale(.75)", opacity: 1 }], 420);
      const a = await s.enter("inkling", "portal", { size, x: t.x, duration: 300 });
      s.impact();
      await s.tween(ink, "ink-coats-sign", [{ transform: "scale(.75)", opacity: .9 }, { transform: "scale(1.3)", opacity: 1 }], 300);
      const roller = s.prop("roller", t.x, t.y, t.w, t.h * .75);
      await Promise.all([
        s.route(roller, "roller-rolls-down", [{ x: t.x, y: t.y - t.h * .1 }, { x: t.x, y: t.y + t.h * .9 }], 750),
        s.tween(s.card, "roll-up-sign", [{ transform: "none", opacity: 1 }, { transform: "perspective(600px) rotateX(-70deg) translateY(40%) scaleY(.1)", opacity: 0 }], 750),
        s.tween(ink, "ink-rolls-away", [{ clipPath: "inset(0 0 0 0)", opacity: 1 }, { clipPath: "inset(100% 0 0 0)", opacity: 0 }], 750),
      ]); roller.style.opacity = "0"; await s.exit(a);
    },
    async shulk(s) {
      const { t } = s, size = t.h * .82;
      const ghost = s.actor("shulk", { size, x: t.x + t.w * .04 });
      ghost.style.opacity = ".25"; ghost.style.filter = "brightness(1.7) hue-rotate(30deg)";
      const crack = s.prop("crack", t.x, t.y, t.w, t.h);
      crack.style.filter = "drop-shadow(0 0 5px #98d9ff)";
      await s.tween(crack, "future-vision", [{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: .15, offset: .65 }, { opacity: .8 }], 650);
      const a = await s.enter("shulk", "depth", { size, x: ghost._world.x });
      ghost.style.opacity = "0";
      const blade = s.prop('<path fill="#ec6268" d="M34 88L38 7L51 0L65 8L61 78Z"/><circle cx="49" cy="76" r="19" fill="#d9475c"/><circle cx="49" cy="76" r="11" fill="#98e9f7"/>', t.cx - size * .2, t.y, size * .5, size);
      await s.tween(blade, "monado-cut", [{ transform: "rotate(-75deg)" }, { transform: "rotate(70deg)" }], 280);
      s.impact(); await s.split("diagonal", "#8de7f4"); crack.style.opacity = "0"; blade.style.opacity = "0"; await s.exit(a);
    },
    async lucario(s) {
      const { t } = s, a = await s.enter("lucario", "depth", { size: t.h * .62, x: s.W * .57, y: s.H * .1 });
      const c = s.hand(a), orb = s.prop("orb", c.x - t.h * .16, c.y - t.h * .16, t.h * .32);
      await Promise.all([s.glow(a, "#78cfff", 650), s.glow(orb, "#b6edff", 650)]);
      orb.style.opacity = "0";
      await shoot(s, "orb", c, { x: t.cx - t.h * .4, y: t.cy - t.h * .4 }, { w: t.h * .8, startScale: .15, endScale: 1.3, duration: 750 });
      s.impact(); await Promise.all([s.shatter({ rows: 3, cols: 4 }), s.burst(t.cx, t.cy, "#9fdfff", t.h * 1.4)]); await s.exit(a);
    },
    async mewtwo(s) {
      const { t } = s, size = t.h * .85;
      const portal = s.prop("portal", t.x, t.y, t.w, t.h);
      await s.tween(portal, "teleport-behind-frame", [{ transform: "scale(.01)", opacity: 0 }, { transform: "scale(1)", opacity: .8 }], 400);
      const a = await s.enter("mewtwo", "portal", { size, x: t.x + t.w * .05, duration: 300 });
      portal.style.opacity = "0";
      await s.tween(s.card, "psychic-levitation", [{ transform: "none" }, { transform: "translateY(-20%) rotate(-8deg)" }, { transform: "translateY(-15%) rotate(7deg)" }], 600);
      s.impact();
      await s.tween(s.card, "psychic-compression", [{ transform: "translateY(-15%) rotate(7deg)", opacity: 1 }, { transform: "scale(.02) rotate(360deg)", opacity: 0 }], 500);
      const orb = s.prop('<circle fill="#9d6bcb" stroke="#dfb3ff" stroke-width="4" cx="50" cy="50" r="44"/><path fill="none" stroke="#e8c9ff" stroke-width="3" d="M20 55Q50 0 80 55Q50 100 20 55Z"/>', t.cx - t.h * .2, t.cy - t.h * .2, t.h * .4);
      await s.route(orb, "throw-into-depth", [{ ...orb._world }, { x: s.W * .52, y: s.H * .08, scale: .01, opacity: 0 }], 650);
      await s.exit(a);
    },
    async lucas(s) {
      const { t } = s, a = await s.enter("lucas", "below", { size: t.h * .64, x: t.x });
      const ice = s.prop("ice", t.x, t.y, t.w, t.h);
      ice.style.transformOrigin = "50% 100%";
      await Promise.all([s.tween(ice, "pk-freeze-grows", [{ transform: "scaleY(.01)", opacity: 0 }, { transform: "scaleY(1)", opacity: 1 }], 650), s.tween(s.card, "freeze-sign", [{ filter: "none" }, { filter: "hue-rotate(135deg) saturate(.65) brightness(1.3)" }], 650)]);
      s.impact();
      await Promise.all([s.shatter({ rows: 3, cols: 4 }), s.tween(ice, "ice-shatters", [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.5)", opacity: 0 }], 500), s.burst(t.cx, t.cy, "#c6f6ff", t.h)]);
      await s.exit(a);
    },
    async "diddy-kong"(s) {
      const { t } = s, size = t.h * .72;
      const a = s.actor("diddy-kong", { size, x: t.x + t.w * .12, y: t.y, flip: true });
      await s.route(a, "rocket-barrel-flyby", [{ x: s.W + size, y: a._world.y - size * .3, rotate: 15 }, { ...a._world }], 750);
      await s.prepare();
      const banana = s.prop("banana", t.cx - t.h * .13, t.y + t.h * .7, t.h * .26, t.h * .3);
      await s.route(banana, "banana-drops-under-sign", [{ x: a._world.x + size * .3, y: a._world.y + size * .5, rotate: -30 }, { ...banana._world, rotate: 20 }], 400);
      s.impact();
      await Promise.all([s.route(s.card, "banana-slip", [{ ...s.card._world }, { x: t.x + t.w * .3, y: t.y + t.h * .13, rotate: 35, offset: .3 }, { x: s.W + t.w, y: t.y + t.h * .8, rotate: 140, opacity: 0 }], 1700), s.route(a, "rocket-exit", [{ ...a._world }, { x: -size, y: a._world.y - size * .4, opacity: 0 }], 1700)]);
      banana.style.opacity = "0";
    },
    async peach(s) {
      const { t } = s, size = t.h * .82;
      const a = s.actor("peach", { size, x: t.x, y: t.y + t.h * .12 });
      const p = a._world;
      const parasol = s.prop("parasol", p.x - size * .05, p.y - size * .45, size * 1.1, size * .65);
      await Promise.all([s.route(a, "parasol-float", [{ x: p.x, y: -size }, { ...p }], 950, { easing: "linear" }), s.route(parasol, "parasol-descent", [{ x: parasol._world.x, y: -size * 1.5 }, { ...parasol._world }], 950, { easing: "linear" })]);
      await s.prepare();
      const turnip = s.prop("turnip", t.cx - t.h * .3, t.y, t.h * .6);
      await s.route(turnip, "giant-turnip-drops", [{ x: turnip._world.x, y: -t.h, rotate: -25 }, { x: turnip._world.x, y: t.cy - t.h * .3, rotate: 15 }], 500);
      s.impact();
      await Promise.all([s.shatter({ rows: 2, cols: 3 }), s.burst(t.cx, t.cy, "#f9c6da", t.h * 1.2)]);
      turnip.style.opacity = "0"; parasol.style.opacity = "0"; await s.exit(a, "up");
    },
    async rosalina(s) {
      const { t } = s, a = await s.enter("rosalina", "depth", { size: t.h * .82, x: t.x });
      const luma = s.prop("luma", t.cx, t.cy, t.h * .3);
      await s.route(luma, "luma-orbits-frame", [{ x: t.x, y: t.y + t.h }, { x: t.x + t.w, y: t.y + t.h, offset: .25 }, { x: t.x + t.w, y: t.y - t.h * .2, offset: .5 }, { x: t.x, y: t.y - t.h * .2, offset: .75 }, { x: t.cx, y: t.cy }], 1000, { easing: "linear" });
      s.impact();
      const galaxy = s.prop('<ellipse cx="50" cy="50" rx="46" ry="22" fill="#5774bd88" stroke="#b7d9f5" stroke-width="3"/><ellipse cx="50" cy="50" rx="28" ry="14" fill="#8e82d5bb"/><circle cx="50" cy="50" r="7" fill="#fff6b9"/><path stroke="#ede7ff" stroke-width="2" fill="none" d="M15 50Q50 3 82 50Q50 91 23 48Q50 24 69 50"/>', t.x, t.y, t.w, t.h);
      await Promise.all([s.tween(s.card, "sign-into-galaxy", [{ transform: "none", opacity: 1 }, { transform: "rotate(540deg) scale(.01)", opacity: 0 }], 900), s.tween(galaxy, "galaxy-closes", [{ transform: "scale(.2)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: .3 }, { transform: "scale(.05)", opacity: 0 }], 1000)]);
      luma.style.opacity = "0"; await s.exit(a);
    },
    async sora(s) {
      const { t } = s, size = t.h * .8;
      const portal = s.prop('<path fill="#fff1af" stroke="#e4bd66" stroke-width="3" d="M31 45A25 25 0 1 1 69 45L83 97H17Z"/><path fill="#6c8eb9" d="M39 43A17 17 0 1 1 61 43L70 86H30Z"/>', t.cx - size / 2, Math.max(0, t.y - size * .35), size, size);
      await s.tween(portal, "keyhole-portal", [{ transform: "scale(.01)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 450);
      const a = await s.enter("sora", "portal", { size, x: t.x + t.w * .05, duration: 450 });
      const key = s.prop("keyblade", t.x + t.w * .35, t.y + t.h * .2, t.h * .35, t.h * .6);
      await s.tween(key, "keyblade-unlocks", [{ transform: "rotate(-45deg)" }, { transform: "rotate(20deg)" }], 280);
      s.impact(); s.card.style.transformOrigin = "0% 50%";
      await Promise.all([s.tween(s.card, "door-opens-to-light", [{ transform: "perspective(600px) rotateY(0deg)", opacity: 1 }, { transform: "perspective(600px) rotateY(-110deg)", opacity: 0 }], 750), s.burst(t.cx, t.cy, "#fff4bd", t.h * 1.4)]);
      portal.style.opacity = "0"; key.style.opacity = "0"; await s.exit(a, "up");
    },
    async terry(s) {
      const { t } = s, size = t.h * .65;
      const a = await arriveFar(s, "terry", { size, x: 8, y: s.H - size - 12, flip: false });
      await s.tween(a, "power-wave-punch", [{ transform: "none" }, { transform: "rotate(16deg) translateY(8%)" }, { transform: "none" }], 350);
      const wave = s.prop("rising-flame", a._world.x + size * .5, s.H - t.h * .3, t.h * .55, t.h * .3);
      s.phase("attack");
      await s.route(wave, "power-wave-travels-floor", [{ ...wave._world }, { x: t.cx - t.h * .25, y: s.H - t.h * .3, offset: .6 }, { x: t.cx - t.h * .25, y: t.cy - t.h * .15 }], 1000, { easing: "linear" });
      s.impact(); wave.style.opacity = "0";
      await Promise.all([s.shatter(), s.burst(t.cx, t.cy, "#ffda88", t.h)]); await s.exit(a);
    },
    async simon(s) {
      const { t } = s, size = t.h * .75;
      const ledge = s.prop("ledge", 8, Math.max(0, t.y + t.h * .75), size * 1.2, size * .4);
      const a = await s.enter("simon", "left", { size, x: 10, y: Math.max(2, ledge._world.y - size * .9), duration: 650 });
      const from = s.hand(a), to = { x: t.x + t.w * .15, y: t.y + t.h * .1 };
      const dx = to.x - from.x, dy = to.y - from.y, angle = Math.atan2(dy, dx) * 180 / Math.PI;
      const chain = s.prop('<path stroke="#d9e0df" stroke-width="9" stroke-dasharray="6 3" d="M0 50H100"/><path stroke="#8a6145" stroke-width="12" d="M0 50H12"/>', from.x, from.y - 4, Math.max(20, Math.hypot(dx, dy)), 8);
      chain.style.transformOrigin = "0% 50%";
      await s.tween(chain, "whip-hooks-frame", [{ transform: `rotate(${angle}deg) scaleX(.01)` }, { transform: `rotate(${angle}deg) scaleX(1)` }], 350);
      s.impact();
      await Promise.all([s.route(s.card, "whip-pulls-sign", [{ ...s.card._world }, { x: -t.w, y: t.y - t.h * .2, rotate: -25, opacity: 0 }], 650), s.tween(chain, "whip-retracts", [{ transform: `rotate(${angle}deg) scaleX(1)`, opacity: 1 }, { transform: `rotate(${angle}deg) scaleX(.01)`, opacity: 0 }], 650)]);
      ledge.style.opacity = "0"; await s.exit(a);
    },
  });
  // Después de la descripción se declaran las hojas de accesorios usadas por la secuencia.
  const definitions = [
    ["mario", "Mario", "Desde abajo", "Salta desde debajo de la escena y rompe el bloque con monedas.", "props.webp"],
    ["luigi", "Luigi", "Tubería desde el suelo", "Sale de una tubería y aspira el cartel con su aspiradora.", "props.webp"],
    ["bowser", "Bowser", "Desde el extremo opuesto", "Lanza una llamarada larga y consume el cartel desde lejos.", "props.webp", "magic.webp"],
    ["piranha-plant", "Planta Piraña", "Desde dentro del cartel", "Abre una grieta y se come el marco a mordiscos."],
    ["yoshi", "Yoshi", "Huevo desde arriba", "Sale del huevo y se traga el cartel con su lengua.", "props.webp"],
    ["wario", "Wario", "Desde la izquierda, por una rampa", "Atraviesa el cartel en moto y deja marcas de neumático.", "props.webp"],
    ["donkey-kong", "Donkey Kong", "Barril cañón desde arriba", "Sale del barril y parte el cuadro de un puñetazo.", "props.webp"],
    ["king-k-rool", "King K. Rool", "Desde muy lejos, al fondo", "Dispara una bala que crece y se lleva el cartel hacia la cámara.", "props.webp"],
    ["link", "Link", "Salto desde abajo", "Sube girando y abre el cartel con un corte de espada."],
    ["zelda", "Zelda", "Desde el extremo derecho", "Carga una flecha de luz que cruza la escena y destruye el cuadro.", "magic.webp"],
    ["toon-link", "Toon Link", "Ola desde abajo", "Sube navegando, gira con la espada y disuelve el cartel en espuma.", "props.webp", "magic.webp"],
    ["ganondorf", "Ganondorf", "Portal sobre el cuadro", "Su puño cae desde un portal y abre grietas violetas.", "magic.webp"],
    ["samus", "Samus", "Desde el fondo", "Carga un disparo que se acerca y funde un agujero en el centro.", "magic.webp"],
    ["zero-suit-samus", "Samus Zero", "Colgada desde arriba", "Engancha el cartel con el látigo y lo arranca con una patada."],
    ["kirby", "Kirby", "Vuelo en la Estrella Warp", "Aspira el cartel, infla las mejillas y escupe una estrella fugaz."],
    ["dedede", "King Dedede", "Caída diagonal desde arriba", "Aplasta el cartel con el martillo y lo deja salir como una lámina.", "props.webp"],
    ["fox", "Fox", "Disparos desde lejos", "Tres ráfagas precisas agrietan y rompen el cartel.", "magic.webp"],
    ["ness", "Ness", "Desde abajo; ataque desde el cielo", "Una chispa rodea el cuadro y cae sobre él como un rayo.", "magic.webp"],
    ["pikachu", "Pikachu", "Rayo desde arriba", "Aparece en un relámpago y rompe la cubierta entre chispas.", "props.webp", "magic.webp"],
    ["charizard", "Charizard", "Picado desde arriba", "Levanta el cuadro y lo deja caer para romperlo en la casilla."],
    ["lucina", "Lucina", "Detrás de un destello", "Aparece detrás del cartel y lo divide con un corte horizontal."],
    ["ike", "Ike", "Caída pesada desde arriba", "Una onda de piedra levanta y rompe el cartel al aterrizar.", "props.webp"],
    ["wii-fit", "Entrenadora Wii Fit", "Plataforma al fondo", "Una postura de yoga proyecta un sol que borra la cubierta en círculo.", "magic.webp"],
    ["snake", "Snake", "Descenso con cuerda", "Coloca C4, se retira y detona la cubierta desde arriba.", "props.webp"],
    ["sonic", "Sonic", "Desde la derecha", "Rodea el marco como una bola azul y lo atraviesa al final."],
    ["mega-man", "Mega Man", "Desde muy lejos", "Carga el cañón y desarma el cartel en una nube de píxeles.", "magic.webp"],
    ["ryu", "Ryu", "Dojo desde abajo", "Abre la puerta del dojo y rompe el cartel con un Hadouken.", "props.webp", "magic.webp"],
    ["ken", "Ken", "Salto vertical desde abajo", "Un Shoryuken en llamas arranca el cartel hacia arriba.", "magic.webp"],
    ["banjo", "Banjo y Kazooie", "Salto de resorte desde abajo", "El golpe convierte el cartel en piezas de rompecabezas que caen.", "props.webp"],
    ["little-mac", "Little Mac", "Ring desde abajo", "Un combo de tres puñetazos abre un agujero en el cartel."],
    ["olimar", "Olimar", "Desde un borde, con Pikmin", "Los Pikmin levantan el cuadro por sus esquinas y se lo llevan.", "props.webp"],
    ["game-watch", "Mr. Game & Watch", "Paracaídas desde arriba", "Baja en dos dimensiones y rompe la cubierta con un martillazo 9."],
    ["inkling", "Inkling", "Desde una mancha del cartel", "Cubre el cuadro de tinta y pasa el rodillo para quitarlo.", "magic.webp", "roller.webp"],
    ["shulk", "Shulk", "Visión antes de aparecer", "Primero aparece una grieta futura; después su espada la hace real."],
    ["lucario", "Lucario", "Desde el fondo, rodeado de aura", "Carga una esfera de aura que se acerca y rompe la cubierta.", "magic.webp"],
    ["mewtwo", "Mewtwo", "Teletransporte detrás del cuadro", "Levanta el cartel, lo comprime en una esfera y lo lanza al fondo.", "magic.webp"],
    ["lucas", "Lucas", "Hielo desde abajo", "Encierra el cuadro en un cristal y lo hace estallar.", "props.webp"],
    ["diddy-kong", "Diddy Kong", "Desde la derecha, volando", "Pasa con sus cohetes y deja una banana que hace resbalar el cartel.", "props.webp"],
    ["peach", "Peach", "Sombrilla desde arriba", "Desciende flotando y deja caer un nabo gigante sobre la cubierta.", "props.webp"],
    ["rosalina", "Rosalina y Luma", "Desde el fondo, entre estrellas", "Luma orbita el marco y Rosalina lo encoge dentro de una galaxia.", "props.webp"],
    ["sora", "Sora", "Cerradura de luz desde arriba", "Sale de un portal y abre el cuadro como una puerta con la llave espada.", "props.webp"],
    ["terry", "Terry", "Desde lejos, por el extremo izquierdo", "Una onda recorre el suelo, sube por la casilla y rompe el cartel.", "magic.webp"],
    ["simon", "Simon", "Balcón desde la izquierda", "Engancha el borde con el látigo y arranca el cartel de un tirón.", "props.webp"],
  ];
  for (const group of SmashCast.guestGroups) {
    definitions.push(...group.definitions);
    Object.assign(sequences, group.sequences);
  }
  function fighterResource(fighter) {
    return fighter === "kirby" ? "assets/reveals/kirby.webp" : `assets/reveals/fighters/${fighter}.webp`;
  }
  function register(entry, { play, ...options }) {
    RevealEffects.register(entry.id, play);
    RevealAnimations.define(entry.id, {
      ...entry, ...options, initial: true,
      play: context => RevealEffects.play(entry.id, context),
    });
    return Object.freeze(entry);
  }
  function registerScene(entry, sequence, options) {
    return register(entry, {
      ...options,
      play: context => SmashRevealStage.play(context, entry.id, sequence),
      cancelFor: root => SmashRevealStage.cancelFor(root, entry.id),
    });
  }
  const catalog = definitions.map(([fighter, label, entrance, description, ...sheets]) => {
    const resources = Object.freeze([fighterResource(fighter), ...sheets.map(file => `assets/reveals/${file}`)]);
    return registerScene({ id: `smash-${fighter}`, fighter, label, entrance, description, resources }, sequences[fighter], {
      group: "smash",
      preview(mount) { const frame = document.createElement("span"); frame.className = "smash-preview"; frame.append(SmashRevealArt.sprite(fighter)); mount.append(frame); },
    });
  });
  catalog.push(registerScene({
    id: "dino-chan", label: "Dino-chan", entrance: "Cabezazo al piso",
    description: "Golpea el piso con la cabeza y el impacto hace caer el cartel del puesto elegido.",
    resources: Object.freeze(["assets/reveals/dino-chan.webp"]),
  }, scene => DinoChanReveal.play(scene), { group: "invitados" }));
  const poeVideo = "assets/reveals/confesion-poe.mp4";
  catalog.push(register({
    id: "confesion-poe", label: "confesion Poe", entrance: "Video en el bloque",
    description: "El video ocupa el bloque y al terminar se desvanece para revelar el puesto.",
    resources: Object.freeze([poeVideo]),
  }, {
    group: "invitados",
    requiresMediaEnd: true,
    play: context => ConfesionPoeReveal.play(context, poeVideo),
    cancelFor: root => window.ConfesionPoeReveal?.cancelFor(root),
  }));
  return Object.freeze({ catalog: Object.freeze(catalog), fighterResource });
})();
