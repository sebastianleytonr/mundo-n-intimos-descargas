"use strict";

// El punto de contacto se mide en la celda central (postura de ataque) de cada WebP.
window.SmashCastB = Object.freeze({
  dedede: {
    scale: 1.80, motion: "heavy", fx: "gold", color: "#ed9d32", light: "#fff3b1",
    cue: "hammer-down", hand: [.85, .59], lean: 18, recovery: 540, embedded: ["hammer"],
  },
  fox: {
    scale: 2.18, motion: "aim", fx: "electric", color: "#fa5544", light: "#ffdcac",
    cue: "blaster-0", hand: [.78, .28], lean: 6, recovery: 1080,
  },
  ness: {
    scale: 1.90, motion: "cast", fx: "psychic", color: "#8b82ff", light: "#c7f9ff",
    cue: "pk-thunder-loop", hand: [.77, .33], lean: 10, recovery: 420,
  },
  pikachu: {
    scale: 1.88, motion: "jump", fx: "electric", color: "#f5c236", light: "#fff7be",
    cue: "impact", hand: [.62, .55], lean: 11, recovery: 510,
  },
  charizard: {
    scale: 1.85, motion: "hover", fx: "fire", color: "#f58a43", light: "#ffdb84",
    cue: "grab-and-lift", hand: [.87, .79], lean: 13, recovery: 440,
  },
  lucina: {
    scale: 2.00, motion: "slash", fx: "steel", color: "#78b6f9", light: "#eaf8ff",
    cue: "horizontal-sword-flash", hand: [.94, .56], lean: 13, recovery: 510,
  },
  ike: {
    scale: 1.72, motion: "heavy", fx: "stone", color: "#c5925e", light: "#ffe6a5",
    cue: "impact", hand: [.94, .62], lean: 16, recovery: 510,
  },
  "wii-fit": {
    scale: 2.20, motion: "cast", fx: "light", color: "#eeb74a", light: "#fff7ca",
    cue: "sun-salutation", hand: [.91, .29], lean: 4, recovery: 600,
  },
  snake: {
    scale: 1.72, motion: "dash", fx: "fire", color: "#e59c56", light: "#fff0ad",
    cue: "plant-c4", hand: [.95, .43], lean: 7, recovery: 350,
  },
  sonic: {
    scale: 1.88, motion: "spin", fx: "wind", color: "#399bfa", light: "#c6f8ff",
    cue: "spin-dash-orbit", hand: [.51, .58], lean: 18, recovery: 200,
  },
  "mega-man": {
    scale: 2.20, motion: "aim", fx: "pixel", color: "#4cc6ff", light: "#deffff",
    cue: "projectile", hand: [.92, .40], lean: 6, recovery: 460,
  },
  ryu: {
    scale: 1.85, motion: "cast", fx: "aura", color: "#58c4fa", light: "#e0ffff",
    cue: "projectile", hand: [.91, .35], lean: 14, recovery: 510,
  },
  ken: {
    scale: 1.94, motion: "jump", fx: "fire", color: "#ff7843", light: "#ffe9a0",
    cue: "shoryuken-from-below", hand: [.59, .08], lean: 16, recovery: 640,
  },
  banjo: {
    scale: 1.87, motion: "jump", fx: "gold", color: "#f6bc4c", light: "#fff5b3",
    cue: "impact", hand: [.86, .41], lean: 12, recovery: 580,
  },
});
