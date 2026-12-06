"use strict";

window.LoveChain = (() => {
  const { WIDTH, HEIGHT, TAU, between, ease, mix, pulse, random, ellipse, line, glow, type,
    heart, star, lips, lightStage, pose } = LoveStage;
  const { duration: DURATION, sceneTime } = LoveChainTimeline;
  const END = sceneTime(DURATION / 1000);
  const STOPS = [2, 8, 14, 20, 27, 33];
  const KISSES = [40.5, 41.2, 41.9, 42.6, 43.3];
  const CAST = [
    { ...LoveStage.kevin }, { ...LoveStage.dan },
    { file: "poe", color: "#a4efcf", suit: "#226057", mouth: [.432, .671] },
    { file: "aii-chan", color: "#ffbad6", suit: "#9a3f68", mouth: [.400, .555] },
    { file: "rockin", color: "#ffc296", suit: "#a54445", mouth: [.455, .594] },
    { file: "coffee", color: "#ffe195", suit: "#90613b", crown: [.511, .096] },
    { file: "liten", color: "#dcbcff", suit: "#5c458a", crown: [.470, .088] },
  ];
  const cast = LoveStage.createCast(CAST);

  function board(ctx, time, active, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= ease(time, 1, 2.1) * (1 - ease(time, 45.6, 46.6));
    for (let index = 0; index < CAST.length; index += 1) {
      const offset = (index - 3) * 55;
      const color = index <= active ? CAST[index].color : "#62546d";
      if (index < CAST.length - 1) line(ctx, [[offset + 11, 0], [offset + 44, 0]], "#7a587f", 1);
      if (index === active) glow(ctx, offset, 0, 32, color, .22);
      heart(ctx, offset, 0, index === active ? 16 : 10, color, 0, index > active);
    }
    ctx.restore();
  }

  function thought(ctx, actor, t) {
    const visibility = ease(t, 4.73, 4.94) * (1 - ease(t, 6.0, 6.58));
    if (visibility <= 0) return;
    ctx.save();
    ctx.globalAlpha *= visibility;
    ctx.translate(actor.x - 236, 264 + (1 - visibility) * 24);
    ellipse(ctx, 193, 102, 14, 11, "#fff0df");
    ellipse(ctx, 215, 127, 8, 6, "#fff0df");
    ctx.beginPath();
    ctx.moveTo(-210, 23);
    ctx.bezierCurveTo(-246, -7, -217, -44, -169, -38);
    ctx.bezierCurveTo(-144, -77, -72, -79, -42, -54);
    ctx.bezierCurveTo(-2, -86, 75, -75, 97, -53);
    ctx.bezierCurveTo(161, -76, 206, -54, 204, -25);
    ctx.bezierCurveTo(248, -9, 247, 43, 203, 51);
    ctx.bezierCurveTo(187, 80, 118, 83, 84, 65);
    ctx.bezierCurveTo(30, 88, -35, 83, -63, 69);
    ctx.bezierCurveTo(-114, 89, -173, 72, -178, 53);
    ctx.bezierCurveTo(-199, 51, -213, 40, -210, 23);
    ctx.closePath();
    ctx.fillStyle = "#fff0df";
    ctx.strokeStyle = "#603352";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fill();
    type(ctx, "FUERA MUJERES!", 5, 0, { size: 46, color: "#482338", font: "900" });
    ctx.restore();
  }

  function lovers(time, reduced) {
    const approach = ease(time, 37.1, 37.55);
    const release = ease(time, 39.09, 39.65);
    const rub = approach * (1 - release);
    const shift = Math.sin((time - 37.1) * 14) * rub;
    const stance = 1 - release;
    const finalBeat = reduced ? 0 : pulse(time, 44.12, 44.34, 44.78);
    const coffee = pose(5, mix(mix(951, 901, release), 875, rub) + shift * 7, {
      dir: -1, head: rub * .27 + shift * .075, angle: rub * .09,
      lift: (shift + rub) * 4 + finalBeat * 15,
      reach: rub * .2,
    });
    const liten = pose(6, mix(700, 725, rub) + shift * 6, {
      dir: 1, head: rub * .26 - shift * .07, angle: rub * .09,
      lift: (rub - shift) * 4 + finalBeat * 15,
      reach: stance * rub * .2,
    });
    return [coffee, liten];
  }

  const scalp = (actor) => cast.point(actor, "crown");
  const RETURN_X = [245, 1355, 407, 1193, 552];
  const ARRIVALS = [[39.51, 40.22], [39.49, 40.3], [39.45, 40.32], [39.39, 40.27], [39.35, 40.29]];

  function kissTarget(actor, direction) {
    const { x, y } = scalp(actor);
    return { x: x - direction * 18, y: y + 4 };
  }

  function reunion(time, couple, reduced) {
    return KISSES.map((contactAt, index) => {
      const fromLeft = index % 2 === 0;
      const dir = fromLeft ? 1 : -1;
      const target = kissTarget(couple[fromLeft ? 1 : 0], dir);
      const [entry, mark] = ARRIVALS[index];
      const x = mix(fromLeft ? -135 : 1735, RETURN_X[index], ease(time, entry, mark));
      const jump = ease(time, contactAt - .38, contactAt - .04) * (1 - ease(time, contactAt + .08, contactAt + .45));
      const close = ease(time, contactAt - .42, contactAt - .04) * (1 - ease(time, contactAt + .07, contactAt + .47));
      const run = pulse(time, entry, entry + .3, mark);
      const finalBeat = reduced ? 0 : pulse(time, 44.14 + index * .044, 44.36 + index * .044, 44.83 + index * .044);
      const visitor = pose(index, 0, {
        dir, scale: .72 + .06 * close, walk: run * (1 - close), stride: (time - 39.35) * 10.2 + index * 3,
        angle: .28 * close + .09 * run, head: .29 * close, reach: .32 * close,
      });
      const mouth = cast.point(visitor, "mouth");
      visitor.x = mix(x, target.x - mouth.x, close);
      visitor.lift = (mouth.y - target.y) * jump + finalBeat * 21;
      return visitor;
    });
  }

  function loveBackdrop(ctx, time, reduced) {
    const age = time - 39.3;
    if (age <= 0) return;
    const open = ease(age, 0, 1.2);
    ctx.save();
    glow(ctx, 800, 394, 420, "#fb659f", open * .6);
    for (let ring = 0; ring < 3; ring += 1) {
      const appear = ease(age, ring * .09, .85 + ring * .12);
      ctx.globalAlpha = appear * (1 - ring * .24) * (reduced ? .45 : .63);
      const size = 290 + ring * 64 + open * 102;
      heart(ctx, 800, 365, size, "#ff93d6", 0, true);
    }
    ctx.restore();
  }

  function scalpLights(ctx, time, couple, reduced) {
    const rise = ease(time, 37.1, 39.32);
    const resting = ease(time, 39.19, 39.58);
    const beat = reduced ? .72 : .78 + Math.sin((time - 37.1) * 12) * .22;
    const radius = 22 + rise * 46 - resting * 25;
    const points = couple.map((person) => scalp(person));
    points.forEach(({ x, y }, index) => {
      const color = index === 0 ? "#ffbf65" : "#fc9bda";
      glow(ctx, x, y, radius * 1.65, color, rise * beat * .76);
      ctx.save();
      ctx.globalAlpha *= rise * beat;
      star(ctx, x + (index === 0 ? 10 : -10), y + 2, 5 + rise * 15 - resting * 6, .05, "#fff7ca");
      ctx.restore();
    });

    const age = time - 39.3;
    if (age <= 0 || age >= 7.7) return;
    for (let i = 0; i < (reduced ? 22 : 68); i += 1) {
      const drift = random(i + 183);
      const start = i < 23 ? 0 : 1.01 + drift * 4.15;
      const life = between(age, start, start + 1.3 + random(i + 355) * 2.08);
      if (life <= 0 || life >= 1) continue;
      const phi = Math.PI + (i * 1.97 % Math.PI);
      const speed = 112 + random(i + 721) * 460;
      const spread = Math.sin(life * Math.PI / 2);
      const x = 800 + Math.cos(phi) * speed * spread + Math.sin(life * 3 + i) * 28;
      const y = 412 + Math.sin(phi) * speed * spread * .67 - 50 * life;
      const color = ["#ff8ec1", "#ffdfa5", "#c9a3ff", "#fca5a8"][i % 4];
      ctx.save();
      ctx.globalAlpha *= Math.min(1, life * 17) * (1 - ease(life, .56, 1));
      if (i % 3 === 0) star(ctx, x, y, 6 + random(i + 19) * 13, life * 2, color);
      else heart(ctx, x, y, 9 + random(i + 81) * 23, color, Math.cos(i) * .28 + life * .23);
      ctx.restore();
    }
  }

  function kissSparks(ctx, time, couple) {
    KISSES.forEach((at, index) => {
      const life = between(time, at, at + .78);
      if (life <= 0 || life >= 1) return;
      const side = index % 2 === 0 ? -1 : 1;
      const { x, y } = kissTarget(couple[side === -1 ? 1 : 0], -side);
      ctx.save();
      ctx.globalAlpha *= 1 - ease(life, .36, 1);
      const travel = ease(life, 0, .89);
      lips(ctx, x + side * travel * 42, y - travel * 88, .47 + travel * .46, side * .32);
      for (let spark = 0; spark < 5; spark += 1) {
        const phi = Math.PI * (1 + spark / 4);
        const spread = 15 + travel * 65;
        const px = x + spread * Math.cos(phi);
        const py = y + spread * Math.sin(phi);
        star(ctx, px, py, 4 + 7 * (1 - life), life, spark % 2 ? "#ffedb8" : "#ffbcdb");
      }
      ctx.restore();
    });
  }

  function stageFrame(ctx, seconds, reduced, backdrop) {
    const time = sceneTime(seconds);
    const index = Math.max(0, STOPS.findLastIndex((start) => time >= start));
    const beatTime = time - STOPS[index];
    const magic = ease(time, 37.1, 40.32);
    const palette = time < 2 ? CAST[0].color : CAST[index + 1].color;
    ctx.drawImage(backdrop, 0, 0);
    lightStage(ctx, time, magic, time < 37.1 ? palette : "#ff95c9");
    loveBackdrop(ctx, time, reduced);

    if (time < 2) {
      glow(ctx, 730, 573, 291, "#c497ff", ease(time, .1, .48) * .28);
      cast.draw(ctx, [pose(0, 730, { alpha: ease(time, .17, .7),
        head: reduced ? 0 : Math.sin(time * 4.1) * .045 })]);
    } else if (time < 37.1) {
      const actors = LoveStage.drawEncounter(ctx, cast, index, beatTime, reduced);
      if (index === 3) thought(ctx, actors[1], beatTime);
    } else {
      const couple = lovers(time, reduced);
      const incoming = time >= 39.34 ? reunion(time, couple, reduced) : [];
      cast.draw(ctx, [...incoming, ...couple]);
      scalpLights(ctx, time, couple, reduced);
      kissSparks(ctx, time, couple);
    }
    board(ctx, time, time < 2 ? 0 : index + 1, 800, 825);

    const opacity = 1 - ease(time, 0, .31) + ease(time, 45.61, END);
    if (opacity > 0) {
      ctx.fillStyle = `rgba(8, 5, 15, ${opacity})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  function play(stage, startedAt = Date.now()) {
    return LoveStage.play(stage, startedAt, DURATION, stageFrame);
  }
  return Object.freeze({ duration: DURATION, preload: cast.preload, play });
})();
