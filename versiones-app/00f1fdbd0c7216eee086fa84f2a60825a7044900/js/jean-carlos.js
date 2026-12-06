"use strict";

window.JeanCarlos = (() => {
  const width = 1280, height = 720;
  // Regiones de cuerpo entero y posición de cada palma en la ilustración original.
  const alphinaud = { crop: [144, 0, 476, 433], palm: [444, 66] };
  const fandaniel = { crop: [1130, 6, 509, 428], palm: [52, 58] };
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => 1 - (1 - clamp(value)) ** 3;
  const pulse = (time, at, span) => Math.exp(-(((time - at) / span) ** 2));

  function pose(time, side, reducedMotion) {
    const hero = side === 1;
    const entrance = ease((time - (hero ? 0.02 : 0.13)) / (hero ? 0.72 : 0.77));
    const dance = ease((time - 0.83) / 0.85) * (1 - ease((time - 7.22) / 0.85));
    const power = clamp((time - 7.35) / 2.15);
    const recoil = JeanCarlosEffects.recoilAt(time, side);
    const dash = pulse(time, hero ? 2.58 : 3.06, 0.33) - pulse(time, hero ? 4.36 : 4.97, 0.38)
      + pulse(time, hero ? 6.29 : 6.7, 0.33);
    const moving = reducedMotion ? 0.28 : 1;
    const settle = (hero ? 273 : 1007) + side * 27 * power;
    const start = hero ? -280 : 1560;
    const lean = (1 - entrance) * -0.22 + dance * (0.066 * Math.sin(time * 5.2 + side) + dash * 0.15) - recoil * 0.065;
    return {
      x: start + (settle - start) * entrance + side * moving * (dance * (37 * Math.sin(time * 1.9 + side) + 48 * dash) - recoil * 12),
      y: (hero ? 405 : 388) + (hero ? 91 : -74) * (1 - entrance)
        + moving * (dance * (56 * Math.sin(time * 2.45 + side * 1.13) - 53 * dash) - 15 * power),
      height: (hero ? 406 : 420) + moving * (dance * 11 * Math.sin(time * 3.8 + side) + 23 * power),
      angle: side * lean * moving,
      recoil,
      dash: dance * Math.abs(dash),
    };
  }

  function drawFighter(context, atlas, sprite, position, opacity = 1) {
    const [x, y, w, h] = sprite.crop;
    const scale = position.height / h;
    const palmX = (sprite.palm[0] - w / 2) * scale;
    const palmY = (sprite.palm[1] - h / 2) * scale;
    const cos = Math.cos(position.angle), sin = Math.sin(position.angle);
    context.save();
    context.translate(position.x, position.y);
    context.rotate(position.angle);
    context.globalAlpha = opacity;
    context.drawImage(atlas, x, y, w, h, -w * scale / 2, -h * scale / 2, w * scale, h * scale);
    context.restore();
    return [position.x + palmX * cos - palmY * sin, position.y + palmX * sin + palmY * cos];
  }

  function drawAura(context, fighter, color, strength) {
    const x = fighter.x, y = fighter.y - 27, radius = 160 + strength * 55;
    const aura = context.createRadialGradient(x, y, 16, x, y, radius);
    aura.addColorStop(0, `rgba(${color},.32)`);
    aura.addColorStop(.56, `rgba(${color},.11)`);
    aura.addColorStop(1, `rgba(${color},0)`);
    context.save();
    context.globalAlpha = .55 + strength * .45;
    context.fillStyle = aura;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    context.restore();
  }

  function drawNouliths(context, hand, time, strength, reducedMotion) {
    const positions = [[-132, -87], [-45, -63], [-39, 63], [-118, 118]];
    const orbit = reducedMotion ? 3 : 10;
    positions.forEach(([x, y], index) => {
      const phase = time * 5.6 + index * Math.PI / 2;
      context.save();
      context.translate(hand[0] + x + orbit * Math.sin(phase) - 9 * strength, hand[1] + y + orbit * Math.cos(phase));
      context.rotate(-y * .003 + .16 * Math.sin(phase));
      context.beginPath();
      context.moveTo(-26, 0);
      context.lineTo(-13, -7);
      context.lineTo(12, -5);
      context.lineTo(26, 0);
      context.lineTo(10, 5);
      context.lineTo(-14, 6);
      context.closePath();
      context.fillStyle = "#405d79";
      context.fill();
      context.strokeStyle = "#112238";
      context.lineWidth = 1.6;
      context.stroke();
      context.beginPath();
      context.moveTo(-22, -1);
      context.lineTo(-12, -5);
      context.lineTo(21, -1);
      context.lineTo(8, 1);
      context.closePath();
      context.fillStyle = "#d2f6ff";
      context.fill();
      context.fillStyle = "#c7fcff";
      context.beginPath();
      context.arc(18, 0, 1.6 + strength * 2, 0, Math.PI * 2);
      context.fill();
      context.restore();
    });
  }

  function renderCast(context, atlas, background, time, reducedMotion) {
    const left = pose(time, 1, reducedMotion), right = pose(time, -1, reducedMotion);
    const charge = clamp((time - 7.35) / 2.15);
    const shake = reducedMotion ? 0 : charge * 3 * Math.sin(time * 67);
    context.clearRect(0, 0, width, height);
    if (time >= 10) return [[], []];

    const pan = reducedMotion ? 0 : Math.sin(time * 1.3) * 1.4 + shake / 13;
    background.style.transform = `translate(${pan}cqw, ${pan * .18}cqh) scale(${1.04 + charge * .075})`;
    const dim = 1 - clamp((time - 9.54) / .4);
    context.save();
    context.translate(shake, shake * .3);
    drawAura(context, left, "37,167,250", Math.max(left.recoil, charge));
    drawAura(context, right, "187,67,249", Math.max(right.recoil, charge));
    if (!reducedMotion) {
      for (const [sprite, side, current] of [[alphinaud, 1, left], [fandaniel, -1, right]]) {
        const trailing = Math.max((1 - ease(time / .96)) * .9, current.dash);
        if (trailing < .13) continue;
        for (const lag of [.105, .055]) {
          drawFighter(context, atlas, sprite, pose(Math.max(0, time - lag), side, false), trailing * (lag < .08 ? .22 : .10));
        }
      }
    }
    const handLeft = drawFighter(context, atlas, alphinaud, left, dim);
    const handRight = drawFighter(context, atlas, fandaniel, right, dim);
    drawNouliths(context, handLeft, time, Math.max(left.recoil, charge) * dim, reducedMotion);
    context.restore();
    for (const hand of [handLeft, handRight]) {
      hand[0] += shake;
      hand[1] += shake * .3;
    }
    return [handLeft, handRight];
  }

  function titleMarkup() {
    let index = 0;
    const word = (text, kicker = false) => `<span class="jean-carlos-word${kicker ? " jean-carlos-kicker" : ""}">${[...text].map(letter =>
      `<span class="jean-carlos-letter" style="--letter:${index++}">${letter}</span>`).join("")}</span>`;
    return `<div class="jean-carlos-flourish" aria-hidden="true"></div><p class="jean-carlos-title" aria-label="GRACIAS JEAN CARLOS">${word("GRACIAS", true)} <span class="jean-carlos-name" aria-hidden="true">${word("JEAN")} ${word("CARLOS")}</span></p>`;
  }

  async function prepare(layer, card) {
    const backdrop = new Image(), atlas = new Image();
    backdrop.alt = "";
    backdrop.src = card.background;
    atlas.src = card.image;
    const background = document.createElement("div");
    background.className = "jean-carlos-background";
    const cast = document.createElement("canvas"), effects = document.createElement("canvas");
    cast.className = "jean-carlos-cast";
    effects.className = "jean-carlos-effects";
    for (const canvas of [cast, effects]) {
      canvas.width = width;
      canvas.height = height;
    }
    const fighters = cast.getContext("2d"), magic = effects.getContext("2d");
    if (!fighters || !magic) throw new Error("No se pudo preparar el lienzo del duelo.");
    const finale = document.createElement("div");
    finale.className = "jean-carlos-finale";
    finale.innerHTML = titleMarkup();
    background.append(backdrop);
    layer.append(background, cast, effects, finale);
    await Promise.all([atlas.decode(), backdrop.decode()]);

    return () => {
      const started = performance.now();
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let frame;
      function update(now) {
        const time = Math.max(0, (now - started) / 1000);
        const [left, right] = renderCast(fighters, atlas, background, time, reducedMotion);
        magic.clearRect(0, 0, width, height);
        JeanCarlosEffects.draw(magic, time, left, right, reducedMotion);
        if (time * 1000 < card.duration) frame = requestAnimationFrame(update);
      }
      update(started);
      return () => cancelAnimationFrame(frame);
    };
  }

  return Object.freeze({ prepare });
})();
