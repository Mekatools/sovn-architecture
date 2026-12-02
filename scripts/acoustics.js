/**
 * SOVN Acoustic Engine
 * Real-time procedural Web Audio soundscape & tactile material resonance.
 * Zero external audio assets required; pauses automatically when tab is hidden.
 */

export class AcousticEngine {
  constructor() {
    this.ctx = null;
    this.isEnabled = false;
    this.masterGain = null;
    this.streetFilter = null;
    this.streetGain = null;
    this.roomGain = null;
    this.currentDb = 68;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Master output bus
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.ctx.destination);

    // 1. Procedural Pink/Brownian Air Bed (Exterior City Hum)
    const bufferSize = this.ctx.sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0.0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.025 * white) / 1.025;
      lastOut = output[i];
      output[i] *= 2.6;
    }

    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    this.streetFilter = this.ctx.createBiquadFilter();
    this.streetFilter.type = 'lowpass';
    this.streetFilter.frequency.value = 780;
    this.streetFilter.Q.value = 0.65;

    this.streetGain = this.ctx.createGain();
    this.streetGain.gain.value = 0.18;

    noiseSource.connect(this.streetFilter);
    this.streetFilter.connect(this.streetGain);
    this.streetGain.connect(this.masterGain);
    noiseSource.start();

    // 2. Warm Interior Sanctuary Harmonic Bed (Ultra-soft room stillness)
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.value = 108;
    oscB.frequency.value = 162;

    const roomFilter = this.ctx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.value = 240;

    this.roomGain = this.ctx.createGain();
    this.roomGain.gain.value = 0.015;

    oscA.connect(roomFilter);
    oscB.connect(roomFilter);
    roomFilter.connect(this.roomGain);
    this.roomGain.connect(this.masterGain);

    oscA.start();
    oscB.start();
  }

  async toggle() {
    this.init();
    if (!this.ctx) return false;

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.isEnabled = !this.isEnabled;
    const now = this.ctx.currentTime;

    if (this.isEnabled) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.85, now, 0.35);
      this.setDecibels(this.currentDb);
    } else {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.2);
    }

    return this.isEnabled;
  }

  setDecibels(db) {
    this.currentDb = Math.max(20, Math.min(72, db));
    if (!this.ctx || !this.isEnabled) return;

    const now = this.ctx.currentTime;
    // Normalized calmness: 0 = noisy (68 dB), 1 = silent chamber (22 dB)
    const stillness = Math.max(0, Math.min(1, (68 - this.currentDb) / 46));

    // Wall mass sweeps lowpass cutoff from 840 Hz down to 95 Hz
    const cutoff = 840 - stillness * 745;
    const streetLevel = 0.22 - stillness * 0.185;
    const sanctuaryLevel = 0.008 + stillness * 0.022;

    this.streetFilter.frequency.setTargetAtTime(cutoff, now, 0.18);
    this.streetGain.gain.setTargetAtTime(streetLevel, now, 0.18);
    this.roomGain.gain.setTargetAtTime(sanctuaryLevel, now, 0.25);
  }

  playMaterialTap(freq = 160, nrc = 0.65) {
    if (!this.ctx || !this.isEnabled) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const tapGain = this.ctx.createGain();
    const tapFilter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(48, freq * 0.52), now + 0.22);

    tapFilter.type = 'lowpass';
    tapFilter.frequency.value = freq * 2.2;

    // Higher NRC absorbs energy faster (shorter decay time)
    const decay = Math.max(0.08, (1.1 - nrc) * 0.48);

    tapGain.gain.setValueAtTime(0.001, now);
    tapGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    osc.connect(tapFilter);
    tapFilter.connect(tapGain);
    tapGain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + decay + 0.04);
  }

  handleVisibility(isHidden) {
    if (!this.ctx) return;
    if (isHidden && this.ctx.state === 'running') {
      this.ctx.suspend();
    } else if (!isHidden && this.isEnabled && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }
}
