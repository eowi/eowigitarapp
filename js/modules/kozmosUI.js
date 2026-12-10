import {
  AMP_MODES,
  EQ_BANDS,
  FX_MODES,
  REVERB_MODES,
  PACIFICA_SWITCH_POSITIONS,
  knobPercentToAngle,
  knobPercentToClock,
  delayKnobToMs,
  clamp,
} from '../data/kozmosSpec.js';

/**
 * Generates an SVG rotary knob mirroring the Kozmos brass dial aesthetic
 * while staying dark-stage friendly and readable at a glance on iPhone.
 */
export function renderKnobMarkup({
  id,
  label,
  value = 50,
  disabled = false,
  extraSub = '',
  compact = false,
}) {
  const pct = Math.round(clamp(value, 0, 100));
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '-');
  const angle = knobPercentToAngle(pct);
  const clock = disabled ? 'Kapalı' : knobPercentToClock(pct);
  // SVG arc from -135 deg to current angle (radius 39, center 48,48)
  const arcPath = describeArc(48, 48, 39, -135, disabled ? -135 : angle);
  const trackPath = describeArc(48, 48, 39, -135, 135);

  return `
    <div class="knob-unit ${disabled ? 'is-disabled' : ''} ${compact ? 'is-compact' : ''}" data-knob-id="${id}" data-value="${pct}">
      <div class="knob-label">${escapeHtml(label)}</div>
      <div class="knob-dial" role="slider" tabindex="${disabled ? -1 : 0}"
           aria-label="${escapeHtml(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <svg viewBox="0 0 96 96" class="knob-svg" aria-hidden="true">
          <defs>
            <radialGradient id="brass-${safeId}" cx="36%" cy="32%" r="68%">
              <stop offset="0%" stop-color="#f2e1bc"/>
              <stop offset="52%" stop-color="#c9a56b"/>
              <stop offset="100%" stop-color="#6e542c"/>
            </radialGradient>
          </defs>
          <path d="${trackPath}" class="knob-track"/>
          <path d="${arcPath}" class="knob-arc"/>
          <circle cx="48" cy="48" r="30" class="knob-knurl"/>
          <circle cx="48" cy="48" r="25" fill="url(#brass-${safeId})" class="knob-face"/>
          <circle cx="48" cy="48" r="21" class="knob-inner-ring"/>
          <g class="knob-needle-group" transform="rotate(${angle} 48 48)">
            <line x1="48" y1="48" x2="48" y2="25" class="knob-needle"/>
          </g>
          <circle cx="48" cy="48" r="3.2" class="knob-center-dot"/>
        </svg>
        <span class="knob-minmax min">MIN</span>
        <span class="knob-minmax max">MAX</span>
      </div>
      <div class="knob-readout">
        <span class="knob-pct">${disabled ? '—' : `%${pct}`}</span>
        <span class="knob-clock">${escapeHtml(clock)}</span>
        ${extraSub ? `<span class="knob-extra">${escapeHtml(extraSub)}</span>` : ''}
      </div>
    </div>
  `;
}

function polarToCartesian(cx, cy, r, angleInDegrees) {
  const rad = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  if (Math.abs(endAngle - startAngle) < 0.5) {
    const pt = polarToCartesian(cx, cy, r, startAngle);
    return `M ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`;
  }
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class KozmosAmpView {
  constructor(ampContainer, pacificaContainer, callbacks) {
    this.ampContainer = ampContainer;
    this.pacificaContainer = pacificaContainer;
    this.onChange = callbacks.onChange;
    this.kozmos = null;
    this.pacifica = null;
    this.activePacificaSection = 'verse';
    this.delayMinMs = 40;
    this.delayMaxMs = 1000;
    this._bindEvents();
  }

  setDelayCalibration(minMs, maxMs) {
    this.delayMinMs = minMs;
    this.delayMaxMs = maxMs;
  }

  render(kozmos, pacifica) {
    this.kozmos = kozmos;
    this.pacifica = pacifica;
    this._renderAmp();
    this._renderPacifica();
  }

  _renderAmp() {
    const k = this.kozmos;
    if (!k) return;
    const fxSpec = FX_MODES[k.fx.mode] || FX_MODES.Bypass;
    const delayMs = delayKnobToMs(k.delay.time, this.delayMinMs, this.delayMaxMs);

    this.ampContainer.innerHTML = `
      <!-- Kozmos Ekran 1: Ana Kontroller -->
      <div class="amp-deck">
        <div class="amp-section-tag">KOZMOS · ANA PANEL</div>

        <!-- Üst Kontroller -->
        <div class="amp-panel knob-row-3">
          ${renderKnobMarkup({ id: 'guitarVolume', label: 'GUITAR VOL', value: k.guitarVolume })}
          ${renderKnobMarkup({ id: 'delayLev', label: 'DELAY LEV.', value: k.delayLev })}
          ${renderKnobMarkup({ id: 'reverbLev', label: 'REVERB LEV.', value: k.reverbLev })}
        </div>

        <!-- Amfi Modları + Gain -->
        <div class="amp-panel amp-mode-grid">
          <div class="amp-modes-col">
            <div class="sub-label">AMFİ MODU</div>
            <div class="mode-buttons-grid">
              ${AMP_MODES.map(
                (mode) => `
                <button type="button" class="kozmos-btn ${k.ampMode === mode ? 'is-active' : ''}" data-amp-mode="${mode}">
                  ${mode}
                </button>`
              ).join('')}
            </div>
          </div>
          <div class="amp-gain-col">
            ${renderKnobMarkup({ id: 'gain', label: 'GAIN', value: k.gain })}
          </div>
        </div>

        <!-- 7 Bantlı Grafik EQ -->
        <div class="eq-chassis">
          <div class="eq-header">
            <span class="eq-title">7 BANTLI EQ <small>(-10 / +10)</small></span>
            <button type="button" class="eq-reset-btn" data-eq-reset>RESET</button>
          </div>
          <div class="eq-bands-grid">
            ${EQ_BANDS.map((band) => {
              const val = k.eq[band] ?? 0;
              const pct = ((val + 10) / 20) * 100;
              const sign = val > 0 ? `+${val}` : `${val}`;
              return `
                <div class="eq-band" data-eq-band="${band}">
                  <div class="eq-freq">${band}</div>
                  <div class="eq-slider-track" data-eq-track="${band}">
                    <div class="eq-zero-line"></div>
                    <div class="eq-fill" style="height:${pct}%"></div>
                    <div class="eq-thumb" style="bottom:calc(${pct}% - 11px)"></div>
                    <input type="range" min="-10" max="10" step="1" value="${val}"
                           class="eq-range-input" data-eq-input="${band}" aria-label="EQ ${band} Hz"/>
                  </div>
                  <div class="eq-val ${val > 0 ? 'pos' : val < 0 ? 'neg' : ''}">${sign}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- FX Modları + 3 Parametre -->
        <div class="amp-panel">
          <div class="sub-label">FX MODÜLÜ</div>
          <div class="fx-buttons-grid">
            ${Object.keys(FX_MODES)
              .map(
                (mode) => `
              <button type="button" class="kozmos-btn ${k.fx.mode === mode ? 'is-active' : ''}" data-fx-mode="${mode}">
                ${mode}
              </button>`
              )
              .join('')}
          </div>
          <div class="knob-row-3 fx-knobs">
            ${renderKnobMarkup({ id: 'fx.p1', label: fxSpec.params[0], value: k.fx.p1, disabled: fxSpec.disabled })}
            ${renderKnobMarkup({ id: 'fx.p2', label: fxSpec.params[1], value: k.fx.p2, disabled: fxSpec.disabled })}
            ${renderKnobMarkup({ id: 'fx.p3', label: fxSpec.params[2], value: k.fx.p3, disabled: fxSpec.disabled })}
          </div>
        </div>
      </div>

      <!-- Kozmos Ekran 2: Reverb & Delay -->
      <div class="amp-deck">
        <div class="amp-section-tag">KOZMOS · REVERB &amp; DELAY</div>

        <div class="amp-panel">
          <div class="sub-label">REVERB · EFFECT MODE</div>
          <div class="reverb-buttons-grid">
            ${REVERB_MODES.map(
              (mode) => `
              <button type="button" class="kozmos-btn ${k.reverb.mode === mode ? 'is-active' : ''}" data-reverb-mode="${mode}">
                ${mode}
              </button>`
            ).join('')}
          </div>
          <div class="knob-row-3" style="margin-top:12px;">
            ${renderKnobMarkup({ id: 'reverb.level', label: 'R.LEVEL', value: k.reverb.level })}
            ${renderKnobMarkup({ id: 'reverb.tone', label: 'R.TONE', value: k.reverb.tone })}
            ${renderKnobMarkup({ id: 'reverb.time', label: 'R.TIME', value: k.reverb.time })}
          </div>
        </div>

        <div class="amp-panel">
          <div class="sub-label">DELAY</div>
          <div class="knob-row-3">
            ${renderKnobMarkup({ id: 'delay.level', label: 'D.LEVEL', value: k.delay.level })}
            ${renderKnobMarkup({ id: 'delay.feedback', label: 'F.BACK', value: k.delay.feedback })}
            ${renderKnobMarkup({
              id: 'delay.time',
              label: 'D.TIME',
              value: k.delay.time,
              extraSub: `~${delayMs} ms`,
            })}
          </div>
        </div>
        <div class="amp-hint">Potansları parmağınla yukarı/aşağı sürükleyerek anında ince ayar yapabilirsin.</div>
      </div>
    `;
  }

  _renderPacifica() {
    const p = this.pacifica;
    if (!p || !this.pacificaContainer) return;

    const secKey = this.activePacificaSection;
    const sec = p[secKey] || p.verse;
    const pos = clamp(sec.switchPos, 1, 5);
    const posInfo = PACIFICA_SWITCH_POSITIONS.find((x) => x.pos === pos) || PACIFICA_SWITCH_POSITIONS[0];

    // Active coils visualization for HSS
    const bridgeActive = pos === 1 || pos === 2;
    const middleActive = pos === 2 || pos === 3 || pos === 4;
    const neckActive = pos === 4 || pos === 5;

    this.pacificaContainer.innerHTML = `
      <div class="card pacifica-card">
        <div class="card-head">
          <div>
            <div class="eyebrow">GİTAR AYARI</div>
            <h3>Yamaha Pacifica HSS</h3>
          </div>
          <div class="segmented small">
            <button type="button" class="${secKey === 'verse' ? 'is-active' : ''}" data-pac-sec="verse">Kıta</button>
            <button type="button" class="${secKey === 'chorus' ? 'is-active' : ''}" data-pac-sec="chorus">Nakarat</button>
            <button type="button" class="${secKey === 'solo' ? 'is-active' : ''}" data-pac-sec="solo">Solo</button>
          </div>
        </div>

        <div class="pacifica-visual">
          <div class="hss-pickups" aria-label="HSS manyetik görünümü">
            <div class="pickup-slot">
              <div class="pickup single ${neckActive ? 'is-on' : ''}">
                <span></span>
              </div>
              <small>Sap (S)</small>
            </div>
            <div class="pickup-slot">
              <div class="pickup single ${middleActive ? 'is-on' : ''}">
                <span></span>
              </div>
              <small>Orta (S)</small>
            </div>
            <div class="pickup-slot">
              <div class="pickup humbucker ${bridgeActive ? 'is-on' : ''}">
                <span></span><span></span>
              </div>
              <small>Köprü (H)</small>
            </div>
          </div>

          <div class="switch-5way">
            ${[5, 4, 3, 2, 1]
              .map(
                (n) => `
              <div class="switch-dot ${pos === n ? 'is-active' : ''}">
                <span>${n}</span>
              </div>`
              )
              .join('')}
          </div>
        </div>

        <div class="pacifica-specs">
          <div class="spec-pill highlight">
            <span>5 Yollu Switch</span>
            <strong>${escapeHtml(posInfo.short)}</strong>
          </div>
          <div class="spec-pill">
            <span>Volume</span>
            <strong>${sec.volume} / 10</strong>
          </div>
          <div class="spec-pill">
            <span>Tone</span>
            <strong>${sec.tone} / 10</strong>
          </div>
        </div>
        <p class="pacifica-tip">${escapeHtml(sec.tip)}</p>
      </div>
    `;
  }

  _bindEvents() {
    // Pacifica section tabs
    this.pacificaContainer?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pac-sec]');
      if (!btn) return;
      this.activePacificaSection = btn.dataset.pacSec;
      this._renderPacifica();
    });

    // Mode buttons & EQ reset
    this.ampContainer.addEventListener('click', (e) => {
      if (!this.kozmos) return;
      const ampBtn = e.target.closest('[data-amp-mode]');
      if (ampBtn) {
        this.kozmos.ampMode = ampBtn.dataset.ampMode;
        this._emitChange();
        return;
      }

      const fxBtn = e.target.closest('[data-fx-mode]');
      if (fxBtn) {
        const mode = fxBtn.dataset.fxMode;
        this.kozmos.fx.mode = mode;
        if (mode === 'Bypass') {
          this.kozmos.fx.p1 = 0;
          this.kozmos.fx.p2 = 0;
          this.kozmos.fx.p3 = 0;
        } else if (this.kozmos.fx.p1 === 0 && this.kozmos.fx.p2 === 0) {
          this.kozmos.fx.p1 = 38;
          this.kozmos.fx.p2 = 42;
          this.kozmos.fx.p3 = 35;
        }
        this._emitChange();
        return;
      }

      const revBtn = e.target.closest('[data-reverb-mode]');
      if (revBtn) {
        this.kozmos.reverb.mode = revBtn.dataset.reverbMode;
        this._emitChange();
        return;
      }

      if (e.target.closest('[data-eq-reset]')) {
        for (const band of EQ_BANDS) this.kozmos.eq[band] = 0;
        this._emitChange();
      }
    });

    // EQ sliders (live input)
    this.ampContainer.addEventListener('input', (e) => {
      const input = e.target.closest('[data-eq-input]');
      if (!input || !this.kozmos) return;
      const band = input.dataset.eqInput;
      const val = Number(input.value);
      this.kozmos.eq[band] = val;
      const bandEl = input.closest('.eq-band');
      if (bandEl) {
        const pct = ((val + 10) / 20) * 100;
        bandEl.querySelector('.eq-fill').style.height = `${pct}%`;
        bandEl.querySelector('.eq-thumb').style.bottom = `calc(${pct}% - 11px)`;
        const valEl = bandEl.querySelector('.eq-val');
        valEl.textContent = val > 0 ? `+${val}` : `${val}`;
        valEl.className = `eq-val ${val > 0 ? 'pos' : val < 0 ? 'neg' : ''}`;
      }
      this.onChange(this.kozmos, false);
    });

    this.ampContainer.addEventListener('change', (e) => {
      if (e.target.closest('[data-eq-input]')) {
        this.onChange(this.kozmos, true);
      }
    });

    // Direct iOS-friendly vertical touch/pointer drag for 7-band EQ sliders
    let eqDrag = null;

    const applyEqFromClientY = (trackEl, clientY, commit = false) => {
      const band = trackEl.dataset.eqTrack;
      if (!band || !this.kozmos) return;
      const rect = trackEl.getBoundingClientRect();
      const ratio = clamp((rect.bottom - clientY) / Math.max(1, rect.height), 0, 1);
      const val = Math.round(ratio * 20 - 10);
      if (val !== this.kozmos.eq[band] || commit) {
        this.kozmos.eq[band] = val;
        const bandEl = trackEl.closest('.eq-band');
        if (bandEl) {
          const pct = ((val + 10) / 20) * 100;
          bandEl.querySelector('.eq-fill').style.height = `${pct}%`;
          bandEl.querySelector('.eq-thumb').style.bottom = `calc(${pct}% - 11px)`;
          const rangeEl = bandEl.querySelector('[data-eq-input]');
          if (rangeEl) rangeEl.value = String(val);
          const valEl = bandEl.querySelector('.eq-val');
          valEl.textContent = val > 0 ? `+${val}` : `${val}`;
          valEl.className = `eq-val ${val > 0 ? 'pos' : val < 0 ? 'neg' : ''}`;
        }
        this.onChange(this.kozmos, commit);
      }
    };

    // Tactile vertical pointer drag for rotary knobs & EQ tracks
    let dragState = null;

    this.ampContainer.addEventListener('pointerdown', (e) => {
      const eqTrack = e.target.closest('.eq-slider-track');
      if (eqTrack && this.kozmos) {
        e.preventDefault();
        eqTrack.setPointerCapture(e.pointerId);
        eqDrag = { track: eqTrack, pointerId: e.pointerId };
        applyEqFromClientY(eqTrack, e.clientY, false);
        return;
      }

      const dial = e.target.closest('.knob-dial');
      if (!dial || !this.kozmos) return;
      const unit = dial.closest('.knob-unit');
      if (!unit || unit.classList.contains('is-disabled')) return;

      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      dragState = {
        id: unit.dataset.knobId,
        startY: e.clientY,
        startVal: Number(unit.dataset.value) || 0,
        pointerId: e.pointerId,
        unit,
      };
      unit.classList.add('is-dragging');
    });

    this.ampContainer.addEventListener('pointermove', (e) => {
      if (eqDrag && e.pointerId === eqDrag.pointerId) {
        e.preventDefault();
        applyEqFromClientY(eqDrag.track, e.clientY, false);
        return;
      }
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      e.preventDefault();
      const deltaY = dragState.startY - e.clientY;
      const nextVal = Math.round(clamp(dragState.startVal + deltaY * 0.65, 0, 100));
      if (nextVal !== Number(dragState.unit.dataset.value)) {
        this._setKnobValue(dragState.id, nextVal);
        this._updateKnobDom(dragState.unit, dragState.id, nextVal);
        // Sync linked top/bottom level knobs visually
        this._syncLinkedKnobDom(dragState.id, nextVal);
        this.onChange(this.kozmos, false);
      }
    });

    const endDrag = (e) => {
      if (eqDrag && e.pointerId === eqDrag.pointerId) {
        applyEqFromClientY(eqDrag.track, e.clientY, true);
        eqDrag = null;
        return;
      }
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      dragState.unit.classList.remove('is-dragging');
      dragState = null;
      this.onChange(this.kozmos, true);
    };

    this.ampContainer.addEventListener('pointerup', endDrag);
    this.ampContainer.addEventListener('pointercancel', endDrag);

    // Keyboard accessibility for knobs
    this.ampContainer.addEventListener('keydown', (e) => {
      const dial = e.target.closest('.knob-dial');
      if (!dial || !this.kozmos) return;
      const unit = dial.closest('.knob-unit');
      if (!unit || unit.classList.contains('is-disabled')) return;
      const step = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 5 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -5 : 0;
      if (!step) return;
      e.preventDefault();
      const nextVal = Math.round(clamp((Number(unit.dataset.value) || 0) + step, 0, 100));
      this._setKnobValue(unit.dataset.knobId, nextVal);
      this._emitChange();
    });
  }

  _setKnobValue(id, val) {
    const k = this.kozmos;
    if (id === 'guitarVolume') k.guitarVolume = val;
    else if (id === 'delayLev') {
      k.delayLev = val;
      k.delay.level = val;
    } else if (id === 'reverbLev') {
      k.reverbLev = val;
      k.reverb.level = val;
    } else if (id === 'gain') k.gain = val;
    else if (id === 'fx.p1') k.fx.p1 = val;
    else if (id === 'fx.p2') k.fx.p2 = val;
    else if (id === 'fx.p3') k.fx.p3 = val;
    else if (id === 'reverb.level') {
      k.reverb.level = val;
      k.reverbLev = val;
    } else if (id === 'reverb.tone') k.reverb.tone = val;
    else if (id === 'reverb.time') k.reverb.time = val;
    else if (id === 'delay.level') {
      k.delay.level = val;
      k.delayLev = val;
    } else if (id === 'delay.feedback') k.delay.feedback = val;
    else if (id === 'delay.time') k.delay.time = val;
  }

  _updateKnobDom(unit, id, val) {
    unit.dataset.value = val;
    const angle = knobPercentToAngle(val);
    const arc = unit.querySelector('.knob-arc');
    const needle = unit.querySelector('.knob-needle-group');
    if (arc) arc.setAttribute('d', describeArc(48, 48, 39, -135, angle));
    if (needle) needle.setAttribute('transform', `rotate(${angle} 48 48)`);
    const dial = unit.querySelector('.knob-dial');
    if (dial) dial.setAttribute('aria-valuenow', val);
    const pctEl = unit.querySelector('.knob-pct');
    const clockEl = unit.querySelector('.knob-clock');
    if (pctEl) pctEl.textContent = `%${val}`;
    if (clockEl) clockEl.textContent = knobPercentToClock(val);
    if (id === 'delay.time') {
      const extra = unit.querySelector('.knob-extra');
      if (extra) extra.textContent = `~${delayKnobToMs(val, this.delayMinMs, this.delayMaxMs)} ms`;
    }
  }

  _syncLinkedKnobDom(id, val) {
    const pairMap = {
      delayLev: 'delay.level',
      'delay.level': 'delayLev',
      reverbLev: 'reverb.level',
      'reverb.level': 'reverbLev',
    };
    const twinId = pairMap[id];
    if (!twinId) return;
    const twin = this.ampContainer.querySelector(`.knob-unit[data-knob-id="${twinId}"]`);
    if (twin) this._updateKnobDom(twin, twinId, val);
  }

  _emitChange() {
    this._renderAmp();
    this.onChange(this.kozmos, true);
  }
}
