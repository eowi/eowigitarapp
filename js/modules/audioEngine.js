/**
 * Shared Web Audio Engine (iOS Safari & Desktop).
 * Uses Karplus-Strong physical-modeling electric guitar synthesis with:
 * - Fractional-delay waveguide (dead-accurate tuning across all 15 frets)
 * - Pick-position comb filtering (Yamaha Pacifica single/HSS glassy chime)
 * - Soft-clipping amp warmth + 12" guitar cabinet EQ + subtle room reverb
 * Also handles precision scheduled metronome ticks and damped guitar mutes.
 */

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.guitarBus = null;
    this.reverbConvolver = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Tarayıcı Web Audio API desteklemiyor.');
      }
      this.ctx = new AudioCtx();
      this._buildGuitarAmpChain();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Builds a clean/edge-of-breakup electric guitar amp + cabinet + room reverb bus.
   */
  _buildGuitarAmpChain() {
    const ctx = this.ctx;

    const input = ctx.createGain();
    input.gain.value = 1.05;

    // 1. Subtle tube/preamp soft saturation (warm electric bloom, never buzzy)
    const shaper = ctx.createWaveShaper();
    const curveLen = 1024;
    const curve = new Float32Array(curveLen);
    for (let i = 0; i < curveLen; i++) {
      const x = (i * 2) / curveLen - 1;
      curve[i] = Math.tanh(1.55 * x) / Math.tanh(1.55);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';

    // 2. Electric guitar amp + 12" speaker cabinet EQ shaping
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 72;

    const bodyEq = ctx.createBiquadFilter();
    bodyEq.type = 'peaking';
    bodyEq.frequency.value = 230;
    bodyEq.Q.value = 0.9;
    bodyEq.gain.value = 2.6;

    const chimeEq = ctx.createBiquadFilter();
    chimeEq.type = 'peaking';
    chimeEq.frequency.value = 1850;
    chimeEq.Q.value = 1.1;
    chimeEq.gain.value = 3.2;

    const cabLp = ctx.createBiquadFilter();
    cabLp.type = 'lowpass';
    cabLp.frequency.value = 4100;
    cabLp.Q.value = 0.85;

    // 3. Gentle master compressor so 6-string strums never clip iPhone speakers
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.86;

    // 4. Procedural warm amp room reverb (~0.85s stereo IR)
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.2;
    const convolver = ctx.createConvolver();
    convolver.buffer = this._createRoomImpulse(ctx, 0.85, 2.8);
    this.reverbConvolver = convolver;

    const wetLp = ctx.createBiquadFilter();
    wetLp.type = 'lowpass';
    wetLp.frequency.value = 2900;

    // Wire chain
    input.connect(shaper);
    shaper.connect(hp);
    hp.connect(bodyEq);
    bodyEq.connect(chimeEq);
    chimeEq.connect(cabLp);

    cabLp.connect(dryGain);
    dryGain.connect(comp);

    cabLp.connect(convolver);
    convolver.connect(wetLp);
    wetLp.connect(wetGain);
    wetGain.connect(comp);

    comp.connect(ctx.destination);
    this.guitarBus = input;
  }

  _createRoomImpulse(ctx, seconds = 0.85, decay = 2.8) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  /**
   * Generates a Karplus-Strong plucked electric guitar string buffer with
   * fractional-delay pitch accuracy and Pacifica-like pickup comb resonance.
   */
  _synthesizeGuitarStringBuffer(ctx, freq, duration = 1.65, brightness = 0.56) {
    const sr = ctx.sampleRate;
    const totalSamples = Math.max(2048, Math.floor(sr * duration));
    const buffer = ctx.createBuffer(1, totalSamples, sr);
    const out = buffer.getChannelData(0);

    const exactPeriod = sr / Math.max(55, Math.min(1400, freq));
    const delayInt = Math.floor(exactPeriod);
    const frac = exactPeriod - delayInt;
    const ringLen = delayInt + 2;
    const ring = new Float32Array(ringLen);

    // Warm filtered noise burst for pick attack
    let lpState = 0;
    const noiseCutoff = Math.min(0.82, 0.35 + brightness * 0.45);
    for (let i = 0; i < delayInt; i++) {
      const white = Math.random() * 2 - 1;
      lpState = lpState + noiseCutoff * (white - lpState);
      ring[i] = lpState;
    }

    // Pick-position comb filter (~21% along string length -> classic electric guitar chime)
    const pickDelay = Math.max(2, Math.floor(delayInt * 0.21));
    for (let i = delayInt - 1; i >= pickDelay; i--) {
      ring[i] = ring[i] - 0.62 * ring[i - pickDelay];
    }

    // Normalize excitation burst
    let peak = 0.001;
    for (let i = 0; i < delayInt; i++) {
      const a = Math.abs(ring[i]);
      if (a > peak) peak = a;
    }
    for (let i = 0; i < delayInt; i++) ring[i] /= peak;

    // Pitch-adaptive sustain & string damping (low strings ring longer & warmer)
    const freqFactor = Math.max(0, Math.min(1, (freq - 80) / 500));
    const decay = 0.9968 - freqFactor * 0.0032;
    const damp = 0.5 + (1 - brightness) * 0.2; // 0.5..0.7 lowpass blend

    let idx = 0;
    let prevOut = 0;

    for (let n = 0; n < totalSamples; n++) {
      const nextIdx = (idx + 1) % delayInt;
      // Linear fractional delay interpolation keeps high frets dead in tune
      const delayed = ring[idx] * (1 - frac) + ring[nextIdx] * frac;
      const filtered = (delayed * (1 - damp) + prevOut * damp) * decay;
      prevOut = delayed;

      ring[idx] = filtered;
      idx = nextIdx;

      // Smooth fade-out tail on last 80ms so buffer ends click-free
      const tailSamples = Math.min(totalSamples, Math.floor(sr * 0.08));
      const env = n > totalSamples - tailSamples ? (totalSamples - n) / tailSamples : 1;
      // Subtle 3ms pick-attack ramp
      const attackEnv = n < 120 ? n / 120 : 1;
      out[n] = filtered * env * attackEnv;
    }

    return buffer;
  }

  /**
   * Plays a realistic plucked electric guitar note through the amp/cabinet bus.
   */
  playGuitarNote(freq, startOffset = 0, duration = 1.6, volume = 0.34, brightness = 0.58) {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + startOffset;

    const src = ctx.createBufferSource();
    src.buffer = this._synthesizeGuitarStringBuffer(ctx, freq, duration, brightness);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);

    src.connect(gain);
    gain.connect(this.guitarBus || ctx.destination);
    src.start(now);
  }

  /**
   * Strums an array of frequencies sequentially like a real electric guitar pick stroke.
   */
  strumChord(freqs, spreadSec = 0.032, { direction = 'down', duration = 1.75, volumeScale = 1 } = {}) {
    if (!freqs || !freqs.length) return;
    const ordered = direction === 'up' ? [...freqs].reverse().slice(0, 4) : freqs;
    const perNoteVol = Math.min(0.32, (0.72 / Math.sqrt(ordered.length)) * volumeScale);
    const baseBrightness = direction === 'up' ? 0.68 : 0.56;

    ordered.forEach((f, idx) => {
      // Slight humanization across strings (micro-timing & velocity contour)
      const jitter = (Math.random() - 0.5) * 0.004;
      const offset = Math.max(0, idx * spreadSec + jitter);
      const stringVol = perNoteVol * (direction === 'down' ? 1 - idx * 0.04 : 0.92 - idx * 0.05);
      this.playGuitarNote(f, offset, duration, stringVol, baseBrightness);
    });
  }

  /**
   * Realistic percussive electric guitar string mute ("chuck" / "S" / "x")
   * routed through the guitar cabinet bus.
   */
  playMutedStrum(volume = 0.34) {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.065);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      // Short percussive string scratch + muted thump
      const env = Math.exp(-i / (len * 0.24));
      const thump = Math.sin((i / ctx.sampleRate) * 2 * Math.PI * 195) * 0.35;
      data[i] = ((Math.random() * 2 - 1) * 0.75 + thump) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.Q.setValueAtTime(0.95, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.guitarBus || ctx.destination);
    noise.start(now);
  }

  /**
   * Precision scheduled metronome tick (dry, bypasses guitar amp bus)
   */
  scheduleClick(time, { isAccent = false, isSub = false, sound = 'classic' } = {}) {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (sound === 'wood') {
      osc.type = 'sine';
      const baseFreq = isAccent ? 1320 : isSub ? 760 : 980;
      osc.frequency.setValueAtTime(baseFreq, time);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, time + 0.035);
      const vol = isAccent ? 0.45 : isSub ? 0.16 : 0.3;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.055);
      return;
    }

    if (sound === 'hihat') {
      const bufferSize = Math.floor(ctx.sampleRate * 0.04);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(isAccent ? 6500 : 8500, time);
      gain.gain.setValueAtTime(isAccent ? 0.42 : isSub ? 0.14 : 0.25, time);
      noise.connect(hp);
      hp.connect(gain);
      gain.connect(ctx.destination);
      noise.start(time);
      return;
    }

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 1480 : isSub ? 720 : 1040, time);
    const vol = isAccent ? 0.42 : isSub ? 0.14 : 0.26;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.04);
  }
}

export const audioEngine = new AudioEngine();
