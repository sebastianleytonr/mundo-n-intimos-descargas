"use strict";

window.LoveStage = (() => {
  const WIDTH = 1600;
  const HEIGHT = 900;
  const FLOOR = 688;
  const TAU = Math.PI * 2;
  const IMPACTS = ["¡PUM!", "¡ALTO!", "¡PAF!", "¡ZAS!", "¡TOMÁ!"];
  let backdrop;

  const kevin = { file: "kevin", color: "#b7a1ff", suit: "#513787", mouth: [.475, .713] };
  const dan = { file: "dan", color: "#96d4ff", suit: "#324e8f", mouth: [.420, .590] };

  function createCast(people) {
    const portraits = people.flatMap(person => person.alternate ? [person, person.alternate] : [person]);
    let ready;
    function preload(images) {
      if (!ready) {
        ready = Promise.all(portraits.map(async person => {
          const image = new Image();
          image.src = images[person.file];
          await image.decode();
          person.image = image;
        })).catch(error => {
          ready = null;
          throw error;
        });
      }
      return ready;
    }
    return {
      preload,
      draw(ctx, actors) {
        actors.forEach(actor => floorShadow(ctx, actor));
        actors.forEach(actor => character(ctx, actor, people[actor.index]));
      },
      point(actor, landmark) {
        const person = people[actor.index];
        const point = portraitPoint(actor, person, person[landmark]);
        if (!actor.expression) return point;
        const other = portraitPoint(actor, person.alternate, person.alternate[landmark]);
        return { x: mix(point.x, other.x, actor.expression), y: mix(point.y, other.y, actor.expression) };
      },
    };
  }

  const clamp = (n) => Math.max(0, Math.min(1, n));
  const smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));
  const between = (n, from, to) => clamp((n - from) / (to - from));
  const ease = (n, from, to) => smooth(between(n, from, to));
  const mix = (a, b, n) => a + (b - a) * n;
  const pulse = (n, from, peak, to) => ease(n, from, peak) * (1 - ease(n, peak, to));
  function random(seed) {
    const value = Math.sin(seed * 127.1 + 71.9) * 43758.5453;
    return value - Math.floor(value);
  }

  function ellipse(ctx, x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  function line(ctx, points, color, width) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function glow(ctx, x, y, radius, color, power = 1) {
    ctx.save();
    ctx.globalAlpha *= clamp(power);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.35, `${color}55`);
    gradient.addColorStop(1, `${color}00`);
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function type(ctx, value, x, y, { size = 32, color = "#fff4ed", stroke = null, font = "800" } = {}) {
    ctx.font = `${font} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(2, size * .12);
      ctx.lineJoin = "round";
      ctx.strokeText(value, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function heart(ctx, x, y, size, color, angle = 0, stroke = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(0, .52);
    ctx.bezierCurveTo(-.21, .3, -.59, .04, -.56, -.22);
    ctx.bezierCurveTo(-.54, -.55, -.16, -.58, 0, -.29);
    ctx.bezierCurveTo(.16, -.58, .54, -.55, .56, -.22);
    ctx.bezierCurveTo(.59, .04, .21, .3, 0, .52);
    if (stroke) {
      ctx.strokeStyle = color;
      ctx.lineWidth = .035;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  function star(ctx, x, y, radius, angle, color, spikes = 4) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let point = 0; point < spikes * 2; point += 1) {
      const direction = angle + point * Math.PI / spikes;
      const length = radius * (point % 2 ? .27 : 1);
      ctx.lineTo(x + Math.cos(direction) * length, y + Math.sin(direction) * length);
    }
    ctx.closePath();
    ctx.fill();
  }

  function makeBackdrop() {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d");
    const wall = ctx.createRadialGradient(800, 405, 32, 800, 395, 795);
    wall.addColorStop(0, "#322049");
    wall.addColorStop(.53, "#1e132f");
    wall.addColorStop(1, "#080710");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    for (let arch = 0; arch < 5; arch += 1) {
      ctx.beginPath();
      ctx.ellipse(800, 584, 245 + arch * 108, 279 + arch * 72, 0, Math.PI, TAU);
      ctx.strokeStyle = arch === 3 ? "#ec96cb37" : "#a276c139";
      ctx.lineWidth = arch === 3 ? 2 : 1;
      ctx.stroke();
    }

    for (let i = 0; i < 155; i += 1) {
      const x = random(i + 1) * WIDTH;
      const y = 70 + random(i + 163) * 490;
      if (x < 155 || x > 1445 || y < 45) continue;
      ellipse(ctx, x, y, 1 + (i % 3) * .5, 1 + (i % 3) * .5, i % 5 ? "#e1bdff28" : "#f9b0d860");
    }

    const floor = ctx.createLinearGradient(0, 558, 0, 900);
    floor.addColorStop(0, "#2c1b3c");
    floor.addColorStop(.65, "#1b132b");
    floor.addColorStop(1, "#0d0a17");
    ctx.fillStyle = floor;
    ctx.fillRect(0, 566, WIDTH, HEIGHT - 566);
    line(ctx, [[0, 566], [WIDTH, 566]], "#edafd637", 2);
    for (let column = -6; column <= 6; column += 1) {
      line(ctx, [[800 + column * 112, 566], [800 + column * 225, 900]], "#b886c61a", 1);
    }
    for (let row = 1; row <= 7; row += 1) {
      const y = 566 + row ** 2 * 7;
      line(ctx, [[0, y], [WIDTH, y]], "#b886c619", 1);
    }

    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(side === 1 ? 0 : WIDTH, 0);
      ctx.scale(side, 1);
      const wing = ctx.createLinearGradient(0, 0, 150, 0);
      wing.addColorStop(0, "#0c0815");
      wing.addColorStop(.52, "#160b21");
      wing.addColorStop(1, "#1e102a00");
      ctx.fillStyle = wing;
      ctx.fillRect(0, 0, 167, 900);
      line(ctx, [[76, 67], [76, 751], [54, 780]], "#c989b645", 1);
      line(ctx, [[90, 105], [90, 741]], "#f5a9c72b", 2);
      line(ctx, [[107, 273], [107, 724]], "#f5a9c725", 1);
      for (let bulb = 0; bulb < 10; bulb += 1) {
        const y = 112 + bulb * 62;
        ellipse(ctx, 76, y, 2.5, 2.5, "#e7a5c874");
      }
      ctx.restore();
    }
    return canvas;
  }

  function lightStage(ctx, time, progress, color) {
    ctx.save();
    glow(ctx, 800, 535, 435, color, .17 + progress * .24);
    for (const side of [-1, 1]) {
      const swing = Math.sin(time * .72 + side) * 50;
      const origin = 800 + side * 650;
      const focus = 800 - side * 138 + swing;
      const beam = ctx.createLinearGradient(origin, -10, focus, 690);
      beam.addColorStop(0, `${color}35`);
      beam.addColorStop(.65, `${color}0e`);
      beam.addColorStop(1, `${color}06`);
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(origin - 16, 0);
      ctx.lineTo(origin + 21, 0);
      ctx.lineTo(focus + 214 + progress * 80, 684);
      ctx.lineTo(focus - 165, 684);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = `${color}57`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(800, 687, 487, 52, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `${color}20`;
    ctx.beginPath();
    ctx.ellipse(800, 689, 528, 65, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function shoe(ctx, x, y, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.roundRect(-15, -17, 47, 23, [8, 15, 8, 7]);
    ctx.fillStyle = color;
    ctx.strokeStyle = "#160e27";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fill();
    line(ctx, [[-10, 1], [25, 1]], "#f6e7e7", 3);
    line(ctx, [[4, -12], [13, -12]], "#fff6ef", 2.5);
    ctx.restore();
  }

  function hand(ctx, x, y, open = 0) {
    ctx.save();
    ctx.translate(x, y);
    if (open > .2) {
      ctx.rotate(.24);
      const fingers = [[-10, 1], [-11, -17], [-4, -23], [4, -25], [12, -19]];
      for (const [position, tip] of fingers) {
        line(ctx, [[position * .67, 7], [position, tip * open]], "#220f2d", 11);
        line(ctx, [[position * .67, 7], [position, tip * open]], "#fff0dc", 6);
      }
    }
    ellipse(ctx, 0, 3, 15, 13, "#220f2d");
    ellipse(ctx, 0, 2, 11.5, 9.5, "#fff0dc");
    ctx.restore();
  }

  function limbs(ctx, person, pose) {
    const { walk, stride, kick, parry, reach } = pose;
    const forward = Math.sin(stride) * walk;
    const up = Math.cos(stride) * walk;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const side of [-1, 1]) {
      const attack = side === 1 ? kick : 0;
      const footX = 28 * side + forward * 39 * side + attack * 130;
      const footY = -4 - Math.max(0, up * side) * 24 - attack * 88;
      const knee = [side * 25 + forward * side * 21 + attack * 72, -36 - attack * 47];
      const points = [[side * 25, -67], knee, [footX, footY - 10]];
      line(ctx, points, "#160e27", 24);
      line(ctx, points, person.suit, 15);
      shoe(ctx, footX, footY, -attack * .75 + forward * side * -.26, person.color);
    }

    for (const side of [-1, 1]) {
      const extension = side === 1 ? reach : 0;
      const block = side === 1 ? parry : 0;
      const elbow = [46 * side - forward * 17 * side + extension * 34 + block * 33, -98 - block * 17];
      const palm = [52 * side - forward * 27 * side + extension * 48 + block * 82, -88 - extension * 10 - block * 65];
      const points = [[side * 31, -127], elbow, palm];
      line(ctx, points, "#160e27", 23);
      line(ctx, points, person.suit, 16);
      hand(ctx, palm[0], palm[1], block);
    }
  }

  function outfit(ctx, person) {
    ctx.beginPath();
    ctx.moveTo(-39, -124);
    ctx.quadraticCurveTo(-35, -145, 0, -143);
    ctx.quadraticCurveTo(39, -145, 44, -125);
    ctx.quadraticCurveTo(54, -91, 40, -67);
    ctx.quadraticCurveTo(0, -52, -42, -67);
    ctx.quadraticCurveTo(-52, -90, -39, -124);
    ctx.closePath();
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#160e27";
    ctx.stroke();
    const fabric = ctx.createLinearGradient(-46, -140, 42, -60);
    fabric.addColorStop(0, person.suit);
    fabric.addColorStop(.76, person.suit);
    fabric.addColorStop(1, "#37203f");
    ctx.fillStyle = fabric;
    ctx.fill();
    line(ctx, [[-30, -73], [0, -69], [32, -73]], `${person.color}a0`, 2);
    ellipse(ctx, 15, -79, 3, 3, person.color);
  }

  function portraitSize(image) {
    const scale = Math.min(224 / image.naturalWidth, 205 / image.naturalHeight);
    return { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
  }

  function character(ctx, actor, person) {
    const { x, scale, dir, alpha, lift, walk, stride, angle, head, squash } = actor;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, FLOOR - lift - Math.abs(Math.sin(stride)) * walk * 6);
    ctx.scale(dir * scale, scale);
    ctx.rotate(angle);
    limbs(ctx, person, actor);
    outfit(ctx, person);
    ctx.translate(0, -119);
    ctx.rotate(head);
    ctx.scale(1 + squash * .11, 1 - squash * .14);
    ctx.scale(actor.portraitFlip ?? 1, 1);
    ctx.shadowColor = "#10051c";
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 4;
    const blend = actor.expression ?? 0;
    const opacity = ctx.globalAlpha;
    if (blend < 1) drawPortrait(ctx, person.image, opacity * (1 - blend));
    if (blend > 0) drawPortrait(ctx, person.alternate.image, opacity * blend);
    ctx.restore();
  }

  function drawPortrait(ctx, image, opacity) {
    const { width, height } = portraitSize(image);
    ctx.globalAlpha = opacity;
    ctx.drawImage(image, -width / 2, 26 - height, width, height);
  }

  function floorShadow(ctx, actor) {
    ctx.save();
    ctx.globalAlpha = actor.alpha;
    const shrink = 1 - Math.min(.44, actor.lift * .0017);
    ellipse(ctx, actor.x, FLOOR + 4, 76 * actor.scale * shrink, 14 * actor.scale * shrink, "#080514b7");
    ctx.restore();
  }

  function pose(index, x, values = {}) {
    return { index, x, dir: 1, walk: 0, stride: 0, lift: 0, angle: 0, head: 0, squash: 0,
      kick: 0, parry: 0, reach: 0, scale: 1, alpha: 1, ...values };
  }

  function encounter(index, t) {
    const side = index % 2 === 0 ? 1 : -1;
    const toStage = (x) => 800 + (x - 800) * side;
    const search = ease(t, .13, 1.55);
    const returnTogether = ease(t, 1.79, 3.49);
    const running = pulse(t, .08, .35, 1.72);
    const returning = ease(t, 1.8, 2.06) * (1 - ease(t, 3.17, 3.52));
    const runStride = (t - .28) * Math.PI / .27;
    const returnStride = (t - 2.03) * Math.PI / .31;
    const offer = pulse(t, 3.45, 3.93, 4.48);
    const lead = mix(mix(730, 1189, search), 649, returnTogether) + offer * 26;
    const guest = mix(mix(1680, 1398, ease(t, 1.02, 1.76)), 900, returnTogether);

    if (index === 5) {
      const coffee = pose(index, toStage(lead), {
        dir: side * (t >= 1.8 && t < 3.47 ? -1 : 1),
        walk: Math.max(running, returning), stride: t < 1.79 ? runStride : returnStride,
        angle: running * .11 + returning * .13, reach: pulse(t, 1.3, 1.55, 1.76) * .6,
      });
      const liten = pose(index + 1, toStage(guest), {
        dir: -side, walk: Math.max(returning, pulse(t, 1.01, 1.35, 1.8)),
        stride: returnStride - 1.15, angle: returning * .12,
      });
      return [coffee, liten];
    }

    const preparation = pulse(t, 3.97, 4.23, 4.41);
    const recoil = clamp((t - 4.4) / (index === 1 ? 1.38 : 1.48));
    const reaction = pulse(t, 4.34, 4.42, 4.76);
    const isStop = index === 1;
    const hit = pulse(t, 4.25, 4.4, isStop ? 5.13 : 4.83);
    const exit = recoil ** (isStop ? 1.55 : .84);
    const fall = Math.sin(Math.PI * recoil) * (isStop ? 34 : 128);
    const applicant = pose(index, toStage(mix(lead, -186, exit)), {
      dir: side * (t >= 1.8 && t < 3.47 ? -1 : 1),
      walk: Math.max(running, returning, isStop ? pulse(t, 4.7, 5.21, 5.78) : 0),
      stride: t < 1.79 ? runStride : returnStride,
      angle: running * .12 + returning * .12 + offer * .08 - (isStop ? .34 : 1.7) * recoil,
      head: -reaction * .14,
      lift: fall,
      reach: pulse(t, 1.28, 1.55, 1.8) * .66 + offer * .67,
      squash: reaction * .67,
      alpha: 1 - ease(recoil, .77, 1),
    });
    const asked = pose(index + 1, toStage(guest - ease(t, 4.75, 5.85) * 30), {
      dir: -side,
      walk: Math.max(returning, pulse(t, 1.01, 1.35, 1.8)),
      stride: returnStride - 1.15,
      angle: returning * .1 - preparation * .17 - hit * .14,
      head: -preparation * .09,
      lift: isStop ? 0 : hit * 17,
      kick: isStop ? 0 : hit,
      parry: isStop ? hit : 0,
    });
    return [applicant, asked];
  }

  function floatingHeart(ctx, t, side) {
    const invite = ease(t, 1.39, 1.63) * (1 - ease(t, 1.91, 2.13));
    const offer = ease(t, 3.52, 3.79) * (1 - ease(t, 4.34, 4.4));
    if (invite + offer <= 0) return;
    const move = ease(t, 3.67, 4.14);
    const x = invite ? 800 + side * (465 - (1 - invite) * 31) : 800 + side * mix(-139, -31, move);
    const y = invite ? 422 - invite * 92 : 376 - 58 * Math.sin(Math.PI * move);
    ctx.save();
    ctx.globalAlpha *= Math.max(invite, offer);
    glow(ctx, x, y, 87, "#fb70b4", .5);
    heart(ctx, x, y, (invite ? 34 : 54) + Math.sin(t * 9) * 3, "#ff9fcb", side * -.17);
    star(ctx, x - 36, y - 18, 10, .2, "#ffdec8");
    star(ctx, x + 41, y + 15, 8, .2, "#fff1de");
    ctx.restore();
  }

  function brokenHeart(ctx, x, y, life, side) {
    const opacity = 1 - ease(life, .24, .94);
    for (const half of [-1, 1]) {
      ctx.save();
      ctx.globalAlpha *= opacity;
      ctx.translate(x + half * (4 + life * 95), y - life * 62 + 135 * life ** 2);
      ctx.rotate(half * life * .93 + side * .15);
      ctx.beginPath();
      if (half < 0) {
        ctx.moveTo(1, -41);
        ctx.lineTo(1, -10);
        ctx.lineTo(-9, -2);
        ctx.lineTo(4, 10);
        ctx.lineTo(-1, 38);
        ctx.lineTo(-40, 38);
        ctx.lineTo(-40, -41);
      } else {
        ctx.moveTo(1, -41);
        ctx.lineTo(40, -41);
        ctx.lineTo(40, 38);
        ctx.lineTo(-1, 38);
        ctx.lineTo(4, 10);
        ctx.lineTo(-9, -2);
        ctx.lineTo(1, -10);
      }
      ctx.closePath();
      ctx.clip();
      heart(ctx, 0, 0, 62, "#ff8cbd");
      ctx.restore();
    }
  }

  function impact(ctx, index, t, side, reduced) {
    const elapsed = t - 4.4;
    if (elapsed < 0 || elapsed > 1) return;
    const x = 800 - side * 49;
    const y = index === 1 ? 534 : 580;
    const fade = 1 - ease(elapsed, .1, .72);
    ctx.save();
    ctx.globalAlpha *= fade;
    const color = index === 1 ? "#a4efcf" : "#ffce9a";
    if (index === 1) {
      for (let wave = 0; wave < 3; wave += 1) {
        const growth = between(elapsed - .05 * wave, 0, .36);
        const radius = 16 + growth * 86;
        ctx.beginPath();
        ctx.ellipse(x, y, radius * .47, radius, -.34 * side, 0, TAU);
        ctx.strokeStyle = color;
        ctx.lineWidth = 5 * (1 - growth);
        if (growth < 1) ctx.stroke();
      }
    } else {
      const radius = 75 * (1 - ease(elapsed, .03, .36));
      if (radius > 1) {
        star(ctx, x, y, radius, -.1, color, 8);
        star(ctx, x, y, radius * .57, -.22, "#fff5d9", 7);
      }
    }
    for (let i = 0; i < (reduced ? 4 : 11); i += 1) {
      const direction = TAU * i / 11;
      const distance = 24 + elapsed * (120 + random(i + 42) * 250);
      const px = x + Math.cos(direction) * distance - side * elapsed * 57;
      const py = y + Math.sin(direction) * distance * .7;
      if (i % 2) line(ctx, [[px, py], [px + Math.cos(direction) * 20, py + Math.sin(direction) * 20]], `${color}a0`, 3);
      else star(ctx, px, py, 13 * (1 - elapsed), direction + elapsed, color);
    }
    const textScale = .7 + .3 * ease(elapsed, 0, .12);
    ctx.translate(x - side * 90 * elapsed, y - 288 - elapsed * 58);
    ctx.rotate(side * -.13);
    ctx.scale(textScale, textScale);
    type(ctx, IMPACTS[index], 0, 0, { size: 69, color, stroke: "#2b1234", font: "900" });
    ctx.restore();
    brokenHeart(ctx, 800 - side * 31, 378, elapsed, side);
  }

  function portraitPoint(actor, person, [imageX, imageY]) {
    const { width, height } = portraitSize(person.image);
    const photoX = (imageX - .5) * width * (actor.portraitFlip ?? 1);
    const photoY = 26 - (1 - imageY) * height;
    const headX = photoX * Math.cos(actor.head) - photoY * Math.sin(actor.head);
    const headY = photoX * Math.sin(actor.head) + photoY * Math.cos(actor.head) - 119;
    const x = (headX * Math.cos(actor.angle) - headY * Math.sin(actor.angle)) * actor.scale * actor.dir;
    const y = (headX * Math.sin(actor.angle) + headY * Math.cos(actor.angle)) * actor.scale;
    return { x: actor.x + x, y: FLOOR - actor.lift + y };
  }

  function lips(ctx, x, y, scale, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(-23, 1);
    ctx.bezierCurveTo(-12, -1, -10, -17, 0, -8);
    ctx.bezierCurveTo(9, -16, 11, -4, 23, 1);
    ctx.bezierCurveTo(9, 19, -8, 19, -23, 1);
    ctx.fillStyle = "#ff97b8";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-19, 2);
    ctx.quadraticCurveTo(0, 8, 19, 2);
    ctx.strokeStyle = "#982957";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function play(stage, startedAt, duration, drawScene) {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.className = "love-chain-canvas";
    canvas.setAttribute("aria-hidden", "true");
    stage.classList.add("love-stage");
    stage.append(canvas);
    const ctx = canvas.getContext("2d", { alpha: false });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    backdrop ??= makeBackdrop();
    let frame;

    function draw() {
      const time = Math.max(0, Date.now() - startedAt);
      drawScene(ctx, time / 1000, reduced, backdrop);
      if (time < duration) frame = requestAnimationFrame(draw);
    }

    draw();
    return {
      stop() {
        cancelAnimationFrame(frame);
        canvas.remove();
      },
    };
  }

  function drawEncounter(ctx, cast, index, t, reduced) {
    const actors = encounter(index, t);
    ctx.save();
    if (!reduced && index < 5 && index !== 1 && t >= 4.4 && t <= 4.61) {
      const echo = (t - 4.4) / .21;
      ctx.translate(Math.sin(echo * TAU * 3) * (1 - echo) * 8, 0);
    }
    cast.draw(ctx, actors);
    const side = index % 2 === 0 ? 1 : -1;
    floatingHeart(ctx, t, side);
    if (index < 5) impact(ctx, index, t, side, reduced);
    ctx.restore();
    return actors;
  }

  return Object.freeze({ WIDTH, HEIGHT, FLOOR, TAU, kevin, dan, createCast, play, drawEncounter,
    between, ease, mix, pulse, random, ellipse, line, glow, type, heart, star, lips, lightStage, pose });
})();
