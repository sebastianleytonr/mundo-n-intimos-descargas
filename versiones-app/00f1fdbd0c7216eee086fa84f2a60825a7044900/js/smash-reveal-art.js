"use strict";

// El catálogo y las escenas comparten exactamente el mismo arte local.
window.SmashRevealArt = Object.freeze({
  sprite(fighter) {
    const sprite = document.createElement("span");
    sprite.dataset.smashCharacter = fighter;
    if (fighter === "kirby") {
      sprite.className = "smash-sprite kirby-sprite";
    } else {
      sprite.className = "smash-sprite cast-sprite";
      sprite.dataset.pose = "ready";
      sprite.style.backgroundImage = `url("${SmashReveals.fighterResource(fighter)}")`;
    }
    return sprite;
  },
});
