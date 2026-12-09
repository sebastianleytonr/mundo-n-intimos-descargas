"use strict";

window.DanSamus = (() => {
  const { WIDTH, HEIGHT, FLOOR, TAU, between, ease, mix, pulse, glow, heart, star, lips, pose } = LoveStage;
  const cues = LoveChainTimeline.danSamus;
  const cast = LoveStage.createCast([
    { ...LoveStage.kevin }, { ...LoveStage.dan, cheek: [.268, .535] },
    { file: "samus", color: "#82e5ff", suit: "#204f8a", mouth: [.42, .43],
      alternate: { file: "samusKiss", mouth: [.182, .424] } },
  ]);

  function camera(ctx, time, reduced) {
    const firstTrip = ease(time, .65, 2.05) * (1 - ease(time, 2.35, 3.67));
    const secondTrip = ease(time, cues.search, 7.65) * (1 - ease(time, 8.15, 9.8));
    const closeUp = ease(time, 9.35, 10.6) * (1 - ease(time, cues.exit, 14.42));
    const zoom = reduced ? 1.16 : 1.28 + .41 * closeUp;
    const pan = reduced ? 0 : 140 * firstTrip - 155 * secondTrip;
    ctx.translate(WIDTH / 2, HEIGHT / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-800 - pan, reduced ? -463 : -463 - 55 * closeUp);
  }

  // Dos arcos de luz se abren alrededor de Samus y se apagan cuando empieza a caminar.
  function arrivalLight(ctx, time, reduced) {
    const open = ease(time, cues.arrival - .32, cues.arrival + .23);
    const power = open * (1 - ease(time, 8.12, 8.73));
    if (power <= 0) return;
    const x = 222, y = FLOOR - 151;
    ctx.save();
    ctx.globalAlpha *= power;
    glow(ctx, x, y, 235, "#4dcdfc", .57);
    ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      const turn = i * Math.PI + (reduced ? 0 : (time - cues.arrival) * .86);
      ctx.beginPath();
      ctx.ellipse(x, y, 122 * open + 1, 175, -.12, turn, turn + Math.PI * .87);
      ctx.strokeStyle = i ? "#91dfff" : "#e9fbff";
      ctx.lineWidth = i ? 2 : 4;
      ctx.stroke();
    }
    for (let i = 0; i < (reduced ? 5 : 13); i++) {
      const a = i * TAU / 13 + time * .48;
      star(ctx, x + 147 * Math.cos(a), y + 181 * Math.sin(a), 3 + i % 4, a, "#c2f6ff");
    }
    ctx.restore();
  }

  function couple(time) {
    const search = ease(time, cues.search, 7.68);
    const escort = ease(time, 8.09, 9.83);
    const approach = ease(time, 9.83, 10.6);
    const exit = ease(time, cues.exit, 14.94);
    const contact = Math.max(...cues.kisses.map(at => pulse(time, at - .24, at, at + .30)));
    const expression = Math.max(...cues.kisses.map(at =>
      ease(time, at - .31, at - .12) * (1 - ease(time, at + .13, at + .34))));
    const turn = time < 8.09 || time >= 9.8;
    const run = pulse(time, cues.search, 6.52, 7.68);
    const walkBack = ease(time, 8.09, 8.33) * (1 - ease(time, 9.49, 9.83));
    const walkOut = ease(time, cues.exit, 13.49);
    const stride = time * Math.PI / .27;
    const dan = pose(1, mix(mix(870, 396, search), 923, escort) - approach * 57, {
      dir: turn ? -1 : 1, portraitFlip: time >= 9.8 ? -1 : 1,
      walk: Math.max(run, walkBack, walkOut), stride,
      angle: .10 * (run + walkBack) + .07 * approach * (1 - walkOut) + .04 * contact,
      head: -.035 * contact, reach: pulse(time, 7.42, 7.76, 8.25) + .50 * approach,
    });
    const samus = pose(2, mix(222, 685, escort) + 45 * approach, {
      dir: time < cues.exit ? 1 : -1, portraitFlip: -1,
      alpha: ease(time, cues.arrival, 7.83), lift: (1 - ease(time, cues.arrival, 7.92)) * 26,
      walk: Math.max(walkBack, walkOut), stride: stride - 1.35, angle: .07 * walkBack + .07 * contact,
      head: .08 * contact, reach: .34 * approach * (1 - walkOut), expression,
    });
    const cheek = cast.point(dan, "cheek");
    const mouth = cast.point(samus, "mouth");
    const distance = (cheek.x - mouth.x) * contact;
    samus.x += distance * .55;
    dan.x -= distance * .45;
    dan.lift += Math.max(0, cheek.y - mouth.y) * contact;
    samus.lift += Math.max(0, mouth.y - cheek.y) * contact;
    dan.x -= 1070 * exit;
    samus.x -= 1090 * exit;
    return [dan, samus];
  }

  function heartLights(ctx, time, reduced) {
    const bloom = ease(time, 9.48, 10.82) * (1 - ease(time, 13.35, 14.45));
    if (!bloom) return;
    ctx.save();
    ctx.globalAlpha *= bloom;
    glow(ctx, 800, 505, 320, "#fa7da8", .37);
    heart(ctx, 796, 495, 335, "#dc8bcf77", 0, true);
    heart(ctx, 796, 495, 355, "#ffc5ba38", 0, true);
    for (let i = 0; i < (reduced ? 6 : 16); i++) {
      const side = i % 2 ? 1 : -1;
      const distance = 157 + LoveStage.random(i + 28) * 171;
      const drift = reduced ? .55 : ((time - 9.48) * .29 + i * .27) % 1;
      const x = 800 + side * (distance + Math.sin(drift * 4 + i) * 10);
      const y = 630 - drift * 305;
      ctx.globalAlpha = bloom * Math.sin(drift * Math.PI);
      if (i % 3 === 0) star(ctx, x, y, 5 + i % 6, .1 + drift * .35, "#ffe4af");
      else heart(ctx, x, y, 8 + i % 7, i % 2 ? "#ffbbd5" : "#c7b9ff", side * .23);
    }
    ctx.restore();
  }

  function kissMarks(ctx, time, cheek) {
    cues.kisses.forEach((at, i) => {
      const life = between(time, at, at + .67);
      if (life <= 0 || life >= 1) return;
      const direction = i % 2 ? -1 : 1;
      const x = cheek.x + direction * (14 + life * 55), y = cheek.y - 121 - life * 71;
      ctx.save();
      ctx.globalAlpha *= 1 - ease(life, .40, 1);
      lips(ctx, x, y, .64 + life * .35, direction * .22);
      star(ctx, x + 23, y - 10, 7 - life * 5, .10, "#fff0cb");
      star(ctx, x - 21, y + 13, 5 - life * 3, .28, "#ffcbe0");
      ctx.restore();
    });
  }

  function frame(ctx, time, reduced, backdrop) {
    ctx.save();
    camera(ctx, time, reduced);
    ctx.drawImage(backdrop, 0, 0);
    LoveStage.lightStage(ctx, time, ease(time, 7.22, 9.8) * .50, "#a8c6ff");
    if (time < cues.search) {
      const beat = LoveChainTimeline.sceneTime(time) - 2;
      if (beat < 0) cast.draw(ctx, [pose(0, 730, { head: reduced ? 0 : Math.sin(time * 5) * .045 })]);
      else LoveStage.drawEncounter(ctx, cast, 0, beat, reduced);
    } else {
      arrivalLight(ctx, time, reduced);
      heartLights(ctx, time, reduced);
      const [dan, samus] = couple(time);
      cast.draw(ctx, samus.alpha > 0 ? [dan, samus] : [dan]);
      if (time >= cues.kisses[0]) kissMarks(ctx, time, cast.point(dan, "cheek"));
    }
    ctx.restore();
    const fade = ease(time, 14.53, cues.duration / 1000);
    if (fade) {
      ctx.fillStyle = `rgba(8, 5, 15, ${fade})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  function play(stage, startedAt = Date.now()) {
    return LoveStage.play(stage, startedAt, cues.duration, frame);
  }
  return Object.freeze({ preload: cast.preload, play });
})();
