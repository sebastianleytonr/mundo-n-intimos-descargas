"use strict";

window.ConfesionPoeStage = (() => {
  function arm(side) {
    const transform = side === "left" ? "translate(117 188) scale(-1 1)" : "translate(203 188)";
    return `<g class="poe-arm-${side}" transform="${transform}">
      <g class="poe-upper-arm">
        <path d="M35-12 Q53-11 72-8 Q81-4 76 5 Q73 11 64 10 L35 12Z" fill="url(#poe-skin)" stroke="#513c39" stroke-width="1.7"/>
        <g transform="translate(70 1)"><g class="poe-forearm">
          <path d="M-8-6 Q-5-12 5-10 C22-10 37-8 57-5 L61 5 Q31 9 8 10 Q-8 12-8-6Z" fill="url(#poe-skin)" stroke="#5e4942" stroke-width="1.5"/>
          <path d="M8 6 Q27 8 48 4" fill="none" stroke="#a87767" stroke-width="1.6"/>
          <g transform="translate(56 0)"><g class="poe-hand">
            <path d="M-3-5 Q3-7 9-11 L14-18 Q16-22 19-20 Q21-19 19-15 L16-9 L31-15 Q36-16 35-12 L24-6 L39-10 Q44-10 41-6 L26-1 L40-3 Q44-2 41 1 L26 4 L36 4 Q40 5 37 8 L23 10 Q15 14 7 11 L-3 6Z" fill="url(#poe-skin)" stroke="#674d45" stroke-width="1.4"/>
            <path d="M8 6 Q15 3 17-3 M12-6 Q15-6 17-5" fill="none" stroke="#b17f73" stroke-width="1.1"/>
          </g></g>
        </g></g>
        <path d="M-4-17 Q13-20 30-16 L48-13 47 13 22 17 Q9 21-4 15 Q-17 8-15-2 Q-14-12-4-17Z" fill="url(#poe-shirt)" stroke="#263d39" stroke-width="2.2"/>
        <path d="M42-12 Q38 0 42 13 M3 14 Q17 12 22 8" stroke="#93a899" stroke-width="1.5" fill="none"/>
      </g>
    </g>`;
  }

  function facePaint() {
    // Coordenadas de la foto 440 × 490. Ojos y dientes quedan visibles entre los trazos.
    return `<svg class="poe-face-paint" viewBox="0 0 440 490" aria-hidden="true"><defs>
      <radialGradient id="poe-cheek"><stop stop-color="#ff6285" stop-opacity=".95"/><stop offset=".62" stop-color="#f04a6b" stop-opacity=".8"/><stop offset="1" stop-color="#e94c6e" stop-opacity="0"/></radialGradient>
      <radialGradient id="poe-nose" cx=".32" cy=".24" r=".86"><stop stop-color="#ff9a86"/><stop offset=".28" stop-color="#fe4d4d"/><stop offset=".72" stop-color="#d61e40"/><stop offset="1" stop-color="#8b1234"/></radialGradient>
    </defs>
    <g stroke-linecap="round" stroke-linejoin="round">
      <path d="M118 207 Q127 193 138 172 Q145 188 151 203 Q134 197 118 207Z M205 199 Q220 179 226 161 Q231 182 243 201 Q221 195 205 199Z" fill="#a6ede7" stroke="#fcf5db" stroke-width="4"/>
      <path d="M128 202 138 181 144 199 M215 196 226 171 235 197" fill="#3983a1"/>
      <ellipse cx="129" cy="285" rx="13" ry="15" fill="url(#poe-cheek)"/><ellipse cx="256" cy="290" rx="24" ry="19" fill="url(#poe-cheek)"/>
      <path d="M238 274 Q241 281 235 283 Q231 282 231 278Z" fill="#fff2db"/>
      <path d="M145 318 Q153 323 160 324 M228 325 Q240 320 245 312 M152 337 Q186 369 226 333" fill="none" stroke="#fff3d8" stroke-width="8"/>
      <path d="M145 316 Q151 325 164 325 M225 326 Q240 319 245 311 M153 335 Q186 365 226 331" fill="none" stroke="#b92e50" stroke-width="4.5"/>
      <ellipse cx="171" cy="286" rx="21" ry="18" fill="url(#poe-nose)" stroke="#ad3047" stroke-width="2"/>
      <ellipse cx="165" cy="280" rx="6" ry="3.7" fill="#ffcbc0" transform="rotate(-19 165 280)"/>
    </g></svg>`;
  }

  function ridingLeg(name, side, styles) {
    const hip = { x: 160 + side * 18, y: 251 };
    const tracks = { leg: [], crank: [], foot: [] };
    // Calcular una vuelta antes de reproducir. Cada tobillo sigue su pedal y cada
    // rodilla mantiene el largo del muslo y la pantorrilla al flexionarse.
    for (let i = 0; i <= 16; i++) {
      const phase = i * Math.PI / 8 + (side < 0 ? Math.PI : 0);
      const x = 160 + side * 26 + 14 * Math.cos(phase);
      const y = 348 + 21 * Math.sin(phase);
      const dx = x - hip.x, dy = y - 11 - hip.y, length = Math.hypot(dx, dy);
      const along = (length * length + 55 * 55 - 60 * 60) / (2 * length);
      const bend = Math.sqrt(Math.max(0, 55 * 55 - along * along)) * side;
      const kx = hip.x + (dx * along + dy * bend) / length;
      const ky = hip.y + (dy * along - dx * bend) / length;
      const at = `${i / 16 * 100}%`;
      tracks.leg.push(`${at}{d:path("M${hip.x} ${hip.y} L${kx.toFixed(2)} ${ky.toFixed(2)} L${x.toFixed(2)} ${(y - 11).toFixed(2)}")}`);
      tracks.crank.push(`${at}{d:path("M160 348 L${(x - side * 10).toFixed(2)} ${y.toFixed(2)} L${x.toFixed(2)} ${y.toFixed(2)}")}`);
      tracks.foot.push(`${at}{transform:translate(${x.toFixed(2)}px,${y.toFixed(2)}px)}`);
    }
    for (const [part, poses] of Object.entries(tracks)) {
      styles.push(`@keyframes poe-${part}-${name}{${poses.join("")}}`);
    }
    return `<g style="--leg:poe-leg-${name};--crank:poe-crank-${name};--foot:poe-foot-${name}">
      <path class="poe-crank" fill="none" stroke="#c1d2d2" stroke-width="4"/>
      <g fill="none">
        <path class="poe-leg-stroke" stroke="#1c2c31" stroke-width="22"/>
        <path class="poe-leg-stroke" stroke="${side < 0 ? "#405358" : "#53666a"}" stroke-width="17"/>
        <path class="poe-leg-stroke" stroke="#8e9a96" stroke-width="1.3"/>
      </g>
      <g class="poe-foot-motion"><g class="poe-pedal">
        <rect x="-16" y="-2" width="32" height="6" rx="2" fill="#344149" stroke="#d4d6c4" stroke-width="1.5"/>
        <path d="M-8 1H8" stroke="#ffc573" stroke-width="2"/>
      </g>
      <g class="poe-riding-shoe" transform="scale(${side} 1)">
        <path d="M-12-16 Q-4-19 7-15 L12-11 22-7 Q25-4 22-2 Q9 1-14-3Z" fill="#823848" stroke="#3c303a" stroke-width="2"/>
        <path d="M-13-4 Q5 0 23-3 M8-12 4-10 M13-10 9-8" fill="none" stroke="#eee0be" stroke-width="2"/>
      </g></g></g>`;
  }

  function unicycle() {
    const styles = [];
    const leftLeg = ridingLeg("left", -1, styles), rightLeg = ridingLeg("right", 1, styles);
    const spokes = Array.from({ length: 14 }, (_, i) => `<path d="M0 0 0-49" transform="rotate(${i * 360 / 14})"/>`).join("");
    return `<g class="poe-unicycle"><style>${styles.join("")}</style>
      <g transform="translate(160 348) scale(.66 1)">
        <circle r="51" fill="#141e2870" stroke="#1b252f" stroke-width="11"/>
        <circle r="50" fill="none" stroke="#e9b596" stroke-width="2"/>
        <g class="poe-wheel">
          <circle r="46" fill="none" stroke="#99a9af" stroke-width="3"/>
          <g fill="none" stroke="#a6bdc4" stroke-width="1.5">${spokes}</g>
          <path d="M0-46A46 46 0 0 1 32.5-32.5 M0 46A46 46 0 0 1-32.5 32.5" fill="none" stroke="#ff8b96" stroke-width="4"/>
          <circle cx="29" cy="-24" r="3.3" fill="#ffe086"/>
        </g>
      </g>
      <path d="M158 265 160 293 M160 291 Q139 295 143 318 L157 348 M161 291 Q181 299 177 321 L162 349" fill="none" stroke="#263844" stroke-width="9"/>
      <path d="M158 265 160 293 M160 292 Q142 297 145 318 L158 347 M161 292 Q179 300 175 321 L162 348" fill="none" stroke="#6eb3b9" stroke-width="4"/>
      <path d="M158 267 159 286" fill="none" stroke="#eee1bd" stroke-width="5"/>
      <path d="M130 257 Q144 254 157 258 Q175 260 187 254 Q192 254 191 262 Q170 278 142 269 Q128 267 130 257Z" fill="#873951" stroke="#3c2638" stroke-width="2.5"/>
      <path d="M133 259 Q154 269 185 258" fill="none" stroke="#e69a97" stroke-width="2"/>
      <circle cx="160" cy="348" r="5.5" fill="#d9cda2" stroke="#334451" stroke-width="2"/>
      ${leftLeg}${rightLeg}
    </g>`;
  }

  function avatar() {
    return `<div class="poe-avatar"><div class="poe-figure">
      <svg class="poe-costume" viewBox="0 0 320 350" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
        <defs>
          <linearGradient id="poe-shirt" x1="0" y1="0" x2=".85" y2="1" gradientUnits="objectBoundingBox">
            <stop stop-color="#a4b5a4"/><stop offset=".35" stop-color="#708c79"/><stop offset=".78" stop-color="#435f53"/><stop offset="1" stop-color="#31493e"/>
          </linearGradient>
          <linearGradient id="poe-skin" x2=".15" y2="1" gradientUnits="objectBoundingBox">
            <stop stop-color="#f2d0b7"/><stop offset=".48" stop-color="#dcb29d"/><stop offset="1" stop-color="#ad8275"/>
          </linearGradient>
          <linearGradient id="poe-jeans"><stop stop-color="#27393b"/><stop offset=".5" stop-color="#415157"/><stop offset="1" stop-color="#263137"/></linearGradient>
        </defs>
        ${unicycle()}
        <g class="poe-standing-legs">
        <path d="M124 252 Q160 243 193 253 L194 286 202 329 177 333 162 282 147 331 120 330 127 288Z" fill="url(#poe-jeans)" stroke="#1d292c" stroke-width="3"/>
        <path d="M131 266 Q138 275 149 272 M185 265 Q180 274 172 271 M163 265 162 277 M135 297 129 321 M183 295 192 318" fill="none" stroke="#617073" stroke-width="1.8"/>
        <path d="M122 326 Q133 323 146 327 L147 342 Q132 346 104 342 Q101 336 111 332Z M177 327 Q185 322 201 326 L213 334 Q220 340 215 342 Q193 347 175 342Z" fill="#34494b" stroke="#202b2e" stroke-width="2.7"/>
        <path d="M104 340 Q126 344 146 340 M177 340 Q194 344 215 340" stroke="#d0cbb1" stroke-width="3.8" fill="none"/>
        <path d="m117 332 8 3 m-13 0 7 2 m76-6-7 3 m13-1-7 3" stroke="#d8ccb0" stroke-width="1.8"/>
        </g>
        ${arm("left")}${arm("right")}
        <path d="M149 151 L173 150 176 170 188 181 158 197 139 180 148 167Z" fill="url(#poe-skin)" stroke="#66524a" stroke-width="1.7"/>
        <path d="M142 167 Q148 179 160 181 Q172 180 178 167 L200 177 Q207 180 210 191 L202 206 197 231 198 255 Q188 265 158 265 Q133 265 119 257 L123 232 115 208 109 190 Q112 180 122 175Z" fill="url(#poe-shirt)" stroke="#30473e" stroke-width="2.6"/>
        <path d="M142 170 Q156 191 174 175 L179 170 M123 252 Q156 262 193 251" fill="none" stroke="#a5b6a3" stroke-width="2"/>
        <path d="M125 208 Q128 222 139 227 M192 217 Q191 231 181 237 M132 248 Q145 253 163 252" fill="none" stroke="#466454" stroke-width="2.2"/>
        <path d="m176 196 15-2-1 14-7 4-7-3Z" stroke="#a0ad96" stroke-width="1.4" fill="none"/>
        <g class="poe-bowtie" stroke="#662c49" stroke-width="2"><path d="M157 185 Q136 167 135 177 L136 193 Q139 200 157 188 M164 184 Q185 169 187 178 L185 194 Q181 199 164 188Z" fill="#eb7085"/><ellipse cx="160" cy="186" rx="5" ry="5" fill="#ffd16f"/></g>
      </svg>
      <div class="poe-head">${facePaint()}</div>
    </div></div>`;
  }

  function rainbow() {
    const colors = ["#ff798e", "#ffa96c", "#ffdc78", "#91ddab", "#76cce8", "#989aef", "#cc94ed"];
    const bands = colors.map((color, i) => {
      const r = 165 - i * 10;
      return `<path d="M${210 - r} 188 A${r} ${r} 0 0 1 ${210 + r} 188" stroke="${color}"/>`;
    });
    const stars = [[28, 94, 6], [82, 47, 4], [326, 27, 4], [387, 93, 7], [309, 139, 3]];
    return `<svg class="poe-rainbow" viewBox="0 0 420 214" aria-hidden="true">
      <g fill="none" stroke-width="11" stroke-linecap="round">${bands.join("")}</g>
      <g fill="#fff3c9">${stars.map(([x, y, r]) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0-1 Q.14-.14 1 0 Q.14.14 0 1 Q-.14.14-1 0 Q-.14-.14 0-1Z"/>`).join("")}</g>
    </svg>`;
  }

  function cloudburst() {
    // Posiciones en el marco y recorridos divergentes desde la proyección.
    const wisps = [
      [-124, -44, -85, -58, .87], [-50, -56, -45, -76, .99], [38, -51, 35, -83, 1.05], [116, -46, 88, -50, .87],
      [-146, 10, -100, -12, .9], [-66, 0, -64, -22, 1.08], [9, -4, 25, -55, 1.06], [83, 8, 71, -20, 1.06], [148, 17, 103, -8, .82],
      [-109, 42, -96, 28, .84], [-22, 48, -20, 45, .97], [60, 48, 46, 37, .98], [131, 41, 84, 19, .72],
    ];
    return `<svg class="poe-cloudburst" viewBox="-320 -158 640 316" aria-hidden="true"><defs>
      <radialGradient id="poe-vapour" cx=".42" cy=".23" r=".83"><stop stop-color="#fffbeb"/><stop offset=".40" stop-color="#f4e6d7"/><stop offset=".72" stop-color="#dfc7d7"/><stop offset="1" stop-color="#afa6c3"/></radialGradient>
      <g id="poe-cloud-lobes">
        <path d="M-58 11 C-68-5-54-23-36-21 C-35-40-10-47 4-32 C17-47 42-36 42-22 C63-23 70-5 59 6 C74 21 51 37 31 31 C15 44-8 36-13 31 C-38 42-60 32-58 11Z" fill="url(#poe-vapour)"/>
        <path d="M-47-8 Q-45-17-35-16 Q-35-29-23-32 M9-25 Q25-36 35-21" fill="none" stroke="#fff8eb" stroke-width="2.7" stroke-linecap="round" opacity=".8"/>
        <path d="M-36 23 Q-22 28-14 17 Q-9 26 1 24 M32 24 Q49 26 53 12" fill="none" stroke="#c3aebe" stroke-width="2.1" stroke-linecap="round" opacity=".65"/>
      </g></defs>${wisps.map(([x, y, dx, dy, scale], i) =>
      `<g transform="translate(${x} ${y})"><g class="poe-cloud" style="--dx:${dx}px;--dy:${dy}px;--twist:${(i % 4 - 1.5) * 10}deg;--lag:${i % 3 * 28}ms"><use href="#poe-cloud-lobes" transform="scale(${i % 2 ? -scale : scale} ${scale})"/></g></g>`).join("")}</svg>`;
  }

  function build(layer, video, card) {
    layer.style.setProperty("--poe-beat", `${60000 / card.danceBpm}ms`);
    layer.style.setProperty("--poe-dance", `${card.danceDuration}ms`);
    const dust = Array.from({ length: 16 }, (_, i) =>
      `<i class="poe-mote" style="--x:${33 + (i * 7) % 35}%;--y:${9 + (i * 31) % 74}%;--lag:-${i * .31}s"></i>`).join("");
    const lamps = ["#ff546f", "#ffaa62", "#ffdf79", "#7bd99b", "#6ad6ec", "#8296ff", "#cd83ef"].map((color, i) =>
      `<div class="poe-stage-lamp" style="--gel:${color};--x:${5 + i * 15}%;--tilt:${(3 - i) * 4}deg;--phase:${i % 4}"></div>`).join("");
    layer.insertAdjacentHTML("beforeend", `<div class="poe-house-lights"></div>
      <div class="poe-spotlight"><div class="poe-beam"></div><div class="poe-pool"></div>${dust}</div>
      <div class="poe-circus-lights">${lamps}</div>
      <div class="poe-shadow"></div>${avatar()}${rainbow()}<div class="poe-projector"></div>${cloudburst()}`);
    const portrait = new Image();
    portrait.className = "poe-portrait";
    portrait.alt = "";
    portrait.draggable = false;
    portrait.src = card.image;
    layer.querySelector(".poe-head").prepend(portrait);
    layer.querySelector(".poe-projector").append(video);
    return portrait.decode();
  }
  return Object.freeze({ build });
})();
