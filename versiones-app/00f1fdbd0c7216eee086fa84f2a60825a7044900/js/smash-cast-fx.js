"use strict";

window.SmashCastFX = (() => {
  const tau = 2 * Math.PI;
  const trailCues = /^(ascending-spin|rocket-barrel-flyby|rocket-exit|ramp-jump|spin-dash-orbit|pk-thunder-loop|sun-salutation|power-wave-travels-floor|luma-orbits-frame|throw-into-depth|giant-turnip-drops|shoryuken-from-below|seismic-drop|hammer-down|barrel-launch|banana-drops-under-sign|stone-wave-|coin-)/;
  const random = i => { const n = Math.sin(i * 81.43 + 31.19) * 17384.58; return n - Math.floor(n); };
  function polygon(ctx, points) {
    ctx.beginPath(); ctx.moveTo(...points[0]);
    for (const pt of points.slice(1)) ctx.lineTo(...pt);
    ctx.closePath(); ctx.fill();
  }
  function particle(ctx, kind, r) {
    switch (kind) {
      case "electric":
        polygon(ctx, [[r, -r], [-r*.2, -r*.1], [r*.16, 0], [-r, r], [r*.65, r*.1], [r*.32, 0]]); break;
      case "pixel":
        ctx.fillRect(-r*.65,-r*.65,r*1.3,r*1.3); break;
      case "stone": case "steel": case "ice":
        polygon(ctx, [[-r, r*.2], [-r*.35,-r*.6], [r*.85,-r*.17], [r*.35,r*.55]]);
        ctx.fillStyle = "#fff"; ctx.globalAlpha *= .5;
        polygon(ctx, [[-r,r*.2], [-r*.35,-r*.6], [r*.85,-r*.17]]); break;
      case "leaf": case "wind": case "fire":
        ctx.beginPath(); ctx.moveTo(-r,0); ctx.quadraticCurveTo(-r*.15,-r*.88,r*1.36,-r*.3);
        ctx.quadraticCurveTo(r*.22,r*.66,-r,0); ctx.fill(); break;
      case "water": case "ink":
        ctx.beginPath(); ctx.ellipse(0,0,r,r*.69,-.35,0,tau); ctx.fill();
        ctx.beginPath(); ctx.fillStyle = "#fff"; ctx.globalAlpha *= .72;
        ctx.ellipse(-r*.32,-r*.27,r*.25,r*.11,-.52,0,tau); ctx.fill(); break;
      default:
        ctx.beginPath(); ctx.moveTo(0,-r); ctx.quadraticCurveTo(r*.08,-r*.1,r*.77,0); ctx.quadraticCurveTo(r*.08,r*.1,0,r);
        ctx.quadraticCurveTo(-r*.08,r*.1,-r*.77,0); ctx.quadraticCurveTo(-r*.08,-r*.1,0,-r); ctx.fill();
    }
  }
  function create({ stage, W, H, t }, profile) {
    const canvas = document.createElement("canvas");
    canvas.className = "cast-effects";
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1250000 / (W * H)));
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return { follow() {}, impact() {}, stop() {} };
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    stage.append(canvas);
    const tracks = new Set();
    const seed = [...stage.dataset.character].reduce((total, char) => total + char.charCodeAt(0), 0);
    let frame = 0, impactTime = null;
    function wake() { if (!frame) frame = requestAnimationFrame(draw); }
    function trail(track, now, bounds) {
      const points = track.points;
      if (track.moving) {
        const box = track.node.getBoundingClientRect();
        const x = (box.left + box.width*.5 - bounds.left) * W / bounds.width;
        const y = (box.top + box.height*.5 - bounds.top) * H / bounds.height;
        const last = points.at(-1);
        if (!last || Math.hypot(x-last.x, y-last.y) > t.h*.014) points.push({ x, y, time: now });
      }
      while (points.length && now - points[0].time > 235) points.shift();
      if (!track.moving && !points.length) tracks.delete(track);
      ctx.lineCap = "round";
      for (let i = 1; i < points.length; i++) {
        const a = points[i-1], b = points[i], life = Math.max(0,1-(now-a.time)/235);
        const width = Math.max(.6, Math.min(t.h*.20,track.node._world.h*.22)) * life;
        ctx.strokeStyle = profile.color; ctx.globalAlpha = life*.58; ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
        ctx.strokeStyle = profile.light; ctx.globalAlpha = life*.89; ctx.lineWidth = Math.max(.5,width*.24); ctx.stroke();
      }
    }
    function contact(u) {
      const { fx, color, light, motion } = profile;
      const spread = 1 - (1-u)**2.3, fade = (1-u)**1.5;
      const r = t.h*.90;
      ctx.save(); ctx.translate(t.cx, t.cy);
      const glow = ctx.createRadialGradient(0,0,0,0,0,r);
      glow.addColorStop(0,light); glow.addColorStop(.2,color); glow.addColorStop(1,"transparent");
      ctx.globalAlpha = fade*.55; ctx.fillStyle = glow; ctx.fillRect(-r,-r,2*r,2*r);
      if (["slash","whip","spin"].includes(motion)) {
        ctx.save(); ctx.rotate(motion === "whip" ? -.15 : -.57);
        ctx.scale(1,.32); ctx.strokeStyle = light; ctx.globalAlpha = fade*.88; ctx.lineWidth = Math.max(1,t.h*.037*(1-u));
        ctx.beginPath(); ctx.arc(0,0,r*(.52+.58*spread),Math.PI*.95,Math.PI*(1.25+spread*.62)); ctx.stroke(); ctx.restore();
      } else {
        const flat = motion === "heavy" || fx === "stone";
        ctx.strokeStyle = light; ctx.lineWidth = Math.max(1,t.h*.026*(1-u)); ctx.globalAlpha = fade*.66;
        ctx.beginPath(); ctx.ellipse(0,flat ? t.h*.21 : 0,r*(.13+spread*.95),r*(.13+spread*.8)*(flat ? .28 : .81),0,0,tau); ctx.stroke();
      }
      for (let i=0; i<23; i++) {
        const n = i + seed, angle = tau*(i+.65*random(n))/23;
        const distance = r*(.36+random(n+1)*.89)*spread;
        const fall = ["stone","ice","water","ink"].includes(fx) ? u*u*r*.60 : -u*u*r*.17;
        ctx.save(); ctx.translate(Math.cos(angle)*distance, Math.sin(angle)*distance*.76+fall);
        ctx.rotate(angle + u*(random(n+7)-.5)*4);
        ctx.fillStyle = i%3 ? color : light; ctx.globalAlpha = Math.min(1,fade*2.2);
        particle(ctx,fx, t.h*(.025+.058*random(n+2))*(1-u*.74)); ctx.restore();
      }
      ctx.restore();
    }
    function draw(now) {
      frame = 0;
      if (!stage.isConnected) return;
      ctx.clearRect(0,0,W,H); ctx.globalAlpha = 1;
      const bounds = tracks.size && stage.getBoundingClientRect();
      if (bounds?.width) for (const track of tracks) trail(track,now,bounds);
      if (impactTime !== null) {
        const u = Math.max(0,(now-impactTime)/810);
        if (u < 1) contact(u); else impactTime = null;
      }
      if (tracks.size || impactTime !== null) wake();
    }
    function follow(node, cue) {
      if (!node._world || node.style.visibility === "hidden" || (!node.classList.contains("smash-projectile") && !trailCues.test(cue))) return;
      const track = { node, points: [], moving: true };
      tracks.add(track); wake();
      return () => { track.moving = false; };
    }
    return {
      follow,
      impact() { impactTime = performance.now(); wake(); },
      stop() { cancelAnimationFrame(frame); tracks.clear(); },
    };
  }
  return Object.freeze({ create });
})();
