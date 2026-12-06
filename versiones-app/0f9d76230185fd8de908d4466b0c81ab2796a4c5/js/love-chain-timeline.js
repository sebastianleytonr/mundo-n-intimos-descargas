"use strict";

// Cada par indica [segundos de coreografía, segundos de reproducción].
// La escena y la mezcla usan los mismos tramos.
(() => {
  const cuts = [
    [0, 0], [2, .65], // Aparición de Kevin.
    [5.5, 3.65], [8, 6.15],
    [11.5, 9.15], [14, 11.65],
    [17.5, 14.65], [20, 17.15],
    [23.5, 20.15], [27, 23.65],
    [30.5, 26.65], [33, 29.15],
    [36.5, 32.2], [44.7, 40.4], // Del encuentro al saludo, al ritmo original.
    [47, 42], // Despedida.
  ];

  function convert(time, from, to) {
    for (let i = 1; i < cuts.length; i++) {
      const start = cuts[i - 1], end = cuts[i];
      if (time <= end[from]) {
        const progress = Math.max(0, time - start[from]) / (end[from] - start[from]);
        return start[to] + progress * (end[to] - start[to]);
      }
    }
    return cuts.at(-1)[to];
  }

  const timeline = Object.freeze({
    duration: cuts.at(-1)[1] * 1000,
    danSamus: Object.freeze({
      duration: 15000, search: 6.15, arrival: 7.5, exit: 13.15,
      kisses: Object.freeze([10.85, 11.65, 12.45]),
    }),
    sceneTime: seconds => convert(seconds, 1, 0),
    playbackTime: seconds => convert(seconds, 0, 1),
  });
  if (typeof module !== "undefined" && module.exports) module.exports = timeline;
  else window.LoveChainTimeline = timeline;
})();
