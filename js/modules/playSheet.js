import { getChordVoicings, getSuggestedChordsForKey, midiToFreq } from './musicTheory.js';
import { audioEngine } from './audioEngine.js';

const STANDARD_OPEN_MIDIS = [40, 45, 50, 55, 59, 64];

const RHYTHM_PRESETS = [
  {
    id: 'slow_tr',
    label: 'A YYA · A YYA · AYA',
    arrows: '↓ · ↑ ↑ ↓ · ↓ · ↑ ↑ ↓ · ↓ ↑ ↓ ·',
    counts: '1 e & a  2 e & a  3 e & a  4 e & a',
    subdiv: 4,
    notes: 'Türkçe slow rock/akustik klasiği: A (nefes) YYA · A (nefes) YYA · AYA — gerçek duraksamalı 16’lık akış.',
  },
  {
    id: 'tr_classic_aayya',
    label: 'Türkçe Rock (A A YYA AYAY)',
    arrows: '↓ · · · ↓ · ↑ · ↑ · ↓ · ↓ ↑ ↓ ↑',
    counts: '1 . . .  2 . & .  3 . & .  4 e & a',
    subdiv: 4,
    notes: 'A · A · YYA · AYAY — yerli rock ve akustik nakaratlarda en çok tutan dinamik 4/4 ritim.',
  },
  {
    id: 'pop_44',
    label: 'Pop/Rock (A · A Y · Y A Y)',
    arrows: '↓ · ↓ ↑ · ↑ ↓ ↑',
    counts: '1 & 2 & 3 & 4 &',
    subdiv: 2,
    notes: 'Evrensel 4/4 pop-rock ritmi: 1’den sonra ve 3. vuruşta el tellere değmeden boş geçer.',
  },
  {
    id: 'indie_mute',
    label: 'Susturmalı Pop (A · S Y · Y A Y)',
    arrows: '↓ · x ↑ · ↑ ↓ ↑',
    counts: '1 & 2 & 3 & 4 &',
    subdiv: 2,
    notes: '2. vuruşta sağ el ayasıyla telleri susturup (S/x) 3. vuruşu boş geçerek canlı groove yakala.',
  },
  {
    id: 'rock_tr',
    label: 'Yerli Rock (A · A Y A · A Y)',
    arrows: '↓ · ↓ ↑ ↓ · ↓ ↑',
    counts: '1 & 2 & 3 & 4 &',
    subdiv: 2,
    notes: 'Duman, Mor ve Ötesi, Teoman tarzı güçlü ve oturaklı orta tempo rock ritmi.',
  },
  {
    id: 'grunge_90s',
    label: "90'lar Grunge (A · A · A Y A Y)",
    arrows: '↓ · ↓ · ↓ ↑ ↓ ↑',
    counts: '1 & 2 & 3 & 4 &',
    subdiv: 2,
    notes: 'Nirvana, Pearl Jam, Kurban tarzı ilk iki vuruş güçlü ve nefesli, devamı akıcı rock.',
  },
  {
    id: 'rock_8',
    label: "Punk / Hard Rock (8'lik A)",
    arrows: '↓ ↓ ↓ ↓ ↓ ↓ ↓ ↓',
    counts: '1 & 2 & 3 & 4 &',
    subdiv: 2,
    notes: 'Drive/Distortion tonlarda hafif palm-mute ile sıkı 8’lik aşağı vuruşlar (Green Day, Manga).',
  },
  {
    id: 'metal_gallop',
    label: 'Metal Gallop (A · A Y)',
    arrows: '↓ · ↓ ↑ ↓ · ↓ ↑ ↓ · ↓ ↑ ↓ · ↓ ↑',
    counts: '1 . & a  2 . & a  3 . & a  4 . & a',
    subdiv: 4,
    notes: 'Iron Maiden, Metallica, Pentagram tarzı köprüde palm-mute ile gerçek dörtnala (gallop) ritim.',
  },
  {
    id: 'funk_16',
    label: 'Funk / RHCP (16’lık)',
    arrows: '↓ · x ↑ · x ↓ ↑ · x ↑ · ↓ x ↑ x',
    counts: '1 e & a  2 e & a  3 e & a  4 e & a',
    subdiv: 4,
    notes: 'Pacifica 2. veya 4. pozisyonda gevşek bilekle susturmalı 16’lık funk/indie ritmi.',
  },
  {
    id: 'reggae_ska',
    label: 'Reggae / Ska (· · S Y)',
    arrows: '· · x ↑ · · x ↑',
    counts: '1 & 2 & 3 & 4 &',
    subdiv: 2,
    notes: '1 ve 3 boş; 2 ve 4’te keskin susturma ve kısa yukarı vuruş (Athena / ska / reggae).',
  },
  {
    id: 'waltz_68',
    label: '6/8 Balad / Blues',
    arrows: '↓ · ↓ ↓ · ↑',
    counts: '1 2 3 4 5 6',
    subdiv: 2,
    notes: '1. ve 4. vuruşlara aksan vererek duygusal 6/8 rock balad ve slow blues salınımı yakala.',
  },
  {
    id: 'aksak_98',
    label: 'Anadolu 9/8 Aksak',
    arrows: '↓ ↑ ↓ ↑ ↓ ↑ ↓ · ↑',
    counts: '1-2 1-2 1-2 1-2-3',
    subdiv: 2,
    notes: '2+2+2+3 aksak ölçü (Anadolu rock ve Türkçe türkü-rock geçişleri için).',
  },
  {
    id: 'arpej_slow',
    label: 'Sakin / Arpej',
    arrows: '↓ · · ↑ · ↓ · ↑',
    counts: '1 & 2 & 3 & 4 &',
    subdiv: 2,
    notes: 'Kıta bölümlerinde sakin, nefes alan seyrek vuruş veya arpej.',
  },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CHORD_LINE_TOK = /^[A-G][#b]?(?:m|maj7|m7|7|sus[24]|dim|aug|add9|5|6|9)?(?:\/[A-G][#b]?)?$/;

function formatTabReaderHtml(rawText) {
  if (!rawText || !rawText.trim()) {
    return '<span class="muted">Henüz kişisel tab veya not eklenmemiş. "Düzenle" butonuna dokunarak yapıştırabilirsin.</span>';
  }
  return rawText
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      const escaped = escapeHtml(line);
      if (!trimmed) return '';
      if (/^\[.+\]$/.test(trimmed)) {
        return `<span class="tab-sec-line">${escaped}</span>`;
      }
      const tokens = trimmed.split(/\s+/).filter(Boolean);
      const chordCount = tokens.filter((t) => CHORD_LINE_TOK.test(t)).length;
      if (tokens.length > 0 && chordCount / tokens.length >= 0.65) {
        return `<span class="tab-chord-line">${escaped}</span>`;
      }
      return escaped;
    })
    .join('\n');
}

function normalizeStrumInput(input) {
  const s = String(input || '').trim();
  if (!s) return '';
  // If user typed Turkish A/Y/S letters (e.g. "a yya a yya aya" or "a . yya"), preserve spaces/dots as rhythmic pauses (·)!
  if (/^[aydsuxAYDSUX\s.·\-|/]+$/.test(s)) {
    const groups = s
      .replace(/[\-|/]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    return groups
      .map((grp) =>
        grp
          .replace(/[.·]+/g, '·')
          .replace(/[aAdD]/g, '↓')
          .replace(/[yYuU]/g, '↑')
          .replace(/[sSxX]/g, 'x')
          .split('')
          .join(' ')
      )
      .join(' · ');
  }
  return s;
}

function parseStrumSteps(arrowsStr) {
  const rawStr = String(arrowsStr || '↓ · ↓ ↑ · ↑ ↓ ↑');
  const normalized = normalizeStrumInput(rawStr);
  // If the string already contains explicit pauses (·), respect them verbatim
  if (normalized.includes('·')) {
    return normalized.match(/[↓↑x·]/g) || ['↓', '·', '↓', '↑', '·', '↑', '↓', '↑'];
  }
  // Otherwise convert double-spaces (group gaps) into rhythmic pause tokens so spacing is felt!
  const withRests = normalized.replace(/\s{2,}/g, ' · ');
  return withRests.match(/[↓↑x·]/g) || ['↓', '·', '↓', '↑', '·', '↑', '↓', '↑'];
}

export class PlaySheetView {
  constructor(container, autoScrollDock, callbacks) {
    this.container = container;
    this.dock = autoScrollDock;
    this.callbacks = callbacks;
    this.song = null;
    this.isEditingNotes = false;
    this.isEditingChords = false;
    this.isEditingStrum = false;
    this.isEditingBpm = false;
    this.tabFontSize = 14;
    this.wrapTabs = false;
    this.tabFontMode = 'auto'; // 'auto' | 'sans' | 'mono'

    // Live rhythm previewer state
    this.strumPlaying = false;
    this.strumSlowMode = false;
    this.strumStepIdx = -1;
    this.strumChordIdx = 0;
    this.strumSectionIdx = null; // null = auto-pick Nakarat if available, else 0; -1 = Tek Akor
    this.strumTimer = null;
    this._lastSongId = '';

    // Auto-scroll state
    this.scrolling = false;
    this.countdownTimer = null;
    this.countdownLeft = 0;
    this.scrollSpeed = 26; // px per second
    this.lastFrameTs = 0;
    this.scrollAccumulator = 0;
    this.rafId = null;
    this.useCountdown = true;

    this._bindEvents();
  }

  setTabFontSize(size) {
    this.tabFontSize = Math.max(10, Math.min(20, Number(size) || 13));
  }

  _resolveStrumSectionIndex(song) {
    const sections = (song?.chordProgression || []).filter((g) => g.chords?.length);
    if (!sections.length) return -1;
    if (this.strumSectionIdx === -1) return -1;
    if (
      typeof this.strumSectionIdx === 'number' &&
      this.strumSectionIdx >= 0 &&
      this.strumSectionIdx < sections.length
    ) {
      return this.strumSectionIdx;
    }
    const chorusIdx = sections.findIndex((g) => /nakarat|chorus/i.test(g.section || ''));
    return chorusIdx >= 0 ? chorusIdx : 0;
  }

  _getStrumChordList(song) {
    const sections = (song?.chordProgression || []).filter((g) => g.chords?.length);
    if (!sections.length) return [song?.rootNote || 'Em'];
    const idx = this._resolveStrumSectionIndex(song);
    if (idx === -1) return [sections[0].chords[0]];
    return sections[idx].chords;
  }

  render(song) {
    const songChanged = song?.id && song.id !== this._lastSongId;
    if (songChanged) {
      this.stopStrumPreview();
      this.strumSectionIdx = null;
      this.strumChordIdx = 0;
      this._lastSongId = song.id;
    }
    this.song = song;
    if (!song) {
      this.container.innerHTML = `<div class="empty-state">Henüz seçili şarkı yok. <strong>Ton</strong> sekmesinden bir şarkı oluşturabilir veya <strong>Repertuar</strong>dan seçebilirsin.</div>`;
      return;
    }

    const searchQ = encodeURIComponent(`${song.artist} ${song.songTitle}`.trim());
    const songsterrUrl = `https://www.songsterr.com/?pattern=${searchQ}`;
    const ugUrl = `https://www.ultimate-guitar.com/search.php?search_type=title&value=${searchQ}`;
    const repertuarimUrl = `https://www.repertuarim.com/?s=${searchQ}`;
    const akorlarUrl = `https://www.google.com/search?q=${encodeURIComponent(`site:akorlar.com ${song.artist} ${song.songTitle}`)}`;
    const akorClubUrl = `https://akor.club/?s=${searchQ}`;
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${song.artist} ${song.songTitle} gitar backing track`)}`;

    const hasAsciiTab = /^[eBGDAE]\|[-0-9hpb/\\~x\s|]+/m.test(song.userNotes || '');
    const useMonoFont = this.tabFontMode === 'mono' || (this.tabFontMode === 'auto' && hasAsciiTab);
    const strumSteps = parseStrumSteps(song.strummingPattern?.arrows);
    const activePlayBpm = Math.round((song.bpm || 100) * (this.strumSlowMode ? 0.75 : 1));
    const suggestedGroups = getSuggestedChordsForKey(song.rootNote, song.key, song.scaleType);
    const validSections = (song.chordProgression || []).filter((g) => g.chords?.length);
    const activeSecIdx = this._resolveStrumSectionIndex(song);
    const strumChords = this._getStrumChordList(song);

    const chordsHtml = (song.chordProgression || []).length
      ? song.chordProgression
          .map(
            (grp) => `
          <div class="chord-section-row">
            <span class="chord-sec-name">${escapeHtml(grp.section)}</span>
            <div class="chord-chips">
              ${(grp.chords || [])
                .map(
                  (c) =>
                    `<button type="button" class="chord-chip is-tappable" data-chord-diagram="${escapeHtml(c)}" title="${escapeHtml(c)} nasıl çalınır?">${escapeHtml(c)}</button>`
                )
                .join('')}
            </div>
          </div>`
          )
          .join('')
      : `<p class="muted">Bu şarkı için kayıtlı akor yürüyüşü yok.</p>`;

    this.container.innerHTML = `
      <div class="card play-header-card">
        <div class="eyebrow">AKTİF ÇALIM KAĞIDI</div>
        <h2 class="play-song-title">${escapeHtml(song.songTitle)}</h2>
        <div class="play-song-artist">${escapeHtml(song.artist)}</div>

        <div class="meta-badges">
          <span class="badge accent">Ton: ${escapeHtml(song.key)}</span>
          <span class="badge">Akort: ${escapeHtml(song.tuning)}</span>
          <button type="button" class="badge bpm-edit-badge" data-toggle-edit-bpm title="BPM düzenlemek için dokun">
            ${song.bpm} BPM · ${escapeHtml(song.timeSignature || '4/4')} ✎
          </button>
        </div>

        ${
          this.isEditingBpm
            ? `
          <div class="bpm-inline-editor">
            <button type="button" class="as-step-btn" data-song-bpm-delta="-5">-5</button>
            <button type="button" class="as-step-btn" data-song-bpm-delta="-1">-1</button>
            <input type="number" min="40" max="240" value="${song.bpm}" class="bpm-num-input" data-song-bpm-input aria-label="Şarkı BPM değeri"/>
            <button type="button" class="as-step-btn" data-song-bpm-delta="1">+1</button>
            <button type="button" class="as-step-btn" data-song-bpm-delta="5">+5</button>
            <button type="button" class="btn-chip is-primary" data-save-song-bpm>Kaydet</button>
          </div>`
            : ''
        }

        <div class="quick-link-actions">
          <button type="button" class="pill-action" data-send-bpm>Metronom (${song.bpm})</button>
          <button type="button" class="pill-action" data-open-solo>Solo Haritası (${escapeHtml(song.rootNote)})</button>
          <button type="button" class="pill-action" data-open-tuner>Akort Aleti</button>
        </div>
      </div>

      <div class="card">
        <div class="card-head wrap">
          <div>
            <h3>Akor Yürüyüşü</h3>
            <small class="muted">Basım için herhangi bir akora dokun</small>
          </div>
          <button type="button" class="btn-chip ${this.isEditingChords ? 'is-primary' : ''}" data-toggle-edit-chords>
            ${this.isEditingChords ? 'Kaydet' : 'Düzenle'}
          </button>
        </div>
        ${
          this.isEditingChords
            ? `
          <textarea class="tab-editor" data-chords-input rows="5" placeholder="Her satıra bir bölüm yaz:\nKıta: G#m C#m D#m C#m\nNakarat: G#m C#m D#m C#m">${escapeHtml(
            (song.chordProgression || [])
              .map((g) => `${g.section}: ${(g.chords || []).join(' ')}`)
              .join('\n')
          )}</textarea>
          <p class="tiny-hint">Biçim: <strong>Bölüm: Akor1 Akor2 Akor3</strong> (örn. <em>Nakarat: G#m C#m D#m C#m</em>)</p>
        `
            : `<div class="chord-sections">${chordsHtml}</div>`
        }
      </div>

      <div class="card">
        <div class="card-head wrap">
          <div>
            <div class="eyebrow">ARMONİ ÖNERİSİ · ${escapeHtml(song.key)}</div>
            <h3>Bu Şarkıya Yakışan Ek Akorlar</h3>
          </div>
          <span class="tiny-pill">Dokun &amp; Dinle</span>
        </div>
        ${suggestedGroups
          .map(
            (grp) => `
          <div class="suggest-group">
            <div class="sub-label">${escapeHtml(grp.group)}</div>
            <div class="suggest-chords-grid">
              ${grp.chords
                .map(
                  (c) => `
                <button type="button" class="suggest-chord-btn" data-chord-diagram="${escapeHtml(c.symbol)}">
                  <strong>${escapeHtml(c.symbol)}</strong>
                  <span>${escapeHtml(c.why)}</span>
                </button>`
                )
                .join('')}
            </div>
          </div>`
          )
          .join('')}
      </div>

      <div class="card">
        <div class="card-head wrap">
          <div>
            <h3>Sağ El Ritim Kalıbı</h3>
            <small class="muted">↓ = Aşağı (A) · ↑ = Yukarı (Y) · x = Sustur (S)</small>
          </div>
          <button type="button" class="btn-chip ${this.isEditingStrum ? 'is-primary' : ''}" data-toggle-edit-strum>
            ${this.isEditingStrum ? 'Kaydet' : 'Düzenle'}
          </button>
        </div>
        ${
          this.isEditingStrum
            ? `
          <input type="text" class="text-input" data-strum-arrows-input value="${escapeHtml(song.strummingPattern?.arrows || '')}"
                 placeholder="Örn: a yya a yya aya  veya  ↓ ↑ ↑ ↓"/>
          <input type="text" class="text-input subtle" style="margin-top:8px;" data-strum-notes-input value="${escapeHtml(song.strummingPattern?.notes || '')}"
                 placeholder="Sağ el notu (ör. nakaratta daha güçlü vur)"/>
          <p class="tiny-hint">Türkçe harflerle yazabilirsin (<strong>a</strong>=↓, <strong>y</strong>=↑, <strong>s</strong>=x) — otomatik ok işaretine çevrilir.</p>
        `
            : `
          <div class="strum-box">
            ${
              validSections.length > 0
                ? `
              <div class="strum-section-picker">
                ${validSections
                  .map(
                    (sec, idx) => `
                  <button type="button" class="strum-sec-pill ${activeSecIdx === idx ? 'is-active' : ''}" data-strum-sec="${idx}">
                    ${escapeHtml(sec.section)}
                  </button>`
                  )
                  .join('')}
                <button type="button" class="strum-sec-pill ${activeSecIdx === -1 ? 'is-active' : ''}" data-strum-sec="-1">
                  Tek Akor
                </button>
              </div>
              <div class="strum-chord-strip">
                ${strumChords
                  .map(
                    (ch, idx) => `
                  <span class="strum-chord-pill ${this.strumPlaying && this.strumChordIdx === idx ? 'is-active' : ''}" data-strum-chord-idx="${idx}">
                    ${escapeHtml(ch)}
                  </span>`
                  )
                  .join('')}
              </div>`
                : ''
            }
            <div class="strum-tokens" data-strum-tokens>
              ${strumSteps
                .map((tok, i) => {
                  const ay = tok === '↓' ? 'A' : tok === '↑' ? 'Y' : tok === 'x' ? 'S' : '·';
                  return `<span class="strum-tok ${tok === '·' ? 'is-rest' : ''} ${this.strumStepIdx === i ? 'is-lit' : ''}" data-strum-idx="${i}">
                    <strong>${tok}</strong>
                    <small>${ay}</small>
                  </span>`;
                })
                .join('')}
            </div>
            ${
              song.strummingPattern?.counts
                ? `<div class="strum-counts">${escapeHtml(song.strummingPattern.counts)}</div>`
                : ''
            }

            <div class="strum-player-row">
              <button type="button" class="btn-chip ${this.strumPlaying ? 'is-danger-ghost' : 'is-primary'}" data-strum-play>
                ${this.strumPlaying ? '■ Durdur' : `▶ ${activeSecIdx >= 0 ? escapeHtml(validSections[activeSecIdx].section) : 'Ritmi'} Çal (${activePlayBpm} BPM)`}
              </button>
              <button type="button" class="icon-mini-btn ${this.strumSlowMode ? 'is-active' : ''}" data-strum-slow title="Yavaş çalışma hızı (%75)">
                0.75x
              </button>
            </div>
          </div>

          <div class="rhythm-presets-wrap">
            <span class="sub-label" style="margin-top:10px;">HAZIR TÜRKÇE RİTİM ŞABLONLARI (DOKUN &amp; DENE)</span>
            <div class="chip-scroll">
              ${RHYTHM_PRESETS.map(
                (rp) => `<button type="button" class="mini-chip" data-rhythm-preset="${rp.id}">${rp.label}</button>`
              ).join('')}
            </div>
          </div>

          ${song.strummingPattern?.notes ? `<p class="body-note">${escapeHtml(song.strummingPattern.notes)}</p>` : ''}
        `
        }
        ${song.playTips ? `<div class="tip-banner"><strong>Çalım Tüyosu:</strong> ${escapeHtml(song.playTips)}</div>` : ''}
      </div>

      <div class="card">
        <div class="card-head">
          <h3>Hızlı Tab &amp; Akor Kaynakları</h3>
        </div>
        <div class="external-links-grid">
          <a class="ext-link-btn" href="${repertuarimUrl}" target="_blank" rel="noopener noreferrer">
            <strong>Repertuarım</strong>
            <span>Akor &amp; Ritim Tuşu</span>
          </a>
          <a class="ext-link-btn" href="${akorlarUrl}" target="_blank" rel="noopener noreferrer">
            <strong>Akorlar.com</strong>
            <span>Türkçe Akor &amp; Ritim</span>
          </a>
          <a class="ext-link-btn" href="${akorClubUrl}" target="_blank" rel="noopener noreferrer">
            <strong>Akor.club</strong>
            <span>Türkçe Akorlar</span>
          </a>
          <a class="ext-link-btn" href="${songsterrUrl}" target="_blank" rel="noopener noreferrer">
            <strong>Songsterr</strong>
            <span>İnteraktif Tab</span>
          </a>
          <a class="ext-link-btn" href="${ugUrl}" target="_blank" rel="noopener noreferrer">
            <strong>Ultimate Guitar</strong>
            <span>Tab &amp; Chords</span>
          </a>
          <a class="ext-link-btn" href="${ytUrl}" target="_blank" rel="noopener noreferrer">
            <strong>YouTube</strong>
            <span>Backing Track</span>
          </a>
        </div>
      </div>

      <div class="card tab-sheet-card">
        <div class="card-head wrap">
          <div>
            <h3>Kişisel Tab &amp; Notlar</h3>
            <small class="muted">Dışarıdan kopyaladığın tab veya sözleri yapıştır</small>
          </div>
          <div class="tab-controls">
            <button type="button" class="icon-mini-btn" data-font-dec aria-label="Yazıyı küçült">A-</button>
            <button type="button" class="icon-mini-btn" data-font-inc aria-label="Yazıyı büyüt">A+</button>
            <button type="button" class="icon-mini-btn ${useMonoFont ? 'is-active' : ''}" data-toggle-font-mode title="Akor/Tab yazı tipi hizalaması (Sans / Mono)">
              ${useMonoFont ? 'Mono' : 'Sans'}
            </button>
            <button type="button" class="icon-mini-btn ${this.wrapTabs ? 'is-active' : ''}" data-toggle-wrap title="Satır kaydırma">Satır</button>
            <button type="button" class="btn-chip ${this.isEditingNotes ? 'is-primary' : ''}" data-toggle-edit>
              ${this.isEditingNotes ? 'Kaydet / Oku' : 'Düzenle'}
            </button>
          </div>
        </div>

        ${
          this.isEditingNotes
            ? `<textarea class="tab-editor" data-notes-input rows="14" placeholder="Buraya Songsterr, Ultimate Guitar veya AkorClub'dan kopyaladığın tab, akor veya notlarını yapıştırabilirsin...">${escapeHtml(song.userNotes || '')}</textarea>`
            : `<pre class="tab-reader ${useMonoFont ? 'is-mono' : 'is-sans'} ${this.wrapTabs ? 'is-wrapped' : ''}" style="font-size:${this.tabFontSize}px">${formatTabReaderHtml(song.userNotes)}</pre>`
        }
      </div>

      <!-- Extra bottom breathing room for auto-scroll -->
      <div class="scroll-spacer"></div>
    `;

    this._renderDock();
  }

  _renderDock() {
    if (!this.dock) return;
    const label =
      this.countdownLeft > 0
        ? `Hazırlan: ${this.countdownLeft}...`
        : this.scrolling
          ? 'Durdur'
          : 'Oto-Kaydır';

    const speedLabel = `${(this.scrollSpeed / 26).toFixed(1)}x`;

    this.dock.innerHTML = `
      <div class="autoscroll-bar ${this.scrolling || this.countdownLeft > 0 ? 'is-running' : ''}">
        <button type="button" class="autoscroll-play-btn" data-as-toggle>
          <span class="as-dot"></span>
          <span>${label}</span>
        </button>

        <div class="autoscroll-speed">
          <button type="button" class="as-step-btn" data-as-slower aria-label="Yavaşlat">−</button>
          <input type="range" min="8" max="110" step="2" value="${this.scrollSpeed}" data-as-slider aria-label="Kaydırma hızı"/>
          <button type="button" class="as-step-btn" data-as-faster aria-label="Hızlandır">+</button>
          <span class="as-speed-val">${speedLabel}</span>
        </div>

        <button type="button" class="as-delay-btn ${this.useCountdown ? 'is-active' : ''}" data-as-countdown title="3 saniye hazırlanma geri sayımı">
          3sn
        </button>
      </div>
    `;
  }

  stopStrumPreview() {
    this.strumPlaying = false;
    this.strumStepIdx = -1;
    this.strumChordIdx = 0;
    if (this.strumTimer) {
      clearInterval(this.strumTimer);
      this.strumTimer = null;
    }
    this.container.querySelectorAll('[data-strum-idx]').forEach((el) => el.classList.remove('is-lit'));
    this.container.querySelectorAll('[data-strum-chord-idx]').forEach((el) => el.classList.remove('is-active'));
    const btn = this.container.querySelector('[data-strum-play]');
    if (btn && this.song) {
      const bpm = Math.round((this.song.bpm || 100) * (this.strumSlowMode ? 0.75 : 1));
      const validSections = (this.song.chordProgression || []).filter((g) => g.chords?.length);
      const secIdx = this._resolveStrumSectionIndex(this.song);
      const secLabel = secIdx >= 0 && validSections[secIdx] ? validSections[secIdx].section : 'Ritmi';
      btn.textContent = `▶ ${secLabel} Çal (${bpm} BPM)`;
      btn.className = 'btn-chip is-primary';
    }
  }

  _chordSymbolToFreqs(symbol) {
    const data = getChordVoicings(symbol || 'Em');
    const frets = data?.voicings?.[0]?.frets || [0, 2, 2, 0, 0, 0];
    const freqs = [];
    frets.forEach((f, sIdx) => {
      if (f >= 0) freqs.push(midiToFreq(STANDARD_OPEN_MIDIS[sIdx] + f));
    });
    return freqs.length ? freqs : [82.41, 123.47, 164.81, 196.0, 246.94, 329.63];
  }

  startStrumPreview() {
    if (!this.song) return;
    if (this.strumPlaying) {
      this.stopStrumPreview();
      return;
    }
    audioEngine.ensureContext();
    this.strumPlaying = true;
    this.strumStepIdx = -1;
    this.strumChordIdx = 0;

    const steps = parseStrumSteps(this.song.strummingPattern?.arrows);
    const chordSymbols = this._getStrumChordList(this.song);
    const chordFreqBank = chordSymbols.map((sym) => this._chordSymbolToFreqs(sym));
    const bpm = Math.max(40, Math.min(220, (this.song.bpm || 100) * (this.strumSlowMode ? 0.75 : 1)));
    // 10+ steps = 16th-note groove (4 steps/beat); <= 9 steps = 8th-note groove (2 steps/beat)
    const subdiv =
      Number(this.song.strummingPattern?.subdiv) ||
      (steps.length >= 10 ? 4 : 2);
    const stepMs = Math.max(70, Math.round((60000 / bpm) / subdiv));

    const btn = this.container.querySelector('[data-strum-play]');
    if (btn) {
      btn.textContent = '■ Durdur';
      btn.className = 'btn-chip is-danger-ghost';
    }

    let firstCycle = true;
    const tick = () => {
      if (!this.strumPlaying) return;
      this.strumStepIdx = (this.strumStepIdx + 1) % steps.length;
      if (this.strumStepIdx === 0) {
        if (firstCycle) {
          firstCycle = false;
        } else {
          this.strumChordIdx = (this.strumChordIdx + 1) % chordFreqBank.length;
        }
        this.container.querySelectorAll('[data-strum-chord-idx]').forEach((el) => {
          el.classList.toggle('is-active', Number(el.dataset.strumChordIdx) === this.strumChordIdx);
        });
      }

      const tok = steps[this.strumStepIdx];
      const activeFreqs = chordFreqBank[this.strumChordIdx] || chordFreqBank[0];

      this.container.querySelectorAll('[data-strum-idx]').forEach((el) => {
        el.classList.toggle('is-lit', Number(el.dataset.strumIdx) === this.strumStepIdx);
      });

      if (tok === '↓') {
        audioEngine.strumChord(activeFreqs, 0.018, { direction: 'down', duration: 0.48, volumeScale: 0.95 });
      } else if (tok === '↑') {
        audioEngine.strumChord(activeFreqs, 0.014, { direction: 'up', duration: 0.36, volumeScale: 0.78 });
      } else if (tok === 'x') {
        audioEngine.playMutedStrum(0.32);
      }
    };

    tick();
    this.strumTimer = setInterval(tick, stepMs);
  }

  stopAutoScroll() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.countdownLeft = 0;
    this.scrolling = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._renderDock();
  }

  startAutoScroll() {
    if (this.scrolling || this.countdownLeft > 0) {
      this.stopAutoScroll();
      return;
    }

    if (this.useCountdown) {
      this.countdownLeft = 3;
      this._renderDock();
      this.countdownTimer = setInterval(() => {
        this.countdownLeft -= 1;
        if (this.countdownLeft <= 0) {
          clearInterval(this.countdownTimer);
          this.countdownTimer = null;
          this._beginRafScroll();
        } else {
          this._renderDock();
        }
      }, 1000);
    } else {
      this._beginRafScroll();
    }
  }

  _beginRafScroll() {
    this.scrolling = true;
    this.lastFrameTs = performance.now();
    this.scrollAccumulator = 0;
    this._renderDock();

    const step = (now) => {
      if (!this.scrolling) return;
      const dt = Math.min(0.1, (now - this.lastFrameTs) / 1000);
      this.lastFrameTs = now;
      this.scrollAccumulator += this.scrollSpeed * dt;

      if (this.scrollAccumulator >= 1) {
        const px = Math.floor(this.scrollAccumulator);
        this.scrollAccumulator -= px;
        window.scrollBy(0, px);

        // Stop cleanly at bottom of page
        const atBottom =
          window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
        if (atBottom) {
          this.stopAutoScroll();
          return;
        }
      }
      this.rafId = requestAnimationFrame(step);
    };

    this.rafId = requestAnimationFrame(step);
  }

  _bindEvents() {
    this.container.addEventListener('click', (e) => {
      if (!this.song) return;

      const chordBtn = e.target.closest('[data-chord-diagram]');
      if (chordBtn) {
        this.callbacks.onOpenChordDiagram?.(chordBtn.dataset.chordDiagram);
        return;
      }

      const strumSecBtn = e.target.closest('[data-strum-sec]');
      if (strumSecBtn) {
        const wasPlaying = this.strumPlaying;
        this.stopStrumPreview();
        this.strumSectionIdx = Number(strumSecBtn.dataset.strumSec);
        this.render(this.song);
        if (wasPlaying) this.startStrumPreview();
        return;
      }

      if (e.target.closest('[data-strum-play]')) {
        this.startStrumPreview();
        return;
      }

      if (e.target.closest('[data-strum-slow]')) {
        const wasPlaying = this.strumPlaying;
        this.stopStrumPreview();
        this.strumSlowMode = !this.strumSlowMode;
        this.render(this.song);
        if (wasPlaying) this.startStrumPreview();
        return;
      }

      const presetBtn = e.target.closest('[data-rhythm-preset]');
      if (presetBtn) {
        const preset = RHYTHM_PRESETS.find((p) => p.id === presetBtn.dataset.rhythmPreset);
        if (preset) {
          const wasPlaying = this.strumPlaying;
          this.stopStrumPreview();
          this.song.strummingPattern = {
            arrows: preset.arrows,
            counts: preset.counts,
            subdiv: preset.subdiv,
            notes: preset.notes,
          };
          this.callbacks.onStrumSave?.(this.song.strummingPattern);
          this.render(this.song);
          // Start playing immediately so the user hears how it fits the song!
          this.startStrumPreview();
        }
        return;
      }

      if (e.target.closest('[data-toggle-edit-strum]')) {
        this.stopStrumPreview();
        if (this.isEditingStrum) {
          const arrIn = this.container.querySelector('[data-strum-arrows-input]');
          const noteIn = this.container.querySelector('[data-strum-notes-input]');
          if (arrIn) {
            const cleanedArrows = normalizeStrumInput(arrIn.value) || this.song.strummingPattern?.arrows || '';
            const stepLen = parseStrumSteps(cleanedArrows).length;
            this.song.strummingPattern = {
              ...this.song.strummingPattern,
              arrows: cleanedArrows,
              subdiv: stepLen >= 10 ? 4 : 2,
              notes: noteIn ? noteIn.value.trim() : this.song.strummingPattern?.notes || '',
            };
            this.callbacks.onStrumSave?.(this.song.strummingPattern);
          }
          this.isEditingStrum = false;
        } else {
          this.isEditingStrum = true;
        }
        this.render(this.song);
        return;
      }

      if (e.target.closest('[data-toggle-edit-chords]')) {
        if (this.isEditingChords) {
          const ta = this.container.querySelector('[data-chords-input]');
          if (ta) {
            const parsed = ta.value
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean)
              .map((line) => {
                const idx = line.indexOf(':');
                const section = idx >= 0 ? line.slice(0, idx).trim() || 'Bölüm' : 'Akorlar';
                const rest = idx >= 0 ? line.slice(idx + 1) : line;
                const chords = rest
                  .split(/[\s,|–—-]+/)
                  .map((c) => c.trim())
                  .filter(Boolean);
                return { section, chords };
              })
              .filter((g) => g.chords.length > 0);
            this.song.chordProgression = parsed;
            this.callbacks.onChordsSave?.(parsed);
          }
          this.isEditingChords = false;
        } else {
          this.isEditingChords = true;
        }
        this.render(this.song);
        return;
      }

      if (e.target.closest('[data-toggle-edit-bpm]')) {
        this.isEditingBpm = !this.isEditingBpm;
        this.render(this.song);
        return;
      }

      const bpmDeltaBtn = e.target.closest('[data-song-bpm-delta]');
      if (bpmDeltaBtn) {
        const inp = this.container.querySelector('[data-song-bpm-input]');
        const cur = Number(inp ? inp.value : this.song.bpm) || 100;
        const next = Math.max(40, Math.min(240, cur + Number(bpmDeltaBtn.dataset.songBpmDelta)));
        if (inp) inp.value = String(next);
        this.song.bpm = next;
        this.callbacks.onBpmChange?.(next);
        const badge = this.container.querySelector('[data-toggle-edit-bpm]');
        if (badge) badge.textContent = `${next} BPM · ${this.song.timeSignature || '4/4'} ✎`;
        return;
      }

      if (e.target.closest('[data-save-song-bpm]')) {
        const inp = this.container.querySelector('[data-song-bpm-input]');
        const next = Math.max(40, Math.min(240, Math.round(Number(inp?.value) || this.song.bpm)));
        this.song.bpm = next;
        this.isEditingBpm = false;
        const wasPlaying = this.strumPlaying;
        this.stopStrumPreview();
        this.callbacks.onBpmChange?.(next, true);
        this.render(this.song);
        if (wasPlaying) this.startStrumPreview();
        return;
      }

      if (e.target.closest('[data-send-bpm]')) {
        this.callbacks.onSendBpm?.(this.song.bpm);
        return;
      }
      if (e.target.closest('[data-open-solo]')) {
        this.callbacks.onOpenSolo?.(this.song.rootNote, this.song.scaleType);
        return;
      }
      if (e.target.closest('[data-open-tuner]')) {
        this.callbacks.onOpenTuner?.(this.song.tuningId);
        return;
      }
      if (e.target.closest('[data-font-dec]')) {
        this.tabFontSize = Math.max(10, this.tabFontSize - 1);
        this.callbacks.onFontSizeChange?.(this.tabFontSize);
        this.render(this.song);
        return;
      }
      if (e.target.closest('[data-font-inc]')) {
        this.tabFontSize = Math.min(20, this.tabFontSize + 1);
        this.callbacks.onFontSizeChange?.(this.tabFontSize);
        this.render(this.song);
        return;
      }
      if (e.target.closest('[data-toggle-font-mode]')) {
        const hasAsciiTab = /^[eBGDAE]\|[-0-9hpb/\\~x\s|]+/m.test(this.song.userNotes || '');
        const currentlyMono = this.tabFontMode === 'mono' || (this.tabFontMode === 'auto' && hasAsciiTab);
        this.tabFontMode = currentlyMono ? 'sans' : 'mono';
        this.render(this.song);
        return;
      }
      if (e.target.closest('[data-toggle-wrap]')) {
        this.wrapTabs = !this.wrapTabs;
        this.render(this.song);
        return;
      }
      if (e.target.closest('[data-toggle-edit]')) {
        if (this.isEditingNotes) {
          const ta = this.container.querySelector('[data-notes-input]');
          if (ta) {
            this.song.userNotes = ta.value;
            this.callbacks.onNotesSave?.(this.song.userNotes);
          }
          this.isEditingNotes = false;
        } else {
          this.stopAutoScroll();
          this.isEditingNotes = true;
        }
        this.render(this.song);
      }
    });

    // Live save notes on blur/debounce
    let saveTimer = null;
    this.container.addEventListener('input', (e) => {
      const ta = e.target.closest('[data-notes-input]');
      if (!ta || !this.song) return;
      this.song.userNotes = ta.value;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        this.callbacks.onNotesSave?.(this.song.userNotes);
      }, 450);
    });

    // Auto-scroll dock events
    this.dock?.addEventListener('click', (e) => {
      if (e.target.closest('[data-as-toggle]')) {
        this.startAutoScroll();
        return;
      }
      if (e.target.closest('[data-as-slower]')) {
        this.scrollSpeed = Math.max(8, this.scrollSpeed - 6);
        this._renderDock();
        return;
      }
      if (e.target.closest('[data-as-faster]')) {
        this.scrollSpeed = Math.min(110, this.scrollSpeed + 6);
        this._renderDock();
        return;
      }
      if (e.target.closest('[data-as-countdown]')) {
        this.useCountdown = !this.useCountdown;
        this._renderDock();
      }
    });

    this.dock?.addEventListener('input', (e) => {
      const slider = e.target.closest('[data-as-slider]');
      if (!slider) return;
      this.scrollSpeed = Number(slider.value) || 26;
      const valEl = this.dock.querySelector('.as-speed-val');
      if (valEl) valEl.textContent = `${(this.scrollSpeed / 26).toFixed(1)}x`;
    });
  }
}
