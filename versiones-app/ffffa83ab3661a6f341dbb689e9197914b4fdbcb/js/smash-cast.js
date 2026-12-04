"use strict";

window.SmashCast = (() => {
  const guestGroups = Object.freeze([SmashGuestsD, SmashGuestsE, SmashGuestsF]);
  const profiles = Object.freeze(Object.assign({}, SmashCastA, SmashCastB, SmashCastC, ...guestGroups.map(group => group.profiles)));
  const objects = ["pipe", "egg", "barrel", "ball", "coin", "spring", "puzzle", "cloud", "stone", "bike", "boat", "dojo", "c4", "ice", "luma", "banana", "turnip", "keyblade", "red-pikmin", "blue-pikmin", "yellow-pikmin", "vacuum", "hammer", "cannon", "parasol", "ledge"];
  const aspects = [.97, .85, .90, .99, .91, .63, 1, 1.45, .79, 1.48, 1.15, 1.2, 1.65, .84, 1.01, 1.35, 1.18, 2.43, .82, .76, .78, 1.08, .83, 1.48, .89, 1.19];
  const magic = ["flame", "orb", "lightning", "wave", "foam", "bolt", "portal", "ink", "sun"];
  const guestObjects = ["power-pellet", "arcade-ghost", "arcade-cherry", "bubble", "daisy-petal", "iceberg", "arwing", "gyro", "music-note", "dark-feather", "spellbook", "light-crystal"];
  const guestAspects = [.996, 1.061, 1.036, 1.004, .836, 1.145, 1.656, .865, .913, .971, 1.275, .905];
  const propFrames = new Map();
  function atlas(names, rows, className, ratios) {
    names.forEach((name, index) => propFrames.set(name, {
      className, aspect: ratios?.[index],
      position: `${index % 3 * 50}% ${Math.floor(index / 3) / (rows - 1) * 100}%`,
    }));
  }
  atlas(objects, 9, "cast-object-art", aspects);
  atlas(magic, 3, "cast-magic-art");
  atlas(guestObjects, 4, "cast-object-art cast-guest-object", guestAspects);

  function paintProp(node, symbol) {
    if (symbol === "roller") {
      const image = document.createElement("img");
      image.className = "cast-roller";
      image.src = "assets/reveals/roller.webp";
      image.alt = "";
      node.append(image);
      return true;
    }
    const frame = propFrames.get(symbol === "rising-flame" ? "flame" : symbol);
    if (!frame) return false;
    const art = document.createElement("span");
    node.classList.add("cast-prop");
    art.className = frame.className;
    art.style.backgroundPosition = frame.position;
    if (frame.aspect) art.style.setProperty("--prop-aspect", frame.aspect);
    art.dataset.art = symbol;
    node.append(art);
    return true;
  }

  // Desplazamiento de la pose respecto al punto de apoyo: X, Y, giro, escala X/Y.
  const gestures = {
    jump:  [[-2, 7, -5, 1.07, .91], [3,-10, 5, .95,1.09]],
    heavy: [[-5, 6,-10, 1.05, .95], [6,  4,10,1.07, .93]],
    dash:  [[-6, 3,-10,  .97,1.03], [9, -1,14,1.07, .96]],
    slash: [[-5, 1,-13,  .98,1.02], [7, -3,13,1.04, .98]],
    hover: [[-1,-4, -4,    1,1.02], [2, -7, 5, .97,1.03]],
    aim:   [[-2, 2, -3, 1.02, .98], [-5, 0,-6, .97,1.02]],
    cast:  [[-3,-3, -6,  .98,1.03], [4, -2, 6,1.03, .98]],
    whip:  [[-4, 2,-12,  .96,1.03], [6,  1,10,1.05, .98]],
    spin:  [[-3, 4,-15, 1.04, .94], [3, -5,20, .97,1.04]],
  };
  const neutral = [0, 0, 0, 1, 1];
  const bodyFrame = ([x, y, tilt, sx, sy]) => ({ transform: `translate(${x}%,${y}%) rotate(${tilt}deg) scale(${sx},${sy})` });
  function performance(scene, profile) {
    const { stage } = scene;
    const effects = SmashCastFX.create(scene, profile);
    const actors = [];
    let attacked = false, impacted = false;
    stage.style.setProperty("--cast-color", profile.color);
    stage.style.setProperty("--cast-light", profile.light);

    function animate(rig, points, ms) {
      rig.motion?.cancel();
      rig.motion = rig.body.animate(points.map(bodyFrame), { duration: ms, easing: "cubic-bezier(.22,.65,.32,1)", fill: "forwards" });
      rig.motion.id = "cast-gesture";
    }
    const [windup, strike] = gestures[profile.motion];
    function wind(rig) {
      if (attacked || impacted) return;
      const pose = [...windup];
      if (profile.lean) pose[2] = -profile.lean;
      animate(rig, [neutral, neutral, pose], 980);
    }
    function attack(rig) {
      if (rig.art.dataset.pose === "attack") return;
      rig.art.dataset.pose = "attack";
      animate(rig, [windup, strike, neutral], 460);
    }
    function recover(rig) {
      attack(rig);
      // El remate usa el mismo reloj del navegador que los movimientos de la escena.
      const hold = rig.art.animate([{ opacity: 1 }, { opacity: 1 }], profile.recovery ?? 480);
      hold.id = "cast-follow-through";
      rig.hold = hold;
      hold.finished.then(() => {
        if (!stage.isConnected) return;
        rig.art.dataset.pose = "finish";
        animate(rig, [strike.map((v, i) => i < 3 ? v * .25 : v), neutral], 300);
      }).catch(() => {});
    }
    function attach(node, art, flip) {
      const body = document.createElement("div");
      body.className = "cast-performance";
      art.replaceWith(body); body.append(art);
      const rig = { node, art, body, flip };
      actors.push(rig);
      if (impacted) art.dataset.pose = "finish";
      else if (attacked) attack(rig);
    }
    function cue(node, name, duration) {
      if (profile.embedded?.includes(name) && node.classList.contains("smash-prop")) node.style.visibility = "hidden";
      if (name === "prepare-pose") actors.forEach(wind);
      if (name === profile.cue && !attacked) {
        attacked = true;
        actors.forEach(attack);
      } else if (attacked && /^(boxing-hit-|blaster-|bite-)\d$/.test(name)) {
        for (const rig of actors) animate(rig, [neutral, strike, neutral], duration);
      }
      return effects.follow(node, name, duration);
    }
    function impact() {
      impacted = true;
      actors.forEach(recover);
      effects.impact();
    }
    function hand(node) {
      const rig = actors.find(actor => actor.node === node);
      const { x, y, w, h } = node._world;
      if (!rig) return { x: x + w / 2, y: y + h / 2 };
      const [hx, hy] = profile.hand;
      return { x: x + w * (rig.flip ? 1 - hx : hx), y: y + h * hy };
    }
    function stop() {
      effects.stop();
      for (const rig of actors) { rig.hold?.cancel(); rig.motion?.cancel(); }
    }
    return { attach, cue, impact, hand, stop };
  }
  return Object.freeze({ profiles, guestGroups, paintProp, performance });
})();
