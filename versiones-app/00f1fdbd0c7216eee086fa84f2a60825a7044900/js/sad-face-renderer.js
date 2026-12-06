// Detección local del rostro y deformación del video; no se guardan ni envían fotogramas.
import { FaceLandmarker, FilesetResolver, ImageSegmenter } from "../assets/vendor/mediapipe/vision_bundle.js";

const CONTROL_COUNT = 9;
const BULGE_COUNT = 3;
const HAIR_FILTERS = new Set(["hair-afro", "hair-bob", "hair-mohawk", "bald"]);
const FACE_FILTERS = new Set(["sad", "big-eyes", "big-mouth", "big-nose", "happy", "angry", "stretch", "squash", "cry", "pixel-glasses", ...HAIR_FILTERS]);
const INTENSITIES = Object.freeze({ soft: 0.5, bold: 1, absurd: 1.5 });
const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2((a_position.x + 1.0) * 0.5, (1.0 - a_position.y) * 0.5);
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;
const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_image;
  uniform sampler2D u_overlay;
  uniform float u_overlayEnabled;
  uniform vec2 u_size;
  uniform vec2 u_right;
  uniform vec2 u_down;
  uniform vec4 u_face;
  uniform float u_strength;
  uniform float u_baby;
  uniform float u_headZoom;
  uniform vec2 u_mouth;
  uniform vec4 u_controls[${CONTROL_COUNT}];
  uniform vec2 u_moves[${CONTROL_COUNT}];
  uniform vec4 u_bulges[${BULGE_COUNT}];
  uniform vec2 u_scales[${BULGE_COUNT}];

  vec2 displacement(vec2 point) {
    vec2 result = vec2(0.0);
    for (int i = 0; i < ${CONTROL_COUNT}; i++) {
      vec2 offset = point - u_controls[i].xy;
      vec2 local = vec2(dot(offset, u_right), dot(offset, u_down)) / u_controls[i].zw;
      float radius = length(local);
      // El soporte termina antes de llegar al fondo; no estira el recuadro completo.
      float weight = exp(-2.0 * dot(local, local)) * (1.0 - smoothstep(0.8, 1.0, radius));
      result += u_moves[i] * weight;
    }
    vec2 faceOffset = point - u_face.xy;
    vec2 faceLocal = vec2(dot(faceOffset, u_right), dot(faceOffset, u_down)) / u_face.zw;
    float faceMask = 1.0 - smoothstep(0.85, 1.04, length(faceLocal));
    return result * faceMask * u_strength;
  }

  void main() {
    vec2 target = v_uv * u_size;
    if (abs(u_headZoom) > 0.001) {
      vec2 delta = target - u_face.xy + u_down * u_face.w * 0.21;
      vec2 local = vec2(dot(delta, u_right), dot(delta, u_down)) / (u_face.zw * vec2(1.64, 1.49));
      float weight = 1.0 - smoothstep(0.54, 1.15, length(local));
      target -= delta * (u_headZoom / (1.0 + u_headZoom)) * weight;
    }
    // Dos pasos de inversión aproximan el desplazamiento del tejido sin crear huecos.
    vec2 source = target - displacement(target);
    source = target - displacement(mix(target, source, 0.5));
    for (int i = 0; i < ${BULGE_COUNT}; i++) {
      vec2 offset = source - u_bulges[i].xy;
      vec2 local = vec2(dot(offset, u_right), dot(offset, u_down));
      float weight = 1.0 - smoothstep(0.0, 1.0, length(local / u_bulges[i].zw));
      vec2 shift = local * u_scales[i] * weight * u_strength;
      source -= u_right * shift.x + u_down * shift.y;
    }
    vec4 color = texture2D(u_image, clamp(source / u_size, vec2(0.0), vec2(1.0)));
    if (u_baby > 0.0) {
      vec2 eyeSize = u_bulges[0].zw;
      float excludeEyes = smoothstep(0.62, 0.94, min(length((target - u_bulges[0].xy) / eyeSize),
        length((target - u_bulges[1].xy) / eyeSize)));
      float excludeMouth = smoothstep(0.88, 1.38, length((target - u_mouth) / (eyeSize * vec2(1.08, 0.70))));
      vec2 off = target - u_face.xy;
      vec2 local = vec2(dot(off, u_right), dot(off, u_down)) / u_face.zw;
      float skin = (1.0 - smoothstep(0.74, 0.99, length(local))) * excludeEyes * excludeMouth;
      vec2 sampleAt = source / u_size;
      vec2 stepX = vec2(1.7 / u_size.x, 0.0);
      vec2 stepY = vec2(0.0, 1.7 / u_size.y);
      vec3 average = (texture2D(u_image, sampleAt - stepX).rgb + texture2D(u_image, sampleAt + stepX).rgb
        + texture2D(u_image, sampleAt - stepY).rgb + texture2D(u_image, sampleAt + stepY).rgb) * 0.25;
      float nearEdge = smoothstep(0.045, 0.15, length(average - color.rgb));
      float cheeks = exp(-6.0 * length(vec2(abs(local.x) - 0.52, local.y - 0.23)));
      color.rgb = mix(color.rgb, average, skin * (1.0 - nearEdge) * u_baby * 0.39);
      color.rgb += vec3(0.105, 0.030, 0.036) * cheeks * skin * u_baby;
    }
    if (u_overlayEnabled > 0.5) {
      vec4 overlay = texture2D(u_overlay, v_uv);
      color.rgb = mix(color.rgb, overlay.rgb, overlay.a);
    }
    gl_FragColor = color;
  }
`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const reason = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`No se pudo preparar la deformación facial: ${reason}`);
  }
  return shader;
}

function createPainter(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("Este navegador no permite la aceleración gráfica necesaria para los filtros faciales.");
  let program;
  let buffer;
  let texture;
  let overlayTexture;
  const overlay = document.createElement("canvas");
  const overlayContext = overlay.getContext("2d");
  // Sólo tres píxeles de trabajo, efímeros y locales, para aproximar el tono
  // del gorro de calva. No se almacena ni se envía ninguna muestra del video.
  const skinSample = document.createElement("canvas");
  skinSample.width = 3; skinSample.height = 1;
  const skinContext = skinSample.getContext("2d", { willReadFrequently: true });
  let skinTone = null;
  let skinReference = null;
  const shaders = [];
  function close() {
    if (texture) gl.deleteTexture(texture);
    if (overlayTexture) gl.deleteTexture(overlayTexture);
    if (buffer) gl.deleteBuffer(buffer);
    if (program) gl.deleteProgram(program);
    shaders.forEach(shader => gl.deleteShader(shader));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    overlay.width = overlay.height = 1;
    skinSample.width = skinSample.height = 1;
    skinTone = null;
    skinReference = null;
  }
  try {
    shaders.push(compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
    shaders.push(compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    program = gl.createProgram();
    shaders.forEach(shader => gl.attachShader(program, shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("No se pudo preparar el filtro gráfico.");
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.uniform1i(gl.getUniformLocation(program, "u_image"), 0);
    overlayTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, overlayTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1i(gl.getUniformLocation(program, "u_overlay"), 1);
    const locations = Object.fromEntries(["size", "right", "down", "face", "strength", "baby", "headZoom", "mouth", "controls", "moves", "bulges", "scales", "overlayEnabled"].map(name => [name, gl.getUniformLocation(program, `u_${name}${["controls", "moves", "bulges", "scales"].includes(name) ? "[0]" : ""}`)]));
    const emptyControls = new Float32Array(CONTROL_COUNT * 4);
    for (let i = 0; i < CONTROL_COUNT; i++) emptyControls.set([0, 0, 1, 1], i * 4);
    const emptyMoves = new Float32Array(CONTROL_COUNT * 2);
    const emptyBulges = new Float32Array(BULGE_COUNT * 4);
    for (let i = 0; i < BULGE_COUNT; i++) emptyBulges.set([0, 0, 1, 1], i * 4);
    const emptyScales = new Float32Array(BULGE_COUNT * 2);
    return {
      draw(image, width, height, face, filter, intensity, time, custom, drawPowerful) {
        if (gl.isContextLost()) throw new Error("Se interrumpió la aceleración gráfica. Volvé a elegir el filtro.");
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.uniform2f(locations.size, width, height);
        gl.uniform2fv(locations.right, face?.right || [1, 0]);
        gl.uniform2fv(locations.down, face?.down || [0, 1]);
        gl.uniform4fv(locations.face, face?.oval || [0, 0, 1, 1]);
        gl.uniform1f(locations.strength, face ? 1 : 0);
        gl.uniform1f(locations.baby, face && filter === "baby-face" ? intensity : 0);
        gl.uniform1f(locations.headZoom, face?.headZoom ?? 0);
        gl.uniform2fv(locations.mouth, face?.mouthCenter || [0, 0]);
        gl.uniform4fv(locations.controls, face?.controls || emptyControls);
        gl.uniform2fv(locations.moves, face?.moves || emptyMoves);
        gl.uniform4fv(locations.bulges, face?.bulges || emptyBulges);
        gl.uniform2fv(locations.scales, face?.scales || emptyScales);
        const hair = HAIR_FILTERS.has(filter);
        const hasOverlay = Boolean(face && (drawPowerful || custom || hair || filter === "cry" || filter === "pixel-glasses"));
        if (face && filter === "bald") {
          const radius = Math.max(1, face.distance * 0.035);
          face.skinPoints.forEach(([x, y], index) => {
            const sx = Math.max(0, Math.min(width - 1, x - radius));
            const sy = Math.max(0, Math.min(height - 1, y - radius));
            skinContext.drawImage(image, sx, sy, Math.min(radius * 2, width - sx), Math.min(radius * 2, height - sy), index, 0, 1, 1);
          });
          const samples = skinContext.getImageData(0, 0, 3, 1).data;
          const nextTone = [0, 1, 2].map(channel => (samples[channel] + samples[4 + channel] + samples[8 + channel]) / 3);
          const now = performance.now();
          // Una discontinuidad de encuadre, señal o color no debe arrastrar
          // durante varios fotogramas el tono de otra persona o iluminación.
          if (skinReference && (now - skinReference.time > 350 || width !== skinReference.width || height !== skinReference.height
            || Math.hypot(face.forehead[0] - skinReference.x, face.forehead[1] - skinReference.y) > face.distance * 0.25
            || Math.abs(face.distance - skinReference.distance) > face.distance * 0.25
            || nextTone.some((value, index) => Math.abs(value - skinTone[index]) > 35))) skinTone = null;
          skinTone = nextTone.map((value, index) => skinTone ? value * 0.35 + skinTone[index] * 0.65 : value);
          skinReference = { x: face.forehead[0], y: face.forehead[1], distance: face.distance, width, height, time: now };
        } else { skinTone = null; skinReference = null; }
        gl.uniform1f(locations.overlayEnabled, hasOverlay ? 1 : 0);
        if (hasOverlay) {
          if (overlay.width !== width || overlay.height !== height) { overlay.width = width; overlay.height = height; }
          overlayContext.setTransform(1, 0, 0, 1, 0, 0);
          overlayContext.clearRect(0, 0, width, height);
          if (drawPowerful) drawPowerful(overlayContext);
          else if (custom) drawCustomOverlay(overlayContext, face, custom);
          else if (hair) drawHairOverlay(overlayContext, face, filter, intensity, skinTone);
          else drawOverlay(overlayContext, face, filter, intensity, time);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, overlayTexture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, overlay);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}

function facialControls(landmarks, width, height, filter, amount) {
  const point = index => [landmarks[index].x * width, landmarks[index].y * height];
  const average = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const leftEye = point(33);
  const rightEye = point(263);
  const distance = Math.hypot(rightEye[0] - leftEye[0], rightEye[1] - leftEye[1]);
  if (!Number.isFinite(distance) || distance < 20) return null;
  const right = [(rightEye[0] - leftEye[0]) / distance, (rightEye[1] - leftEye[1]) / distance];
  const down = [-right[1], right[0]];
  const forehead = point(10);
  const chin = point(152);
  if ((chin[0] - forehead[0]) * down[0] + (chin[1] - forehead[1]) * down[1] < 0) {
    down[0] *= -1;
    down[1] *= -1;
  }
  const center = average(forehead, chin);
  const temples = [point(234), point(454)];
  const halfWidth = Math.max(distance * 0.7, Math.abs((temples[1][0] - temples[0][0]) * right[0] + (temples[1][1] - temples[0][1]) * right[1]) / 2);
  const halfHeight = Math.max(distance * 0.85, Math.abs((chin[0] - forehead[0]) * down[0] + (chin[1] - forehead[1]) * down[1]) / 2);
  const controls = new Float32Array(CONTROL_COUNT * 4);
  const moves = new Float32Array(CONTROL_COUNT * 2);
  for (let i = 0; i < CONTROL_COUNT; i++) controls.set([0, 0, 1, 1], i * 4);
  const bulges = new Float32Array(BULGE_COUNT * 4);
  const scales = new Float32Array(BULGE_COUNT * 2);
  for (let i = 0; i < BULGE_COUNT; i++) bulges.set([0, 0, 1, 1], i * 4);
  const eyeCenters = [...average(point(33), point(133)), ...average(point(362), point(263))];
  let index = 0;
  function add(at, x, y, rx, ry) {
    controls.set([at[0], at[1], rx * distance, ry * distance], index * 4);
    moves.set([(right[0] * x + down[0] * y) * distance * amount, (right[1] * x + down[1] * y) * distance * amount], index * 2);
    index++;
  }
  function bulge(slot, at, rx, ry, x, y = x) {
    bulges.set([at[0], at[1], rx * distance, ry * distance], slot * 4);
    scales.set([Math.min(0.82, x * amount), Math.min(0.82, y * amount)], slot * 2);
  }
  const mouth = average(point(13), point(14));
  const headZoom = filter === "head-large" ? 0.37 * amount : filter === "head-small" ? -0.28 * amount : 0;
  if (filter === "sad" || filter === "cry") {
    for (const [landmark, direction] of [[61, 1], [291, -1]]) {
      const corner = point(landmark);
      const rise = ((mouth[0] - corner[0]) * down[0] + (mouth[1] - corner[1]) * down[1]) / distance;
      add(corner, direction * 0.015, Math.min(0.24, Math.max(0.12, rise + 0.16)), 0.39, 0.42);
    }
    add(mouth, 0, -0.035, 0.27, 0.30);
    add(point(107), 0.015, -0.13, 0.32, 0.30);
    add(point(336), -0.015, -0.13, 0.32, 0.30);
    add(average(point(70), point(105)), 0, 0.065, 0.32, 0.24);
    add(average(point(300), point(334)), 0, 0.065, 0.32, 0.24);
    add(point(145), 0, 0.028, 0.26, 0.20);
    add(point(374), 0, 0.028, 0.26, 0.20);
  } else if (filter === "happy") {
    add(point(61), -0.075, -0.14, 0.40, 0.40);
    add(point(291), 0.075, -0.14, 0.40, 0.40);
    add(mouth, 0, 0.035, 0.30, 0.25);
    add(average(point(61), point(145)), -0.025, -0.045, 0.38, 0.28);
    add(average(point(291), point(374)), 0.025, -0.045, 0.38, 0.28);
    add(point(105), 0, -0.05, 0.40, 0.25);
    add(point(334), 0, -0.05, 0.40, 0.25);
    add(point(145), 0, -0.025, 0.23, 0.20);
    add(point(374), 0, -0.025, 0.23, 0.20);
  } else if (filter === "angry") {
    add(point(107), 0.025, 0.14, 0.31, 0.28);
    add(point(336), -0.025, 0.14, 0.31, 0.28);
    add(point(70), -0.01, -0.045, 0.30, 0.24);
    add(point(300), 0.01, -0.045, 0.30, 0.24);
    add(point(159), 0, 0.035, 0.22, 0.19);
    add(point(386), 0, 0.035, 0.22, 0.19);
    add(point(61), 0.035, 0.075, 0.32, 0.32);
    add(point(291), -0.035, 0.075, 0.32, 0.32);
    add(mouth, 0, -0.02, 0.28, 0.24);
  } else if (filter === "big-eyes") {
    bulge(0, eyeCenters.slice(0, 2), 0.40, 0.32, 0.64);
    bulge(1, eyeCenters.slice(2, 4), 0.40, 0.32, 0.64);
  } else if (filter === "big-mouth") {
    bulge(0, mouth, 0.64, 0.44, 0.62, 0.59);
  } else if (filter === "big-nose") {
    bulge(0, point(1), 0.43, 0.46, 0.64, 0.48);
  } else if (filter === "baby-face") {
    bulge(0, eyeCenters.slice(0, 2), 0.42, 0.35, 0.42, 0.41);
    bulge(1, eyeCenters.slice(2, 4), 0.42, 0.35, 0.42, 0.41);
    bulge(2, point(1), 0.36, 0.37, -0.31, -0.21);
    add(point(152), 0, -0.13, 0.66, 0.43);
    add(point(205), -0.11, 0.028, 0.40, 0.41);
    add(point(425), 0.11, 0.028, 0.40, 0.41);
  } else if (filter === "stretch" || filter === "squash") {
    bulge(0, center, halfWidth / distance * 1.25, halfHeight / distance * 1.22,
      filter === "stretch" ? -0.25 : 0.36, filter === "stretch" ? 0.45 : -0.35);
  }
  return { right, down, oval: [center[0], center[1], halfWidth, halfHeight], controls, moves, bulges, scales, eyeCenters, headZoom,
    noseCenter: point(1), mouthCenter: mouth, forehead, skinPoints: [point(151), point(50), point(280)], distance, width, height, filter, amount };
}

// Adornos vectoriales de caricatura: se anclan a la frente y las sienes.
// El volumen cambia con la intensidad; ojos, boca y video no se deforman.
// La silueta es estable entre fotogramas (no usa números aleatorios).
function drawHairOverlay(context, face, filter, amount, skinTone) {
  const { right, down, distance, forehead } = face;
  const w = face.oval[2] / distance;
  const faceHeight = face.oval[3] * 2 / distance;
  const volume = 0.75 + amount * 0.25;
  context.save();
  context.setTransform(right[0] * distance, right[1] * distance, down[0] * distance, down[1] * distance, forehead[0], forehead[1]);
  context.lineJoin = "round";
  context.lineCap = "round";
  const ellipse = (x, y, rx, ry, rotation = 0) => {
    context.beginPath(); context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2); context.fill();
  };
  const cap = (wide, high, bottom = 0.12) => {
    context.beginPath();
    context.moveTo(-wide, 0.42);
    context.bezierCurveTo(-wide * 1.12, -high * 0.44, -wide * 0.65, -high, 0, -high);
    context.bezierCurveTo(wide * 0.65, -high, wide * 1.12, -high * 0.44, wide, 0.42);
    context.bezierCurveTo(wide * 0.62, bottom, -wide * 0.62, bottom, -wide, 0.42);
    context.closePath();
  };
  if (filter === "hair-afro") {
    const wide = w * (1.5 + amount * 0.18), high = 1.2 * volume;
    const shade = context.createLinearGradient(-wide, -high, wide, 0.45);
    shade.addColorStop(0, "#5b382b"); shade.addColorStop(0.45, "#34211f"); shade.addColorStop(1, "#1e151c");
    context.fillStyle = shade;
    // Rizos alrededor del arco y del borde inferior, sin invadir los ojos.
    for (let i = 0; i <= 22; i++) {
      const angle = Math.PI + i / 22 * Math.PI;
      const radius = (0.14 + (i % 3) * 0.022) * volume;
      ellipse(Math.cos(angle) * wide * 0.94, 0.10 + Math.sin(angle) * high, radius, radius * 1.07);
    }
    cap(wide, high, -0.04); context.fill();
    context.save(); context.clip();
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 13; col++) {
        const x = -wide + (col + (row % 2) * 0.5) * wide / 6;
        const y = -high + row * (high + 0.38) / 6;
        const r = (0.08 + ((row * 5 + col * 3) % 4) * 0.012) * volume;
        context.fillStyle = (row + col) % 3 ? "rgba(12,8,18,.16)" : "rgba(157,99,62,.15)";
        ellipse(x, y, r, r * 0.87, col);
        context.strokeStyle = "rgba(204,148,101,.19)"; context.lineWidth = 0.015;
        context.beginPath(); context.arc(x, y, r * 0.7, 3.4, 5.7); context.stroke();
      }
    }
    context.restore();
  } else if (filter === "hair-bob") {
    const wide = w * 1.22, high = 0.59 * volume;
    const length = faceHeight * (0.74 + amount * 0.12);
    const shade = context.createLinearGradient(-wide, 0, wide, 0);
    shade.addColorStop(0, "#291733"); shade.addColorStop(0.2, "#733c91");
    shade.addColorStop(0.5, "#bc75d2"); shade.addColorStop(0.75, "#70398b"); shade.addColorStop(1, "#291733");
    context.fillStyle = shade; context.strokeStyle = "#35203f"; context.lineWidth = 0.025;
    context.beginPath(); context.moveTo(-wide * 1.08, length);
    context.bezierCurveTo(-wide * 0.97, length * 0.5, -wide * 1.36, -high, -wide * 0.12, -high);
    context.bezierCurveTo(wide * 1.18, -high * 1.18, wide * 1.04, 0.3, wide, length * 0.58);
    context.quadraticCurveTo(wide * 1.02, length * 0.87, wide * 1.1, length);
    context.quadraticCurveTo(wide * 0.81, length * 1.07, wide * 0.73, length * 0.92);
    context.bezierCurveTo(wide * 0.92, length * 0.57, wide * 0.84, 0.42, wide * 0.78, 0.18);
    context.quadraticCurveTo(wide * 0.53, 0.22, wide * 0.18, 0.08);
    context.lineTo(wide * 0.05, -0.05); context.lineTo(-wide * 0.01, 0.14);
    context.quadraticCurveTo(-wide * 0.47, 0.28, -wide * 0.79, 0.19);
    context.bezierCurveTo(-wide * 0.86, 0.45, -wide * 0.91, length * 0.65, -wide * 0.72, length * 0.94);
    context.quadraticCurveTo(-wide * 0.91, length * 1.06, -wide * 1.08, length);
    context.closePath(); context.fill(); context.stroke();
    context.save(); context.clip();
    for (let i = -7; i <= 7; i++) {
      const x = i / 7 * wide;
      context.strokeStyle = i % 2 ? "rgba(245,195,255,.25)" : "rgba(36,14,50,.25)";
      context.lineWidth = i % 2 ? 0.018 : 0.024;
      context.beginPath(); context.moveTo(-wide * 0.1, -high * 0.97);
      context.bezierCurveTo(x * 0.95, -high * 0.82, x * 1.08, high * 0.3, x * 1.1, length);
      context.stroke();
    }
    context.restore();
  } else if (filter === "hair-mohawk") {
    const high = 1.05 + amount * 0.35;
    context.fillStyle = "#262235";
    cap(w * 1.03, 0.45, -0.03); context.fill();
    const shade = context.createLinearGradient(0, -high, w * 0.4, 0.1);
    shade.addColorStop(0, "#ffb7ed"); shade.addColorStop(0.35, "#f544af"); shade.addColorStop(1, "#8c1c80");
    context.fillStyle = shade; context.strokeStyle = "#59205f"; context.lineWidth = 0.025;
    context.beginPath(); context.moveTo(-w * 0.37, 0.06);
    context.lineTo(-w * 0.61, -high * 0.50); context.lineTo(-w * 0.31, -high * 0.39);
    context.lineTo(-w * 0.43, -high * 0.86); context.lineTo(-w * 0.13, -high * 0.64);
    context.lineTo(-w * 0.08, -high); context.lineTo(w * 0.16, -high * 0.70);
    context.lineTo(w * 0.44, -high * 0.94); context.lineTo(w * 0.40, -high * 0.55);
    context.lineTo(w * 0.72, -high * 0.66); context.lineTo(w * 0.55, -high * 0.32);
    context.lineTo(w * 0.78, -high * 0.37);
    context.quadraticCurveTo(w * 0.43, -0.12, w * 0.26, 0.08);
    context.quadraticCurveTo(0, -0.02, -w * 0.37, 0.06);
    context.closePath(); context.fill(); context.stroke();
    context.strokeStyle = "rgba(255,215,247,.5)"; context.lineWidth = 0.022;
    for (const [x, y] of [[-.43, -.86], [-.08, -1], [.44, -.94], [.72, -.66]]) {
      context.beginPath(); context.moveTo(w * 0.03, -0.1);
      context.quadraticCurveTo(w * x * 0.4, high * y * 0.55, w * x * 0.88, high * y * 0.86); context.stroke();
    }
  } else if (filter === "bald") {
    const wide = w * 1.09, high = 0.63 + amount * 0.22;
    const tone = skinTone || [185, 135, 109];
    const color = (light, alpha = 1) => `rgba(${tone.map(value => Math.round(Math.max(0, Math.min(255, light > 0 ? value + (255 - value) * light : value * (1 + light))))).join(",")},${alpha})`;
    const shade = context.createRadialGradient(-wide * 0.29, -high * 0.54, 0.04, 0, -high * 0.15, wide * 1.15);
    shade.addColorStop(0, color(0.23)); shade.addColorStop(0.57, color(0.02)); shade.addColorStop(1, color(-0.22));
    context.fillStyle = shade; cap(wide, high, 0.12); context.fill();
    context.strokeStyle = color(-0.35, 0.35); context.lineWidth = 0.018; context.stroke();
    context.fillStyle = "rgba(255,255,255,.25)";
    ellipse(-wide * 0.32, -high * 0.61, wide * 0.21, high * 0.09, -0.35);
    context.fillStyle = "rgba(255,255,255,.3)";
    ellipse(-wide * 0.56, -high * 0.46, wide * 0.05, high * 0.045, -0.4);
    // Un destello dibujado hace explícito el tono de broma del adorno.
    const x = wide * 0.52, y = -high * 0.68, r = 0.065 + amount * 0.018;
    context.fillStyle = "rgba(255,250,225,.92)";
    context.beginPath(); context.moveTo(x, y - r); context.quadraticCurveTo(x + r * .18, y - r * .15, x + r * .7, y);
    context.quadraticCurveTo(x + r * .18, y + r * .15, x, y + r); context.quadraticCurveTo(x - r * .18, y + r * .15, x - r * .7, y);
    context.quadraticCurveTo(x - r * .18, y - r * .15, x, y - r); context.fill();
  }
  context.restore();
}

function drawCustomOverlay(context, face, custom) {
  const { image, width, height } = custom;
  const anchors = custom.anchors ?? (custom.eyes && { leftEye: custom.eyes[0], rightEye: custom.eyes[1] });
  const targets = { leftEye: face.eyeCenters.slice(0, 2), rightEye: face.eyeCenters.slice(2, 4), nose: face.noseCenter, mouth: face.mouthCenter };
  const pairs = Object.keys(targets).filter(key => Object.hasOwn(anchors || {}, key)).map(key => {
    const point = anchors[key];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) {
      throw new Error("Los puntos de contacto del filtro no son válidos.");
    }
    return { source: [point.x * width, point.y * height], target: targets[key] };
  });
  if (!pairs.length || !(width > 0 && height > 0) || pairs.some(pair => !pair.target || pair.target.length !== 2 || pair.target.some(value => !Number.isFinite(value)))) {
    throw new Error("No se pudieron alinear los puntos de contacto del filtro.");
  }
  let a, b;
  const centroid = key => pairs.reduce((sum, pair) => [sum[0] + pair[key][0] / pairs.length, sum[1] + pair[key][1] / pairs.length], [0, 0]);
  const [sourceX, sourceY] = centroid("source");
  const [targetX, targetY] = centroid("target");
  if (pairs.length === 1) {
    // Un punto fija la posición. La línea de los ojos aporta la inclinación y
    // el ancho completo de la imagen se expresa en distancias entre los ojos.
    const size = custom.singlePointScale ?? 1;
    if (!Number.isFinite(size) || size < .25 || size > 4) throw new Error("El tamaño del filtro no es válido.");
    a = (face.eyeCenters[2] - face.eyeCenters[0]) * size / width;
    b = (face.eyeCenters[3] - face.eyeCenters[1]) * size / width;
  } else {
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        if (Math.hypot(pairs[i].source[0] - pairs[j].source[0], pairs[i].source[1] - pairs[j].source[1]) < 8) {
          throw new Error("Marcá los puntos con una separación de al menos 8 píxeles.");
        }
      }
    }
    let squaredDistance = 0, dot = 0, cross = 0;
    for (const pair of pairs) {
      const sx = pair.source[0] - sourceX, sy = pair.source[1] - sourceY;
      const tx = pair.target[0] - targetX, ty = pair.target[1] - targetY;
      squaredDistance += sx * sx + sy * sy;
      dot += sx * tx + sy * ty;
      cross += sx * ty - sy * tx;
    }
    // Dos puntos coinciden exactamente; tres o cuatro se ajustan en conjunto
    // por mínimos cuadrados, conservando las proporciones y el canal alfa.
    a = dot / squaredDistance;
    b = cross / squaredDistance;
  }
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.hypot(a, b) < 1e-6) throw new Error("No se pudieron alinear los puntos de contacto del filtro.");
  context.save();
  context.setTransform(a, b, -b, a, targetX - a * sourceX + b * sourceY, targetY - b * sourceX - a * sourceY);
  context.drawImage(image, 0, 0, width, height);
  context.restore();
}

function drawOverlay(context, face, filter, amount, time) {
  const { right, down, distance, eyeCenters } = face;
  const center = [(eyeCenters[0] + eyeCenters[2]) / 2, (eyeCenters[1] + eyeCenters[3]) / 2];
  const eyes = [0, 2].map(index => {
    const dx = eyeCenters[index] - center[0];
    const dy = eyeCenters[index + 1] - center[1];
    return [(dx * right[0] + dy * right[1]) / distance, (dx * down[0] + dy * down[1]) / distance];
  });
  context.save();
  context.setTransform(right[0] * distance, right[1] * distance, down[0] * distance, down[1] * distance, center[0], center[1]);
  if (filter === "pixel-glasses") {
    // Silueta pixelada propia: las dos lentes y su puente siguen los ojos.
    const lens = ["01111110", "11111111", "11111111", "01111110", "00111100"];
    const pixel = 0.064;
    context.fillStyle = "#101019";
    context.fillRect(eyes[0][0], -0.08, eyes[1][0] - eyes[0][0], 0.065);
    for (const [index, eye] of eyes.entries()) {
      const x = eye[0] - 4 * pixel;
      const y = eye[1] - 2 * pixel;
      context.fillRect(index ? x + 7 * pixel : x - 0.12, y, 0.16, pixel);
      lens.forEach((row, iy) => [...row].forEach((on, ix) => {
        if (on === "1") context.fillRect(x + ix * pixel, y + iy * pixel, pixel + 0.002, pixel + 0.002);
      }));
      context.fillStyle = "#edf9ff";
      context.fillRect(x + 2 * pixel, y + pixel, 2 * pixel, pixel);
      context.fillRect(x + pixel, y + 2 * pixel, pixel, pixel);
      context.fillStyle = "#101019";
    }
  } else {
    // Lágrimas de caricatura: el tiempo viene del reproductor, no de un timer extra.
    const drops = amount > 1 ? 5 : amount < 1 ? 2 : 3;
    const travel = 0.62 + amount * 0.18;
    eyes.forEach((eye, side) => {
      context.strokeStyle = "rgba(31,157,244,.75)";
      context.lineWidth = 0.043 + amount * 0.016;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(eye[0], eye[1] + 0.10);
      context.lineTo(eye[0] + (side ? 0.015 : -0.015), eye[1] + 0.20 + amount * 0.08);
      context.stroke();
      for (let index = 0; index < drops; index++) {
        const phase = ((time / 850 + index / drops + side * 0.23) % 1 + 1) % 1;
        const x = eye[0] + Math.sin(index * 2.1 + side) * 0.025 * amount;
        const y = eye[1] + 0.13 + phase * travel;
        const size = (0.035 + amount * 0.017) * (1 - phase * 0.18);
        context.globalAlpha = Math.min(1, (1 - phase) * 4);
        context.fillStyle = "#45c9ff";
        context.strokeStyle = "#177dcb";
        context.lineWidth = 0.009;
        context.beginPath();
        context.moveTo(x, y - size * 1.8);
        context.bezierCurveTo(x + size * 0.25, y - size * 0.7, x + size, y - size * 0.1, x + size, y + size * 0.3);
        context.bezierCurveTo(x + size, y + size * 1.3, x - size, y + size * 1.3, x - size, y + size * 0.3);
        context.bezierCurveTo(x - size, y - size * 0.1, x - size * 0.25, y - size * 0.7, x, y - size * 1.8);
        context.closePath(); context.fill(); context.stroke();
        context.fillStyle = "#dcf8ff";
        context.beginPath(); context.ellipse(x - size * 0.3, y + size * 0.15, size * 0.2, size * 0.4, 0, 0, Math.PI * 2); context.fill();
      }
      context.globalAlpha = 1;
    });
  }
  context.restore();
}

function smoothControls(current, previous, elapsed) {
  if (!previous || current.filter !== previous.filter || current.amount !== previous.amount || elapsed > 350 || current.width !== previous.width || current.height !== previous.height) return current;
  const jump = Math.hypot(current.oval[0] - previous.oval[0], current.oval[1] - previous.oval[1]);
  if (jump > current.distance * 0.25 || Math.abs(current.distance - previous.distance) > current.distance * 0.25) return current;
  // Se filtran sólo los puntos cercanos; una cara nueva no hereda la deformación anterior.
  for (const key of ["controls", "moves", "oval", "bulges", "scales", "eyeCenters", "noseCenter", "mouthCenter", "forehead"]) {
    for (let index = 0; index < current[key].length; index++) current[key][index] = current[key][index] * 0.8 + previous[key][index] * 0.2;
  }
  return current;
}

function visionFiles(portableAssets) {
  return portableAssets?.fileset || FilesetResolver.forVisionTasks(new URL("../assets/vendor/mediapipe/wasm", import.meta.url).href);
}

async function withDelegate(start, gpu) {
  if (gpu) {
    try { return await start("GPU"); }
    catch (cause) { console.info("MediaPipe usará CPU en este navegador.", cause.message); }
  }
  return start("CPU");
}

export async function createPersonSegmenter(model, gpu = false, portableAssets = null) {
  const files = await visionFiles(portableAssets);
  return withDelegate(delegate => ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model, delegate },
    outputCategoryMask: false,
    outputConfidenceMasks: true,
    runningMode: "IMAGE",
  }), gpu);
}

/** Un renderer por cámara; render recibe ImageBitmap/HTMLImageElement/canvas. */
export async function createSadFaceRenderer(canvas, effects = {}, portableAssets = null) {
  const painter = createPainter(canvas);
  let powerful;
  let detector;
  const tracking = effects.powerful || effects.tracking;
  try {
    if (effects.powerful) powerful = globalThis.PowerfulCameraEffects.create(effects);
    const fileset = await visionFiles(portableAssets);
    detector = await withDelegate(delegate => FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { ...(portableAssets ? { modelAssetBuffer: portableAssets.model } : { modelAssetPath: new URL("../assets/vendor/mediapipe/face_landmarker.task", import.meta.url).href }), delegate },
      runningMode: tracking ? "VIDEO" : "IMAGE",
      numFaces: 1,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: false,
    }), effects.gpu);
  } catch (error) {
    powerful?.close();
    painter.close();
    throw error;
  }
  let previous = null;
  let lastTime = 0;
  let closed = false;

  return {
    render(image, { detectionImage = image, filter = "sad", intensity = "bold", time = performance.now(), custom = null, color } = {}) {
      if (closed) throw new Error("El filtro de esta cámara ya está cerrado.");
      const customFilter = custom && custom.id === filter && filter.startsWith("custom-") && custom.image;
      const amount = typeof intensity === "number" ? intensity
        : typeof intensity === "string" && Object.hasOwn(INTENSITIES, intensity) ? INTENSITIES[intensity] : NaN;
      if ((!FACE_FILTERS.has(filter) && !customFilter && !powerful?.has(filter)) || !Number.isFinite(amount) || amount < 0.5 || amount > 1.5) throw new Error("Filtro facial o intensidad desconocidos.");
      const width = image.videoWidth || image.naturalWidth || image.width;
      const height = image.videoHeight || image.naturalHeight || image.height;
      if (!(width > 0 && height > 0)) throw new Error("El fotograma recibido está vacío.");
      // Detectar sobre una copia pequeña no reduce la textura que se dibuja:
      // los puntos normalizados se convierten al tamaño del fotograma original.
      const now = performance.now();
      const result = tracking ? detector.detectForVideo(detectionImage, now) : detector.detect(detectionImage);
      const landmarks = result.faceLandmarks?.[0];
      const effectTime = Number.isFinite(time) ? time : now;
      const face = landmarks?.length >= 468 ? facialControls(landmarks, width, height, filter, amount) : null;
      previous = face ? smoothControls(face, previous, now - lastTime) : null;
      lastTime = now;
      const overlay = powerful?.has(filter) && previous && filter !== "baby-face" && filter !== "head-large" && filter !== "head-small"
        ? context => powerful.draw(context, image, detectionImage, landmarks, previous, filter, amount, effectTime, color)
        : null;
      if (!previous) powerful?.reset();
      painter.draw(image, width, height, previous, filter, amount, effectTime, customFilter ? custom : null, overlay);
      return Boolean(previous);
    },
    reset() {
      previous = null;
      powerful?.reset();
    },
    close() {
      if (closed) return;
      closed = true;
      previous = null;
      try { detector.close(); } finally {
        powerful?.close();
        painter.close();
      }
    },
  };
}
