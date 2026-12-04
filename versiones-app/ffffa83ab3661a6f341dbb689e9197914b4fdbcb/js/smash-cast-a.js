"use strict";

window.SmashCastA = {
  mario: { scale: 1.98, motion: "jump", fx: "gold", color: "#ffae32", light: "#fff5ad", cue: "impact", hand: [.20, .11], lean: 14, recovery: 340 },
  luigi: { scale: 1.78, motion: "aim", fx: "wind", color: "#67d8b4", light: "#d7fff4", cue: "vacuum-starts", hand: [.79, .57], embedded: ["vacuum"], recovery: 780 },
  bowser: { scale: 1.92, motion: "heavy", fx: "fire", color: "#ff7139", light: "#ffe3a0", cue: "long-flame-reaches-target", hand: [.72, .55], lean: 10, recovery: 1050 },
  "piranha-plant": { scale: 1.49, motion: "heavy", fx: "leaf", color: "#7ac047", light: "#f1fba2", cue: "impact", hand: [.76, .25], lean: 15, recovery: 610 },
  yoshi: { scale: 1.84, motion: "dash", fx: "leaf", color: "#6fcf54", light: "#e8ffbc", cue: "tongue-extends", hand: [.75, .43], lean: 12, recovery: 730 },
  wario: { scale: 1.65, motion: "dash", fx: "gold", color: "#e89b30", light: "#ffe887", cue: "impact", hand: [.75, .5], lean: 18, recovery: 730 },
  "donkey-kong": { scale: 1.54, motion: "heavy", fx: "stone", color: "#d88548", light: "#ffe5a3", cue: "heavy-punch", hand: [.86, .47], embedded: ["fist"], lean: 16, recovery: 410 },
  "king-k-rool": { scale: 2.18, motion: "aim", fx: "steel", color: "#e59b47", light: "#fff0af", cue: "projectile", hand: [.83, .26], lean: 15, recovery: 500 },
  link: { scale: 1.8, motion: "slash", fx: "wind", color: "#63bba0", light: "#d8fff4", cue: "impact", hand: [.94, .61], lean: 14, recovery: 370 },
  zelda: { scale: 1.86, motion: "cast", fx: "light", color: "#efbc55", light: "#fff5cc", cue: "projectile", hand: [.86, .22], lean: 7, recovery: 400 },
  "toon-link": { scale: 1.72, motion: "spin", fx: "water", color: "#4acacb", light: "#e2fff2", cue: "impact", hand: [.96, .25], lean: 13, recovery: 580 },
  ganondorf: { scale: 1.72, motion: "heavy", fx: "psychic", color: "#ab64e4", light: "#f3c6ff", cue: "impact", hand: [.78, .09], lean: 17, recovery: 520 },
  samus: { scale: 2.18, motion: "aim", fx: "aura", color: "#58dfb4", light: "#ccfff2", cue: "projectile", hand: [.55, .34], lean: 9, recovery: 510 },
  "zero-suit-samus": { scale: 1.68, motion: "whip", fx: "electric", color: "#66d6fb", light: "#e1fbff", cue: "whip-hooks-frame", hand: [.82, .23], lean: 15, recovery: 580 },
};
