import { TUNING_PRESETS } from '../data/starterPresets.js';
import { audioEngine } from './audioEngine.js';
import { freqToMidiFloat, midiToFreq, midiToNoteLabel, NOTE_NAMES_SHARP } from './musicTheory.js';

/**
 * YIN Pitch Detection Algorithm (optimized for guitar range 55 Hz - 1050 Hz)
 * Significantly reduces octave errors on low E2 / Drop D strings compared to naive autocorrelation.
 */
function detectPitchYIN(buffer, sampleRate) {
  const n = buffer.length;
  // RMS noise gate
  let rmsSum = 0;
  for (let i = 0; i < n; i++) rmsSum += buffer[i] * buffer[i];
  const rms = Math.sqrt(rmsSum / n);
  if (rms < 0.008) return null;

  const half = Math.floor(n / 2);
  const minTau = Math.max(16, Math.floor(sampleRate / 1050));
  const maxTau = Math.min(half - 1, Math.floor(sampleRate / 55));

  const diff = new Float32Array(maxTau + 1);
  for (let tau = minTau; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Cumulative mean normalized difference function (CMNDF)
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmnd[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Absolute threshold search
  const threshold = 0.14;
  let bestTau = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  // Fallback to best global dip if slightly noisy
  if (bestTau === -1) {
    let minVal = 0.24;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmnd[tau] < minVal) {
        minVal = cmnd[tau];
        bestTau = tau;
      }
    }
  }

  if (bestTau === -1) return null;

  // Parabolic interpolation for sub-sample accuracy
  let refinedTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmnd[bestTau - 1];
    const s1 = cmnd[bestTau];
    const s2 = cmnd[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      refinedTau = bestTau + (s2 - s0) / denom;
    }
  }

  const freq = sampleRate / refinedTau;
  if (!Number.isFinite(freq) || freq < 55 || freq > 1050) return null;
  return { freq, rms, clarity: 1 - cmnd[bestTau] };
}

export class TunerView {
  constructor(container) {
    this.container = container;
    this.tuningId = 'standard';
    this.lockedStringMidi = null; // null = automatic chromatic
    this.isListening = false;
    this.stream = null;
    this.analyser = null;
    this.source = null;
    this.rafId = null;
    this.buffer = null;
    this.recentFreqs = [];
    this.smoothCents = 0;
    this.lastDetectedAt = 0;
    this.sampleRate = 44100;
    this.errorMsg = '';

    this.render();
    this._bindEvents();
  }

  setTuning(tuningId) {
    if (TUNING_PRESETS.some((t) => t.id === tuningId)) {
      this.tuningId = tuningId;
      this.lockedStringMidi = null;
      this.render();
    }
  }

  getActiveTuning() {
    return TUNING_PRESETS.find((t) => t.id === this.tuningId) || TUNING_PRESETS[0];
  }

  async start() {
    this.errorMsg = '';
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Mikrofon erişimi için uygulamanın HTTPS (veya localhost) üzerinden açılması gerekir.');
      }
      const ctx = audioEngine.ensureContext();
      this.sampleRate = ctx.sampleRate || 44100;
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      this.source = ctx.createMediaStreamSource(this.stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 4096;
      this.buffer = new Float32Array(this.analyser.fftSize);
      this.source.connect(this.analyser);

      this.isListening = true;
      this.recentFreqs = [];
      this.render();
      this._loop();
    } catch (err) {
      this.isListening = false;
      this.errorMsg =
        err.name === 'NotAllowedError'
          ? 'Mikrofon izni reddedildi. iPhone Safari Ayarları > Mikrofon bölümünden izin verebilirsin.'
          : err.message || 'Mikrofon başlatılamadı.';
      this.render();
    }
  }

  stop() {
    this.isListening = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        // ignore
      }
      this.source = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.render();
  }

  _loop() {
    if (!this.isListening || !this.analyser) return;
    this.analyser.getFloatTimeDomainData(this.buffer);
    const detected = detectPitchYIN(this.buffer, this.sampleRate);

    const now = performance.now();
    if (detected) {
      this.lastDetectedAt = now;
      this.recentFreqs.push(detected.freq);
      if (this.recentFreqs.length > 5) this.recentFreqs.shift();

      // Median filter suppresses sudden octave spikes
      const sorted = [...this.recentFreqs].sort((a, b) => a - b);
      const medianFreq = sorted[Math.floor(sorted.length / 2)];
      this._updateMeterUI(medianFreq);
    } else if (now - this.lastDetectedAt > 900) {
      this._resetMeterIdle();
    }

    this.rafId = requestAnimationFrame(() => this._loop());
  }

  _updateMeterUI(freq) {
    const midiFloat = freqToMidiFloat(freq);
    const targetMidi = this.lockedStringMidi !== null ? this.lockedStringMidi : Math.round(midiFloat);
    const rawCents = (midiFloat - targetMidi) * 100;
    const clampedCents = Math.max(-50, Math.min(50, rawCents));

    // Smooth needle motion
    this.smoothCents = this.smoothCents * 0.62 + clampedCents * 0.38;

    const notePc = ((targetMidi % 12) + 12) % 12;
    const octave = Math.floor(targetMidi / 12) - 1;
    const noteName = NOTE_NAMES_SHARP[notePc];
    const absCents = Math.abs(this.smoothCents);
    const inTune = absCents <= 4.5 && Math.abs(rawCents) <= 6;

    const meterEl = this.container.querySelector('[data-tuner-meter]');
    if (!meterEl) return;

    meterEl.classList.toggle('is-in-tune', inTune);
    meterEl.classList.toggle('is-flat', !inTune && this.smoothCents < -4.5);
    meterEl.classList.toggle('is-sharp', !inTune && this.smoothCents > 4.5);

    const noteEl = this.container.querySelector('[data-tuner-note]');
    const octEl = this.container.querySelector('[data-tuner-oct]');
    const freqEl = this.container.querySelector('[data-tuner-freq]');
    const centsEl = this.container.querySelector('[data-tuner-cents]');
    const hintEl = this.container.querySelector('[data-tuner-hint]');
    const needleEl = this.container.querySelector('[data-tuner-needle]');

    if (noteEl) noteEl.textContent = noteName;
    if (octEl) octEl.textContent = String(octave);
    if (freqEl) freqEl.textContent = `${freq.toFixed(1)} Hz`;
    if (centsEl) {
      const sign = this.smoothCents > 0.5 ? '+' : '';
      centsEl.textContent = `${sign}${Math.round(this.smoothCents)} cent`;
    }
    if (hintEl) {
      if (inTune) hintEl.textContent = 'TAMAM · AKORTLU';
      else if (rawCents < -50) hintEl.textContent = 'Çok Pes · Teli Sık ↑';
      else if (rawCents > 50) hintEl.textContent = 'Çok Tiz · Teli Gevşet ↓';
      else if (this.smoothCents < 0) hintEl.textContent = 'Pes · Teli Sık ↑';
      else hintEl.textContent = 'Tiz · Teli Gevşet ↓';
    }
    if (needleEl) {
      // -50 cents -> -52 deg, +50 cents -> +52 deg
      const angle = (this.smoothCents / 50) * 52;
      needleEl.setAttribute('transform', `rotate(${angle.toFixed(1)} 140 130)`);
    }

    // Highlight closest string in selected tuning
    this.container.querySelectorAll('[data-string-midi]').forEach((btn) => {
      const m = Number(btn.dataset.stringMidi);
      btn.classList.toggle('is-detected', m === targetMidi);
    });
  }

  _resetMeterIdle() {
    const meterEl = this.container.querySelector('[data-tuner-meter]');
    if (!meterEl) return;
    meterEl.classList.remove('is-in-tune', 'is-flat', 'is-sharp');
    const hintEl = this.container.querySelector('[data-tuner-hint]');
    if (hintEl) hintEl.textContent = 'Bir tele vur...';
    const needleEl = this.container.querySelector('[data-tuner-needle]');
    if (needleEl) needleEl.setAttribute('transform', 'rotate(0 140 130)');
  }

  render() {
    const tuning = this.getActiveTuning();

    this.container.innerHTML = `
      <div class="card tuner-card">
        <div class="card-head wrap">
          <div>
            <div class="eyebrow">KROMATİK AKORT ALETİ</div>
            <h3>Mikrofonlu Akort</h3>
          </div>
          <select class="compact-select" data-tuning-select aria-label="Akort düzeni">
            ${TUNING_PRESETS.map(
              (t) => `<option value="${t.id}" ${t.id === this.tuningId ? 'selected' : ''}>${t.short}</option>`
            ).join('')}
          </select>
        </div>

        <div class="tuner-meter" data-tuner-meter>
          <svg viewBox="0 0 280 150" class="tuner-gauge-svg" aria-hidden="true">
            <path d="M 35 128 A 105 105 0 0 1 245 128" fill="none" stroke="#262b35" stroke-width="10" stroke-linecap="round"/>
            <path d="M 126 24 A 105 105 0 0 1 154 24" fill="none" stroke="#22c55e" stroke-width="10" stroke-linecap="round"/>
            <!-- Tick marks -->
            <line x1="140" y1="16" x2="140" y2="34" stroke="#22c55e" stroke-width="3" stroke-linecap="round"/>
            <line x1="87" y1="36" x2="96" y2="50" stroke="#4b5563" stroke-width="2"/>
            <line x1="193" y1="36" x2="184" y2="50" stroke="#4b5563" stroke-width="2"/>
            <line x1="48" y1="78" x2="62" y2="86" stroke="#4b5563" stroke-width="2"/>
            <line x1="232" y1="78" x2="218" y2="86" stroke="#4b5563" stroke-width="2"/>
            <text x="38" y="146" fill="#94a3b8" font-size="11" font-weight="600">♭ Pes</text>
            <text x="215" y="146" fill="#94a3b8" font-size="11" font-weight="600">Tiz ♯</text>
            <!-- Needle -->
            <g data-tuner-needle transform="rotate(0 140 130)">
              <line x1="140" y1="130" x2="140" y2="30" class="tuner-needle-line"/>
              <circle cx="140" cy="130" r="8" class="tuner-needle-hub"/>
            </g>
          </svg>

          <div class="tuner-readout">
            <div class="tuner-note-wrap">
              <span class="tuner-note" data-tuner-note>${this.lockedStringMidi !== null ? midiToNoteLabel(this.lockedStringMidi).replace(/\d+/, '') : '—'}</span>
              <span class="tuner-oct" data-tuner-oct>${this.lockedStringMidi !== null ? midiToNoteLabel(this.lockedStringMidi).match(/\d+/)?.[0] || '' : ''}</span>
            </div>
            <div class="tuner-sub">
              <span data-tuner-freq>0.0 Hz</span> · <span data-tuner-cents>0 cent</span>
            </div>
            <div class="tuner-hint" data-tuner-hint>${this.isListening ? 'Bir tele vur...' : 'Başlat’a dokun ve tele vur'}</div>
          </div>
        </div>

        ${this.errorMsg ? `<div class="error-banner">${this.errorMsg.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>` : ''}

        <div class="tuner-actions">
          <button type="button" class="primary-btn full ${this.isListening ? 'is-danger' : ''}" data-tuner-toggle>
            ${this.isListening ? 'Mikrofonu Durdur' : 'Akort Aletini Başlat'}
          </button>
        </div>

        <div class="strings-bar-head">
          <span>${tuning.name}</span>
          <button type="button" class="text-link-btn ${this.lockedStringMidi === null ? 'is-active' : ''}" data-unlock-chromatic>
            ${this.lockedStringMidi === null ? 'Otomatik Kromatik Aktif' : 'Kilidi Aç (Otomatik)'}
          </button>
        </div>
        <div class="tuner-strings-grid">
          ${tuning.strings
            .map(
              (s) => `
            <button type="button" class="string-pill ${this.lockedStringMidi === s.midi ? 'is-locked' : ''}"
                    data-string-midi="${s.midi}" title="Referans sesi dinle ve bu tele kilitle">
              <span class="str-num">${s.stringNum}. tel</span>
              <strong>${s.label}</strong>
              <small>${Math.round(midiToFreq(s.midi))} Hz</small>
            </button>`
            )
            .join('')}
        </div>
        <p class="tiny-hint">Tele dokunduğunda referans ses çalar ve hedef tel kilitlenir. Tekrar dokunarak otomatik kromatik moda dönebilirsin.</p>
      </div>
    `;
  }

  _bindEvents() {
    this.container.addEventListener('change', (e) => {
      const sel = e.target.closest('[data-tuning-select]');
      if (!sel) return;
      this.tuningId = sel.value;
      this.lockedStringMidi = null;
      this.render();
    });

    this.container.addEventListener('click', (e) => {
      if (e.target.closest('[data-tuner-toggle]')) {
        if (this.isListening) this.stop();
        else this.start();
        return;
      }

      if (e.target.closest('[data-unlock-chromatic]')) {
        this.lockedStringMidi = null;
        this.render();
        return;
      }

      const strBtn = e.target.closest('[data-string-midi]');
      if (strBtn) {
        const midi = Number(strBtn.dataset.stringMidi);
        audioEngine.playGuitarNote(midiToFreq(midi), 0, 1.8, 0.25);
        this.lockedStringMidi = this.lockedStringMidi === midi ? null : midi;
        this.render();
      }
    });
  }
}
