"use strict";

window.DinoChanReveal = (() => {
  // Fotogramas recortados de a-la-caza.webm, con la cadera y el suelo alineados.
  const cell = { w: 488, h: 352, hipX: 340, hipY: 232, floor: 342 };
  const run = [12, 13, 14, 15, 16, 17, 18, 19];
  const walk = [0, 1, 2, 3, 4, 5, 6, 7];
  function poses(s, figure, name, frames, duration) {
    return s.tween(figure, name, frames.map(frame => ({
      backgroundPosition: `${frame % 5 * 25}% ${Math.floor(frame / 5) * 100 / 3}%`,
      easing: "steps(1, end)",
    })), duration, { easing: "linear" });
  }
  function pose(x, y, angle, sx = 1, sy = 1) {
    return `translate(${x / cell.w * 100}%, ${y / cell.h * 100}%) rotate(${angle}deg) scale(${sx}, ${sy})`;
  }
  function layer(parent, className) {
    const node = document.createElement("span");
    node.className = className;
    parent.append(node);
    return node;
  }
  function groundImpact(s, x, y, height) {
    const ring = layer(s.stage, "dino-ground-ring");
    s.place(ring, x - height * .79, y - height * .08, height * 1.58, height * .16);
    const ripple = s.tween(ring, "ground-wave", [
      { transform: "scale(.05)", opacity: .95 },
      { transform: "scale(.63)", opacity: .8, offset: .32 },
      { transform: "scale(1.22)", opacity: 0 },
    ], 520);
    const dust = [-1, -.64, -.34, .43, .75, 1].map((drift, i) => {
      const puff = layer(s.stage, "dino-ground-dust");
      const size = height * (.055 + (i % 3) * .011);
      s.place(puff, x - size / 2, y - size / 2, size, size);
      const dx = drift * height * .59, dy = -height * (.05 + (i % 3) * .032);
      return s.tween(puff, `dust-${i}`, [
        { transform: "scale(.3)", opacity: 0 },
        { transform: `${s.shift(puff, dx * .25, dy * .52)} scale(1.1)`, opacity: .86, offset: .18 },
        { transform: `${s.shift(puff, dx, dy)} scale(2.3)`, opacity: 0 },
      ], 430 + i * 23);
    });
    return Promise.all([ripple, ...dust]);
  }
  function dropCard(s, direction) {
    const { card, t } = s;
    const fall = s.H - t.y + t.w * .46 + t.h * .16;
    card.style.transformOrigin = direction > 0 ? "18% 8%" : "82% 8%";
    return s.tween(card, "sign-drops", [
      { transform: "none" },
      { transform: `translateY(-4%) rotate(${direction * 4}deg)`, offset: .07 },
      { transform: `rotate(${-direction * 6}deg)`, offset: .15 },
      { transform: `rotate(${direction * 9}deg)`, offset: .26, easing: "cubic-bezier(.46,0,.86,.48)" },
      { transform: `${s.shift(card, direction * t.w * .16, fall)} rotate(${direction * 24}deg)` },
    ], 410 + 490 * Math.sqrt(fall / s.H), { easing: "linear" });
  }
  async function play(s) {
    const { W, H, t } = s;
    const k = Math.min(H * .37 / cell.h, W * .38 / cell.w);
    const w = k * cell.w, h = k * cell.h;
    const direction = t.cx < W / 2 ? -1 : 1;
    const floor = H * .95, contactX = t.cx;
    // En el fotograma 13 girado 117°, la frente está a (135, 179) de la cadera.
    const advance = 44;
    const hip = contactX - direction * (135 + advance) * k;
    const x = hip - (direction > 0 ? cell.hipX : cell.w - cell.hipX) * k;
    const y = floor - cell.floor * k;
    const actor = layer(s.stage, "dino-reveal-actor");
    s.place(actor, x, y, w, h);
    const facing = layer(actor, "dino-reveal-facing");
    if (direction < 0) facing.style.transform = "scaleX(-1)";
    const shadow = layer(facing, "dino-ground-shadow");
    const figure = layer(facing, "dino-reveal-figure");
    figure.style.transformOrigin = `${cell.hipX / cell.w * 100}% ${cell.hipY / cell.h * 100}%`;
    const startX = direction > 0 ? -w : W;
    await Promise.all([
      s.route(actor, "approach", [{ x: startX, y }, { x, y }], 1260, { easing: "cubic-bezier(.27,.25,.45,1)" }),
      poses(s, figure, "footsteps", [...run, ...run, ...walk, 8], 1260),
    ]);

    s.phase("prepare");
    const windup = pose(-9, 8, -13, 1.035, .90);
    await Promise.all([
      poses(s, figure, "look-and-brace", [8, 9, 10, 11, 12], 520),
      s.tween(figure, "windup", [{ transform: "none" }, { transform: windup }], 520, { easing: "ease-in" }),
    ]);
    s.phase("attack");
    const contact = pose(advance, cell.floor - cell.hipY - 179, 117);
    await Promise.all([
      poses(s, figure, "head-first", [12, 13, 13], 450),
      s.tween(figure, "headbutt", [
        { transform: windup, easing: "ease-out" },
        { transform: pose(12, -143, 30), offset: .42 },
        { transform: pose(31, -155, 71), offset: .65, easing: "ease-in" },
        { transform: contact },
      ], 450, { easing: "linear" }),
      s.tween(shadow, "leap-shadow", [{ opacity: .58 }, { opacity: .16, offset: .55 }, { opacity: .28 }], 450),
    ]);

    s.impact({ uncover: true });
    async function recover() {
      await s.tween(figure, "rebound", [
        { transform: contact }, { transform: contact, offset: .09 },
        { transform: pose(33, -138, 61), offset: .47 },
        { transform: pose(16, 9, 6, 1.03, .91), offset: .85 }, { transform: "none" },
      ], 475);
      s.phase("leave");
      await Promise.all([
        poses(s, figure, "running-away", [...run, ...run], 560),
        s.route(actor, "exit", [{ x, y }, { x: direction > 0 ? W : -w, y }], 560, { easing: "ease-in" }),
      ]);
    }
    await Promise.all([groundImpact(s, contactX, floor, h), dropCard(s, direction), recover()]);
  }
  return Object.freeze({ play });
})();
