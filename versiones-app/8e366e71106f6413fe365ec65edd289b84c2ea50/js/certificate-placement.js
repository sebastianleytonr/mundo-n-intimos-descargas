"use strict";

// Busca rectángulos libres desde el borde interno, en sentido horario.
window.CertificatePlacement = (() => {
  function find({ area, width, height, occupied, gap, near = null }) {
    const left = area.left + gap, top = area.top + gap;
    const right = area.right - gap - width, bottom = area.bottom - gap - height;
    if (right < left || bottom < top) return null;
    // Los bordes de cada obstáculo permiten encontrar también huecos irregulares,
    // sin depender de una cuadrícula ni del tamaño de los certificados anteriores.
    const coordinates = (min, max, values) => [...new Set([min, max, ...values])]
      .filter(value => value >= min && value <= max).sort((a, b) => a - b);
    const xs = coordinates(left, right, [...occupied.flatMap(rect => [rect.left - gap - width, rect.right + gap]),
      ...(near ? [(near.left + near.right - width) / 2] : [])]);
    const ys = coordinates(top, bottom, [...occupied.flatMap(rect => [rect.top - gap - height, rect.bottom + gap]),
      ...(near ? [(near.top + near.bottom - height) / 2] : [])]);
    function free(x, y) {
      return occupied.every(rect => x + width + gap <= rect.left + .000001 || x >= rect.right + gap - .000001
        || y + height + gap <= rect.top + .000001 || y >= rect.bottom + gap - .000001);
    }
    if (near) {
      // Fuera de una cámara llena, priorizar su cercanía y luego su centro.
      const distance = (x, y) => Math.max(near.left - x - width, x - near.right, 0) ** 2
        + Math.max(near.top - y - height, y - near.bottom, 0) ** 2;
      const center = (x, y) => (x + width / 2 - (near.left + near.right) / 2) ** 2
        + (y + height / 2 - (near.top + near.bottom) / 2) ** 2;
      const spots = xs.flatMap(x => ys.map(y => ({ x, y })))
        .filter(spot => distance(spot.x, spot.y) <= Math.max(width, height) ** 2);
      spots.sort((a, b) => distance(a.x, a.y) - distance(b.x, b.y) || center(a.x, a.y) - center(b.x, b.y));
      return spots.find(spot => free(spot.x, spot.y)) || null;
    }
    // Primero arriba → derecha → abajo → izquierda; luego las capas interiores.
    for (let x0 = 0, y0 = 0, x1 = xs.length - 1, y1 = ys.length - 1; x0 <= x1 && y0 <= y1; x0++, y0++, x1--, y1--) {
      for (let x = x0; x <= x1; x++) if (free(xs[x], ys[y0])) return { x: xs[x], y: ys[y0] };
      for (let y = y0 + 1; y <= y1; y++) if (free(xs[x1], ys[y])) return { x: xs[x1], y: ys[y] };
      if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) if (free(xs[x], ys[y1])) return { x: xs[x], y: ys[y1] };
      if (x1 > x0) for (let y = y1 - 1; y > y0; y--) if (free(xs[x0], ys[y])) return { x: xs[x0], y: ys[y] };
    }
    return null;
  }
  return Object.freeze({ find });
})();
