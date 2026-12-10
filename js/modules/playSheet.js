function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function arrowsToTurkishAY(str) {
  const s = String(str || '');
  if (!/[↓↑]/.test(s)) return '';
  return s
    .replace(/↓/g, 'A')
    .replace(/↑/g, 'Y')
    .replace(/\bx\b/gi, 'S');
}

function normalizeStrumInput(input) {
  const s = String(input || '').trim();
  if (!s) return '';
  // If user typed Turkish A/Y/S letters (e.g. "a yya a yya aya"), convert nicely to arrows!
  if (/^[aydsuxAYDSUX\s.\-|/]+$/.test(s)) {
    return s
      .replace(/[aAdD]/g, '↓')
      .replace(/[yYuU]/g, '↑')
      .replace(/[sSxX]/g, 'x')
      .replace(/([↓↑x])(?=[↓↑x])/g, '$1 ')
      .replace(/\s{2,}/g, '  ');
  }
  return s;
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
    this.tabFontSize = 13;
    this.wrapTabs = false;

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

  render(song) {
    this.song = song;
    if (!song) {
      this.container.innerHTML = `<div class="empty-state">Henüz seçili şarkı yok. <strong>Ton</strong> sekmesinden bir şarkı oluşturabilir veya <strong>Repertuar</strong>dan seçebilirsin.</div>`;
      return;
    }

    const searchQ = encodeURIComponent(`${song.artist} ${song.songTitle}`.trim());
    const songsterrUrl = `https://www.songsterr.com/?pattern=${searchQ}`;
    const ugUrl = `https://www.ultimate-guitar.com/search.php?search_type=title&value=${searchQ}`;
    const akorClubUrl = `https://akorclub.com/?s=${searchQ}`;
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${song.artist} ${song.songTitle} gitar backing track`)}`;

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
          <span class="badge">${song.bpm} BPM · ${escapeHtml(song.timeSignature || '4/4')}</span>
        </div>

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
            <div class="strum-arrows">${escapeHtml(song.strummingPattern?.arrows || '↓  ↓  ↑  ↑  ↓  ↑')}</div>
            ${
              arrowsToTurkishAY(song.strummingPattern?.arrows)
                ? `<div class="strum-ay">${escapeHtml(arrowsToTurkishAY(song.strummingPattern?.arrows))}</div>`
                : ''
            }
            ${
              song.strummingPattern?.counts
                ? `<div class="strum-counts">${escapeHtml(song.strummingPattern.counts)}</div>`
                : ''
            }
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
          <a class="ext-link-btn" href="${songsterrUrl}" target="_blank" rel="noopener noreferrer">
            <strong>Songsterr</strong>
            <span>İnteraktif Tab</span>
          </a>
          <a class="ext-link-btn" href="${ugUrl}" target="_blank" rel="noopener noreferrer">
            <strong>Ultimate Guitar</strong>
            <span>Tab &amp; Chords</span>
          </a>
          <a class="ext-link-btn" href="${akorClubUrl}" target="_blank" rel="noopener noreferrer">
            <strong>AkorClub</strong>
            <span>Türkçe Akorlar</span>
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
            <button type="button" class="icon-mini-btn ${this.wrapTabs ? 'is-active' : ''}" data-toggle-wrap title="Satır kaydırma">Satır</button>
            <button type="button" class="btn-chip ${this.isEditingNotes ? 'is-primary' : ''}" data-toggle-edit>
              ${this.isEditingNotes ? 'Kaydet / Oku' : 'Düzenle'}
            </button>
          </div>
        </div>

        ${
          this.isEditingNotes
            ? `<textarea class="tab-editor" data-notes-input rows="14" placeholder="Buraya Songsterr, Ultimate Guitar veya AkorClub'dan kopyaladığın tab, akor veya notlarını yapıştırabilirsin...">${escapeHtml(song.userNotes || '')}</textarea>`
            : `<pre class="tab-reader ${this.wrapTabs ? 'is-wrapped' : ''}" style="font-size:${this.tabFontSize}px">${
                song.userNotes?.trim()
                  ? escapeHtml(song.userNotes)
                  : '<span class="muted">Henüz kişisel tab veya not eklenmemiş. "Düzenle" butonuna dokunarak yapıştırabilirsin.</span>'
              }</pre>`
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

      if (e.target.closest('[data-toggle-edit-strum]')) {
        if (this.isEditingStrum) {
          const arrIn = this.container.querySelector('[data-strum-arrows-input]');
          const noteIn = this.container.querySelector('[data-strum-notes-input]');
          if (arrIn) {
            this.song.strummingPattern = {
              ...this.song.strummingPattern,
              arrows: normalizeStrumInput(arrIn.value) || this.song.strummingPattern?.arrows || '',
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
