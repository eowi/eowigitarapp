/**
 * Shared Web Audio Engine for iOS Safari & Desktop.
 * Provides clean audio unlock, plucked electric guitar synthesis (for Tuner reference,
 * Reverse Chord Finder strums, and Solo Map note preview), and metronome click synthesis.
 */

class AudioEngine {
  constructor() {
    this.ctx = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Tarayıcı Web Audio API desteklemiyor.');
      }
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Warm plucked guitar-like tone using filtered sawtooth + triangle blend
   */
  playGuitarNote(freq, startOffset = 0, duration = 1.4, volume = 0.22) {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + startOffset;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.001, now); // tiny chorus warmth

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.32, now);

    // Bright pluck attack decaying to warm body
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4800, freq * 7), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.1), now + 0.32);
    filter.Q.setValueAtTime(1.4, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(volume * 0.45, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  /**
   * Strums an array of frequencies sequentially like a guitar downstroke
   */
  strumChord(freqs, spreadSec = 0.042, { direction = 'down', duration = 1.6, volumeScale = 1 } = {}) {
    if (!freqs || !freqs.length) return;
    const ordered = direction === 'up' ? [...freqs].reverse().slice(0, 4) : freqs;
    const perNoteVol = Math.min(0.2, (0.52 / Math.sqrt(ordered.length)) * volumeScale);
    ordered.forEach((f, idx) => {
      this.playGuitarNote(f, idx * spreadSec, duration, perNoteVol);
    });
  }

  /**
   * Percussive guitar string mute ("chuck" / "S" / "x")
   */
  playMutedStrum(volume = 0.24) {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  /**
   * Precision scheduled metronome tick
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
      // Short filtered noise burst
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

    // Classic crisp digital click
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
