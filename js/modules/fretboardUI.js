import { TUNING_PRESETS } from '../data/starterPresets.js';
import { audioEngine } from './audioEngine.js';
import { buildChordDiagramSvg } from './chordDiagram.js';
import {
  NOTE_NAMES_SHARP,
  INTERVAL_LABELS,
  SCALES,
  CHORD_CATALOG_GROUPS,
  identifyChordFromMidis,
  getChordVoicings,
  getSuggestedChordsForKey,
  parseChordSymbol,
  midiToFreq,
  noteNameToPc,
  pcToNoteName,
  getScaleBoxRange,
  getRelativeScaleInfo,
} from './musicTheory.js';

const TOTAL_FRETS = 15;
const INLAY_FRETS = new Set([3, 5, 7, 9, 12, 15]);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class FretboardHubView {
  constructor(container, callbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.mode = 'library'; // 'library' | 'chord' | 'solo'
    this.tuningId = 'standard';

    // Chord Dictionary ("Tüm Akorlar") state
    this.libRoot = 'C';
    this.libGroup = 'extended';
    this.libQuality = 'add11';
    this.libVoicingIdx = 0;
    this.libSearch = '';

    // Reverse chord state: array of 6 entries ordered low-E (idx 0) to high-e (idx 5)
    // null = muted (X), 0 = open (O), 1..15 = fret number
    this.chordFrets = [null, 0, 2, 0, 1, 0]; // Starts with Am7 so user immediately sees it alive!

    // Solo map state
    this.rootNote = 'E';
    this.scaleId = 'minor_pentatonic';
    this.boxIndex = 0; // 0 = all, 1..5 = boxes
    this.labelMode = 'note'; // 'note' | 'interval'
    this.activeSongContext = null;

    this.render();
    this._bindEvents();
  }

  setSongContext(song) {
    this.activeSongContext = song;
    if (this.mode === 'solo' || this.mode === 'library') this.render();
  }

  openSoloForSong(rootNote, scaleId) {
    this.mode = 'solo';
    if (rootNote) this.rootNote = pcToNoteName(noteNameToPc(rootNote));
    if (scaleId && SCALES[scaleId]) this.scaleId = scaleId;
    this.boxIndex = 0;
    this.render();
  }

  openChordShape(frets) {
    this.mode = 'chord';
    this.tuningId = 'standard';
    this.chordFrets = frets.map((f) => (f < 0 ? null : f));
    this.render();
  }

  getTuning() {
    return TUNING_PRESETS.find((t) => t.id === this.tuningId) || TUNING_PRESETS[0];
  }

  render() {
    this.container.innerHTML = `
      <div class="subtab-bar">
        <button type="button" class="subtab-btn ${this.mode === 'library' ? 'is-active' : ''}" data-fb-mode="library">
          Tüm Akorlar
        </button>
        <button type="button" class="subtab-btn ${this.mode === 'chord' ? 'is-active' : ''}" data-fb-mode="chord">
          Ters Bulucu
        </button>
        <button type="button" class="subtab-btn ${this.mode === 'solo' ? 'is-active' : ''}" data-fb-mode="solo">
          Solo Haritası
        </button>
      </div>

      ${
        this.mode === 'library'
          ? this._renderChordLibrary()
          : this.mode === 'chord'
            ? this._renderChordFinder()
            : this._renderSoloMap()
      }
    `;
  }

  _renderChordLibrary() {
    const activeSymbol = this.libSearch.trim()
      ? this.libSearch.trim()
      : `${this.libRoot}${this.libQuality}`;
    const data = getChordVoicings(activeSymbol);
    const voicingIdx = data ? Math.min(this.libVoicingIdx, Math.max(0, data.voicings.length - 1)) : 0;
    const activeVoicing = data?.voicings?.[voicingIdx] || null;
    const activeGroup =
      CHORD_CATALOG_GROUPS.find((g) => g.id === this.libGroup) || CHORD_CATALOG_GROUPS[0];

    const songSuggestions = this.activeSongContext
      ? getSuggestedChordsForKey(
          this.activeSongContext.rootNote,
          this.activeSongContext.key,
          this.activeSongContext.scaleType
        )
      : [];

    return `
      <div class="card">
        <div class="card-head wrap">
          <div>
            <div class="eyebrow">TÜM AKORLAR · 12 KÖK × 30 TİP</div>
            <h3>Akor Sözlüğü &amp; Bulucu</h3>
          </div>
          <span class="tiny-pill">360+ Akor</span>
        </div>

        <input type="search" class="text-input" data-lib-search value="${escapeHtml(this.libSearch)}"
               placeholder="Doğrudan akor yaz: ör. Bm11, Cadd11, G#m7, E7#9, D/F#..." />

        <div class="sub-label" style="margin-top:12px;">KÖK NOTA</div>
        <div class="root-note-grid">
          ${NOTE_NAMES_SHARP.map(
            (n) => `
            <button type="button" class="root-pill ${!this.libSearch && n === this.libRoot ? 'is-active' : ''}" data-lib-root="${n}">
              ${n}
            </button>`
          ).join('')}
        </div>

        <div class="segmented" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);margin-bottom:10px;">
          ${CHORD_CATALOG_GROUPS.map(
            (g) => `
            <button type="button" class="${g.id === this.libGroup ? 'is-active' : ''}" data-lib-group="${g.id}">
              ${g.label}
            </button>`
          ).join('')}
        </div>

        <div class="quality-pills-grid">
          ${activeGroup.qualities
            .map(
              (q) => `
            <button type="button" class="mini-chip ${!this.libSearch && q.id === this.libQuality ? 'is-active' : ''}" data-lib-qual="${escapeHtml(q.id)}">
              ${escapeHtml(this.libRoot)}${escapeHtml(q.sample)}
            </button>`
            )
            .join('')}
        </div>
      </div>

      ${
        data && activeVoicing
          ? `
        <div class="card">
          <div class="card-head wrap">
            <div>
              <div class="eyebrow">SEÇİLİ AKOR</div>
              <div class="chord-big-name">${escapeHtml(data.symbol)}</div>
              <div class="chord-tr-name">${escapeHtml(data.turkishName)}</div>
            </div>
            <div class="chord-top-actions">
              <button type="button" class="btn-chip is-primary" data-lib-strum>▶ Dinle</button>
              <button type="button" class="btn-chip" data-lib-to-fretboard>Klavyede Aç</button>
            </div>
          </div>

          <div class="chord-modal-pills">
            ${data.voicings
              .map(
                (v, idx) => `
              <button type="button" class="mini-chip ${idx === voicingIdx ? 'is-active' : ''}" data-lib-pos="${idx}">
                ${escapeHtml(v.label)}
              </button>`
              )
              .join('')}
          </div>

          <div class="chord-diagram-stage">
            ${buildChordDiagramSvg(activeVoicing)}
          </div>

          ${
            data.intervals?.length
              ? `
            <div class="chord-notes-strip" style="justify-content:center;">
              ${data.intervals
                .map(
                  (it) => `
                <span class="note-interval-pill ${it.interval === 'R' ? 'is-root' : ''}">
                  <strong>${it.note}</strong>
                  <small>${it.interval}</small>
                </span>`
                )
                .join('')}
            </div>`
              : ''
          }
        </div>`
          : `<div class="empty-state">"${escapeHtml(activeSymbol)}" akoru tanınamadı. Örnek: <strong>Bm11</strong>, <strong>Cadd11</strong>, <strong>F#m7b5</strong>, <strong>E7#9</strong></div>`
      }

      ${
        this.activeSongContext && songSuggestions.length
          ? `
        <div class="card">
          <div class="card-head wrap">
            <div>
              <div class="eyebrow">ARMONİ ÖNERİSİ · ${escapeHtml(this.activeSongContext.key)}</div>
              <h3>“${escapeHtml(this.activeSongContext.songTitle)}” İçin Yakışan Akorlar</h3>
            </div>
          </div>
          ${songSuggestions
            .map(
              (grp) => `
            <div class="suggest-group">
              <div class="sub-label">${escapeHtml(grp.group)}</div>
              <div class="suggest-chords-grid">
                ${grp.chords
                  .map(
                    (c) => `
                  <button type="button" class="suggest-chord-btn" data-lib-pick="${escapeHtml(c.symbol)}">
                    <strong>${escapeHtml(c.symbol)}</strong>
                    <span>${escapeHtml(c.why)}</span>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>`
            )
            .join('')}
        </div>`
          : ''
      }
    `;
  }

  _renderChordFinder() {
    const tuning = this.getTuning();
    const playedMidis = [];
    for (let s = 0; s < 6; s++) {
      const f = this.chordFrets[s];
      if (f !== null && f >= 0) {
        playedMidis.push(tuning.strings[s].midi + f);
      }
    }

    const analysis = identifyChordFromMidis(playedMidis);
    const primary = analysis.primary;

    // Display strings top-to-bottom: 1. tel (high e, idx 5) -> 6. tel (low E, idx 0)
    const displayOrder = [5, 4, 3, 2, 1, 0];

    return `
      <div class="card chord-result-card">
        <div class="card-head wrap">
          <div>
            <div class="eyebrow">BULUNAN AKOR</div>
            <div class="chord-big-name">${primary ? primary.symbol : 'Perde Seç'}</div>
            <div class="chord-tr-name">${primary ? primary.turkishName : 'Klavyede bastığın perdelere dokun'}</div>
          </div>
          <div class="chord-top-actions">
            <button type="button" class="btn-chip is-primary" data-strum-chord ${playedMidis.length === 0 ? 'disabled' : ''}>
              Dinle
            </button>
            <button type="button" class="btn-chip" data-clear-chord>Temizle</button>
          </div>
        </div>

        ${
          primary?.intervals?.length
            ? `
          <div class="chord-notes-strip">
            ${primary.intervals
              .map(
                (item) => `
              <span class="note-interval-pill ${item.interval === 'R' ? 'is-root' : ''}">
                <strong>${item.note}</strong>
                <small>${item.interval}</small>
              </span>`
              )
              .join('')}
          </div>`
            : ''
        }

        ${
          analysis.alternatives.length
            ? `
          <div class="alt-chords-row">
            <span class="muted">Alternatif:</span>
            ${analysis.alternatives
              .map((alt) => `<span class="alt-chord-tag">${alt.symbol}</span>`)
              .join('')}
          </div>`
            : ''
        }
      </div>

      <div class="card fretboard-card">
        <div class="card-head wrap">
          <span class="sub-label">KLAVYE (PERDELERE DOKUN)</span>
          <div class="fb-inline-tools">
            <select class="compact-select" data-fb-tuning aria-label="Klavye akort düzeni">
              ${TUNING_PRESETS.map(
                (t) => `<option value="${t.id}" ${t.id === this.tuningId ? 'selected' : ''}>${t.short}</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <div class="fretboard-scroll">
          <div class="fretboard-grid" style="--frets:${TOTAL_FRETS}">
            <!-- Fret numbers header -->
            <div class="fb-row fb-header-row">
              <div class="fb-nut-head">Tel</div>
              ${Array.from({ length: TOTAL_FRETS }, (_, i) => i + 1)
                .map(
                  (f) => `<div class="fb-fret-num ${INLAY_FRETS.has(f) ? 'is-marker' : ''}">${f}</div>`
                )
                .join('')}
            </div>

            <!-- 6 Strings -->
            ${displayOrder
              .map((sIdx) => {
                const str = tuning.strings[sIdx];
                const chosen = this.chordFrets[sIdx];
                const openNote = pcToNoteName(str.midi % 12);
                const nutState = chosen === null ? 'X' : chosen === 0 ? 'O' : openNote;
                const nutClass = chosen === null ? 'is-muted' : chosen === 0 ? 'is-open' : 'is-fretted-ref';
                const thickness = (6 - sIdx) * 0.45 + 1.1;

                return `
                  <div class="fb-row fb-string-row" style="--str-h:${thickness}px">
                    <button type="button" class="fb-nut-cell ${nutClass}" data-chord-nut="${sIdx}"
                            title="${str.stringNum}. tel boş/sustur değiştir">
                      <span class="nut-str-name">${openNote}</span>
                      <span class="nut-badge">${nutState}</span>
                    </button>
                    ${Array.from({ length: TOTAL_FRETS }, (_, i) => i + 1)
                      .map((fret) => {
                        const isPicked = chosen === fret;
                        const noteName = pcToNoteName((str.midi + fret) % 12);
                        const isRoot =
                          isPicked && primary && ((str.midi + fret) % 12 === primary.rootPc);
                        return `
                          <button type="button" class="fb-cell ${isPicked ? 'has-dot' : ''} ${fret === 12 ? 'is-octave' : ''}"
                                  data-chord-cell="${sIdx}:${fret}">
                            <span class="fb-string-wire"></span>
                            ${
                              isPicked
                                ? `<span class="fb-dot ${isRoot ? 'is-root' : 'is-chord'}">${noteName}</span>`
                                : ''
                            }
                          </button>`;
                      })
                      .join('')}
                  </div>`;
              })
              .join('')}

            <!-- Inlay dots row -->
            <div class="fb-row fb-inlay-row">
              <div class="fb-nut-head"></div>
              ${Array.from({ length: TOTAL_FRETS }, (_, i) => i + 1)
                .map((f) => {
                  if (f === 12) return `<div class="fb-inlay-cell">••</div>`;
                  if (INLAY_FRETS.has(f)) return `<div class="fb-inlay-cell">•</div>`;
                  return `<div class="fb-inlay-cell"></div>`;
                })
                .join('')}
            </div>
          </div>
        </div>

        <div class="quick-shapes-bar">
          <span class="muted">Hızlı dene:</span>
          <button type="button" class="mini-chip" data-preset-shape="am7">Am7</button>
          <button type="button" class="mini-chip" data-preset-shape="cadd9">Cadd9</button>
          <button type="button" class="mini-chip" data-preset-shape="dfsharp">D/F#</button>
          <button type="button" class="mini-chip" data-preset-shape="em9">Em9</button>
          <button type="button" class="mini-chip" data-preset-shape="e7s9">E7#9</button>
        </div>
        <p class="tiny-hint">Sol sütuna dokunarak boş tel (O) veya susturma (X) seçebilir, herhangi bir perdeye dokunarak nota işaretleyebilirsin.</p>
      </div>
    `;
  }

  _renderSoloMap() {
    const tuning = this.getTuning();
    const scale = SCALES[this.scaleId] || SCALES.minor_pentatonic;
    const rootPc = noteNameToPc(this.rootNote);
    const intervalSet = new Set(scale.intervals);
    const charSet = new Set(scale.characteristic || []);
    const boxRange = getScaleBoxRange(rootPc, this.boxIndex, tuning.strings[0].midi);
    const relativeInfo = getRelativeScaleInfo(this.rootNote, this.scaleId);

    const displayOrder = [5, 4, 3, 2, 1, 0];
    const songMatchesCurrent =
      this.activeSongContext &&
      noteNameToPc(this.activeSongContext.rootNote) === rootPc &&
      this.activeSongContext.scaleType === this.scaleId;

    return `
      <div class="card solo-controls-card">
        <div class="card-head wrap">
          <div>
            <div class="eyebrow">DOĞAÇLAMA &amp; GAM HARİTASI</div>
            <h3>${this.rootNote} ${scale.name}</h3>
          </div>
          <div class="segmented small">
            <button type="button" class="${this.labelMode === 'note' ? 'is-active' : ''}" data-label-mode="note">Nota</button>
            <button type="button" class="${this.labelMode === 'interval' ? 'is-active' : ''}" data-label-mode="interval">Aralık</button>
          </div>
        </div>

        ${
          this.activeSongContext && !songMatchesCurrent
            ? `
          <button type="button" class="sync-song-banner" data-sync-song-scale>
            <span>Aktif şarkı: <strong>${escapeHtml(this.activeSongContext.songTitle)}</strong> (${escapeHtml(this.activeSongContext.key)})</span>
            <strong>Tonunu Al →</strong>
          </button>`
            : ''
        }

        <div class="sub-label">KÖK NOTA</div>
        <div class="root-note-grid">
          ${NOTE_NAMES_SHARP.map(
            (n) => `
            <button type="button" class="root-pill ${n === this.rootNote ? 'is-active' : ''}" data-solo-root="${n}">
              ${n}
            </button>`
          ).join('')}
        </div>

        <div class="solo-selectors-row">
          <div class="field-group">
            <label class="sub-label" for="solo-scale-select">GAM / DİZİ</label>
            <select id="solo-scale-select" class="full-select" data-solo-scale>
              ${Object.values(SCALES)
                .map(
                  (sc) => `<option value="${sc.id}" ${sc.id === this.scaleId ? 'selected' : ''}>${sc.name}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>

        <div class="sub-label" style="margin-top:10px;">KLAVYE POZİSYONU (KUTU)</div>
        <div class="chip-scroll">
          <button type="button" class="mini-chip ${this.boxIndex === 0 ? 'is-active' : ''}" data-solo-box="0">Tüm Klavye</button>
          ${[1, 2, 3, 4, 5]
            .map(
              (b) => `
            <button type="button" class="mini-chip ${this.boxIndex === b ? 'is-active' : ''}" data-solo-box="${b}">
              Kutu ${b}
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="card fretboard-card">
        <div class="legend-row">
          <span class="legend-item"><i class="dot-swatch root"></i> Kök Nota (R)</span>
          <span class="legend-item"><i class="dot-swatch scale"></i> Gam Notası</span>
          ${
            scale.characteristic?.length
              ? `<span class="legend-item"><i class="dot-swatch char"></i> Karakter / Blue Nota</span>`
              : ''
          }
        </div>

        <div class="fretboard-scroll">
          <div class="fretboard-grid" style="--frets:${TOTAL_FRETS}">
            <div class="fb-row fb-header-row">
              <div class="fb-nut-head">0</div>
              ${Array.from({ length: TOTAL_FRETS }, (_, i) => i + 1)
                .map(
                  (f) => `<div class="fb-fret-num ${INLAY_FRETS.has(f) ? 'is-marker' : ''}">${f}</div>`
                )
                .join('')}
            </div>

            ${displayOrder
              .map((sIdx) => {
                const str = tuning.strings[sIdx];
                const thickness = (6 - sIdx) * 0.45 + 1.1;

                // Open string (fret 0)
                const openPc = str.midi % 12;
                const openIv = (openPc - rootPc + 12) % 12;
                const openInScale = intervalSet.has(openIv);
                const openInBox = this.boxIndex === 0 || (0 >= boxRange.minFret && 0 <= boxRange.maxFret);
                const openCls =
                  openIv === 0 ? 'is-root' : charSet.has(openIv) ? 'is-char' : 'is-scale';
                const openTxt =
                  this.labelMode === 'interval' ? INTERVAL_LABELS[openIv] : pcToNoteName(openPc);

                return `
                  <div class="fb-row fb-string-row" style="--str-h:${thickness}px">
                    <button type="button" class="fb-nut-cell solo-nut" data-play-midi="${str.midi}">
                      ${
                        openInScale
                          ? `<span class="fb-dot ${openCls} ${openInBox ? '' : 'is-dim'}">${openTxt}</span>`
                          : `<span class="nut-str-name muted">${pcToNoteName(openPc)}</span>`
                      }
                    </button>

                    ${Array.from({ length: TOTAL_FRETS }, (_, i) => i + 1)
                      .map((fret) => {
                        const midi = str.midi + fret;
                        const pc = midi % 12;
                        const iv = (pc - rootPc + 12) % 12;
                        const inScale = intervalSet.has(iv);
                        const inBox =
                          this.boxIndex === 0 || (fret >= boxRange.minFret && fret <= boxRange.maxFret);
                        const dotCls =
                          iv === 0 ? 'is-root' : charSet.has(iv) ? 'is-char' : 'is-scale';
                        const txt =
                          this.labelMode === 'interval' ? INTERVAL_LABELS[iv] : pcToNoteName(pc);

                        return `
                          <button type="button" class="fb-cell ${fret === 12 ? 'is-octave' : ''}" data-play-midi="${midi}">
                            <span class="fb-string-wire"></span>
                            ${
                              inScale
                                ? `<span class="fb-dot ${dotCls} ${inBox ? '' : 'is-dim'}">${txt}</span>`
                                : ''
                            }
                          </button>`;
                      })
                      .join('')}
                  </div>`;
              })
              .join('')}

            <div class="fb-row fb-inlay-row">
              <div class="fb-nut-head"></div>
              ${Array.from({ length: TOTAL_FRETS }, (_, i) => i + 1)
                .map((f) => {
                  if (f === 12) return `<div class="fb-inlay-cell">••</div>`;
                  if (INLAY_FRETS.has(f)) return `<div class="fb-inlay-cell">•</div>`;
                  return `<div class="fb-inlay-cell"></div>`;
                })
                .join('')}
            </div>
          </div>
        </div>

        <div class="tip-banner" style="margin-top:12px;">
          <strong>Doğaçlama Notu:</strong> ${scale.tip}
          ${relativeInfo ? `<div style="margin-top:6px;opacity:0.9;">${relativeInfo}</div>` : ''}
        </div>
        <p class="tiny-hint">Klavyedeki herhangi bir notaya dokunarak sesini duyabilirsin.</p>
      </div>
    `;
  }

  _bindEvents() {
    this.container.addEventListener('input', (e) => {
      const search = e.target.closest('[data-lib-search]');
      if (!search) return;
      this.libSearch = search.value;
      this.libVoicingIdx = 0;
      const pos = search.selectionStart;
      this.render();
      const nextEl = this.container.querySelector('[data-lib-search]');
      if (nextEl) {
        nextEl.focus();
        nextEl.setSelectionRange(pos, pos);
      }
    });

    this.container.addEventListener('click', (e) => {
      const modeBtn = e.target.closest('[data-fb-mode]');
      if (modeBtn) {
        this.mode = modeBtn.dataset.fbMode;
        this.render();
        return;
      }

      // Chord Library interactions
      const libRootBtn = e.target.closest('[data-lib-root]');
      if (libRootBtn) {
        this.libRoot = libRootBtn.dataset.libRoot;
        this.libSearch = '';
        this.libVoicingIdx = 0;
        this.render();
        this._strumCurrentLibChord();
        return;
      }

      const libGrpBtn = e.target.closest('[data-lib-group]');
      if (libGrpBtn) {
        this.libGroup = libGrpBtn.dataset.libGroup;
        const grp = CHORD_CATALOG_GROUPS.find((g) => g.id === this.libGroup);
        if (grp?.qualities?.length && !grp.qualities.some((q) => q.id === this.libQuality)) {
          this.libQuality = grp.qualities[0].id;
        }
        this.libSearch = '';
        this.libVoicingIdx = 0;
        this.render();
        return;
      }

      const libQualBtn = e.target.closest('[data-lib-qual]');
      if (libQualBtn) {
        this.libQuality = libQualBtn.dataset.libQual;
        this.libSearch = '';
        this.libVoicingIdx = 0;
        this.render();
        this._strumCurrentLibChord();
        return;
      }

      const libPosBtn = e.target.closest('[data-lib-pos]');
      if (libPosBtn) {
        this.libVoicingIdx = Number(libPosBtn.dataset.libPos) || 0;
        this.render();
        this._strumCurrentLibChord();
        return;
      }

      const libPickBtn = e.target.closest('[data-lib-pick]');
      if (libPickBtn) {
        const sym = libPickBtn.dataset.libPick;
        const parsed = parseChordSymbol(sym);
        if (parsed) {
          this.libRoot = parsed.canonicalRoot;
          this.libQuality = parsed.quality;
          const foundGrp = CHORD_CATALOG_GROUPS.find((g) =>
            g.qualities.some((q) => q.id === parsed.quality)
          );
          if (foundGrp) this.libGroup = foundGrp.id;
          this.libSearch = '';
        } else {
          this.libSearch = sym;
        }
        this.libVoicingIdx = 0;
        this.render();
        this._strumCurrentLibChord();
        window.scrollTo(0, 0);
        return;
      }

      if (e.target.closest('[data-lib-strum]')) {
        this._strumCurrentLibChord();
        return;
      }

      if (e.target.closest('[data-lib-to-fretboard]')) {
        const sym = this.libSearch.trim() || `${this.libRoot}${this.libQuality}`;
        const data = getChordVoicings(sym);
        const v = data?.voicings?.[this.libVoicingIdx] || data?.voicings?.[0];
        if (v) {
          this.openChordShape(v.frets);
        }
        return;
      }

      // Chord Finder interactions
      const nutBtn = e.target.closest('[data-chord-nut]');
      if (nutBtn) {
        const sIdx = Number(nutBtn.dataset.chordNut);
        const cur = this.chordFrets[sIdx];
        if (cur === null) {
          this.chordFrets[sIdx] = 0;
          audioEngine.playGuitarNote(midiToFreq(this.getTuning().strings[sIdx].midi), 0, 1.0, 0.22);
        } else {
          this.chordFrets[sIdx] = null;
        }
        this.render();
        return;
      }

      const cellBtn = e.target.closest('[data-chord-cell]');
      if (cellBtn) {
        const [sIdx, fret] = cellBtn.dataset.chordCell.split(':').map(Number);
        if (this.chordFrets[sIdx] === fret) {
          this.chordFrets[sIdx] = null;
        } else {
          this.chordFrets[sIdx] = fret;
          const midi = this.getTuning().strings[sIdx].midi + fret;
          audioEngine.playGuitarNote(midiToFreq(midi), 0, 1.1, 0.22);
        }
        this.render();
        return;
      }

      if (e.target.closest('[data-clear-chord]')) {
        this.chordFrets = [null, null, null, null, null, null];
        this.render();
        return;
      }

      if (e.target.closest('[data-strum-chord]')) {
        const tuning = this.getTuning();
        const freqs = [];
        for (let s = 0; s < 6; s++) {
          const f = this.chordFrets[s];
          if (f !== null && f >= 0) freqs.push(midiToFreq(tuning.strings[s].midi + f));
        }
        audioEngine.strumChord(freqs, 0.045);
        return;
      }

      const shapeBtn = e.target.closest('[data-preset-shape]');
      if (shapeBtn) {
        const shapes = {
          am7: [null, 0, 2, 0, 1, 0],
          cadd9: [null, 3, 2, 0, 3, 3],
          dfsharp: [2, null, 0, 2, 3, 2],
          em9: [0, 2, 4, 0, 3, 0],
          e7s9: [0, 7, 6, 7, 8, null],
        };
        const chosen = shapes[shapeBtn.dataset.presetShape];
        if (chosen) {
          this.chordFrets = [...chosen];
          this.render();
          const tuning = this.getTuning();
          const freqs = chosen
            .map((f, s) => (f !== null ? midiToFreq(tuning.strings[s].midi + f) : null))
            .filter(Boolean);
          audioEngine.strumChord(freqs, 0.045);
        }
        return;
      }

      // Solo Map interactions
      const rootBtn = e.target.closest('[data-solo-root]');
      if (rootBtn) {
        this.rootNote = rootBtn.dataset.soloRoot;
        this.render();
        return;
      }

      const boxBtn = e.target.closest('[data-solo-box]');
      if (boxBtn) {
        this.boxIndex = Number(boxBtn.dataset.soloBox);
        this.render();
        return;
      }

      const labelBtn = e.target.closest('[data-label-mode]');
      if (labelBtn) {
        this.labelMode = labelBtn.dataset.labelMode;
        this.render();
        return;
      }

      if (e.target.closest('[data-sync-song-scale]') && this.activeSongContext) {
        this.rootNote = pcToNoteName(noteNameToPc(this.activeSongContext.rootNote));
        if (SCALES[this.activeSongContext.scaleType]) {
          this.scaleId = this.activeSongContext.scaleType;
        }
        this.boxIndex = 0;
        this.render();
        return;
      }

      const playBtn = e.target.closest('[data-play-midi]');
      if (playBtn) {
        const midi = Number(playBtn.dataset.playMidi);
        audioEngine.playGuitarNote(midiToFreq(midi), 0, 1.0, 0.22);
      }
    });

    this.container.addEventListener('change', (e) => {
      const tuningSel = e.target.closest('[data-fb-tuning]');
      if (tuningSel) {
        this.tuningId = tuningSel.value;
        this.render();
        return;
      }
      const scaleSel = e.target.closest('[data-solo-scale]');
      if (scaleSel) {
        this.scaleId = scaleSel.value;
        this.render();
      }
    });
  }

  _strumCurrentLibChord() {
    const sym = this.libSearch.trim() || `${this.libRoot}${this.libQuality}`;
    const data = getChordVoicings(sym);
    const v = data?.voicings?.[this.libVoicingIdx] || data?.voicings?.[0];
    if (!v) return;
    const openMidis = [40, 45, 50, 55, 59, 64];
    const freqs = [];
    v.frets.forEach((f, sIdx) => {
      if (f >= 0) freqs.push(midiToFreq(openMidis[sIdx] + f));
    });
    audioEngine.strumChord(freqs, 0.042);
  }
}
