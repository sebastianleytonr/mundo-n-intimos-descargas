"use strict";

window.KirbyReveal = (() => {
  const beats = Object.freeze({ hover: 820, inhale: 1710, swallow: 2470, spit: 2890, farewell: 3380, leave: 3970, end: 4630 });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const progress = (ms, start, end) => clamp((ms - start) / (end - start), 0, 1);
  const smooth = u => u * u * (3 - 2 * u);
  const pulse = (ms, start, end) => Math.sin(Math.PI * progress(ms, start, end)) ** 2;
  const mix = (a, b, u) => a + (b - a) * u;

  function curve(a, b, c, d, u) {
    const v = 1 - u;
    return {
      x: v ** 3 * a.x + 3 * v * v * u * b.x + 3 * v * u * u * c.x + u ** 3 * d.x,
      y: v ** 3 * a.y + 3 * v * v * u * b.y + 3 * v * u * u * c.y + u ** 3 * d.y,
    };
  }

  // La cubierta se curva como una hoja. Cada franja proyecta el contenido del mismo
  // botón entre dos bordes compartidos, desde el borde más cercano a la boca.
  function paper(scene, direction) {
    const { t, card } = scene;
    const count = 12;
    const strips = Array.from({ length: count }, (_, i) => {
      const strip = card.cloneNode(true);
      strip.style.clipPath = `inset(0 ${Math.max(0, (count - i - 1) / count * 100 - .11)}% 0 ${i / count * 100}%)`;
      strip.style.transformOrigin = "0 50%";
      strip.hidden = true;
      scene.stage.append(strip);
      return strip;
    });
    let visible = false;
    return function fold(u, mouth) {
      const unfolding = u > 0 && u < 1;
      if (visible !== unfolding) {
        visible = unfolding;
        for (const strip of strips) strip.hidden = !visible;
      }
      card.style.opacity = u === 0 ? "1" : "0";
      if (!visible) return;
      const edges = Array.from({ length: count + 1 }, (_, i) => {
        const x = i / count;
        const distance = direction > 0 ? x : 1 - x;
        const pull = smooth(clamp((u - distance * .22) / .78, 0, 1));
        const bend = Math.sin(pull * Math.PI);
        return {
          x: mix(x * t.w, mouth.x - t.x, pull),
          y: (mouth.y - t.cy) * pull - bend * t.h * (.16 + .18 * distance),
          height: Math.max(.012, (1 - pull) * (1 - .45 * bend)),
        };
      });
      strips.forEach((strip, i) => {
        const left = edges[i], right = edges[i + 1];
        const width = t.w / count, start = i * width;
        // Homografía con bordes verticales: ambos extremos coinciden con la franja contigua.
        const weight = left.height / right.height;
        const dx = (right.x * weight - left.x) / width;
        const dy = (right.y * weight - left.y) / width;
        const perspective = (weight - 1) / width;
        strip.style.transform = `matrix3d(${dx},${dy},0,${perspective},0,${left.height},0,0,0,0,1,0,${left.x - dx * start},${left.y - dy * start},0,${1 - perspective * start})`;
      });
    };
  }

  async function play(s) {
    const { W, H, t } = s;
    const size = Math.min(H * .35, Math.max(H * .145, t.h * 1.53));
    const direction = t.cx < W / 2 ? -1 : 1;
    const actor = s.actor("kirby", {
      size, flip: direction < 0,
      x: direction > 0 ? t.x - size * 1.01 : t.x + t.w + size * .01,
      y: clamp(t.cy - size * .537, size * .06, H - size * 1.45),
    });
    const avatar = actor.firstElementChild;
    const body = avatar.firstElementChild;
    const mount = document.createElement("span");
    mount.className = "kirby-sprite kirby-mount";
    mount.dataset.pose = "star";
    avatar.prepend(mount);
    const shot = document.createElement("span");
    shot.className = "kirby-sprite kirby-shot";
    shot.dataset.pose = "star";
    const shotSize = size * .36;
    s.place(shot, 0, 0, shotSize, shotSize);
    s.stage.append(shot);
    const drawMagic = KirbyRevealFX.create(s, beats);
    const fold = paper(s, direction);
    const rest = { x: actor._world.x + size * .5, y: actor._world.y + size * .99 };
    const offset = (point, dx, dy) => ({ x: point.x + direction * dx, y: point.y + dy });
    const start = { x: rest.x - direction * W * .27, y: H + size * 1.15 };
    const finish = { x: rest.x + direction * W * .59, y: -size * .8 };
    function mountAt(ms) {
      if (ms < beats.hover) {
        const u = 1 - (1 - progress(ms, 0, beats.hover)) ** 1.55;
        return curve(start, offset(start, -size * .25, -H * .38), offset(rest, size * .56, -size * .5), rest, u);
      }
      if (ms >= beats.leave) {
        const u = progress(ms, beats.leave, beats.end) ** 1.55;
        return curve(rest, offset(rest, size * .72, size * .12), offset(finish, -W * .12, H * .24), finish, u);
      }
      const float = Math.sin((ms - beats.hover) / 235) * .025 * Math.sin(Math.PI * progress(ms, beats.hover, beats.leave));
      return offset(rest, -size * .11 * pulse(ms, beats.spit, beats.spit + 350), size * float);
    }

    const shotStart = offset(mountAt(beats.spit), size * .315, -size * .472);
    const shotEnd = {
      x: clamp(t.cx + direction * (t.w * .58 + size * .24), size * .12, W - size * .12),
      y: clamp(t.y - size * .32, size * .16, H - size * .2),
    };
    function shotAt(ms) {
      const u = 1 - (1 - progress(ms, beats.spit, beats.farewell)) ** 1.22;
      return curve(shotStart, offset(shotStart, t.w * .35, size * .02), offset(shotEnd, -t.w * .19, size * .35), shotEnd, u);
    }

    let impacted = false;
    function draw(ms) {
      const pos = mountAt(ms);
      const floatX = (pos.x - rest.x) / size * 100, floatY = (pos.y - rest.y) / size * 100;
      const entry = progress(ms, 0, beats.hover), leaving = progress(ms, beats.leave, beats.end);
      const bank = direction * (-24 * (1 - entry) + 17 * pulse(ms, 160, beats.hover) - 29 * smooth(leaving));
      actor.style.transform = `translate(${floatX}%,${floatY}%) rotate(${bank}deg)`;
      const ready = pulse(ms, 1170, beats.inhale + 50);
      const breath = pulse(ms, beats.inhale, beats.swallow);
      const gulp = pulse(ms, beats.swallow - 35, beats.swallow + 230);
      const kick = pulse(ms, beats.spit - 45, beats.spit + 260);
      const lift = pulse(ms, beats.farewell, beats.leave);
      let pose = "ride";
      if (ms >= 1390 && ms < beats.inhale) pose = "ready";
      else if (ms >= beats.inhale && ms < beats.swallow) pose = "inhale";
      else if (ms >= beats.swallow && ms < beats.spit) pose = "puffed";
      else if (ms >= beats.spit && ms < 3160) pose = "spit";
      if (body.dataset.pose !== pose) body.dataset.pose = pose;
      const sway = -8 * ready + 5 * breath - 11 * kick - 8 * lift;
      body.style.transform = `translateY(${-6 * lift}%) rotate(${sway}deg) scale(${1 + .13 * ready - .05 * breath + .16 * gulp + .09 * kick},${1 - .16 * ready + .09 * breath - .14 * gulp - .1 * kick})`;

      // La boca está pintada en el fotograma. Aplicamos la misma escala y giro que al cuerpo.
      const angle = sway * Math.PI / 180;
      const mx = size * .234 * (1 - .05 * breath), my = size * (.537 - .94) * (1 + .09 * breath);
      const mouth = offset(pos, mx * Math.cos(angle) - my * Math.sin(angle), -size * .05 + mx * Math.sin(angle) + my * Math.cos(angle));
      fold(progress(ms, beats.inhale, beats.swallow), mouth);
      drawMagic(ms, { size, direction, mountAt, shotAt, mouth });
      const shotProgress = progress(ms, beats.spit, beats.farewell);
      shot.hidden = shotProgress <= 0 || shotProgress >= 1;
      if (!shot.hidden) {
        const p = shotAt(ms);
        const scale = (.25 + .82 * smooth(progress(shotProgress, 0, .18))) * (1 - smooth(progress(shotProgress, .80, 1)));
        shot.style.transform = `translate(${(p.x / shotSize - .5) * 100}%,${(p.y / shotSize - .5) * 100}%) rotate(${direction * shotProgress * 215}deg) scale(${scale})`;
      }
      if (!impacted && ms >= beats.swallow - 75) { impacted = true; s.impact(); }
      else if (ms >= beats.leave) s.phase("leave");
      else if (ms >= beats.farewell) s.phase("farewell-hold");
      else if (ms >= beats.spit) s.phase("attack");
      else if (!impacted && ms >= beats.inhale) s.phase("prepare");
      else if (!impacted && ms >= beats.hover) s.phase("prepare-hold");
    }

    draw(0);
    // El reloj es una animación del motor compartido. Una pausa, un reinicio o
    // cancelar el puesto detiene al mismo tiempo la cubierta, el actor y sus estelas.
    const playback = s.tween(s.stage, "warp-star-flight", [{ opacity: 1 }, { opacity: 1 }], beats.end, { easing: "linear", persist: false });
    const clock = s.stage.getAnimations()[0];
    let frame;
    function tick() {
      if (!s.alive() || !clock) return;
      draw(clock.currentTime ?? 0);
      frame = requestAnimationFrame(tick);
    }
    try {
      frame = requestAnimationFrame(tick);
      await playback;
      if (!impacted) s.impact();
    } finally {
      cancelAnimationFrame(frame);
    }
  }
  return Object.freeze({ play });
})();
