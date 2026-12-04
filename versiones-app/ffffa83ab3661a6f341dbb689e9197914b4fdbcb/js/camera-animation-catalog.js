"use strict";

window.CameraAnimationCatalog = (() => {
  const base = new URL("../assets/camera-animations/", document.currentScript.src);
  return Object.freeze([
    { id: "sofi-love", label: "Sofi enamorada", duration: 8000,
      sound: new URL("sofi-kisses.wav", base).href, soundLabel: "los besitos", emblem: "♥" },
    { id: "coffee-overwatch", label: "Coffee jugando Overwatch", duration: 17884.533, fade: 600,
      video: new URL("overwatch.mp4", base).href, emblem: "🎮" },
  ].map(Object.freeze));
})();
