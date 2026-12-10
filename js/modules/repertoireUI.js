import { PROGRESS_STATUSES } from '../data/kozmosSpec.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class RepertoireView {
  constructor(container, callbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.songs = [];
    this.activeSongId = '';
    this.searchQuery = '';
    this.statusFilter = 'all'; // 'all' | 'fav' | 'new' | 'rhythm' | 'solo' | 'mastered'
    this.importMode = 'merge';

    this._bindEvents();
  }

  render(songs, activeSongId) {
    this.songs = songs || [];
    this.activeSongId = activeSongId || '';

    const q = this.searchQuery.trim().toLowerCase();
    const filtered = this.songs.filter((s) => {
      if (this.statusFilter === 'fav' && !s.favorite) return false;
      if (
        this.statusFilter !== 'all' &&
        this.statusFilter !== 'fav' &&
        s.progressStatus !== this.statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.songTitle.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q)
      );
    });

    const masteredCount = this.songs.filter((s) => s.progressStatus === 'mastered').length;
    const avgSpeed = this.songs.length
      ? Math.round(this.songs.reduce((acc, s) => acc + (s.cleanSpeedPct || 0), 0) / this.songs.length)
      : 0;

    this.container.innerHTML = `
      <div class="card rep-summary-card">
        <div class="card-head">
          <div>
            <div class="eyebrow">KİŞİSEL KÜTÜPHANE</div>
            <h3>Repertuar &amp; İlerleme</h3>
          </div>
          <button type="button" class="btn-chip is-primary" data-new-blank-song>+ Boş Şarkı</button>
        </div>

        <div class="rep-stats-grid">
          <div class="rep-stat">
            <strong>${this.songs.length}</strong>
            <span>Şarkı</span>
          </div>
          <div class="rep-stat">
            <strong>${masteredCount}</strong>
            <span>Baştan Sona</span>
          </div>
          <div class="rep-stat">
            <strong>%${avgSpeed}</strong>
            <span>Ort. Temiz Hız</span>
          </div>
        </div>

        <input type="search" class="text-input" data-rep-search value="${escapeHtml(this.searchQuery)}"
               placeholder="Şarkı, sanatçı veya ton ara..."/>

        <div class="chip-scroll" style="margin-top:10px;">
          <button type="button" class="mini-chip ${this.statusFilter === 'all' ? 'is-active' : ''}" data-rep-filter="all">Tümü</button>
          <button type="button" class="mini-chip ${this.statusFilter === 'fav' ? 'is-active' : ''}" data-rep-filter="fav">★ Favoriler</button>
          ${PROGRESS_STATUSES.map(
            (st) => `
            <button type="button" class="mini-chip ${this.statusFilter === st.id ? 'is-active' : ''}" data-rep-filter="${st.id}">
              ${st.label}
            </button>`
          ).join('')}
        </div>
      </div>

      <div class="rep-list">
        ${
          filtered.length
            ? filtered.map((song) => this._renderSongCard(song)).join('')
            : `<div class="empty-state">Bu filtrede şarkı bulunamadı.</div>`
        }
      </div>

      <div class="card backup-card">
        <div class="card-head">
          <div>
            <div class="eyebrow">YEREL VERİ GÜVENLİĞİ</div>
            <h3>Yedekleme (Dışa / İçe Aktar)</h3>
          </div>
        </div>
        <p class="body-note">
          Tüm repertuarın, Kozmos tonların, kişisel tabların ve ilerleme bilgilerin sadece bu cihazda saklanır.
          Verilerini kaybetmemek için düzenli yedek alabilirsin (API anahtarın güvenlik için yedeğe dahil edilmez).
        </p>

        <div class="dual-btn-row">
          <button type="button" class="primary-btn" data-export-json>JSON Yedek İndir</button>
          <button type="button" class="secondary-btn" data-copy-json>Yedeği Kopyala</button>
        </div>

        <div class="import-box">
          <div class="import-mode-row">
            <span class="sub-label">İÇE AKTARMA MODU</span>
            <div class="segmented small">
              <button type="button" class="${this.importMode === 'merge' ? 'is-active' : ''}" data-import-mode="merge">Birleştir</button>
              <button type="button" class="${this.importMode === 'replace' ? 'is-active' : ''}" data-import-mode="replace">Üzerine Yaz</button>
            </div>
          </div>

          <div class="dual-btn-row" style="margin-top:10px;">
            <label class="secondary-btn file-btn-label">
              Dosyadan Yükle (.json)
              <input type="file" accept=".json,application/json" data-import-file hidden/>
            </label>
            <button type="button" class="secondary-btn" data-open-paste-import>Metin Yapıştır</button>
          </div>
        </div>
      </div>
    `;
  }

  _renderSongCard(song) {
    const isActive = song.id === this.activeSongId;
    const statusObj = PROGRESS_STATUSES.find((s) => s.id === song.progressStatus) || PROGRESS_STATUSES[0];
    const cleanBpm = Math.max(40, Math.round((song.bpm * (song.cleanSpeedPct || 100)) / 100));

    return `
      <div class="card rep-song-card ${isActive ? 'is-active-song' : ''}" data-song-id="${song.id}">
        <div class="rep-song-top">
          <div class="rep-song-title-wrap">
            <div class="rep-title-line">
              <h4>${escapeHtml(song.songTitle)}</h4>
              ${isActive ? `<span class="active-pill">Aktif</span>` : ''}
            </div>
            <div class="rep-artist">${escapeHtml(song.artist)}</div>
          </div>
          <button type="button" class="star-btn ${song.favorite ? 'is-fav' : ''}" data-toggle-fav="${song.id}" aria-label="Favori">
            ${song.favorite ? '★' : '☆'}
          </button>
        </div>

        <div class="meta-badges compact">
          <span class="badge">${escapeHtml(song.kozmos?.ampMode || 'Clean')}</span>
          <span class="badge">${escapeHtml(song.key)}</span>
          <span class="badge">${song.bpm} BPM</span>
          <span class="badge status-badge" style="--st-color:${statusObj.color}">${statusObj.label}</span>
        </div>

        <div class="rep-progress-controls">
          <div class="rep-status-select-wrap">
            <label class="tiny-label">Durum</label>
            <select class="compact-select full" data-song-status="${song.id}">
              ${PROGRESS_STATUSES.map(
                (st) => `<option value="${st.id}" ${st.id === song.progressStatus ? 'selected' : ''}>${st.label}</option>`
              ).join('')}
            </select>
          </div>

          <div class="rep-speed-wrap">
            <div class="rep-speed-head">
              <label class="tiny-label">Temiz Çalım Hızı</label>
              <strong data-speed-label="${song.id}">%${song.cleanSpeedPct} (${cleanBpm} BPM)</strong>
            </div>
            <input type="range" min="40" max="100" step="5" value="${song.cleanSpeedPct}"
                   class="mini-slider" data-song-speed="${song.id}" data-song-bpm="${song.bpm}"/>
          </div>
        </div>

        <div class="rep-card-actions">
          <button type="button" class="btn-chip is-primary" data-load-tone="${song.id}">Ton</button>
          <button type="button" class="btn-chip" data-load-play="${song.id}">Çalım</button>
          <button type="button" class="btn-chip" data-practice-bpm="${cleanBpm}" title="Temiz hızında metronomu aç">
            ${cleanBpm} BPM
          </button>
          <button type="button" class="btn-chip is-danger-ghost" data-delete-song="${song.id}">Sil</button>
        </div>
      </div>
    `;
  }

  _bindEvents() {
    this.container.addEventListener('input', (e) => {
      const search = e.target.closest('[data-rep-search]');
      if (search) {
        this.searchQuery = search.value;
        const pos = search.selectionStart;
        this.render(this.songs, this.activeSongId);
        const newInput = this.container.querySelector('[data-rep-search]');
        if (newInput) {
          newInput.focus();
          newInput.setSelectionRange(pos, pos);
        }
        return;
      }

      const speedInput = e.target.closest('[data-song-speed]');
      if (speedInput) {
        const id = speedInput.dataset.songSpeed;
        const bpm = Number(speedInput.dataset.songBpm) || 120;
        const pct = Number(speedInput.value);
        const cleanBpm = Math.max(40, Math.round((bpm * pct) / 100));
        const lbl = this.container.querySelector(`[data-speed-label="${id}"]`);
        if (lbl) lbl.textContent = `%${pct} (${cleanBpm} BPM)`;
      }
    });

    this.container.addEventListener('change', (e) => {
      const statusSel = e.target.closest('[data-song-status]');
      if (statusSel) {
        this.callbacks.onUpdateProgress?.(statusSel.dataset.songStatus, {
          progressStatus: statusSel.value,
        });
        return;
      }

      const speedInput = e.target.closest('[data-song-speed]');
      if (speedInput) {
        this.callbacks.onUpdateProgress?.(speedInput.dataset.songSpeed, {
          cleanSpeedPct: Number(speedInput.value),
        });
        return;
      }

      const fileInput = e.target.closest('[data-import-file]');
      if (fileInput && fileInput.files?.[0]) {
        const file = fileInput.files[0];
        const reader = new FileReader();
        reader.onload = () => {
          this.callbacks.onImportJson?.(String(reader.result || ''), this.importMode);
        };
        reader.readAsText(file);
        fileInput.value = '';
      }
    });

    this.container.addEventListener('click', (e) => {
      const filterBtn = e.target.closest('[data-rep-filter]');
      if (filterBtn) {
        this.statusFilter = filterBtn.dataset.repFilter;
        this.render(this.songs, this.activeSongId);
        return;
      }

      const modeBtn = e.target.closest('[data-import-mode]');
      if (modeBtn) {
        this.importMode = modeBtn.dataset.importMode;
        this.render(this.songs, this.activeSongId);
        return;
      }

      if (e.target.closest('[data-new-blank-song]')) {
        this.callbacks.onCreateBlankSong?.();
        return;
      }

      const favBtn = e.target.closest('[data-toggle-fav]');
      if (favBtn) {
        this.callbacks.onToggleFavorite?.(favBtn.dataset.toggleFav);
        return;
      }

      const loadToneBtn = e.target.closest('[data-load-tone]');
      if (loadToneBtn) {
        this.callbacks.onSelectSong?.(loadToneBtn.dataset.loadTone, 'tone');
        return;
      }

      const loadPlayBtn = e.target.closest('[data-load-play]');
      if (loadPlayBtn) {
        this.callbacks.onSelectSong?.(loadPlayBtn.dataset.loadPlay, 'play');
        return;
      }

      const pracBtn = e.target.closest('[data-practice-bpm]');
      if (pracBtn) {
        this.callbacks.onPracticeBpm?.(Number(pracBtn.dataset.practiceBpm));
        return;
      }

      const delBtn = e.target.closest('[data-delete-song]');
      if (delBtn) {
        const id = delBtn.dataset.deleteSong;
        const target = this.songs.find((s) => s.id === id);
        if (confirm(`"${target?.songTitle || 'Bu şarkı'}" repertuardan silinsin mi?`)) {
          this.callbacks.onDeleteSong?.(id);
        }
        return;
      }

      if (e.target.closest('[data-export-json]')) {
        this.callbacks.onExportJson?.();
        return;
      }

      if (e.target.closest('[data-copy-json]')) {
        this.callbacks.onCopyJson?.();
        return;
      }

      if (e.target.closest('[data-open-paste-import]')) {
        this.callbacks.onOpenPasteImport?.(this.importMode);
      }
    });
  }
}
