import { QUICK_TWEAKS, applyLocalToneTweak, createDefaultKozmos, knobPercentToClock } from './data/kozmosSpec.js';
import { getChordVoicings, midiToFreq, pcToNoteName } from './modules/musicTheory.js';
import { audioEngine } from './modules/audioEngine.js';
import {
  loadSettings,
  saveSettings,
  loadRepertoire,
  upsertSongInRepertoire,
  deleteSongFromRepertoire,
  loadActiveSongId,
  saveActiveSongId,
  sanitizeSong,
  buildBackupPayload,
  parseAndImportBackup,
} from './modules/storage.js';
import {
  generateSongTone,
  refineToneWithAI,
  testGeminiConnection,
  testSearchWorker,
  listAvailableModels,
  DEFAULT_GEMINI_MODEL,
} from './modules/geminiService.js';
import { KozmosAmpView } from './modules/kozmosUI.js';
import { PlaySheetView } from './modules/playSheet.js';
import { TunerView } from './modules/tuner.js';
import { MetronomeAndTapView } from './modules/metronome.js';
import { FretboardHubView } from './modules/fretboardUI.js';
import { RepertoireView } from './modules/repertoireUI.js';
import { WakeLockManager } from './modules/wakeLock.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

class KozmosApp {
  constructor() {
    this.settings = loadSettings();
    this.repertoire = loadRepertoire();
    this.activeTab = 'tone';
    this.activeToolsSub = 'tuner';
    this.pendingPasteImportMode = 'merge';
    this.isGenerating = false;

    const savedActiveId = loadActiveSongId();
    this.currentSong =
      this.repertoire.find((s) => s.id === savedActiveId) || this.repertoire[0] || this._createBlankSongObj();

    this._initModules();
    this._bindGlobalUI();
    this._registerServiceWorker();
    this._syncAllViews();
    this._updateSettingsBadge();
  }

  _initModules() {
    this.wakeLock = new WakeLockManager(({ active, supported }) => {
      const btn = document.getElementById('wakelock-btn');
      const lbl = document.getElementById('wakelock-label');
      if (!btn || !lbl) return;
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
      lbl.textContent = !supported ? 'Destek Yok' : active ? 'Açık' : 'Ekran';
    });

    this.kozmosView = new KozmosAmpView(
      document.getElementById('kozmos-amp-container'),
      document.getElementById('pacifica-container'),
      {
        onChange: (kozmos, shouldPersist) => {
          this.currentSong.kozmos = kozmos;
          if (shouldPersist && this._isSongInRepertoire(this.currentSong.id)) {
            this._persistCurrentSong(false);
          }
        },
      }
    );
    this.kozmosView.setDelayCalibration(this.settings.delayMinMs, this.settings.delayMaxMs);

    this.playSheetView = new PlaySheetView(
      document.getElementById('playsheet-container'),
      document.getElementById('autoscroll-dock'),
      {
        onSendBpm: (bpm) => {
          this.metronomeView.setBpm(bpm, true);
          this.switchTab('tools', 'metronome');
          this.toast(`Metronom ${bpm} BPM olarak ayarlandı.`);
        },
        onOpenSolo: (rootNote, scaleType) => {
          this.fretboardView.openSoloForSong(rootNote, scaleType);
          this.switchTab('fretboard');
        },
        onOpenTuner: (tuningId) => {
          this.tunerView.setTuning(tuningId || 'standard');
          this.switchTab('tools', 'tuner');
        },
        onOpenChordDiagram: (symbol) => {
          this._openChordDiagramModal(symbol);
        },
        onFontSizeChange: (size) => {
          this.settings = saveSettings({ tabFontSize: size });
        },
        onNotesSave: (notes) => {
          this.currentSong.userNotes = notes;
          this._persistCurrentSong(false);
        },
        onChordsSave: (chords) => {
          this.currentSong.chordProgression = chords;
          this._persistCurrentSong(false);
          this.toast('Akor yürüyüşü güncellendi.');
        },
        onStrumSave: (strummingPattern) => {
          this.currentSong.strummingPattern = strummingPattern;
          this._persistCurrentSong(false);
          this.toast('Ritim kalıbı güncellendi.');
        },
        onBpmChange: (bpm, notify = false) => {
          this.currentSong.bpm = bpm;
          this.metronomeView.setBpm(bpm, true);
          this._renderToneBanner();
          if (this._isSongInRepertoire(this.currentSong.id)) {
            this._persistCurrentSong(false);
          }
          if (notify) this.toast(`Şarkı temposu ${bpm} BPM olarak güncellendi.`);
        },
      }
    );
    this.playSheetView.setTabFontSize(this.settings.tabFontSize);

    this.tunerView = new TunerView(document.getElementById('tools-tuner-pane'));

    this.metronomeView = new MetronomeAndTapView(
      document.getElementById('tools-metronome-pane'),
      document.getElementById('tools-tap-pane'),
      {
        onToast: (msg) => this.toast(msg),
        onApplyDelayTime: (pct, bpm) => {
          this.currentSong.kozmos.delay.time = pct;
          if (this.currentSong.kozmos.delay.level < 12) {
            this.currentSong.kozmos.delay.level = 25;
            this.currentSong.kozmos.delayLev = 25;
          }
          this.kozmosView.render(this.currentSong.kozmos, this.currentSong.pacifica);
          if (this._isSongInRepertoire(this.currentSong.id)) {
            this._persistCurrentSong(false);
          }
          this.toast(`Kozmos D.TIME → ${knobPercentToClock(pct)} (%${pct}) olarak uygulandı (${bpm} BPM).`);
        },
      }
    );
    this.metronomeView.setDelayCalibration(this.settings.delayMinMs, this.settings.delayMaxMs);
    this.metronomeView.setBpm(this.currentSong.bpm, true);

    this.fretboardView = new FretboardHubView(document.getElementById('fretboard-container'), {});

    this.repertoireView = new RepertoireView(document.getElementById('repertoire-container'), {
      onSelectSong: (id, targetTab) => {
        const found = this.repertoire.find((s) => s.id === id);
        if (!found) return;
        this.currentSong = JSON.parse(JSON.stringify(found));
        saveActiveSongId(found.id);
        this.metronomeView.setBpm(found.bpm, true);
        this._syncAllViews();
        this.switchTab(targetTab || 'tone');
        this.toast(`"${found.songTitle}" yüklendi.`);
      },
      onToggleFavorite: (id) => {
        const found = this.repertoire.find((s) => s.id === id);
        if (!found) return;
        found.favorite = !found.favorite;
        const { list } = upsertSongInRepertoire(found);
        this.repertoire = list;
        if (this.currentSong.id === id) this.currentSong.favorite = found.favorite;
        this.repertoireView.render(this.repertoire, this.currentSong.id);
      },
      onUpdateProgress: (id, patch) => {
        const found = this.repertoire.find((s) => s.id === id);
        if (!found) return;
        Object.assign(found, patch);
        const { list } = upsertSongInRepertoire(found);
        this.repertoire = list;
        if (this.currentSong.id === id) Object.assign(this.currentSong, patch);
        this.repertoireView.render(this.repertoire, this.currentSong.id);
      },
      onPracticeBpm: (bpm) => {
        this.metronomeView.setBpm(bpm, true);
        this.switchTab('tools', 'metronome');
        this.toast(`Çalışma hızı metronoma aktarıldı: ${bpm} BPM`);
      },
      onDeleteSong: (id) => {
        this.repertoire = deleteSongFromRepertoire(id);
        if (this.currentSong.id === id) {
          this.currentSong = this.repertoire[0] || this._createBlankSongObj();
          saveActiveSongId(this.currentSong.id);
        }
        this._syncAllViews();
        this.toast('Şarkı repertuardan silindi.');
      },
      onCreateBlankSong: () => {
        const title = prompt('Yeni şarkı adı:', 'Yeni Şarkı');
        if (!title) return;
        const artist = prompt('Sanatçı adı:', 'Kişisel Çalışma') || 'Kişisel Çalışma';
        const blank = this._createBlankSongObj(title, artist);
        const { list, saved } = upsertSongInRepertoire(blank);
        this.repertoire = list;
        this.currentSong = saved;
        saveActiveSongId(saved.id);
        this._syncAllViews();
        this.switchTab('tone');
        this.toast(`"${saved.songTitle}" oluşturuldu.`);
      },
      onExportJson: () => this._exportBackupFile(),
      onCopyJson: () => this._copyBackupToClipboard(),
      onImportJson: (text, mode) => this._handleImportJson(text, mode),
      onOpenPasteImport: (mode) => {
        this.pendingPasteImportMode = mode;
        const ta = document.getElementById('paste-import-textarea');
        if (ta) ta.value = '';
        this._openModal('paste-import-modal');
      },
    });
  }

  _createBlankSongObj(title = 'Yeni Ton', artist = 'Kişisel Preset') {
    return sanitizeSong({
      id: `song-${Date.now()}`,
      songTitle: title,
      artist,
      key: 'E Minör',
      rootNote: 'E',
      scaleType: 'minor_pentatonic',
      tuning: 'Standart (E A D G B E)',
      tuningId: 'standard',
      bpm: 120,
      timeSignature: '4/4',
      toneSummary: 'Kendi Kozmos amfi ayarlarınla şekillendirebileceğin başlangıç tonu.',
      kozmos: createDefaultKozmos(),
    });
  }

  _isSongInRepertoire(id) {
    return this.repertoire.some((s) => s.id === id);
  }

  _persistCurrentSong(showToast = true) {
    const { list, saved } = upsertSongInRepertoire(this.currentSong);
    this.repertoire = list;
    this.currentSong = saved;
    saveActiveSongId(saved.id);
    this.repertoireView.render(this.repertoire, this.currentSong.id);
    if (showToast) this.toast(`"${saved.songTitle}" repertuara kaydedildi.`);
  }

  _syncAllViews() {
    const hdr = document.getElementById('header-active-song');
    if (hdr) {
      hdr.textContent = `${this.currentSong.artist} · ${this.currentSong.songTitle}`;
    }

    this._renderToneBanner();
    this._renderQuickTweaks();
    this.kozmosView.render(this.currentSong.kozmos, this.currentSong.pacifica);
    this.playSheetView.render(this.currentSong);
    this.fretboardView.setSongContext(this.currentSong);
    this.repertoireView.render(this.repertoire, this.currentSong.id);
  }

  _renderToneBanner() {
    const el = document.getElementById('tone-song-banner');
    if (!el) return;
    const s = this.currentSong;
    const saved = this._isSongInRepertoire(s.id);
    el.innerHTML = `
      <div class="tone-banner-top">
        <div>
          <div class="eyebrow">${saved ? 'REPERTUARDA KAYITLI' : 'YENİ ÜRETİLEN TON'}</div>
          <h3 class="tone-banner-title">${escapeHtml(s.songTitle)}</h3>
          <div class="tone-banner-artist">${escapeHtml(s.artist)}</div>
        </div>
        <button type="button" class="pill-action" data-go-playsheet>Çalım &amp; Akor →</button>
      </div>
      <div class="meta-badges compact">
        <span class="badge accent">${escapeHtml(s.key)}</span>
        <span class="badge">${s.bpm} BPM</span>
        <span class="badge">${escapeHtml(s.kozmos.ampMode)} · Gain %${s.kozmos.gain}</span>
        ${
          s._webVerified
            ? `<span class="badge verified">Web Doğrulamalı${s._webSources?.length ? ` · ${escapeHtml(s._webSources[0])}` : ''}</span>`
            : ''
        }
      </div>
      ${s.toneSummary ? `<p class="body-note" style="margin-top:8px;">${escapeHtml(s.toneSummary)}</p>` : ''}
    `;
  }

  _renderQuickTweaks() {
    const pillsEl = document.getElementById('quick-tweak-pills');
    const indEl = document.getElementById('tweak-mode-indicator');
    if (indEl) {
      indEl.textContent = this.settings.geminiApiKey ? 'Gemini AI Aktif' : 'Hızlı Yerel Mod';
    }
    if (!pillsEl) return;
    pillsEl.innerHTML = QUICK_TWEAKS.map(
      (tw) => `<button type="button" class="tweak-pill" data-quick-tweak="${tw.id}">${tw.label}</button>`
    ).join('');
  }

  _updateSettingsBadge() {
    const badge = document.getElementById('api-status-badge');
    if (!badge) return;
    const hasKey = Boolean(this.settings.geminiApiKey?.trim());
    badge.textContent = hasKey ? 'Gemini Hazır' : 'API Anahtarı Gir';
    badge.classList.toggle('is-ready', hasKey);
  }

  switchTab(tab, toolsSub = null) {
    // Stop auto-scroll, strum preview & mic cleanly when leaving tabs
    if (this.activeTab === 'play' && tab !== 'play') {
      this.playSheetView.stopAutoScroll();
      this.playSheetView.stopStrumPreview();
    }
    if (this.activeTab === 'tools' && tab !== 'tools' && this.tunerView.isListening) {
      this.tunerView.stop();
    }

    this.activeTab = tab;

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.tabPanel === tab);
    });
    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === tab);
    });

    const dock = document.getElementById('autoscroll-dock');
    if (dock) dock.hidden = tab !== 'play';

    if (tab === 'tools' && toolsSub) {
      this.switchToolsSub(toolsSub);
    }

    window.scrollTo(0, 0);
  }

  switchToolsSub(sub) {
    if (this.activeToolsSub === 'tuner' && sub !== 'tuner' && this.tunerView.isListening) {
      this.tunerView.stop();
    }
    this.activeToolsSub = sub;
    document.querySelectorAll('#tools-subtab-bar [data-tools-sub]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.toolsSub === sub);
    });
    document.getElementById('tools-tuner-pane').hidden = sub !== 'tuner';
    document.getElementById('tools-metronome-pane').hidden = sub !== 'metronome';
    document.getElementById('tools-tap-pane').hidden = sub !== 'tap';
  }

  _bindGlobalUI() {
    // Bottom Navigation
    document.querySelector('.bottom-nav').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-nav]');
      if (!btn) return;
      this.switchTab(btn.dataset.nav);
    });

    // Tools Sub-tabs
    document.getElementById('tools-subtab-bar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tools-sub]');
      if (!btn) return;
      this.switchToolsSub(btn.dataset.toolsSub);
    });

    // Wake Lock Toggle
    document.getElementById('wakelock-btn').addEventListener('click', async () => {
      if (!this.wakeLock.supported) {
        this.toast('Bu tarayıcı Wake Lock desteklemiyor (iOS 16.4+ Safari gerekir).');
        return;
      }
      const active = await this.wakeLock.toggle();
      this.toast(active ? 'Ekran çalarken açık kalacak.' : 'Ekran kilidi normale döndü.');
    });

    // API status badge shortcut -> open settings
    document.getElementById('api-status-badge').addEventListener('click', () => this._openSettings());
    document.getElementById('open-settings-btn').addEventListener('click', () => this._openSettings());

    // Tone Banner -> Play sheet button
    document.getElementById('tone-song-banner').addEventListener('click', (e) => {
      if (e.target.closest('[data-go-playsheet]')) {
        this.switchTab('play');
      }
    });

    // AI Tone Generation Form
    document.getElementById('tone-search-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.isGenerating) return;
      const queryInput = document.getElementById('tone-query-input');
      const extraInput = document.getElementById('tone-extra-input');
      const query = queryInput.value.trim();
      if (!query) return;

      if (!this.settings.geminiApiKey?.trim()) {
        this.toast('Önce Ayarlar’dan Gemini API anahtarını gir.');
        this._openSettings();
        return;
      }

      const btn = document.getElementById('generate-tone-btn');
      this.isGenerating = true;
      btn.disabled = true;
      btn.textContent = 'Ton Hesaplanıyor...';

      try {
        const result = await generateSongTone({
          apiKey: this.settings.geminiApiKey,
          model: this.settings.geminiModel,
          query,
          extraContext: extraInput.value.trim(),
          searchWorkerUrl: this.settings.searchWorkerUrl,
        });

        if (result._usedModel && result._usedModel !== this.settings.geminiModel) {
          this.settings = saveSettings({ geminiModel: result._usedModel });
        }

        this.currentSong = sanitizeSong({
          ...result,
          id: `song-${Date.now()}`,
          userNotes: result._autoChordSheet || result.userNotes || '',
          progressStatus: 'new',
          cleanSpeedPct: 75,
        });
        this.currentSong._webVerified = Boolean(result._webVerified);
        this.currentSong._webSources = result._webSources || [];
        this.metronomeView.setBpm(this.currentSong.bpm, true);
        this._hideTweakFeedback();
        this._syncAllViews();
        const verifyNote = result._webVerified
          ? ` (${(result._webSources || ['Web'])[0]} doğrulamalı)`
          : result._workerWarning
            ? ` (Uyarı: Web araması çalışmadı - ${result._workerWarning})`
            : '';
        this.toast(`"${this.currentSong.songTitle}" hazır${verifyNote}! Beğendiysen Kaydet’e dokun.`);
      } catch (err) {
        this.toast(err.message || 'Ton üretilirken bir hata oluştu.', true);
      } finally {
        this.isGenerating = false;
        btn.disabled = false;
        btn.textContent = 'Ton & Çalım Üret';
      }
    });

    // Save current song button
    document.getElementById('save-current-song-btn').addEventListener('click', () => {
      this._persistCurrentSong(true);
      this._renderToneBanner();
    });

    // Quick Tone Tweaks
    document.getElementById('quick-tweak-pills').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-quick-tweak]');
      if (!btn || this.isGenerating) return;
      const tweak = QUICK_TWEAKS.find((t) => t.id === btn.dataset.quickTweak);
      if (!tweak) return;

      await this._runToneRefinement(tweak.prompt, tweak.id, btn);
    });

    // Custom Free-text Tweak Form
    document.getElementById('custom-tweak-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.isGenerating) return;
      const input = document.getElementById('custom-tweak-input');
      const feedback = input.value.trim();
      if (!feedback) return;

      if (!this.settings.geminiApiKey?.trim()) {
        this.toast('Özel metinle ince ayar için Gemini API anahtarı gerekir. Üstteki hazır düğmeleri çevrimdışı da kullanabilirsin.');
        return;
      }

      const btn = document.getElementById('custom-tweak-btn');
      await this._runToneRefinement(feedback, null, btn);
      input.value = '';
    });

    // Settings Modal controls
    document.getElementById('toggle-key-vis').addEventListener('click', () => {
      const input = document.getElementById('setting-api-key');
      const btn = document.getElementById('toggle-key-vis');
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Göster' : 'Gizle';
    });

    document.getElementById('save-settings-btn').addEventListener('click', () => {
      const apiKey = document.getElementById('setting-api-key').value.trim();
      const model = document.getElementById('setting-model').value;
      const searchWorkerUrl = document.getElementById('setting-worker-url').value.trim();
      const delayMinMs = Math.max(10, Number(document.getElementById('setting-delay-min').value) || 40);
      const delayMaxMs = Math.max(delayMinMs + 100, Number(document.getElementById('setting-delay-max').value) || 1000);

      this.settings = saveSettings({
        geminiApiKey: apiKey,
        geminiModel: model,
        searchWorkerUrl,
        delayMinMs,
        delayMaxMs,
      });

      this.kozmosView.setDelayCalibration(delayMinMs, delayMaxMs);
      this.metronomeView.setDelayCalibration(delayMinMs, delayMaxMs);
      this._updateSettingsBadge();
      this._renderQuickTweaks();
      this.kozmosView.render(this.currentSong.kozmos, this.currentSong.pacifica);
      this._closeModal('settings-modal');
      this.toast('Ayarlar cihazına kaydedildi.');
    });

    document.getElementById('test-worker-btn').addEventListener('click', async () => {
      const url = document.getElementById('setting-worker-url').value.trim();
      const btn = document.getElementById('test-worker-btn');
      btn.disabled = true;
      btn.textContent = '...';
      try {
        const res = await testSearchWorker(url);
        if (res.ok && res.chars > 0) {
          this.toast(`Worker aktif! (${res.engine} · ${res.sourcesCount} kaynak, ${res.chars} karakter çekildi)`);
        } else {
          this.toast('Worker erişilebilir ama test araması boş döndü. Tavily anahtarı eklemeyi düşünebilirsin.');
        }
      } catch (err) {
        this.toast(err.message || 'Worker bağlantı hatası.', true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Test';
      }
    });

    document.getElementById('refresh-models-btn').addEventListener('click', async () => {
      const apiKey = document.getElementById('setting-api-key').value.trim();
      const btn = document.getElementById('refresh-models-btn');
      btn.disabled = true;
      btn.textContent = '...';
      try {
        const models = await listAvailableModels(apiKey);
        if (!models.length) {
          this.toast('Hesabında kullanılabilir metin modeli bulunamadı.', true);
        } else {
          this._populateModelSelect(models, document.getElementById('setting-model').value);
          this.toast(`${models.length} güncel Gemini modeli listelendi.`);
        }
      } catch (err) {
        this.toast(err.message || 'Modeller alınamadı.', true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Yenile';
      }
    });

    document.getElementById('test-api-btn').addEventListener('click', async () => {
      const apiKey = document.getElementById('setting-api-key').value.trim();
      const modelSel = document.getElementById('setting-model');
      const model = modelSel.value;
      const btn = document.getElementById('test-api-btn');
      btn.disabled = true;
      btn.textContent = 'Test Ediliyor...';
      try {
        const res = await testGeminiConnection({ apiKey, model });
        if (res.availableModels?.length) {
          this._populateModelSelect(res.availableModels, res.switchedModel || model);
        }
        if (res.switchedModel) {
          this.settings = saveSettings({ geminiApiKey: apiKey, geminiModel: res.switchedModel });
          this.toast(`Bağlantı başarılı! Güncel model seçildi: ${res.switchedModel}`);
        } else {
          this.toast('Gemini API bağlantısı başarılı!');
        }
      } catch (err) {
        this.toast(err.message || 'Bağlantı başarısız.', true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Bağlantıyı Test Et';
      }
    });

    // Force-clear SW cache & reload latest version
    document.getElementById('force-update-btn')?.addEventListener('click', async () => {
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch {
        // ignore
      }
      location.reload();
    });

    // Paste import confirm
    document.getElementById('confirm-paste-import-btn').addEventListener('click', () => {
      const text = document.getElementById('paste-import-textarea').value.trim();
      if (!text) return;
      this._handleImportJson(text, this.pendingPasteImportMode);
      this._closeModal('paste-import-modal');
    });

    // Chord Diagram Modal interactions
    document.getElementById('chord-diagram-body').addEventListener('click', (e) => {
      if (!this._activeChordData) return;
      const posBtn = e.target.closest('[data-chord-pos-idx]');
      if (posBtn) {
        this._activeChordIdx = Number(posBtn.dataset.chordPosIdx) || 0;
        this._renderChordDiagramBody();
        this._strumActiveChordVoicing();
        return;
      }
      if (e.target.closest('[data-chord-modal-strum]')) {
        this._strumActiveChordVoicing();
        return;
      }
      if (e.target.closest('[data-chord-modal-fretboard]')) {
        const v = this._activeChordData.voicings[this._activeChordIdx];
        if (v) {
          this.fretboardView.openChordShape(v.frets);
          this._closeModal('chord-diagram-modal');
          this.switchTab('fretboard');
        }
      }
    });

    // Close modals on backdrop or X click
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop || e.target.closest('[data-close-modal]')) {
          backdrop.hidden = true;
        }
      });
    });
  }

  async _runToneRefinement(promptText, localTweakId, triggerBtn) {
    const hasKey = Boolean(this.settings.geminiApiKey?.trim());

    if (!hasKey && localTweakId) {
      const { kozmos, note } = applyLocalToneTweak(this.currentSong.kozmos, localTweakId);
      this.currentSong.kozmos = kozmos;
      this._showTweakFeedback(note);
      this.kozmosView.render(this.currentSong.kozmos, this.currentSong.pacifica);
      this._renderToneBanner();
      if (this._isSongInRepertoire(this.currentSong.id)) this._persistCurrentSong(false);
      this.toast('Hızlı yerel ince ayar uygulandı.');
      return;
    }

    this.isGenerating = true;
    const origText = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = '...';
    }

    try {
      const refined = await refineToneWithAI({
        apiKey: this.settings.geminiApiKey,
        model: this.settings.geminiModel,
        currentSong: this.currentSong,
        feedback: promptText,
      });
      if (refined._usedModel && refined._usedModel !== this.settings.geminiModel) {
        this.settings = saveSettings({ geminiModel: refined._usedModel });
      }
      this.currentSong.kozmos = refined.kozmos;
      if (refined.pacifica) this.currentSong.pacifica = refined.pacifica;
      this._showTweakFeedback(refined.changeSummary);
      this.kozmosView.render(this.currentSong.kozmos, this.currentSong.pacifica);
      this._renderToneBanner();
      if (this._isSongInRepertoire(this.currentSong.id)) this._persistCurrentSong(false);
      this.toast('Gemini ince ayarı uygulandı!');
    } catch (err) {
      // Graceful fallback to local tweak if network fails during quick pill tap
      if (localTweakId) {
        const { kozmos, note } = applyLocalToneTweak(this.currentSong.kozmos, localTweakId);
        this.currentSong.kozmos = kozmos;
        this._showTweakFeedback(`${note} (Çevrimdışı yerel ayar uygulandı)`);
        this.kozmosView.render(this.currentSong.kozmos, this.currentSong.pacifica);
        this._renderToneBanner();
        this.toast('AI’a ulaşılamadı, yerel ince ayar uygulandı.');
      } else {
        this.toast(err.message || 'İnce ayar yapılamadı.', true);
      }
    } finally {
      this.isGenerating = false;
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = origText;
      }
    }
  }

  _showTweakFeedback(msg) {
    const el = document.getElementById('tweak-feedback-note');
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
  }

  _hideTweakFeedback() {
    const el = document.getElementById('tweak-feedback-note');
    if (el) el.hidden = true;
  }

  _populateModelSelect(models, preferredId) {
    const sel = document.getElementById('setting-model');
    if (!sel || !models.length) return;
    sel.innerHTML = models
      .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.id)}</option>`)
      .join('');
    const hasPref = models.some((m) => m.id === preferredId);
    sel.value = hasPref ? preferredId : models[0].id;
  }

  _openSettings() {
    document.getElementById('setting-api-key').value = this.settings.geminiApiKey || '';
    const modelSel = document.getElementById('setting-model');
    const savedModel = this.settings.geminiModel || DEFAULT_GEMINI_MODEL;
    if (!Array.from(modelSel.options).some((o) => o.value === savedModel)) {
      const opt = document.createElement('option');
      opt.value = savedModel;
      opt.textContent = savedModel;
      modelSel.prepend(opt);
    }
    modelSel.value = savedModel;
    document.getElementById('setting-worker-url').value = this.settings.searchWorkerUrl || '';
    document.getElementById('setting-delay-min').value = this.settings.delayMinMs;
    document.getElementById('setting-delay-max').value = this.settings.delayMaxMs;
    this._openModal('settings-modal');
  }

  _openChordDiagramModal(symbol) {
    const data = getChordVoicings(symbol);
    if (!data || !data.voicings.length) {
      this.toast(`"${symbol}" akoru için basım diyagramı oluşturulamadı.`, true);
      return;
    }
    this._activeChordData = data;
    this._activeChordIdx = 0;
    const titleEl = document.getElementById('chord-modal-title');
    if (titleEl) titleEl.textContent = `${data.symbol} · ${data.turkishName}`;
    this._renderChordDiagramBody();
    this._openModal('chord-diagram-modal');
    this._strumActiveChordVoicing();
  }

  _strumActiveChordVoicing() {
    const v = this._activeChordData?.voicings?.[this._activeChordIdx];
    if (!v) return;
    const openMidis = [40, 45, 50, 55, 59, 64];
    const freqs = [];
    v.frets.forEach((f, sIdx) => {
      if (f >= 0) freqs.push(midiToFreq(openMidis[sIdx] + f));
    });
    audioEngine.strumChord(freqs, 0.045);
  }

  _renderChordDiagramBody() {
    const body = document.getElementById('chord-diagram-body');
    const data = this._activeChordData;
    if (!body || !data) return;

    const voicing = data.voicings[this._activeChordIdx] || data.voicings[0];
    const svg = this._buildChordDiagramSvg(voicing);

    body.innerHTML = `
      <div class="chord-modal-pills">
        ${data.voicings
          .map(
            (v, idx) => `
          <button type="button" class="mini-chip ${idx === this._activeChordIdx ? 'is-active' : ''}" data-chord-pos-idx="${idx}">
            ${escapeHtml(v.label)}
          </button>`
          )
          .join('')}
      </div>

      <div class="chord-diagram-stage">
        ${svg}
      </div>

      <div class="chord-modal-notes">
        <span class="muted">Notalar:</span>
        <strong>${data.notes.join(' · ')}</strong>
      </div>

      <div class="dual-btn-row" style="margin-top:12px;">
        <button type="button" class="primary-btn" data-chord-modal-strum>Sesi Dinle</button>
        <button type="button" class="secondary-btn" data-chord-modal-fretboard>Klavyede İncele</button>
      </div>
    `;
  }

  _buildChordDiagramSvg(voicing) {
    const frets = voicing.frets; // [E6, A5, D4, G3, B2, e1]
    const openMidis = [40, 45, 50, 55, 59, 64];
    const stringLabels = ['E', 'A', 'D', 'G', 'B', 'e'];
    const fretted = frets.filter((f) => f > 0);
    const minFret = fretted.length ? Math.min(...fretted) : 1;
    const maxFret = fretted.length ? Math.max(...fretted) : 4;
    const baseFret = maxFret <= 4 ? 1 : minFret;
    const isNut = baseFret === 1;

    const leftX = 48;
    const topY = 34;
    const strGap = 32;
    const fretGap = 36;
    const numFrets = 5;
    const gridW = strGap * 5;
    const gridH = fretGap * numFrets;

    let lines = '';
    // Horizontal fret lines
    for (let r = 0; r <= numFrets; r++) {
      const y = topY + r * fretGap;
      const strokeW = r === 0 && isNut ? 6 : 1.5;
      const strokeC = r === 0 && isNut ? '#e7d7b8' : '#4a5263';
      lines += `<line x1="${leftX}" y1="${y}" x2="${leftX + gridW}" y2="${y}" stroke="${strokeC}" stroke-width="${strokeW}" stroke-linecap="round"/>`;
    }

    // Vertical string lines (thick low E to thin high e)
    for (let s = 0; s < 6; s++) {
      const x = leftX + s * strGap;
      const sw = 2.6 - s * 0.28;
      lines += `<line x1="${x}" y1="${topY}" x2="${x}" y2="${topY + gridH}" stroke="#9ca3af" stroke-width="${sw.toFixed(2)}"/>`;
      lines += `<text x="${x}" y="${topY + gridH + 22}" text-anchor="middle" fill="#9aa4b6" font-size="12" font-weight="700">${stringLabels[s]}</text>`;
    }

    // Base fret label if moved up neck
    let baseLabel = '';
    if (!isNut) {
      baseLabel = `<text x="${leftX - 14}" y="${topY + fretGap * 0.62}" text-anchor="end" fill="#d9b87a" font-size="13" font-weight="800">${baseFret}p</text>`;
    }

    // Optional barre bar
    let barreSvg = '';
    if (voicing.barre && voicing.barre.fret >= baseFret && voicing.barre.fret < baseFret + numFrets) {
      const row = voicing.barre.fret - baseFret;
      const cy = topY + row * fretGap + fretGap * 0.5;
      const x1 = leftX + voicing.barre.from * strGap;
      const x2 = leftX + voicing.barre.to * strGap;
      barreSvg = `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="#22c55e" stroke-width="18" stroke-linecap="round" opacity="0.45"/>`;
    }

    // Open / muted top indicators + finger dots
    let markers = '';
    for (let s = 0; s < 6; s++) {
      const f = frets[s];
      const x = leftX + s * strGap;
      if (f < 0) {
        markers += `<text x="${x}" y="${topY - 12}" text-anchor="middle" fill="#f87171" font-size="15" font-weight="800">×</text>`;
      } else if (f === 0) {
        markers += `<circle cx="${x}" cy="${topY - 17}" r="6" fill="none" stroke="#22c55e" stroke-width="2.2"/>`;
      } else {
        const row = f - baseFret;
        if (row >= 0 && row < numFrets) {
          const cy = topY + row * fretGap + fretGap * 0.5;
          const noteName = pcToNoteName((openMidis[s] + f) % 12);
          const isBass = frets.findIndex((val) => val >= 0) === s;
          const fill = isBass ? '#f59e0b' : '#22c55e';
          const textColor = isBass ? '#1a1203' : '#05200e';
          markers += `
            <circle cx="${x}" cy="${cy}" r="11.5" fill="${fill}" stroke="#0d0f13" stroke-width="1.5"/>
            <text x="${x}" y="${cy + 3.8}" text-anchor="middle" fill="${textColor}" font-size="9.5" font-weight="800">${noteName}</text>
          `;
        }
      }
    }

    return `
      <svg viewBox="0 0 250 250" class="chord-diagram-svg" role="img" aria-label="${escapeHtml(voicing.label)}">
        ${lines}
        ${baseLabel}
        ${barreSvg}
        ${markers}
      </svg>
    `;
  }

  _openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  _closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  _exportBackupFile() {
    const payload = buildBackupPayload();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kozmos-repertuar-yedek-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.toast('JSON yedek dosyası indirildi.');
  }

  async _copyBackupToClipboard() {
    const payload = buildBackupPayload();
    const json = JSON.stringify(payload, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      this.toast('Yedek metni panoya kopyalandı.');
    } catch {
      this.toast('Panoya kopyalanamadı. "JSON Yedek İndir" düğmesini kullanabilirsin.', true);
    }
  }

  _handleImportJson(text, mode) {
    try {
      const res = parseAndImportBackup(text, mode);
      this.repertoire = res.list;
      this.settings = loadSettings();
      if (!this.repertoire.some((s) => s.id === this.currentSong.id) && this.repertoire.length) {
        this.currentSong = this.repertoire[0];
        saveActiveSongId(this.currentSong.id);
      }
      this._syncAllViews();
      this.toast(`${res.count} şarkı içe aktarıldı (Toplam: ${res.total}).`);
    } catch (err) {
      this.toast(err.message || 'Yedek dosyası okunamadı.', true);
    }
  }

  toast(message, isError = false) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('is-error', isError);
    el.classList.add('is-visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.classList.remove('is-visible');
    }, isError ? 4200 : 2800);
  }

  _registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__kozmosApp = new KozmosApp();
});
