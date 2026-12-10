import { STARTER_PRESETS } from '../data/starterPresets.js';
import { normalizeKozmos } from '../data/kozmosSpec.js';

const STORAGE_KEYS = {
  REPERTOIRE: 'kozmos_asistan_repertoire_v1',
  SETTINGS: 'kozmos_asistan_settings_v1',
  ACTIVE_ID: 'kozmos_asistan_active_id_v1',
};

export const DEFAULT_SETTINGS = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  searchWorkerUrl: '',
  delayMinMs: 40,
  delayMaxMs: 1000,
  autoWakeLock: true,
  tabFontSize: 14,
};

const DEPRECATED_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
]);

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    if (!merged.geminiModel || DEPRECATED_MODELS.has(merged.geminiModel)) {
      merged.geminiModel = DEFAULT_SETTINGS.geminiModel;
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const next = { ...loadSettings(), ...partial };
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
  return next;
}

export function sanitizeSong(song) {
  return {
    id: song.id || `song-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    songTitle: String(song.songTitle || 'İsimsiz Şarkı').trim(),
    artist: String(song.artist || 'Bilinmeyen Sanatçı').trim(),
    key: String(song.key || 'E Minör').trim(),
    rootNote: String(song.rootNote || 'E').trim(),
    scaleType: String(song.scaleType || 'minor_pentatonic').trim(),
    tuning: String(song.tuning || 'Standart (E A D G B E)').trim(),
    tuningId: String(song.tuningId || 'standard').trim(),
    bpm: Math.max(40, Math.min(240, Number(song.bpm) || 120)),
    timeSignature: String(song.timeSignature || '4/4').trim(),
    toneSummary: String(song.toneSummary || '').trim(),
    kozmos: normalizeKozmos(song.kozmos || {}),
    pacifica: {
      verse: {
        switchPos: Number(song.pacifica?.verse?.switchPos) || 4,
        volume: Number(song.pacifica?.verse?.volume) || 8,
        tone: Number(song.pacifica?.verse?.tone) || 8,
        tip: String(song.pacifica?.verse?.tip || 'Kıta için dengeli single/ara pozisyon.').trim(),
      },
      chorus: {
        switchPos: Number(song.pacifica?.chorus?.switchPos) || 1,
        volume: Number(song.pacifica?.chorus?.volume) || 10,
        tone: Number(song.pacifica?.chorus?.tone) || 8,
        tip: String(song.pacifica?.chorus?.tip || 'Nakaratta güçlü köprü pozisyonu.').trim(),
      },
      solo: {
        switchPos: Number(song.pacifica?.solo?.switchPos) || 1,
        volume: Number(song.pacifica?.solo?.volume) || 10,
        tone: Number(song.pacifica?.solo?.tone) || 7,
        tip: String(song.pacifica?.solo?.tip || 'Soloda sustain için köprü veya sıcak sap manyetiği.').trim(),
      },
    },
    chordProgression: Array.isArray(song.chordProgression)
      ? song.chordProgression.map((grp) => ({
          section: String(grp.section || 'Bölüm'),
          chords: Array.isArray(grp.chords) ? grp.chords.map(String) : [],
        }))
      : [],
    strummingPattern: {
      arrows: String(song.strummingPattern?.arrows || '↓  ↓  ↑  ↑  ↓  ↑'),
      counts: String(song.strummingPattern?.counts || '1  2  &  (3) &  4  &'),
      notes: String(song.strummingPattern?.notes || ''),
    },
    playTips: String(song.playTips || ''),
    userNotes: String(song.userNotes || ''),
    progressStatus: ['new', 'rhythm', 'solo', 'mastered'].includes(song.progressStatus)
      ? song.progressStatus
      : 'new',
    cleanSpeedPct: Math.max(40, Math.min(100, Number(song.cleanSpeedPct) || 75)),
    favorite: Boolean(song.favorite),
    updatedAt: song.updatedAt || new Date().toISOString(),
  };
}

export function loadRepertoire() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REPERTOIRE);
    if (!raw) {
      const initial = STARTER_PRESETS.map(sanitizeSong);
      saveRepertoire(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return STARTER_PRESETS.map(sanitizeSong);
    return parsed.map(sanitizeSong);
  } catch {
    return STARTER_PRESETS.map(sanitizeSong);
  }
}

export function saveRepertoire(list) {
  localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(list));
}

export function upsertSongInRepertoire(song) {
  const clean = sanitizeSong({ ...song, updatedAt: new Date().toISOString() });
  const list = loadRepertoire();
  const idx = list.findIndex((item) => item.id === clean.id);
  if (idx >= 0) {
    list[idx] = clean;
  } else {
    list.unshift(clean);
  }
  saveRepertoire(list);
  return { list, saved: clean };
}

export function deleteSongFromRepertoire(id) {
  const list = loadRepertoire().filter((item) => item.id !== id);
  saveRepertoire(list);
  return list;
}

export function loadActiveSongId() {
  return localStorage.getItem(STORAGE_KEYS.ACTIVE_ID) || '';
}

export function saveActiveSongId(id) {
  localStorage.setItem(STORAGE_KEYS.ACTIVE_ID, id || '');
}

export function buildBackupPayload() {
  const settings = loadSettings();
  // Exclude API key by default for safety when exporting backups
  const safeSettings = { ...settings, geminiApiKey: '' };
  return {
    app: 'kozmos-gitar-asistani',
    version: 1,
    exportedAt: new Date().toISOString(),
    repertoire: loadRepertoire(),
    settings: safeSettings,
  };
}

export function parseAndImportBackup(jsonString, mode = 'merge') {
  const parsed = JSON.parse(jsonString);
  const incomingList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.repertoire)
      ? parsed.repertoire
      : null;

  if (!incomingList) {
    throw new Error('Geçersiz yedek dosyası: "repertoire" listesi bulunamadı.');
  }

  const sanitizedIncoming = incomingList.map(sanitizeSong);
  let finalList;
  if (mode === 'replace') {
    finalList = sanitizedIncoming;
  } else {
    const existing = loadRepertoire();
    const map = new Map(existing.map((s) => [s.id, s]));
    for (const s of sanitizedIncoming) {
      map.set(s.id, s);
    }
    finalList = Array.from(map.values()).sort(
      (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
    );
  }

  saveRepertoire(finalList);
  if (parsed?.settings && typeof parsed.settings === 'object') {
    const current = loadSettings();
    saveSettings({
      ...parsed.settings,
      geminiApiKey: current.geminiApiKey, // preserve local API key
    });
  }

  return { count: sanitizedIncoming.length, total: finalList.length, list: finalList };
}
