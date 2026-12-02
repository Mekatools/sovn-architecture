import { AcousticEngine } from './acoustics.js';

/**
 * SOVN World Engine
 * - 60 FPS Organic Acoustic Contour & Daylight Caustic Canvas
 * - Scroll-Driven Travertine -> Lichen Mist -> Blue-Hour Sanctuary Palette
 * - Wall-Thickness & Sound-Drop Simulator
 * - Tactile Material Absorption Board & Commission Blueprint Sheet
 */

const acoustics = new AcousticEngine();
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Palette Keyframes for Smooth Scroll Interpolation
const PALETTES = {
  day: {
    bg: [237, 232, 223],       // #EDE8DF Travertine
    elevated: [227, 221, 210], // #E3DDD2
    ink: [30, 27, 24],         // #1E1B18
    muted: [92, 87, 79],       // #5C574F
    hairlineAlpha: 0.14,
    dockAlpha: 0.78,
  },
  mist: {
    bg: [215, 221, 217],       // #D7DDD9 Lichen Mist
    elevated: [202, 210, 205],
    ink: [27, 33, 31],
    muted: [78, 90, 85],
    hairlineAlpha: 0.15,
    dockAlpha: 0.80,
  },
  dusk: {
    bg: [24, 32, 38],          // #182026 Blue-Hour Sanctuary
    elevated: [33, 43, 51],    // #212B33
    ink: [241, 237, 228],      // #F1EDE4
    muted: [167, 174, 179],    // #A7AEB3
    hairlineAlpha: 0.16,
    dockAlpha: 0.84,
  },
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRGB(c1, c2, t) {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return [r, g, b];
}

function toRgbString(arr, alpha = 1) {
  return alpha < 1
    ? `rgba(${arr[0]}, ${arr[1]}, ${arr[2]}, ${alpha})`
    : `rgb(${arr[0]}, ${arr[1]}, ${arr[2]})`;
}

// State shared across animation & scroll systems
const state = {
  scrollProgress: 0,
  currentDb: 68,
  simActiveOverride: false,
  simInteriorDb: 38,
  simAmplitude: 0.45,
  pointerX: 0.5,
  pointerY: 0.35,
  ripples: [],
  activeSection: 'threshold',
};

/* ==========================================================================
   1. Living 60 FPS Acoustic Contour & Daylight Caustic Canvas
   ========================================================================== */
const canvas = document.getElementById('atmosphere-canvas');
const ctx = canvas.getContext('2d');
let width = 0;
let height = 0;
let dpr = 1;
let rafId = null;
let simWaveTime = 0;

function resizeCanvas() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function spawnRipple(x, y, nrc = 0.65) {
  state.ripples.push({
    x,
    y,
    radius: 8,
    alpha: 0.42,
    speed: 3.4 - nrc * 1.4,
    decay: 0.005 + nrc * 0.008,
  });
}

function drawLivingAtmosphere(timeMs) {
  const t = timeMs * 0.001;
  ctx.clearRect(0, 0, width, height);

  // Calmness factor: 0 at noisy threshold -> 1 in quiet blue hour
  const stillness = Math.max(0, Math.min(1, (68 - state.currentDb) / 46));
  const duskFactor = state.scrollProgress;

  // A. Drifting Architectural Daylight Caustic (Fades softly as evening arrives)
  const causticOpacity = Math.max(0, 0.22 * (1 - duskFactor * 1.15));
  if (causticOpacity > 0.01) {
    const beamX = width * (0.62 + (state.pointerX - 0.5) * 0.08 + Math.sin(t * 0.25) * 0.03);
    const beamY = height * (0.28 + (state.pointerY - 0.5) * 0.06);
    const grad = ctx.createRadialGradient(beamX, beamY, 20, beamX, beamY, Math.max(width, height) * 0.58);
    grad.addColorStop(0, `rgba(255, 248, 232, ${causticOpacity})`);
    grad.addColorStop(0.55, `rgba(246, 236, 214, ${causticOpacity * 0.35})`);
    grad.addColorStop(1, 'rgba(246, 236, 214, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // B. Organic Topographic Acoustic Contour Ribbons
  const lineColor = duskFactor > 0.58
    ? `rgba(241, 237, 228, ${0.065 + (1 - stillness) * 0.04})`
    : `rgba(30, 27, 24, ${0.055 + (1 - stillness) * 0.045})`;

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1;

  const ribbonCount = 7;
  const waveAmplitude = lerp(26, 4.5, stillness);
  const waveSpeed = lerp(0.85, 0.22, stillness);

  for (let i = 0; i < ribbonCount; i++) {
    const baseY = height * (0.16 + (i / (ribbonCount - 1)) * 0.72);
    ctx.beginPath();
    const step = 32;
    for (let x = 0; x <= width + step; x += step) {
      const normX = x / width;
      // Gentle pointer deflection without any fake cursor dot
      const dx = normX - state.pointerX;
      const dy = baseY / height - state.pointerY;
      const dist = Math.hypot(dx, dy);
      const pointerPush = Math.max(0, 1 - dist * 2.4) * 18 * (1 - stillness * 0.5);

      const yOffset =
        Math.sin(normX * 4.2 + t * waveSpeed + i * 0.85) * waveAmplitude +
        Math.cos(normX * 2.1 - t * waveSpeed * 0.6 + i) * (waveAmplitude * 0.45) +
        pointerPush;

      if (x === 0) ctx.moveTo(x, baseY + yOffset);
      else ctx.lineTo(x, baseY + yOffset);
    }
    ctx.stroke();
  }

  // C. Tactile Material Tap Ripples
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    const rp = state.ripples[i];
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(216, 154, 82, ${rp.alpha})`;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    rp.radius += rp.speed;
    rp.alpha -= rp.decay;
    if (rp.alpha <= 0.005) {
      state.ripples.splice(i, 1);
    }
  }
}

/* ==========================================================================
   2. Simulator SVG Acoustic Wave Path Animator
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

    // Left of wall (0..0.42): full street noise; Center (0.42..0.58): wall damping; Right (0.58..1): calm interior
    let envelope = 1;
    if (progress > 0.42 && progress < 0.58) {
      const k = (progress - 0.42) / 0.16;
      envelope = lerp(1, state.simAmplitude, k);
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

function animate(timeMs) {
  simWaveTime = timeMs;
  drawLivingAtmosphere(timeMs);
  updateSimulatorWave(timeMs);
  if (!prefersReducedMotion) {
    rafId = requestAnimationFrame(animate);
  }
}

/* ==========================================================================
   3. Scroll-Driven Palette, Aperture & Decibel Tracking
   ========================================================================== */
const root = document.documentElement;
const globalDbEl = document.getElementById('global-db');
const apertureStatusEl = document.getElementById('aperture-status');
const themeMeta = document.querySelector('meta[name="theme-color"]');

function applyScrollAtmosphere() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
  state.scrollProgress = p;

  // Interpolate Day -> Mist (0..0.52) -> Dusk (0.52..1.0)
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

  const bgStr = toRgbString(bg);
  root.style.setProperty('--bg-surface', bgStr);
  root.style.setProperty('--bg-elevated', toRgbString(elevated));
  root.style.setProperty('--ink-primary', toRgbString(ink));
  root.style.setProperty('--ink-muted', toRgbString(muted));
  root.style.setProperty('--hairline', toRgbString(ink, hairlineAlpha));
  root.style.setProperty('--glass-dock', toRgbString(bg, dockAlpha));
  if (themeMeta) themeMeta.setAttribute('content', bgStr);

  // Widening Threshold Aperture during first 35% of scroll
  const aperture = Math.min(1, 0.14 + (p / 0.28) * 0.86);
  root.style.setProperty('--aperture-progress', aperture.toFixed(3));
  if (apertureStatusEl) {
    apertureStatusEl.textContent = `Threshold Open · ${Math.round(aperture * 100)}%`;
  }

  // Smooth Decibel Drop from 68 dB to 22 dB
  const scrollDb = Math.round(68 - p * 46);
  const displayDb = state.activeSection === 'attenuation' && state.simActiveOverride
    ? state.simInteriorDb
    : scrollDb;

  state.currentDb = displayDb;
  if (globalDbEl) globalDbEl.textContent = displayDb;
  acoustics.setDecibels(displayDb);
}

// Active Chapter Observer for Spine Links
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
   4. Wall-Thickness & Sound-Drop Simulator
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
  const ratio = (mm - 120) / (580 - 120); // 0 -> 1

  // Attenuation scales from -16 dB (120mm) to -46 dB (580mm -> 22 dB interior)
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
   5. Tactile Material Absorption Board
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
   6. Audio Toggle & Commission Blueprint Sheet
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
   7. Global Listeners & Performance Guardrails
   ========================================================================== */
window.addEventListener('pointermove', (e) => {
  state.pointerX = e.clientX / Math.max(1, window.innerWidth);
  state.pointerY = e.clientY / Math.max(1, window.innerHeight);
}, { passive: true });

window.addEventListener('scroll', applyScrollAtmosphere, { passive: true });
window.addEventListener('resize', resizeCanvas, { passive: true });

document.addEventListener('visibilitychange', () => {
  acoustics.handleVisibility(document.hidden);
  if (document.hidden) {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
  } else if (!prefersReducedMotion && !rafId) {
    rafId = requestAnimationFrame(animate);
  }
});

// Boot World
resizeCanvas();
applyScrollAtmosphere();
if (prefersReducedMotion) {
  drawLivingAtmosphere(0);
  updateSimulatorWave(0);
} else {
  rafId = requestAnimationFrame(animate);
}
