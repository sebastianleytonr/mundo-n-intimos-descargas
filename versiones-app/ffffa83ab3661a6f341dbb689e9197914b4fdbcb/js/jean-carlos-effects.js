"use strict";

// La misma línea de tiempo gobierna los proyectiles, sus choques y el destello.
window.JeanCarlosEffects = (() => {
  const WIDTH = 1280, HEIGHT = 720;
  const CENTER = [640, 316];
  const CYAN = "69, 221, 255", VIOLET = "219, 106, 255", WHITE = "246, 252, 255";
  const BEAMS_AT = 7.35, BURST_AT = 9.5, WHITE_AT = 9.98, SMOKE_AT = 10.14;
  const TAU = Math.PI * 2;
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = value => { const x = clamp(value); return x * x * (3 - 2 * x); };
  const mix = (a, b, progress) => a + (b - a) * progress;
  const ink = (color, opacity) => `rgba(${color}, ${clamp(opacity)})`;

  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  const roll = random(3719);
  const volleyCount = 24;
  const firstGap = .41, lastGap = .10;
  const gapStep = (firstGap - lastGap) / (volleyCount - 2);
  const volleys = Array.from({ length: volleyCount }, (_, index) => {
    const pace = index / (volleyCount - 1);
    // Cada choque acorta el intervalo y las ráfagas tardan menos en llegar.
    const hit = 1.4 + index * (firstGap - gapStep * (index - 1) / 2);
    return {
      hit,
      leftStart: hit - mix(.35, .165, pace),
      rightStart: hit - mix(.33, .15, pace),
      point: [CENTER[0] + (roll() - .5) * 197, CENTER[1] + (roll() - .5) * 196],
      turn: (roll() - .5) * 100,
      phase: roll() * TAU,
      heavy: index % 4 === 0 || index === 23,
    };
  });

  function recoilAt(time, side) {
    const launch = side === 1 ? "leftStart" : "rightStart";
    for (let index = volleys.length - 1; index >= 0; index--) {
      const age = time - volleys[index][launch];
      if (age >= 0) return Math.sin(Math.PI * clamp(age / .105)) ** 2;
    }
    return 0;
  }

  const shards = Array.from({ length: 58 }, () => ({
    angle: roll() * TAU, speed: 82 + roll() * 419, life: .16 + roll() * .36,
    width: .65 + roll() * 1.8, color: roll() < .27 ? "255, 184, 105" : WHITE,
  }));

  const smokeBanks = Array.from({ length: 21 }, (_, index) => ({
    side: index % 2 ? 1 : -1, distance: 80 + roll() * 267, y: roll() * HEIGHT,
    size: 115 + roll() * 230, drift: (roll() - .5) * 115, tone: roll(),
  }));

  const embers = Array.from({ length: 25 }, (_, index) => ({
    x: roll() * WIDTH, y: index % 2 ? 55 + roll() * 125 : 540 + roll() * 160,
    speed: 16 + roll() * 65, size: .6 + roll() * 1.65, phase: roll() * TAU,
    color: index % 3 === 0 ? CYAN : index % 3 === 1 ? VIOLET : "255, 203, 128",
  }));

  const airStreaks = Array.from({ length: 30 }, (_, index) => ({
    side: index % 2 ? 1 : -1, y: index % 4 > 1 ? 11 + roll() * 115 : 573 + roll() * 152,
    length: 20 + roll() * 132, phase: roll(), velocity: 1.2 + roll() * 2.15,
  }));

  function halo(ctx, x, y, radius, color, strength) {
    if (strength <= 0) return;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, ink(color, strength));
    glow.addColorStop(.34, ink(color, strength * .33));
    glow.addColorStop(1, ink(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function circle(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function ring(ctx, x, y, radius, angle, arc, width, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, angle, angle + arc);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function line(ctx, x, y, endX, endY, width, color) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function speedStreaks(ctx, time) {
    const battle = smooth((time - 1.03) / .32) * (1 - smooth((time - 9.28) / .22));
    if (!battle) return;
    const force = time < BEAMS_AT ? .68 : 1;
    for (const streak of airStreaks) {
      const progress = (time * streak.velocity + streak.phase) % 1;
      const x = CENTER[0] + streak.side * (260 + 460 * progress);
      const y = mix(CENTER[1], streak.y, .62 + .45 * progress);
      const endX = x - streak.side * streak.length;
      const endY = mix(y, CENTER[1], .083 + progress * .045);
      const brightness = Math.sin(progress * Math.PI) * battle * force;
      line(ctx, x, y, endX, endY, .65 + progress * .88, ink(streak.side < 0 ? CYAN : VIOLET, .4 * brightness));
    }
  }

  function muzzle(ctx, hand, color, age) {
    const strength = 1 - clamp(age / .115);
    if (strength <= 0) return;
    const [x, y] = hand;
    halo(ctx, x, y, 45, color, .65 * strength);
    ring(ctx, x, y, 5 + age * 193, age * 11, 4.1, 2, ink(color, .75 * strength));
    circle(ctx, x, y, 3 + 3 * strength, ink(WHITE, strength * .89));
  }

  function spell(ctx, hand, volley, time, start, color, side, branch = 0) {
    const launch = start + Math.abs(branch) * .019 + Math.max(0, branch) * .021;
    const progress = (time - launch) / (volley.hit - launch);
    if (progress < 0 || progress > 1) return;
    if (!branch) muzzle(ctx, hand, color, time - launch);

    // Las trayectorias cruzan el aire en abanico y convergen en el mismo choque.
    const [x, y] = hand, [targetX, targetY] = volley.point;
    const dx = targetX - x, dy = targetY - y;
    const turn = volley.turn * side + branch * (46 + Math.abs(volley.turn) * .47);
    const position = along => [x + dx * along, y + dy * along + Math.sin(along * Math.PI) * turn];
    const [headX, headY] = position(progress);
    const [tailX, tailY] = position(Math.max(0, progress - .57));
    const [tipX, tipY] = position(Math.max(0, progress - .08));
    const fade = smooth(progress * 7), speed = Math.hypot(dx, dy) || 1;
    const nx = -dy / speed, ny = dx / speed;
    const width = (volley.heavy ? 15 : 10.5) * fade * (branch ? .51 : 1);
    const ribbon = ctx.createLinearGradient(tailX, tailY, headX, headY);
    ribbon.addColorStop(0, ink(color, 0));
    ribbon.addColorStop(.57, ink(color, .47 * fade));
    ribbon.addColorStop(1, ink(color, .98 * fade));
    ctx.fillStyle = ribbon;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.quadraticCurveTo(tipX + nx * width, tipY + ny * width, headX, headY);
    ctx.quadraticCurveTo(tipX - nx * width, tipY - ny * width, tailX, tailY);
    ctx.fill();
    halo(ctx, headX, headY, 17 + width * 1.9, color, (branch ? .39 : .69) * fade);
    line(ctx, tipX, tipY, headX, headY, 1.7 + width * .37, ink(WHITE, (branch ? .76 : .97) * fade));
    if (!branch) {
      for (const offset of [-.38, .32]) {
        const spread = offset * (14 + width * 2) * fade;
        line(ctx, tailX, tailY + spread * 1.5, headX - dx * .12, headY + spread, 1.12, ink(color, .63 * fade));
      }
    }
  }

  function impact(ctx, volley, age, reducedMotion) {
    if (age < 0 || age > .47) return;
    const [x, y] = volley.point;
    const strength = 1 - clamp(age / .47);
    const charge = volley.heavy ? 1 : .68;
    const haloPower = reducedMotion ? .51 : .84;
    halo(ctx, x, y, 29 + age * 160 * charge, WHITE, strength ** 2 * charge * haloPower);
    ring(ctx, x, y, 3 + age * 213 * charge, volley.phase, TAU, 1.2 + strength, ink(CYAN, .77 * strength));
    ring(ctx, x, y, 6 + age * 157 * charge, volley.phase - age * 6, 3.5, 2, ink(VIOLET, strength));
    const count = reducedMotion ? 5 : volley.heavy ? 17 : 11;
    for (let index = 0; index < count; index++) {
      const shard = shards[index];
      const life = 1 - clamp(age / shard.life);
      if (!life) continue;
      const angle = shard.angle + volley.phase;
      const dx = Math.cos(angle) * age * shard.speed * charge, dy = Math.sin(angle) * age * shard.speed * charge;
      line(ctx, x + dx * .65, y + dy * .65, x + dx, y + dy + age ** 2 * 46, shard.width, ink(shard.color, life * .91));
    }
  }

  function energyBeam(ctx, hand, end, time, power, color, phase, reducedMotion) {
    const [x, y] = hand, [endX, endY] = end;
    const dx = endX - x, dy = endY - y;
    const wobble = reducedMotion ? 2.6 : 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let index = 1; index <= 16; index++) {
      const progress = index / 16;
      const motion = Math.sin(progress * Math.PI) * wobble;
      const offset = (Math.sin(progress * 19 - time * 24 + phase) + .34 * Math.sin(progress * 75 + time * 17)) * motion;
      ctx.lineTo(x + dx * progress, y + dy * progress + offset);
    }
    const width = 8 + 23 * power;
    for (const [size, colorInk] of [
      [width * 3.6, ink(color, .13)], [width * 2.05, ink(color, .32)],
      [width, ink(color, .92)], [width * .61, ink(WHITE, .66)], [width * .24, "#fff"],
    ]) {
      ctx.strokeStyle = colorInk;
      ctx.lineWidth = size;
      ctx.stroke();
    }

    const streamers = reducedMotion ? 5 : 13;
    for (let index = 0; index < streamers; index++) {
      const progress = ((time - BEAMS_AT) * (1.3 + index % 3 * .24) + index / streamers) % 1;
      const offset = Math.sin(progress * 19 + index * 2) * (12 + width * .8);
      const px = x + dx * progress, py = y + dy * progress + offset;
      line(ctx, px - dx * .11, py - dy * .11 + offset * .24, px, py, 1.3, ink(index % 3 ? color : WHITE, .28 + .58 * progress));
    }
    halo(ctx, x, y, 35 + width * .8, color, .72);
    circle(ctx, x, y, 3 + width * .16, "#fff");
  }

  function finishingBeams(ctx, time, left, right, reducedMotion) {
    const progress = clamp((time - BEAMS_AT) / (BURST_AT - BEAMS_AT));
    const power = .22 + progress * .78;
    const reach = smooth((time - BEAMS_AT) / .19);
    for (const [hand, color, phase] of [[left, CYAN, 0], [right, VIOLET, 2.4]]) {
      const tip = [mix(hand[0], CENTER[0], reach), mix(hand[1], CENTER[1], reach)];
      if (reach > .01) energyBeam(ctx, hand, tip, time, power, color, phase, reducedMotion);
    }
    if (reach < .99) return;
    const [x, y] = CENTER;
    const radius = 16 + progress ** 1.6 * 60;
    halo(ctx, x, y, radius * 2.9, VIOLET, .59);
    halo(ctx, x, y, radius * 1.9, CYAN, .87);
    ring(ctx, x, y, radius, time * 8, 4.7, 2.2, ink(CYAN, .89));
    ring(ctx, x, y, radius * 1.18, -time * 5, 4.2, 2.3, ink(VIOLET, .86));
    ring(ctx, x, y, radius * 1.46, time * 3, 3, 1.8, ink(WHITE, .61));
    circle(ctx, x, y, radius * .55, ink(CYAN, .85));
    circle(ctx, x, y, radius * .32, "#fff");
  }

  function blast(ctx, time, reducedMotion) {
    if (time >= WHITE_AT) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      return;
    }
    const progress = clamp((time - BURST_AT) / (WHITE_AT - BURST_AT));
    const [x, y] = CENTER;
    const radius = 48 + 815 * progress ** 1.43;
    halo(ctx, x, y, radius * 1.46, CYAN, .9);
    ring(ctx, x, y, radius * 1.23, 0, TAU, 2.6 + progress * 4, ink(VIOLET, .86 - progress * .43));
    ring(ctx, x, y, radius * 1.13, 0, TAU, 2.5, ink(CYAN, .95));
    for (const shard of shards.slice(0, reducedMotion ? 13 : 39)) {
      const dx = Math.cos(shard.angle), dy = Math.sin(shard.angle);
      const length = radius * 1.27 + progress * shard.speed * .82;
      const tail = radius * .68;
      line(ctx, x + dx * tail, y + dy * tail, x + dx * length, y + dy * length, shard.width * 1.45, ink(shard.color, .77 - progress * .4));
    }
    const glow = ctx.createRadialGradient(x, y, radius * .45, x, y, radius);
    glow.addColorStop(0, "#fff");
    glow.addColorStop(.75, "#fbfeff");
    glow.addColorStop(.93, "#d2f8ff");
    glow.addColorStop(1, ink(CYAN, 0));
    circle(ctx, x, y, radius, glow);
    const wash = smooth((progress - .71) / .29);
    ctx.fillStyle = ink(WHITE, wash);
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function smoke(ctx, time, reducedMotion) {
    const elapsed = time - SMOKE_AT;
    const clearing = smooth(elapsed / 1.7);
    const smokeCount = reducedMotion ? 12 : smokeBanks.length;
    for (let index = 0; index < smokeCount; index++) {
      const cloud = smokeBanks[index];
      const surge = clearing * (395 + cloud.tone * 112);
      const x = CENTER[0] + cloud.side * (cloud.distance + surge);
      const y = cloud.y + cloud.drift * clearing;
      const size = cloud.size * (1 + elapsed * .19);
      const strength = (1 - clearing) * (.49 + cloud.tone * .37);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.4, .76 + cloud.tone * .28);
      halo(ctx, 0, 0, size, cloud.side < 0 ? "181, 224, 246" : "207, 185, 239", strength);
      halo(ctx, -cloud.side * 27, -17, size * .77, "245, 246, 255", strength * .42);
      ctx.restore();
    }
    ctx.fillStyle = ink("255, 255, 255", 1 - smooth(elapsed / .67));
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function endEmbers(ctx, time, reducedMotion) {
    const progress = smooth((time - 10.72) / 1.6);
    for (const ember of embers.slice(0, reducedMotion ? 9 : embers.length)) {
      const x = (ember.x + (time - 10.72) * ember.speed) % WIDTH;
      const y = ember.y + Math.sin(time * .74 + ember.phase) * 11;
      const strength = (.42 + .27 * Math.sin(time * 2.1 + ember.phase)) * progress;
      line(ctx, x - 7, y + 1, x, y, ember.size, ink(ember.color, strength));
      circle(ctx, x, y, ember.size * .69, ink(WHITE, strength));
    }
  }

  function draw(ctx, time, left, right, reducedMotion = false) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (!reducedMotion && time < BURST_AT) speedStreaks(ctx, time);
    if (time >= SMOKE_AT) {
      if (time < 11.88) smoke(ctx, time, reducedMotion);
      endEmbers(ctx, time, reducedMotion);
    } else if (time >= BURST_AT) {
      blast(ctx, time, reducedMotion);
    } else if (time >= BEAMS_AT) {
      finishingBeams(ctx, time, left, right, reducedMotion);
    } else {
      for (const volley of volleys) {
        if (time < Math.min(volley.leftStart, volley.rightStart) || time > volley.hit + .47) continue;
        for (const branch of reducedMotion ? [0] : [-1, 1, 0]) {
          spell(ctx, left, volley, time, volley.leftStart, CYAN, 1, branch);
          spell(ctx, right, volley, time, volley.rightStart, VIOLET, -1, branch);
        }
        impact(ctx, volley, time - volley.hit, reducedMotion);
      }
    }
    ctx.restore();
  }

  return Object.freeze({ draw, recoilAt });
})();
