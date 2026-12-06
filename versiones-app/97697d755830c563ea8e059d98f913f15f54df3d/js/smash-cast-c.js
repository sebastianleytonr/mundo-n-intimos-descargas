"use strict";

window.SmashCastC = Object.freeze({
  "little-mac": {
    scale: 1.78, motion: "dash", fx: "wind", color: "#50bd6b", light: "#efffb8",
    cue: "boxing-hit-0", hand: [.90, .40], lean: 15, recovery: 800,
    embedded: ["boxing-hit-0", "boxing-hit-1", "boxing-hit-2"],
  },
  olimar: {
    scale: 1.95, motion: "cast", fx: "leaf", color: "#91cd4f", light: "#ffffbd",
    cue: "pikmin-arrives-0", hand: [.83, .54], lean: 8, recovery: 540,
  },
  "game-watch": {
    scale: 1.95, motion: "heavy", fx: "pixel", color: "#babbb0", light: "#ffefab",
    cue: "judge-nine", hand: [.85, .52], lean: 16,
  },
  inkling: {
    scale: 1.87, motion: "dash", fx: "ink", color: "#ff8020", light: "#ffe77e",
    cue: "ink-coats-sign", hand: [.69, .72], lean: 12, recovery: 820,
  },
  shulk: {
    scale: 1.9, motion: "slash", fx: "aura", color: "#37caff", light: "#e5ffff",
    cue: "monado-cut", hand: [.90, .46], lean: 15, embedded: ["monado-cut"],
  },
  lucario: {
    scale: 2.13, motion: "cast", fx: "aura", color: "#338df5", light: "#c9faff",
    cue: "charge", hand: [.74, .38], lean: 13, recovery: 440,
  },
  mewtwo: {
    scale: 1.6, motion: "hover", fx: "psychic", color: "#bd77ff", light: "#fee0ff",
    cue: "psychic-levitation", hand: [.87, .34], lean: 6, recovery: 900,
  },
  lucas: {
    scale: 1.93, motion: "cast", fx: "ice", color: "#82dfff", light: "#eefff8",
    cue: "pk-freeze-grows", hand: [.79, .46], lean: 11, recovery: 400,
  },
  "diddy-kong": {
    scale: 1.74, motion: "hover", fx: "fire", color: "#ff9b3f", light: "#fff49f",
    cue: "banana-drops-under-sign", hand: [.85, .72], lean: 14, recovery: 280,
  },
  peach: {
    scale: 1.73, motion: "hover", fx: "light", color: "#ff97b9", light: "#fff6d6",
    cue: "giant-turnip-drops", hand: [.77, .35], lean: 8, recovery: 540,
    embedded: ["parasol-descent"],
  },
  rosalina: {
    scale: 1.78, motion: "hover", fx: "light", color: "#80e9e1", light: "#fff7bf",
    cue: "luma-orbits-frame", hand: [.88, .36], lean: 7, recovery: 740,
  },
  sora: {
    scale: 1.9, motion: "slash", fx: "light", color: "#ffc863", light: "#fffadc",
    cue: "keyblade-unlocks", hand: [.81, .30], lean: 12, embedded: ["keyblade-unlocks"],
  },
  terry: {
    scale: 2.15, motion: "heavy", fx: "fire", color: "#ff7e2b", light: "#fff59f",
    cue: "power-wave-punch", hand: [.78, .90], lean: 16, recovery: 480,
  },
  simon: {
    scale: 1.86, motion: "whip", fx: "steel", color: "#c1cfea", light: "#fff6d1",
    cue: "whip-hooks-frame", hand: [.94, .41], lean: 18, recovery: 70,
  },
});
