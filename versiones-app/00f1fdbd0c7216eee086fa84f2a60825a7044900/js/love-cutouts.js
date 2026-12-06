"use strict";

// Los tiempos de los besitos siguen las grabaciones que dispara el control remoto.
window.LoveCutouts = (() => {
  function addCharacter(layer, src, poseClass) {
    const walker = document.createElement("div");
    walker.className = `camera-animation-walker ${poseClass}`.trimEnd();
    const image = new Image();
    image.className = "camera-animation-character";
    image.alt = "";
    image.draggable = false;
    image.src = src;
    walker.append(image);
    layer.append(walker);
    return { walker, image };
  }

  function addParticles(layer, particles) {
    particles.forEach(([symbol, x, y, dx, dy, delay, rotation], index) => {
      const particle = document.createElement("span");
      particle.className = `camera-animation-particle${symbol === "♥" ? " is-heart" : " is-kiss"}`;
      particle.textContent = symbol;
      particle.style.left = `${x}%`;
      particle.style.top = `${y}%`;
      particle.style.setProperty("--drift-x", `${dx}cqw`);
      particle.style.setProperty("--drift-y", `${dy}cqh`);
      particle.style.setProperty("--tilt", `${rotation}deg`);
      particle.style.setProperty("--delay", `${delay}s`);
      particle.style.setProperty("--size", `${index % 3 === 0 ? 14 : 11}cqh`);
      layer.append(particle);
    });
  }

  async function buildSofi(layer, src) {
    const { walker, image } = addCharacter(layer, src, "");
    addParticles(layer, [
      ["♥", 34, 45, -20, -30, 2.05, -18], ["💋", 47, 38, 22, -23, 2.35, 16],
      ["♥", 57, 53, 20, -37, 2.65, 12], ["♥", 25, 59, -16, -28, 2.95, -12],
      ["💋", 40, 32, 28, -19, 3.25, -15], ["♥", 60, 45, 18, -32, 3.55, 15],
      ["♥", 32, 40, -22, -28, 3.85, -18], ["💋", 52, 57, 28, -29, 4.15, 12],
      ["♥", 45, 28, -5, -19, 4.45, -8], ["♥", 64, 60, 15, -35, 4.75, 18],
    ]);
    await image.decode();
    return walker;
  }

  async function buildDuo(layer, images) {
    const cast = ["sofi", "kevin", "dan"].map(name =>
      addCharacter(layer, images[name], `camera-duo-${name}`));
    addParticles(layer, [
      ["♥", 44, 43, -17, -28, 6.75, -18], ["💋", 50, 36, 9, -25, 7.0, 16],
      ["♥", 64, 52, 18, -32, 7.25, 12], ["♥", 31, 59, -14, -25, 7.55, -12],
      ["💋", 52, 39, -8, -28, 7.9, -15], ["♥", 69, 40, 12, -27, 8.15, 15],
      ["♥", 35, 35, -14, -25, 8.45, -18], ["💋", 52, 45, 12, -29, 8.8, 12],
      ["♥", 47, 29, -5, -20, 9.15, -8], ["💋", 50, 40, -8, -27, 9.6, 18],
    ]);
    const impact = document.createElement("span");
    impact.className = "camera-duo-impact";
    impact.textContent = "✦";
    layer.append(impact);
    await Promise.all(cast.map(({ image }) => image.decode()));
  }

  return Object.freeze({ buildSofi, buildDuo });
})();
