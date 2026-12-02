import { AcousticEngine } from './acoustics.js';

/**
 * SOVN Living World Engine
 * - Multi-layer animated cedar & pine forest with volumetric sunbeams, mist, motes & dusk hearths
 * - Real-time WebGL Liquid Glass & Soundwave Displacement Shader (with clean 2D fallback)
 * - Scroll-driven travertine veil -> open twilight forest transition
 * - Wall-Thickness Simulator, Material Absorption Board & Commission Blueprint Sheet
 */

const acoustics = new AcousticEngine();
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const PALETTES = {
  day: {
    bg: [237, 232, 223],
    elevated: [227, 221, 210],
    ink: [30, 27, 24],
    muted: [92, 87, 79],
    hairlineAlpha: 0.16,
    dockAlpha: 0.72,
  },
  mist: {
    bg: [215, 221, 217],
    elevated: [202, 210, 205],
    ink: [27, 33, 31],
    muted: [78, 90, 85],
    hairlineAlpha: 0.16,
    dockAlpha: 0.74,
  },
  dusk: {
    bg: [20, 27, 33],
    elevated: [29, 39, 46],
    ink: [241, 237, 228],
    muted: [176, 184, 189],
    hairlineAlpha: 0.18,
    dockAlpha: 0.80,
  },
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerpRGB(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function toRgbString(arr, alpha = 1) {
  return alpha < 1
    ? `rgba(${arr[0]}, ${arr[1]}, ${arr[2]}, ${alpha})`
    : `rgb(${arr[0]}, ${arr[1]}, ${arr[2]})`;
}

const state = {
  scrollProgress: 0,
  currentDb: 68,
  simActiveOverride: false,
  simInteriorDb: 38,
  simAmplitude: 0.45,
  pointerX: 0.65,
  pointerY: 0.42,
  smoothPointerX: 0.65,
  smoothPointerY: 0.42,
  pointerVelocity: 0,
  veilRGB: [237, 232, 223],
  portalRect: [0.5, 0.1, 0.42, 0.75],
  ripple: { x: 0.5, y: 0.5, radius: 0, strength: 0, decay: 0.015 },
  activeSection: 'threshold',
};

/* ==========================================================================
   1. Offscreen Multi-Layer Living Cedar & Pine Forest Painter
   ========================================================================== */
const forestCanvas = document.createElement('canvas');
const fCtx = forestCanvas.getContext('2d');

const LAYER_COUNT = 3;
const treeLayers = Array.from({ length: LAYER_COUNT }, () => document.createElement('canvas'));

let viewW = 0;
let viewH = 0;
let sceneW = 0;
let sceneH = 0;

// Deterministic pseudo-random helper so forest silhouettes stay poetic & consistent
function seededRand(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

// Floating light motes & mist banks
const motes = Array.from({ length: 34 }, (_, i) => ({
  x: seededRand(i * 3 + 1),
  y: seededRand(i * 3 + 2),
  size: 1 + seededRand(i * 3 + 3) * 2.2,
  speedY: 0.008 + seededRand(i + 40) * 0.014,
  drift: seededRand(i + 80) * Math.PI * 2,
}));

const mistBanks = Array.from({ length: 7 }, (_, i) => ({
  x: i / 6,
  y: 0.56 + seededRand(i + 120) * 0.24,
  w: 0.42 + seededRand(i + 140) * 0.28,
  h: 0.11 + seededRand(i + 160) * 0.08,
  speed: (i % 2 === 0 ? 1 : -1) * (0.006 + seededRand(i + 180) * 0.008),
}));

function drawOrganicPine(ctx, x, baseY, treeHeight, crownWidth, seed, color) {
  ctx.fillStyle = color;

  // Slender trunk
  const trunkW = Math.max(2, crownWidth * 0.075);
  ctx.fillRect(x - trunkW * 0.5, baseY - treeHeight * 0.88, trunkW, treeHeight * 0.88);

  // Layered organic boughs (5–7 irregular drooping tiers)
  const tiers = 6 + Math.floor(seededRand(seed) * 3);
  for (let t = 0; t < tiers; t++) {
    const progress = t / tiers; // 0 = top spire, 1 = lower skirts
    const tierTop = baseY - treeHeight * (0.98 - progress * 0.72);
    const tierBot = tierTop + treeHeight * (0.17 + progress * 0.06);
    const halfSpan = crownWidth * (0.14 + progress * 0.44) * (0.85 + seededRand(seed + t * 7) * 0.3);
    const swaySkew = (seededRand(seed + t * 13) - 0.5) * halfSpan * 0.25;

    ctx.beginPath();
    ctx.moveTo(x + swaySkew * 0.3, tierTop);
    ctx.quadraticCurveTo(
      x + halfSpan * 0.65,
      tierTop + (tierBot - tierTop) * 0.55,
      x + halfSpan + swaySkew,
      tierBot
    );
    ctx.quadraticCurveTo(
      x + swaySkew * 0.4,
      tierBot - (tierBot - tierTop) * 0.18,
      x - halfSpan + swaySkew,
      tierBot + (seededRand(seed + t * 19) - 0.5) * 6
    );
    ctx.quadraticCurveTo(
      x - halfSpan * 0.65,
      tierTop + (tierBot - tierTop) * 0.55,
      x + swaySkew * 0.3,
      tierTop
    );
    ctx.closePath();
    ctx.fill();
  }
}

function rebuildForestLayers() {
  const pad = 120; // Extra horizontal margin for sway & liquid wave sampling
  const layerColors = [
    ['#8C9991', '#4C5A52', '#1F2823'], // 0: distant sage-mist, 1: mid cedar, 2: foreground pine
  ][0];

  const densities = [22, 16, 11];
  const heightScales = [
    [0.34, 0.48],
    [0.44, 0.66],
    [0.54, 0.78],
  ];

  treeLayers.forEach((canvasEl, idx) => {
    canvasEl.width = sceneW + pad * 2;
    canvasEl.height = sceneH;
    const c = canvasEl.getContext('2d');
    c.clearRect(0, 0, canvasEl.width, canvasEl.height);

    // Subtle ground ridge at base of this depth plane
    const groundY = sceneH * (0.77 + idx * 0.035);
    c.fillStyle = layerColors[idx];
    c.beginPath();
    c.moveTo(0, sceneH);
    for (let x = 0; x <= canvasEl.width; x += 40) {
      const hill = Math.sin(x * 0.004 + idx * 2.1) * 14 + Math.cos(x * 0.009 - idx) * 7;
      c.lineTo(x, groundY + hill);
    }
    c.lineTo(canvasEl.width, sceneH);
    c.closePath();
    c.fill();

    // Populate pines across depth plane
    const count = densities[idx];
    for (let i = 0; i < count; i++) {
      const seed = idx * 100 + i * 17 + 5;
      const x = pad * 0.4 + ((i + seededRand(seed) * 0.75) / count) * (sceneW + pad * 1.1);
      const hFrac = lerp(heightScales[idx][0], heightScales[idx][1], seededRand(seed + 2));
      const treeH = sceneH * hFrac;
      const crownW = treeH * (0.26 + seededRand(seed + 3) * 0.1);
      const yOffset = groundY + Math.sin(x * 0.004 + idx * 2.1) * 14 + 14;
      drawOrganicPine(c, x, yOffset, treeH, crownW, seed, layerColors[idx]);
    }
  });
}

function renderForestFrame(timeSec) {
  const dusk = state.scrollProgress;

  // 1. Atmospheric Sky Backdrop (Morning Mist -> Lichen Fog -> Blue-Hour Twilight)
  let skyTop, skyMid, skyBot;
  if (dusk < 0.52) {
    const t = dusk / 0.52;
    skyTop = lerpRGB([206, 212, 204], [154, 169, 163], t);
    skyMid = lerpRGB([232, 224, 206], [192, 201, 194], t);
    skyBot = lerpRGB([214, 207, 193], [148, 160, 154], t);
  } else {
    const t = (dusk - 0.52) / 0.48;
    skyTop = lerpRGB([154, 169, 163], [17, 25, 34], t);
    skyMid = lerpRGB([192, 201, 194], [32, 46, 56], t);
    skyBot = lerpRGB([148, 160, 154], [18, 25, 30], t);
  }

  const skyGrad = fCtx.createLinearGradient(0, 0, 0, sceneH);
  skyGrad.addColorStop(0, toRgbString(skyTop));
  skyGrad.addColorStop(0.55, toRgbString(skyMid));
  skyGrad.addColorStop(1, toRgbString(skyBot));
  fCtx.fillStyle = skyGrad;
  fCtx.fillRect(0, 0, sceneW, sceneH);

  // Soft Warm Sun / Moon Disc Behind Haze
  const orbX = sceneW * 0.72;
  const orbY = sceneH * lerp(0.26, 0.34, dusk);
  const orbColor = dusk < 0.6 ? 'rgba(255, 245, 220, 0.55)' : 'rgba(216, 154, 82, 0.22)';
  const orbGrad = fCtx.createRadialGradient(orbX, orbY, 8, orbX, orbY, sceneW * 0.32);
  orbGrad.addColorStop(0, orbColor);
  orbGrad.addColorStop(1, 'rgba(255, 245, 220, 0)');
  fCtx.fillStyle = orbGrad;
  fCtx.fillRect(0, 0, sceneW, sceneH);

  // 2. Composite Swaying Forest Planes + Inter-layer Mist
  const pad = 120;
  for (let i = 0; i < LAYER_COUNT; i++) {
    const sway = Math.sin(timeSec * (0.35 + i * 0.12) + i * 1.6) * (6 + i * 5);
    // Darken trees smoothly as evening settles
    fCtx.save();
    fCtx.globalAlpha = 1;
    fCtx.drawImage(treeLayers[i], -pad + sway, 0);

    // Evening tint overlay over trees
    if (dusk > 0.35) {
      fCtx.globalCompositeOperation = 'source-atop';
      fCtx.fillStyle = `rgba(12, 18, 24, ${((dusk - 0.35) / 0.65) * 0.55})`;
      fCtx.fillRect(0, 0, sceneW, sceneH);
    }
    fCtx.restore();

    // Soft mist ribbon between distant & mid forest layers
    if (i < LAYER_COUNT - 1) {
      const mistColor = dusk < 0.6
        ? `rgba(232, 232, 226, ${0.34 - i * 0.08})`
        : `rgba(42, 56, 66, ${0.26 - i * 0.06})`;
      const mistGrad = fCtx.createLinearGradient(0, sceneH * 0.42, 0, sceneH * 0.88);
      mistGrad.addColorStop(0, 'rgba(255,255,255,0)');
      mistGrad.addColorStop(0.55, mistColor);
      mistGrad.addColorStop(1, 'rgba(255,255,255,0)');
      fCtx.fillStyle = mistGrad;
      fCtx.fillRect(0, sceneH * 0.42, sceneW, sceneH * 0.46);
    }
  }

  // 3. Drifting Volumetric Mist Banks
  mistBanks.forEach((m) => {
    const mx = ((m.x + timeSec * m.speed) % 1.4 - 0.2) * sceneW;
    const my = m.y * sceneH;
    const rx = m.w * sceneW;
    const ry = m.h * sceneH;
    const g = fCtx.createRadialGradient(mx, my, 4, mx, my, rx);
    const alpha = lerp(0.28, 0.14, dusk);
    const rgb = dusk < 0.55 ? '240, 238, 232' : '74, 92, 102';
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    fCtx.save();
    fCtx.translate(mx, my);
    fCtx.scale(1, ry / rx);
    fCtx.translate(-mx, -my);
    fCtx.fillStyle = g;
    fCtx.beginPath();
    fCtx.arc(mx, my, rx, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.restore();
  });

  // 4. Diagonal Volumetric Afternoon Sunbeams (Fade gracefully into dusk)
  const beamStrength = Math.max(0, 1 - dusk * 1.25);
  if (beamStrength > 0.02) {
    fCtx.save();
    for (let b = 0; b < 3; b++) {
      const bx = sceneW * (0.42 + b * 0.16) + Math.sin(timeSec * 0.2 + b) * 18;
      const bw = sceneW * (0.11 + b * 0.03);
      const beamGrad = fCtx.createLinearGradient(bx, 0, bx - sceneW * 0.22, sceneH * 0.9);
      beamGrad.addColorStop(0, `rgba(255, 246, 224, ${0.18 * beamStrength})`);
      beamGrad.addColorStop(1, 'rgba(255, 246, 224, 0)');
      fCtx.fillStyle = beamGrad;
      fCtx.beginPath();
      fCtx.moveTo(bx, 0);
      fCtx.lineTo(bx + bw, 0);
      fCtx.lineTo(bx + bw - sceneW * 0.26, sceneH * 0.95);
      fCtx.lineTo(bx - sceneW * 0.26, sceneH * 0.95);
      fCtx.closePath();
      fCtx.fill();
    }
    fCtx.restore();
  }

  // 5. Floating Light Motes & Dusk Hearth Lights in the Trees
  motes.forEach((pt, idx) => {
    const px = ((pt.x + Math.sin(timeSec * 0.3 + pt.drift) * 0.02) % 1) * sceneW;
    const py = ((1 - ((pt.y + timeSec * pt.speedY) % 1))) * sceneH;
    const isHearth = dusk > 0.45 && idx % 6 === 0;
    const glow = isHearth ? (dusk - 0.45) * 1.5 : 0.42 * (1 - dusk * 0.4);
    fCtx.fillStyle = isHearth
      ? `rgba(216, 154, 82, ${Math.min(0.85, glow)})`
      : `rgba(255, 249, 235, ${glow})`;
    fCtx.beginPath();
    fCtx.arc(px, py, isHearth ? pt.size * 1.6 : pt.size, 0, Math.PI * 2);
    fCtx.fill();
  });
}

/* ==========================================================================
   2. Real-Time WebGL Liquid Glass & Soundwave Displacement Shader
   ========================================================================== */
const canvas = document.getElementById('atmosphere-canvas');
const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' });
const fallbackCtx = gl ? null : canvas.getContext('2d');

let glProgram = null;
let forestTex = null;
let uniforms = {};

const VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec2 v_uv;

  uniform sampler2D u_forest;
  uniform float u_time;
  uniform vec2 u_res;
  uniform vec2 u_pointer;
  uniform float u_velocity;
  uniform float u_stillness;
  uniform vec4 u_portal;     // x, y, w, h in UV (top-left)
  uniform float u_scroll;
  uniform vec3 u_veilColor;
  uniform vec4 u_ripple;     // x, y, radius, strength

  void main() {
    vec2 uv = v_uv;
    float aspect = u_res.x / max(1.0, u_res.y);

    // 1. Check if inside Architectural Threshold Window Portal
    float dxPortal = max(u_portal.x - uv.x, uv.x - (u_portal.x + u_portal.z));
    float dyPortal = max(u_portal.y - uv.y, uv.y - (u_portal.y + u_portal.w));
    float distPortal = max(dxPortal, dyPortal);

    // Liquid organic edge melt around the portal as visitor scrolls
    float edgeWave = sin(uv.y * 14.0 + u_time * 1.1) * 0.008 + cos(uv.x * 11.0 - u_time * 0.8) * 0.008;
    float portalMask = 1.0 - smoothstep(-0.012, 0.025, distPortal + edgeWave);
    portalMask *= (1.0 - smoothstep(0.18, 0.42, u_scroll));

    // 2. Real-Time Viscous Liquid Glass & Soundwave Flow
    float waveAmp = mix(0.0085, 0.0022, u_stillness);
    float freq = 7.5;
    float liquidX = sin(uv.y * freq + u_time * 0.9) * cos(uv.x * 4.5 - u_time * 0.5);
    float liquidY = cos(uv.x * freq - u_time * 0.75) * sin(uv.y * 5.0 + u_time * 0.6);
    vec2 flowOffset = vec2(liquidX, liquidY) * waveAmp;

    // 3. Pointer Fluid Lensing & Gentle Water Wake
    vec2 pDiff = (uv - u_pointer) * vec2(aspect, 1.0);
    float pDist = length(pDiff);
    float pPull = exp(-pDist * 4.2) * (0.018 + u_velocity * 0.035);
    vec2 pointerFlow = normalize(pDiff + 0.0001) * sin(pDist * 22.0 - u_time * 3.2) * pPull;

    // 4. Material Tap Liquid Shockwave Ring
    vec2 rDiff = (uv - u_ripple.xy) * vec2(aspect, 1.0);
    float rDist = length(rDiff);
    float ringBand = exp(-pow((rDist - u_ripple.z) * 18.0, 2.0));
    vec2 rippleFlow = normalize(rDiff + 0.0001) * ringBand * u_ripple.w * 0.032;

    // 5. Lower Water-Mirror Reflection inside the Portal Window
    vec2 sampleUV = uv + flowOffset + pointerFlow + rippleFlow;
    float inPond = 0.0;
    if (portalMask > 0.05) {
      float pondLine = u_portal.y + u_portal.w * 0.73;
      if (uv.y > pondLine) {
        inPond = smoothstep(pondLine, pondLine + 0.02, uv.y) * portalMask;
        float reflectY = pondLine - (uv.y - pondLine) * 0.85;
        float waterRipple = sin(uv.y * 95.0 - u_time * 2.6 + uv.x * 16.0) * 0.0075;
        sampleUV = vec2(uv.x + waterRipple + pointerFlow.x * 1.6, clamp(reflectY + flowOffset.y, 0.02, 0.98));
      }
    }

    sampleUV = clamp(sampleUV, 0.002, 0.998);
    vec3 forestColor = texture2D(u_forest, sampleUV).rgb;

    // Darken & add liquid sheen to the lower reflection pond
    if (inPond > 0.01) {
      forestColor = mix(forestColor, forestColor * vec3(0.62, 0.72, 0.75), inPond * 0.55);
      float glint = pow(max(0.0, sin(uv.x * 40.0 + u_time * 1.4) * cos(uv.y * 85.0 - u_time * 2.2)), 5.0);
      forestColor += vec3(0.95, 0.88, 0.72) * glint * 0.22 * inPond;
    }

    // Specular caustic shimmer along pointer & ripple crests
    float crest = clamp((length(pointerFlow) + length(rippleFlow)) * 18.0, 0.0, 1.0);
    forestColor += vec3(0.96, 0.92, 0.82) * crest * 0.22;

    // 6. Frosted Travertine Veil outside Portal (Dissolves gracefully as you scroll)
    float baseVeilAlpha = mix(0.72, 0.44, smoothstep(0.15, 0.88, u_scroll));
    float finalVeil = baseVeilAlpha * (1.0 - portalMask);
    vec3 finalColor = mix(forestColor, u_veilColor, finalVeil);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

function compileShader(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function initWebGL() {
  if (!gl) return false;
  const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return false;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

  glProgram = prog;
  gl.useProgram(glProgram);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const posLoc = gl.getAttribLocation(glProgram, 'a_pos');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  forestTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, forestTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  uniforms = {
    forest: gl.getUniformLocation(glProgram, 'u_forest'),
    time: gl.getUniformLocation(glProgram, 'u_time'),
    res: gl.getUniformLocation(glProgram, 'u_res'),
    pointer: gl.getUniformLocation(glProgram, 'u_pointer'),
    velocity: gl.getUniformLocation(glProgram, 'u_velocity'),
    stillness: gl.getUniformLocation(glProgram, 'u_stillness'),
    portal: gl.getUniformLocation(glProgram, 'u_portal'),
    scroll: gl.getUniformLocation(glProgram, 'u_scroll'),
    veilColor: gl.getUniformLocation(glProgram, 'u_veilColor'),
    ripple: gl.getUniformLocation(glProgram, 'u_ripple'),
  };

  return true;
}

const hasWebGL = initWebGL();

function resizeScene() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);

  // Offscreen forest texture resolution (balanced for crisp pines + 60 FPS)
  sceneW = Math.min(1280, Math.max(720, Math.floor(viewW * 0.85)));
  sceneH = Math.min(820, Math.max(520, Math.floor(viewH * 0.85)));
  forestCanvas.width = sceneW;
  forestCanvas.height = sceneH;

  rebuildForestLayers();
  updatePortalRect();

  if (hasWebGL) {
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
}

const apertureEl = document.getElementById('aperture-frame');
function updatePortalRect() {
  if (!apertureEl || viewW === 0 || viewH === 0) return;
  const r = apertureEl.getBoundingClientRect();
  state.portalRect = [
    r.left / viewW,
    r.top / viewH,
    r.width / viewW,
    r.height / viewH,
  ];
}

function spawnRipple(clientX, clientY, nrc = 0.65) {
  state.ripple = {
    x: clientX / Math.max(1, viewW),
    y: clientY / Math.max(1, viewH),
    radius: 0.01,
    strength: 1.0,
    decay: 0.012 + nrc * 0.012,
  };
}

function drawScene(timeMs) {
  const t = timeMs * 0.001;

  // Smooth pointer inertia for liquid wake
  const dx = state.pointerX - state.smoothPointerX;
  const dy = state.pointerY - state.smoothPointerY;
  state.smoothPointerX += dx * 0.08;
  state.smoothPointerY += dy * 0.08;
  const speed = Math.min(1, Math.hypot(dx, dy) * 18);
  state.pointerVelocity = lerp(state.pointerVelocity, speed, 0.12);

  // Advance material tap ripple
  if (state.ripple.strength > 0.002) {
    state.ripple.radius += 0.014;
    state.ripple.strength = Math.max(0, state.ripple.strength - state.ripple.decay);
  }

  // Paint animated cedar forest & mist onto offscreen buffer
  renderForestFrame(t);

  const stillness = clamp((68 - state.currentDb) / 46, 0, 1);

  if (hasWebGL && glProgram) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, forestTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, forestCanvas);

    gl.uniform1i(uniforms.forest, 0);
    gl.uniform1f(uniforms.time, t);
    gl.uniform2f(uniforms.res, canvas.width, canvas.height);
    gl.uniform2f(uniforms.pointer, state.smoothPointerX, state.smoothPointerY);
    gl.uniform1f(uniforms.velocity, state.pointerVelocity);
    gl.uniform1f(uniforms.stillness, stillness);
    gl.uniform4f(uniforms.portal, state.portalRect[0], state.portalRect[1], state.portalRect[2], state.portalRect[3]);
    gl.uniform1f(uniforms.scroll, state.scrollProgress);
    gl.uniform3f(
      uniforms.veilColor,
      state.veilRGB[0] / 255,
      state.veilRGB[1] / 255,
      state.veilRGB[2] / 255
    );
    gl.uniform4f(uniforms.ripple, state.ripple.x, state.ripple.y, state.ripple.radius, state.ripple.strength);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  } else if (fallbackCtx) {
    fallbackCtx.drawImage(forestCanvas, 0, 0, canvas.width, canvas.height);
    fallbackCtx.fillStyle = toRgbString(state.veilRGB, 0.56);
    fallbackCtx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

/* ==========================================================================
   3. Simulator SVG Acoustic Wave Path Animator
   ========================================================================== */
const simWavePath = document.getElementById('sim-wave-path');
const simWaveEcho = document.getElementById('sim-wave-echo');

function updateSimulatorWave(timeMs) {
  if (!simWavePath || !simWaveEcho) return;
  const t = timeMs * 0.003;
  const points = 40;
  const w = 800;
  const midY = 60;

  let d1 = `M 0 ${midY}`;
  let d2 = `M 0 ${midY}`;

  for (let i = 1; i <= points; i++) {
    const x = (i / points) * w;
    const progress = i / points;

    let envelope = 1;
    if (progress > 0.42 && progress < 0.58) {
      envelope = lerp(1, state.simAmplitude, (progress - 0.42) / 0.16);
    } else if (progress >= 0.58) {
      envelope = state.simAmplitude;
    }

    const y1 = midY + Math.sin(progress * 26 - t * 2.2) * (36 * envelope);
    const y2 = midY + Math.cos(progress * 19 - t * 1.6) * (24 * envelope);
    d1 += ` L ${x.toFixed(1)} ${y1.toFixed(1)}`;
    d2 += ` L ${x.toFixed(1)} ${y2.toFixed(1)}`;
  }

  simWavePath.setAttribute('d', d1);
  simWaveEcho.setAttribute('d', d2);
}

let rafId = null;
function animate(timeMs) {
  drawScene(timeMs);
  updateSimulatorWave(timeMs);
  if (!prefersReducedMotion) {
    rafId = requestAnimationFrame(animate);
  }
}

/* ==========================================================================
   4. Scroll-Driven Palette, Portal & Decibel Tracking
   ========================================================================== */
const root = document.documentElement;
const globalDbEl = document.getElementById('global-db');
const apertureStatusEl = document.getElementById('aperture-status');
const themeMeta = document.querySelector('meta[name="theme-color"]');

function applyScrollAtmosphere() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const p = clamp(window.scrollY / maxScroll, 0, 1);
  state.scrollProgress = p;

  let bg, elevated, ink, muted, hairlineAlpha, dockAlpha;
  if (p < 0.52) {
    const t = p / 0.52;
    bg = lerpRGB(PALETTES.day.bg, PALETTES.mist.bg, t);
    elevated = lerpRGB(PALETTES.day.elevated, PALETTES.mist.elevated, t);
    ink = lerpRGB(PALETTES.day.ink, PALETTES.mist.ink, t);
    muted = lerpRGB(PALETTES.day.muted, PALETTES.mist.muted, t);
    hairlineAlpha = lerp(PALETTES.day.hairlineAlpha, PALETTES.mist.hairlineAlpha, t);
    dockAlpha = lerp(PALETTES.day.dockAlpha, PALETTES.mist.dockAlpha, t);
  } else {
    const t = (p - 0.52) / 0.48;
    bg = lerpRGB(PALETTES.mist.bg, PALETTES.dusk.bg, t);
    elevated = lerpRGB(PALETTES.mist.elevated, PALETTES.dusk.elevated, t);
    ink = lerpRGB(PALETTES.mist.ink, PALETTES.dusk.ink, t);
    muted = lerpRGB(PALETTES.mist.muted, PALETTES.dusk.muted, t);
    hairlineAlpha = lerp(PALETTES.mist.hairlineAlpha, PALETTES.dusk.hairlineAlpha, t);
    dockAlpha = lerp(PALETTES.mist.dockAlpha, PALETTES.dusk.dockAlpha, t);
  }

  state.veilRGB = bg;
  const bgStr = toRgbString(bg);
  root.style.setProperty('--bg-surface', bgStr);
  root.style.setProperty('--bg-elevated', toRgbString(elevated));
  root.style.setProperty('--ink-primary', toRgbString(ink));
  root.style.setProperty('--ink-muted', toRgbString(muted));
  root.style.setProperty('--hairline', toRgbString(ink, hairlineAlpha));
  root.style.setProperty('--glass-dock', toRgbString(bg, dockAlpha));
  if (themeMeta) themeMeta.setAttribute('content', bgStr);

  const aperture = Math.min(1, 0.14 + (p / 0.28) * 0.86);
  root.style.setProperty('--aperture-progress', aperture.toFixed(3));
  if (apertureStatusEl) {
    apertureStatusEl.textContent = `Cedar Forest · ${Math.round(aperture * 100)}% Open`;
  }

  updatePortalRect();

  const scrollDb = Math.round(68 - p * 46);
  const displayDb = state.activeSection === 'attenuation' && state.simActiveOverride
    ? state.simInteriorDb
    : scrollDb;

  state.currentDb = displayDb;
  if (globalDbEl) globalDbEl.textContent = displayDb;
  acoustics.setDecibels(displayDb);
}

const spineLinks = document.querySelectorAll('.spine-link');
const chapters = document.querySelectorAll('.chapter');

const sectionObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        state.activeSection = id;
        spineLinks.forEach((link) => {
          link.classList.toggle('is-active', link.dataset.section === id);
        });
      }
    });
  },
  { threshold: 0.35 }
);

chapters.forEach((ch) => sectionObserver.observe(ch));

/* ==========================================================================
   5. Wall-Thickness & Sound-Drop Simulator
   ========================================================================== */
const wallSlider = document.getElementById('wall-slider');
const layerMass = document.getElementById('layer-mass');
const thicknessReadout = document.getElementById('thickness-readout');
const simInsideDb = document.getElementById('sim-inside-db');
const attenuationDrop = document.getElementById('attenuation-drop');
const loudnessDrop = document.getElementById('loudness-drop');

function updateWallSimulator(fromUser = false) {
  if (!wallSlider) return;
  const mm = Number(wallSlider.value);
  const ratio = (mm - 120) / (580 - 120);

  const drop = Math.round(16 + ratio * 30);
  const interior = 68 - drop;
  const perceivedPct = Math.max(4, Math.round(100 * Math.pow(2, -(drop / 10))));

  let assemblyName = 'Light Timber Partition';
  if (mm >= 220 && mm < 380) assemblyName = 'Lime-Earth Composite';
  else if (mm >= 380 && mm < 500) assemblyName = 'Double Rammed Earth';
  else if (mm >= 500) assemblyName = 'Monolithic Basalt Envelope';

  if (layerMass) layerMass.style.width = `${Math.round(42 + ratio * 168)}px`;
  if (thicknessReadout) thicknessReadout.textContent = `${mm} mm · ${assemblyName}`;
  if (simInsideDb) simInsideDb.textContent = `${interior} dB`;
  if (attenuationDrop) attenuationDrop.textContent = `−${drop} dB`;
  if (loudnessDrop) loudnessDrop.textContent = `${perceivedPct}%`;

  state.simInteriorDb = interior;
  state.simAmplitude = lerp(0.65, 0.08, ratio);

  if (fromUser) {
    state.simActiveOverride = true;
    state.currentDb = interior;
    if (globalDbEl) globalDbEl.textContent = interior;
    acoustics.setDecibels(interior);
  }
}

if (wallSlider) {
  wallSlider.addEventListener('input', () => updateWallSimulator(true));
  updateWallSimulator(false);
}

/* ==========================================================================
   6. Tactile Material Absorption Board
   ========================================================================== */
const specimenPlates = document.querySelectorAll('.specimen-plate');
const matTitle = document.getElementById('mat-title');
const matDesc = document.getElementById('mat-desc');
const matNrc = document.getElementById('mat-nrc');

specimenPlates.forEach((plate) => {
  plate.addEventListener('click', () => {
    specimenPlates.forEach((p) => p.classList.remove('is-selected'));
    plate.classList.add('is-selected', 'is-compressed');
    setTimeout(() => plate.classList.remove('is-compressed'), 180);

    const nrc = Number(plate.dataset.nrc || 0.65);
    const freq = Number(plate.dataset.freq || 160);
    const nameEl = plate.querySelector('.plate-name');

    if (matTitle && nameEl) matTitle.textContent = nameEl.textContent;
    if (matDesc) matDesc.textContent = plate.dataset.desc || '';
    if (matNrc) matNrc.textContent = `${Math.round(nrc * 100)}%`;

    const rect = plate.getBoundingClientRect();
    spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2, nrc);
    acoustics.playMaterialTap(freq, nrc);
  });
});

/* ==========================================================================
   7. Audio Toggle & Commission Blueprint Sheet
   ========================================================================== */
const soundToggleBtn = document.getElementById('sound-toggle');
const soundLabel = soundToggleBtn?.querySelector('.sound-label');

if (soundToggleBtn) {
  soundToggleBtn.addEventListener('click', async () => {
    const active = await acoustics.toggle();
    soundToggleBtn.setAttribute('aria-pressed', String(active));
    if (soundLabel) soundLabel.textContent = active ? 'Sound On' : 'Sound Off';
  });
}

const commissionSheet = document.getElementById('commission-sheet');
const sheetBackdrop = document.getElementById('sheet-backdrop');
const dockCommissionBtn = document.getElementById('dock-commission-btn');
const openCommissionCta = document.getElementById('open-commission-cta');
const closeSheetBtn = document.getElementById('close-sheet-btn');
const commissionForm = document.getElementById('commission-form');
const targetStillness = document.getElementById('target-stillness');
const formDbLabel = document.getElementById('form-db-label');
const formFeedback = document.getElementById('form-feedback');

function openCommissionSheet() {
  if (!commissionSheet || !sheetBackdrop) return;
  commissionSheet.hidden = false;
  sheetBackdrop.hidden = false;
  dockCommissionBtn?.setAttribute('aria-expanded', 'true');
  document.getElementById('client-name')?.focus();
}

function closeCommissionSheet() {
  if (!commissionSheet || !sheetBackdrop) return;
  commissionSheet.hidden = true;
  sheetBackdrop.hidden = true;
  dockCommissionBtn?.setAttribute('aria-expanded', 'false');
}

dockCommissionBtn?.addEventListener('click', openCommissionSheet);
openCommissionCta?.addEventListener('click', openCommissionSheet);
closeSheetBtn?.addEventListener('click', closeCommissionSheet);
sheetBackdrop?.addEventListener('click', closeCommissionSheet);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && commissionSheet && !commissionSheet.hidden) {
    closeCommissionSheet();
  }
});

if (targetStillness && formDbLabel) {
  targetStillness.addEventListener('input', () => {
    formDbLabel.textContent = `${targetStillness.value} dB`;
  });
}

if (commissionForm && formFeedback) {
  commissionForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('client-name')?.value.trim() || 'Guest';
    const scope = document.getElementById('project-scope')?.value || 'Residence';
    const db = targetStillness?.value || '24';
    formFeedback.textContent = `Thank you, ${name}. Your ${scope} brief calibrated to ${db} dB has been logged for our Copenhagen & Kyoto studio desks.`;
    commissionForm.reset();
    if (formDbLabel) formDbLabel.textContent = '24 dB';
  });
}

/* ==========================================================================
   8. Global Listeners & Performance Guardrails
   ========================================================================== */
window.addEventListener('pointermove', (e) => {
  state.pointerX = e.clientX / Math.max(1, viewW);
  state.pointerY = e.clientY / Math.max(1, viewH);
}, { passive: true });

window.addEventListener('scroll', applyScrollAtmosphere, { passive: true });
window.addEventListener('resize', resizeScene, { passive: true });

document.addEventListener('visibilitychange', () => {
  acoustics.handleVisibility(document.hidden);
  if (document.hidden) {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
  } else if (!prefersReducedMotion && !rafId) {
    rafId = requestAnimationFrame(animate);
  }
});

// Boot Living Forest & Liquid World
resizeScene();
applyScrollAtmosphere();
if (prefersReducedMotion) {
  drawScene(0);
  updateSimulatorWave(0);
} else {
  rafId = requestAnimationFrame(animate);
}
