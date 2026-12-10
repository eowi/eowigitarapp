import { audioEngine } from './audioEngine.js';
import { msToDelayKnob, knobPercentToClock } from '../data/kozmosSpec.js';
import { renderKnobMarkup } from './kozmosUI.js';

const DELAY_SUBDIVISIONS = [
  { id: 'quarter', label: '1/4', name: 'Dörtlük (Genel Solo)', mult: 1 },
  { id: 'dotted8', label: '1/8.', name: 'Noktalı 1/8 (Indie/Rock)', mult: 0.75 },
  { id: 'eighth', label: '1/8', name: 'Sekizlik (Sıkı Ritim)', mult: 0.5 },
  { id: 'triplet', label: '1/4T', name: 'Üçleme (Blues/Swing)', mult: 2 / 3 },
  { id: 'half', label: '1/2', name: 'İkilik (Ambient)', mult: 2 },
];

const TIME_SIGS = [
  { label: '4/4', beats: 4 },
  { label: '3/4', beats: 3 },
  { label: '2/4', beats: 2 },
  { label: '6/8', beats: 6 },
  { label: '5/4', beats: 5 },
  { label: '7/8', beats: 7 },
  { label: '9/8', beats: 9 },
];

export class MetronomeAndTapView {
  constructor(metronomeContainer, tapContainer, callbacks) {
    this.metronomeContainer = metronomeContainer;
    this.tapContainer = tapContainer;
    this.callbacks = callbacks;

    // Metronome state
    this.bpm = 120;
    this.beatsPerBar = 4;
    this.timeSigLabel = '4/4';
    this.subdivision = 1; // 1=quarter, 2=eighth, 3=triplet, 4=sixteenth
    this.sound = 'classic';
    this.isPlaying = false;
    this.currentStep = 0;
    this.nextNoteTime = 0;
    this.schedulerTimer = null;

    // Tap Tempo + Delay Sync state
    this.tapTimes = [];
    this.tappedBpm = 120;
    this.selectedDelaySub = 'quarter';
    this.delayMinMs = 40;
    this.delayMaxMs = 1000;

    this.renderMetronome();
    this.renderTapDelay();
    this._bindEvents();
  }

  setDelayCalibration(minMs, maxMs) {
    this.delayMinMs = minMs;
    this.delayMaxMs = maxMs;
    this.renderTapDelay();
  }

  setBpm(bpm, syncTap = true) {
    const clean = Math.max(40, Math.min(240, Math.round(Number(bpm) || 120)));
    this.bpm = clean;
    if (syncTap) this.tappedBpm = clean;
    this.renderMetronome();
    this.renderTapDelay();
  }

  start() {
    if (this.isPlaying) return;
    const ctx = audioEngine.ensureContext();
    this.isPlaying = true;
    this.currentStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.05;
    this.schedulerTimer = setInterval(() => this._scheduler(), 25);
    this.renderMetronome();
  }

  stop() {
    this.isPlaying = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.renderMetronome();
  }

  _scheduler() {
    const ctx = audioEngine.ensureContext();
    const lookahead = 0.1;
    while (this.nextNoteTime < ctx.currentTime + lookahead) {
      this._scheduleStep(this.currentStep, this.nextNoteTime);
      const secondsPerBeat = 60.0 / this.bpm;
      this.nextNoteTime += secondsPerBeat / this.subdivision;
      const totalSteps = this.beatsPerBar * this.subdivision;
      this.currentStep = (this.currentStep + 1) % totalSteps;
    }
  }

  _scheduleStep(step, time) {
    const isMainBeat = step % this.subdivision === 0;
    const beatIndex = Math.floor(step / this.subdivision);
    const isAccent = isMainBeat && beatIndex === 0;

    audioEngine.scheduleClick(time, {
      isAccent,
      isSub: !isMainBeat,
      sound: this.sound,
    });

    if (isMainBeat) {
      const ctx = audioEngine.ensureContext();
      const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
      setTimeout(() => {
        if (!this.isPlaying) return;
        this._flashBeatDot(beatIndex);
      }, delayMs);
    }
  }

  _flashBeatDot(beatIdx) {
    const dots = this.metronomeContainer.querySelectorAll('.beat-led');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('is-lit', idx === beatIdx);
    });
  }

  _handleTap() {
    const now = performance.now();
    // Reset tap history if paused > 2.4 seconds
    if (this.tapTimes.length > 0 && now - this.tapTimes[this.tapTimes.length - 1] > 2400) {
      this.tapTimes = [];
    }
    this.tapTimes.push(now);
    if (this.tapTimes.length > 8) this.tapTimes.shift();

    // Soft tactile click feedback
    try {
      const ctx = audioEngine.ensureContext();
      audioEngine.scheduleClick(ctx.currentTime, { isAccent: false, isSub: true, sound: 'wood' });
    } catch {
      // ignore
    }

    if (this.tapTimes.length >= 2) {
      let intervalSum = 0;
      for (let i = 1; i < this.tapTimes.length; i++) {
        intervalSum += this.tapTimes[i] - this.tapTimes[i - 1];
      }
      const avgMs = intervalSum / (this.tapTimes.length - 1);
      const calcBpm = Math.round(60000 / avgMs);
      this.tappedBpm = Math.max(40, Math.min(240, calcBpm));
    }

    this.renderTapDelay();
    const pad = this.tapContainer.querySelector('[data-tap-pad]');
    if (pad) {
      pad.classList.add('is-hit');
      setTimeout(() => pad.classList.remove('is-hit'), 120);
    }
  }

  renderMetronome() {
    this.metronomeContainer.innerHTML = `
      <div class="card metronome-card">
        <div class="card-head">
          <div>
            <div class="eyebrow">HASSAS RİTİM</div>
            <h3>Metronom</h3>
          </div>
          <select class="compact-select" data-met-sound aria-label="Metronom sesi">
            <option value="classic" ${this.sound === 'classic' ? 'selected' : ''}>Klasik Tık</option>
            <option value="wood" ${this.sound === 'wood' ? 'selected' : ''}>Odun (Wood)</option>
            <option value="hihat" ${this.sound === 'hihat' ? 'selected' : ''}>Hi-Hat</option>
          </select>
        </div>

        <div class="beat-leds" aria-label="Vuruş göstergesi">
          ${Array.from({ length: this.beatsPerBar })
            .map((_, idx) => `<span class="beat-led ${idx === 0 ? 'is-accent-slot' : ''}"></span>`)
            .join('')}
        </div>

        <div class="bpm-display-row">
          <button type="button" class="bpm-step-btn" data-bpm-delta="-5">-5</button>
          <button type="button" class="bpm-step-btn" data-bpm-delta="-1">-1</button>
          <div class="bpm-readout">
            <strong>${this.bpm}</strong>
            <span>BPM</span>
          </div>
          <button type="button" class="bpm-step-btn" data-bpm-delta="1">+1</button>
          <button type="button" class="bpm-step-btn" data-bpm-delta="5">+5</button>
        </div>

        <input type="range" min="40" max="240" value="${this.bpm}" class="full-slider" data-bpm-slider aria-label="BPM ayarı"/>

        <div class="met-options-row">
          <div class="met-opt-group">
            <span class="sub-label">ÖLÇÜ</span>
            <div class="chip-scroll">
              ${TIME_SIGS.map(
                (ts) => `
                <button type="button" class="mini-chip ${this.timeSigLabel === ts.label ? 'is-active' : ''}" data-timesig="${ts.label}" data-beats="${ts.beats}">
                  ${ts.label}
                </button>`
              ).join('')}
            </div>
          </div>
          <div class="met-opt-group">
            <span class="sub-label">BÖLÜNME</span>
            <div class="chip-scroll">
              <button type="button" class="mini-chip ${this.subdivision === 1 ? 'is-active' : ''}" data-subdiv="1">1/4</button>
              <button type="button" class="mini-chip ${this.subdivision === 2 ? 'is-active' : ''}" data-subdiv="2">1/8</button>
              <button type="button" class="mini-chip ${this.subdivision === 3 ? 'is-active' : ''}" data-subdiv="3">Üçleme</button>
              <button type="button" class="mini-chip ${this.subdivision === 4 ? 'is-active' : ''}" data-subdiv="4">1/16</button>
            </div>
          </div>
        </div>

        <button type="button" class="primary-btn full ${this.isPlaying ? 'is-danger' : ''}" data-met-toggle>
          ${this.isPlaying ? 'Metronomu Durdur' : 'Metronomu Başlat'}
        </button>
      </div>
    `;
  }

  renderTapDelay() {
    const activeSub =
      DELAY_SUBDIVISIONS.find((s) => s.id === this.selectedDelaySub) || DELAY_SUBDIVISIONS[0];
    const quarterMs = 60000 / this.tappedBpm;
    const targetMs = Math.round(quarterMs * activeSub.mult);
    const knobPct = msToDelayKnob(targetMs, this.delayMinMs, this.delayMaxMs);
    const outOfRange = targetMs > this.delayMaxMs || targetMs < this.delayMinMs;

    this.tapContainer.innerHTML = `
      <div class="card tap-delay-card">
        <div class="card-head">
          <div>
            <div class="eyebrow">TAP TEMPO + KOZMOS DELAY SENKRONU</div>
            <h3>Tempo Ölç &amp; D.TIME Bul</h3>
          </div>
          <span class="badge accent">${this.tappedBpm} BPM</span>
        </div>

        <button type="button" class="tap-pad" data-tap-pad>
          <span class="tap-pad-bpm">${this.tappedBpm} <small>BPM</small></span>
          <span class="tap-pad-cta">RİTİMLE DOKUN</span>
          <span class="tap-pad-count">${this.tapTimes.length >= 2 ? `${this.tapTimes.length} vuruş ortalaması` : 'Şarkı ritmine göre arka arkaya dokun'}</span>
        </button>

        <div class="sub-label" style="margin-top:14px;">DELAY RİTİM TİPİ</div>
        <div class="delay-sub-grid">
          ${DELAY_SUBDIVISIONS.map((sub) => {
            const ms = Math.round(quarterMs * sub.mult);
            return `
              <button type="button" class="delay-sub-btn ${sub.id === this.selectedDelaySub ? 'is-active' : ''}" data-delay-sub="${sub.id}">
                <strong>${sub.label}</strong>
                <span>${ms} ms</span>
              </button>`;
          }).join('')}
        </div>

        <div class="delay-sync-result">
          <div class="delay-knob-preview">
            ${renderKnobMarkup({
              id: 'tap-dtime-preview',
              label: 'KOZMOS D.TIME',
              value: knobPct,
              extraSub: `${targetMs} ms`,
              compact: true,
            })}
          </div>
          <div class="delay-sync-info">
            <div class="delay-sync-title">${activeSub.name}</div>
            <p class="delay-sync-desc">
              <strong>${this.tappedBpm} BPM</strong> için <strong>${targetMs} ms</strong> gecikme gerekir.
              Kozmos’ta <strong>D.TIME</strong> potansını yaklaşık <strong>${knobPercentToClock(knobPct)} (%${knobPct})</strong> konumuna getir.
            </p>
            ${
              outOfRange
                ? `<div class="warn-mini">Not: ${targetMs} ms değeri kalibrasyon sınırının (${this.delayMinMs}–${this.delayMaxMs} ms) dışında; potans en yakın uca hizalandı.</div>`
                : ''
            }
          </div>
        </div>

        <div class="dual-btn-row">
          <button type="button" class="secondary-btn" data-transfer-metronome>Metronoma Aktar (${this.tappedBpm})</button>
          <button type="button" class="primary-btn" data-apply-kozmos-delay="${knobPct}">Kozmos D.TIME’a Uygula</button>
        </div>
      </div>
    `;
  }

  _bindEvents() {
    this.metronomeContainer.addEventListener('click', (e) => {
      if (e.target.closest('[data-met-toggle]')) {
        if (this.isPlaying) this.stop();
        else this.start();
        return;
      }

      const deltaBtn = e.target.closest('[data-bpm-delta]');
      if (deltaBtn) {
        this.setBpm(this.bpm + Number(deltaBtn.dataset.bpmDelta), false);
        return;
      }

      const tsBtn = e.target.closest('[data-timesig]');
      if (tsBtn) {
        this.timeSigLabel = tsBtn.dataset.timesig;
        this.beatsPerBar = Number(tsBtn.dataset.beats) || 4;
        this.currentStep = 0;
        this.renderMetronome();
        return;
      }

      const subBtn = e.target.closest('[data-subdiv]');
      if (subBtn) {
        this.subdivision = Number(subBtn.dataset.subdiv) || 1;
        this.currentStep = 0;
        this.renderMetronome();
      }
    });

    this.metronomeContainer.addEventListener('input', (e) => {
      const slider = e.target.closest('[data-bpm-slider]');
      if (!slider) return;
      this.bpm = Number(slider.value) || 120;
      const readout = this.metronomeContainer.querySelector('.bpm-readout strong');
      if (readout) readout.textContent = String(this.bpm);
    });

    this.metronomeContainer.addEventListener('change', (e) => {
      const soundSel = e.target.closest('[data-met-sound]');
      if (soundSel) {
        this.sound = soundSel.value;
      }
    });

    this.tapContainer.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-tap-pad]')) {
        e.preventDefault();
        this._handleTap();
      }
    });

    this.tapContainer.addEventListener('click', (e) => {
      const subBtn = e.target.closest('[data-delay-sub]');
      if (subBtn) {
        this.selectedDelaySub = subBtn.dataset.delaySub;
        this.renderTapDelay();
        return;
      }

      if (e.target.closest('[data-transfer-metronome]')) {
        this.setBpm(this.tappedBpm, false);
        this.callbacks.onToast?.(`Metronom ${this.tappedBpm} BPM olarak ayarlandı.`);
        return;
      }

      const applyBtn = e.target.closest('[data-apply-kozmos-delay]');
      if (applyBtn) {
        const pct = Number(applyBtn.dataset.applyKozmosDelay);
        this.callbacks.onApplyDelayTime?.(pct, this.tappedBpm);
      }
    });
  }
}
