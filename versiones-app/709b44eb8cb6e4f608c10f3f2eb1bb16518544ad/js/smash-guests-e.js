"use strict";

window.SmashGuestsE = (() => {
  const profiles = {
    marth: { scale: 2.42, motion: "slash", fx: "steel", color: "#6dbdff", light: "#eaf8ff", cue: "shield-breaker", hand: [.95,.57], recovery: 290 },
    "min-min": { scale: 2.19, motion: "whip", fx: "fire", color: "#ffb731", light: "#fff3b2", cue: "dragon-punch", hand: [.93,.49], recovery: 490 },
    daisy: { scale: 1.77, motion: "spin", fx: "leaf", color: "#ff9d21", light: "#fff4aa", cue: "flower-wind", hand: [.83,.43], recovery: 510 },
    cloud: { scale: 2.26, motion: "slash", fx: "aura", color: "#51f5aa", light: "#d9fff4", cue: "cross-slash", hand: [.93,.50], recovery: 430 },
    falco: { scale: 1.92, motion: "dash", fx: "electric", color: "#51bfff", light: "#dffcff", cue: "reflector-kick", hand: [.73,.72], recovery: 430 },
    "ice-climbers": { scale: 2.02, motion: "heavy", fx: "ice", color: "#67cfff", light: "#e5fcff", cue: "twin-hammers", hand: [.75,.70], recovery: 530 },
  };

  const definitions = [
    ["marth", "Marth", "Paso de esgrima desde el lateral", "Carga la Falchion y atraviesa el centro del cartel con una estocada."],
    ["min-min", "Min Min", "Salto de combate desde el extremo opuesto", "Estira el brazo Dragón y su láser expulsa el cartel del ring."],
    ["daisy", "Daisy", "Flotando entre pétalos", "Hace girar una corona de pétalos que se lleva el cartel en espiral.", "guest-props.webp"],
    ["cloud", "Cloud", "Caída con la espada al hombro", "Traza el Corte Cruzado sobre el cartel y lo quiebra al terminar el último tajo."],
    ["falco", "Falco", "Pasada del Arwing", "Intercepta un disparo de la nave y lo desvía con su reflector hacia el cartel.", "guest-props.webp"],
    ["ice-climbers", "Ice Climbers", "Ascenso en un iceberg", "Popo y Nana golpean dos bloques de hielo que congelan y resquebrajan el cartel.", "props.webp", "guest-props.webp"],
  ];

  // En estas láminas la estocada necesita más ancho que alto. El espacio
  // transparente sobre las tres poses permite apuntar a la primera fila.
  const upperPadding = { marth: .27, "min-min": .18, cloud: .14 };

  function stance(s, fighter, base, distance = .34) {
    const { t } = s;
    const dir = t.cx < s.W / 2 ? -1 : 1;
    const size = Math.min(base * profiles[fighter].scale, s.H * .39);
    const cx = t.cx - dir * (t.w / 2 + size * distance);
    const x = cx - base / 2;
    const y = t.cy - size * .59 + (size - base) * .8;
    const actor = s.actor(fighter, { size: base, x, y, flip: dir < 0 });
    if (upperPadding[fighter]) {
      const p = actor._world;
      const handY = profiles[fighter].hand[1] * p.h;
      const alignedY = Math.max(-p.h * upperPadding[fighter], Math.min(s.H - p.h, t.cy - handY));
      s.place(actor, p.x, alignedY, p.w, p.h);
    }
    return { actor, dir, p: actor._world };
  }

  function ribbon(s, from, to, height, ink) {
    const dx = to.x - from.x, dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const node = s.prop(ink, from.x, from.y - height / 2, Math.max(1, length), height);
    node.style.transformOrigin = "0 50%";
    const stretch = (x, y = 1) => `rotate(${angle}deg) scale(${x},${y})`;
    return { node, stretch };
  }

  function lanceInk(color, light) {
    return `<path fill="${color}" opacity=".48" d="M0 45 Q37 6 77 30 L100 50 76 70 Q40 95 0 57Z"/><path fill="${color}" d="M0 48 Q48 24 81 41L100 50 79 59Q42 71 0 54Z"/><path fill="${light}" d="M0 49L78 45 100 50 77 55 0 52Z"/>`;
  }

  async function pulse(s, name, from, to, color, light, thickness, duration) {
    const { node, stretch } = ribbon(s, from, to, thickness, lanceInk(color, light));
    await s.tween(node, name, [
      { transform: stretch(.02,.35), opacity: 0 },
      { transform: stretch(.25,.7), opacity: 1, offset: .15 },
      { transform: stretch(1), opacity: 1, offset: .76 },
      { transform: stretch(1,.14), opacity: 0 },
    ], duration, { easing: "linear" });
  }

  function flowerOrbit(s, index, origin, dir) {
    const { t } = s;
    const size = t.h * (.23 + index % 3 * .045);
    const node = s.prop("daisy-petal", origin.x, origin.y, size, size);
    node.style.zIndex = index % 2 ? 3 : 5;
    const points = [{ x: origin.x - size / 2, y: origin.y - size / 2, scale: .18, opacity: .15, rotate: index * 53 }];
    for (let step = 0; step <= 14; step++) {
      const u = step / 14;
      const angle = index * Math.PI / 4 + dir * u * Math.PI * 2.15;
      const radius = .43 + .24 * Math.sin(Math.PI * u) + .52 * Math.max(0, (u-.65)/.35);
      points.push({
        x: t.cx + Math.cos(angle) * t.w * radius - size / 2,
        y: t.cy + Math.sin(angle) * t.h * radius - size / 2 - t.h * .38 * u ** 3,
        rotate: index * 53 + dir * u * 235, scale: .66 + .42 * Math.sin(Math.PI * u),
        opacity: u < .74 ? 1 : (1-u)/.26, offset: .22 + .78 * u,
      });
    }
    return s.route(node, `petal-orbit-${index}`, points, 830, { easing: "linear" });
  }

  const sequences = {
    async marth(s) {
      const { t } = s;
      const { actor, dir, p } = stance(s, "marth", t.h * .95);
      await s.route(actor, "fencing-step", [
        { x: p.x - dir * p.w * 1.3, y: p.y, opacity: 0 },
        { x: p.x - dir * p.w * .12, y: p.y - p.h * .06, offset: .70 }, p,
      ], 445);
      await s.prepare();
      s.phase("attack");
      const end = { x: p.x + dir * p.w * .17, y: p.y - p.h * .025 };
      const travel = s.route(actor, "shield-breaker", [p, { x: p.x - dir * p.w * .07, y: p.y, offset: .35 }, end], 240);
      const hand = s.hand(actor);
      const dest = { x: t.cx + dir * t.w * .3, y: t.cy };
      await Promise.all([travel, pulse(s, "falchion-tip", hand, dest, "#69bdff", "#ffffff", t.h * .24, 245)]);
      s.impact();
      await s.tween(s.card, "foil-contact", [{ transform: "none" }, { transform: `skewY(${dir * 7}deg) scale(.94,1.05)`, filter: "brightness(1.7)" }], 105);
      await s.split("horizontal", "#a6ddff");
      await s.exit(actor);
    },

    async "min-min"(s) {
      const { t } = s;
      const { actor, dir, p } = stance(s, "min-min", t.h * .81, .91);
      await s.route(actor, "ring-entry", [
        { x: p.x - dir * p.w * .65, y: p.y + p.h * .64, opacity: 0, rotate: -dir * 12 },
        { x: p.x - dir * p.w * .18, y: Math.max(0,p.y - p.h * .24), offset: .52 }, p,
      ], 490);
      await s.prepare();
      s.phase("attack");
      const end = { x: p.x + dir * p.w * .11, y: p.y };
      await s.route(actor, "dragon-punch", [p, end], 145);
      const mouth = s.hand(actor);
      const target = { x: t.cx + dir * t.w * .15, y: t.cy };
      const length = Math.max(t.h * .2, Math.min(t.h * .8, Math.abs(target.x - mouth.x) * .39));
      const tip = { x: mouth.x + dir * length, y: mouth.y };
      const charged = ribbon(s, mouth, tip, t.h * .19, lanceInk("#f49c0a", "#fff49c"));
      await s.tween(charged.node, "dragon-breath", [
        { transform: charged.stretch(.08,.65), opacity: .3 },
        { transform: charged.stretch(1), opacity: 1 },
      ], 170);
      await Promise.all([
        pulse(s, "dragon-laser", tip, target, "#ff961d", "#fffbd0", t.h * .31, 380),
        s.wait(245, "laser-crosses-frame").then(() => {
          s.impact();
          return Promise.all([
            s.tween(charged.node, "dragon-dims", [{ opacity: 1 }, { opacity: 0 }], 160),
            s.tween(s.card, "ring-out", [
              { transform: "none", opacity: 1 }, { transform: `translateX(${dir * 9}%) skewX(${dir * 10}deg) scaleX(.82)`, offset: .17 },
              { transform: `translate(${dir * 105}%,-75%) rotate(${dir * 58}deg) scale(.24)`, opacity: 0 },
            ], 535),
          ]);
        }),
      ]);
      await s.exit(actor);
    },

    async daisy(s) {
      const { t } = s;
      const { actor, dir, p } = stance(s, "daisy", t.h * .89);
      const landing = s.route(actor, "flower-float", [
        { x: p.x - dir * p.w * .54, y: p.y + p.h * .54, opacity: 0, rotate: -dir * 9 },
        { x: p.x - dir * p.w * .16, y: Math.max(0, p.y - p.h * .13), offset: .7, rotate: dir * 4 }, p,
      ], 620);
      await Promise.all([landing, ...[-1, 0, 1].map((i) => {
        const size = t.h * (.25 + .034 * i);
        const x = p.x + p.w * (.43 + i * .13), y = p.y + p.h * .8;
        const leaf = s.prop("daisy-petal", x, y, size); leaf.style.zIndex = 3;
        return s.route(leaf, `arrival-petal-${i}`, [
          { x, y: y + p.h * .42, opacity: 0, rotate: 45*i },
          { x: x - i * p.w * .15, y: y - p.h * .14, offset: .58, rotate: 84*i },
          { x: x + i * p.w * .24, y, opacity: 0, rotate: 160*i },
        ], 640);
      })]);
      await s.prepare();
      s.phase("attack");
      await s.tween(actor, "flower-wind", [{ transform: "rotate(0deg)" }, { transform: `rotate(${dir * 6}deg)` }], 135);
      await Promise.all([
        ...Array.from({ length: 8 }, (_, i) => flowerOrbit(s, i, s.hand(actor), dir)),
        s.wait(280, "petals-catch-card").then(() => {
          s.impact();
          return s.tween(s.card, "flower-spiral", [
            { transform: "none" }, { transform: `rotate(${dir * 16}deg) scale(.97)`, offset: .22, opacity: 1 },
            { transform: `translateY(-17%) rotate(${dir * 75}deg) scale(.68)`, offset: .62, opacity: 1 },
            { transform: `translateY(-60%) rotate(${dir * 149}deg) scale(.06)`, opacity: 0 },
          ], 565);
        }),
      ]);
      await s.exit(actor, "up");
    },

    async cloud(s) {
      const { t } = s;
      const { actor, dir, p } = stance(s, "cloud", t.h * .96);
      await s.route(actor, "buster-landing", [
        { x: p.x - dir * p.w * .4, y: -p.h, rotate: -dir * 17 },
        { x: p.x, y: p.y + p.h * .05, offset: .83, scale: .96 }, p,
      ], 480, { easing: "ease-in" });
      await s.prepare();
      s.phase("attack");
      const emblem = s.prop("", t.cx - t.h*.78, t.cy - t.h*.66, t.h*1.56, t.h*1.32);
      emblem.style.zIndex = 3;
      const strokes = ["M17 22L71 83", "M36 12L34 75", "M18 51L81 34", "M61 13L53 89", "M18 80L87 49"];
      // Each blade stroke remains lit until the fifth stroke closes the cut.
      emblem.querySelector("svg").innerHTML = strokes.map(d =>
        `<g><path d="${d}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" fill="none" stroke="#35ef99" stroke-width="5.2"/><path d="${d}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" fill="none" stroke="#eefff7" stroke-width="1.5"/></g>`).join("");
      const groups = [...emblem.querySelectorAll("g")];
      for (let i=0; i<strokes.length; i++) {
        const prefix = i === 0 ? "cross-slash" : `slash-stroke-${i}`;
        const recoil = i % 2 ? -.045 : .10;
        await Promise.all([
          s.route(actor, prefix, [actor._world, { x: p.x + dir * p.w * recoil, y: p.y - p.h * (i % 2 ? .07 : .01) }], i < 2 ? 125 : 100),
          ...[...groups[i].children].map((path,j) => s.tween(path,`blade-mark-${i}-${j}`, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 104)),
        ]);
      }
      s.impact();
      await Promise.all([s.shatter({ cols: 3, rows: 2, scatter: 42, duration: 530 }),
        s.tween(emblem, "limit-flare", [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.20)", opacity: .9, offset: .25 }, { transform: "scale(1.32)", opacity: 0 }], 380)]);
      await s.exit(actor);
    },

    async falco(s) {
      const { t } = s;
      const { actor, dir, p } = stance(s, "falco", t.h * .85, .66);
      const width = t.h * 1.20, height = width / 1.66;
      const flyY = t.cy > s.H * .45 ? Math.max(0,t.y - height) : Math.min(s.H - height, t.y + t.h * 1.05);
      const jetX = t.cx - width / 2, jet = s.prop("arwing", jetX, flyY, width, height);
      if (dir < 0) jet.firstElementChild.style.transform = "scaleX(-1)";
      jet.style.zIndex = 3;
      await Promise.all([s.route(jet, "arwing-approach", [
        { x: dir > 0 ? -width : s.W, y: flyY + height * .2, rotate: -dir * 8, scale: .42 }, { x: jetX, y: flyY },
      ], 590), s.route(actor, "pilot-drops-in", [
        { x: p.x - dir*p.w*.46, y: p.y-p.h*.63, opacity: 0, rotate: -dir*17 }, p,
      ], 560)]);
      await s.prepare();
      s.phase("attack");
      const boot = s.hand(actor);
      const reflectorSize = t.h * .69;
      const reflector = s.prop('<path d="M26 5H74L98 50 74 95H26L2 50Z" fill="#1294d673" stroke="#91fbff" stroke-width="4"/><path d="M30 16H69L87 50 69 84H30L13 50Z" fill="none" stroke="#e4ffff" stroke-width="2"/>', boot.x - reflectorSize / 2, boot.y - reflectorSize / 2, reflectorSize);
      reflector.style.opacity = 0;
      const nozzle = { x: jetX + width * (dir > 0 ? .9 : .1), y: flyY + height*.54 };
      await pulse(s, "arwing-laser", nozzle, boot, "#e54e4a", "#fff6ab", t.h * .16, 230);
      await s.tween(reflector, "reflector-kick", [{ opacity: .4, transform: "scale(.25)" }, { opacity: 1, transform: "scale(1)" }], 120);
      await Promise.all([
        pulse(s, "reflected-bolt", boot, {x:t.cx,y:t.cy}, "#1ba9ff", "#ecffff", t.h * .34, 270),
        s.wait(190, "reflector-contact").then(() => {
          s.impact();
          return Promise.all([
            s.tween(reflector, "shield-spent", [{ opacity: .92, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.45)" }], 245),
            s.route(jet, "arwing-departs", [{ x: jetX, y: flyY }, { x: dir > 0 ? s.W + width : -width, y: flyY - height*.50, scale: .55, opacity: 0 }], 400),
            s.tween(s.card, "deflect-frame", [{ transform: "none", opacity: 1 }, { transform: `skewY(${dir*14}deg) scale(.96,1.04)`, offset: .2 }, { transform: `translate(${dir*69}%,-63%) rotateY(${dir*83}deg) scale(.52)`, opacity: 0 }], 470),
          ]);
        }),
      ]);
      await s.exit(actor);
    },

    async "ice-climbers"(s) {
      const { t } = s;
      const { actor, dir, p } = stance(s, "ice-climbers", t.h * .87, .58);
      const width = p.w*.85, height = width*.47;
      const shelf = { x: p.x + (p.w-width)/2, y: p.y+p.h*.84 };
      const base = s.prop("iceberg", shelf.x, shelf.y, width, height);
      base.style.zIndex = 3;
      await Promise.all([s.route(base,"iceberg-rises",[{ x:shelf.x,y:s.H+height },shelf],570),
        s.route(actor,"climbers-ascend",[{ x:p.x,y:s.H+height-p.h*.84 },p],570)]);
      await s.prepare();
      s.phase("attack");
      const hop = s.route(actor,"twin-hammers",[p,{ x:p.x+dir*p.w*.05,y:p.y-p.h*.10,offset:.5 },p],235);
      const origin = s.hand(actor);
      const chunks = [0,1].map(i => {
        const size = t.h * (i ? .37 : .45);
        const from = { x:origin.x - size*.5, y:origin.y - size*.55 + (i ? -p.h*.13 : 0) };
        const target = { x:t.cx+(i ? .14 : -.14)*t.w-size/2, y:t.cy-size/2 + (i ? -.08 : .12)*t.h, rotate: dir*(i ? 65 : -56) };
        const midX = from.x*.45+target.x*.55;
        return s.projectile("ice",from,target,{ name:`ice-shot-${i}`,w:size,h:size,duration:i ? 460 : 360, via:[
          {x:midX,y:Math.max(0,Math.min(from.y,target.y)-size*(i ? 1.4 : .65)),rotate: dir*(i ? 43 : -35),offset:.52},
        ], easing:"linear" });
      });
      await Promise.all([hop,...chunks]);
      s.impact();
      const frost = s.prop('<path d="M0 10L35 38 19 40 51 54 43 72 77 64 100 90M35 38L44 21 67 13M51 54L69 43 91 46M43 72L25 95" fill="none" stroke="#dcffff" stroke-width="2.1"/>',t.x,t.y,t.w,t.h);
      await Promise.all([s.tween(frost,"frost-veins",[{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0 0 0)"}],210),
        s.tween(s.card,"flash-freeze",[{filter:"none"},{filter:"brightness(1.48) saturate(.45) drop-shadow(0 0 5px #8ff2ff)"}],210)]);
      await Promise.all([s.shatter({ cols:4,rows:2,scatter:36,duration:530 }),s.tween(frost,"frost-melts",[{opacity:1},{opacity:0}],220)]);
      await Promise.all([s.exit(actor,"down"),s.tween(base,"iceberg-sinks",[{transform:"none"},{transform:"none",offset:.75},{transform:"translateY(120%)",opacity:0}],1290)]);
    },
  };

  return { profiles, definitions, sequences };
})();
