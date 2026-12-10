/**
 * Music Theory Engine:
 * - Note / MIDI / Frequency math
 * - Reverse Chord Finder (pitch-class & inversion analysis)
 * - Scale / Solo Map generator with 5 playable fretboard positions (CAGED/Box zones)
 */

export const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTE_NAMES_DISPLAY = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const NOTE_NAMES_TR = {
  C: 'Do',
  'C#': 'Do#',
  Db: 'Reb',
  D: 'Re',
  'D#': 'Re#',
  Eb: 'Mib',
  E: 'Mi',
  F: 'Fa',
  'F#': 'Fa#',
  Gb: 'Solb',
  G: 'Sol',
  'G#': 'Sol#',
  Ab: 'Lab',
  A: 'La',
  'A#': 'La#',
  Bb: 'Sib',
  B: 'Si',
};

const NOTE_TO_PC = {
  C: 0, 'B#': 0,
  'C#': 1, Db: 1,
  D: 2,
  'D#': 3, Eb: 3,
  E: 4, Fb: 4,
  F: 5, 'E#': 5,
  'F#': 6, Gb: 6,
  G: 7,
  'G#': 8, Ab: 8,
  A: 9,
  'A#': 10, Bb: 10,
  B: 11, Cb: 11,
};

export const INTERVAL_LABELS = {
  0: 'R',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: 'b5',
  7: '5',
  8: '#5',
  9: '6',
  10: 'b7',
  11: '7',
};

export function noteNameToPc(name) {
  if (!name) return 0;
  const cleaned = String(name).trim().replace(/♭/g, 'b').replace(/♯/g, '#');
  const match = cleaned.match(/^([A-Ga-g][#b]?)/);
  if (!match) return 0;
  const key = match[1][0].toUpperCase() + (match[1][1] || '');
  return NOTE_TO_PC[key] ?? 0;
}

export function pcToNoteName(pc, preferFlat = false) {
  const n = ((pc % 12) + 12) % 12;
  return preferFlat ? NOTE_NAMES_DISPLAY[n] : NOTE_NAMES_SHARP[n];
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidiFloat(freq) {
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToNoteLabel(midi) {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_SHARP[pc]}${octave}`;
}

// =========================================================================
// REVERSE CHORD FINDER ENGINE
// =========================================================================

const CHORD_PATTERNS = [
  // Power & Triads
  { suffix: '5', tr: 'Power Akor (5)', intervals: [0, 7], priority: 95 },
  { suffix: '', tr: 'Majör', intervals: [0, 4, 7], priority: 100 },
  { suffix: 'm', tr: 'Minör', intervals: [0, 3, 7], priority: 100 },
  { suffix: 'sus2', tr: 'Sus2', intervals: [0, 2, 7], priority: 88 },
  { suffix: 'sus4', tr: 'Sus4', intervals: [0, 5, 7], priority: 88 },
  { suffix: 'dim', tr: 'Eksik (Dim)', intervals: [0, 3, 6], priority: 85 },
  { suffix: 'aug', tr: 'Artık (Aug)', intervals: [0, 4, 8], priority: 84 },
  // 6th & 7th
  { suffix: '7', tr: 'Dominant 7', intervals: [0, 4, 7, 10], optional: [7], priority: 96 },
  { suffix: 'maj7', tr: 'Majör 7', intervals: [0, 4, 7, 11], optional: [7], priority: 95 },
  { suffix: 'm7', tr: 'Minör 7', intervals: [0, 3, 7, 10], optional: [7], priority: 96 },
  { suffix: 'm(maj7)', tr: 'Minör Majör 7', intervals: [0, 3, 7, 11], optional: [7], priority: 80 },
  { suffix: '6', tr: 'Majör 6', intervals: [0, 4, 7, 9], optional: [7], priority: 86 },
  { suffix: 'm6', tr: 'Minör 6', intervals: [0, 3, 7, 9], optional: [7], priority: 86 },
  { suffix: 'm7b5', tr: 'Yarı Eksik (m7b5)', intervals: [0, 3, 6, 10], priority: 88 },
  { suffix: 'dim7', tr: 'Eksik 7 (Dim7)', intervals: [0, 3, 6, 9], priority: 87 },
  { suffix: '7sus4', tr: '7 Sus4', intervals: [0, 5, 7, 10], optional: [7], priority: 84 },
  // Add & Extended
  { suffix: 'add9', tr: 'Add9', intervals: [0, 2, 4, 7], optional: [7], priority: 90 },
  { suffix: 'm(add9)', tr: 'Minör Add9', intervals: [0, 2, 3, 7], optional: [7], priority: 90 },
  { suffix: '9', tr: 'Dominant 9', intervals: [0, 2, 4, 7, 10], optional: [7], priority: 89 },
  { suffix: 'maj9', tr: 'Majör 9', intervals: [0, 2, 4, 7, 11], optional: [7], priority: 88 },
  { suffix: 'm9', tr: 'Minör 9', intervals: [0, 2, 3, 7, 10], optional: [7], priority: 89 },
  { suffix: '6/9', tr: '6/9', intervals: [0, 2, 4, 7, 9], optional: [7], priority: 82 },
  { suffix: '7#9', tr: '7#9 (Hendrix)', intervals: [0, 3, 4, 7, 10], optional: [7], priority: 86 },
  { suffix: '7b9', tr: '7b9', intervals: [0, 1, 4, 7, 10], optional: [7], priority: 82 },
  { suffix: '11', tr: '11', intervals: [0, 2, 4, 5, 7, 10], optional: [2, 4, 7], priority: 76 },
  { suffix: 'm11', tr: 'Minör 11', intervals: [0, 2, 3, 5, 7, 10], optional: [2, 7], priority: 80 },
  { suffix: '13', tr: '13', intervals: [0, 2, 4, 7, 9, 10], optional: [2, 7], priority: 78 },
  // Dyads (2-note partial voicings when user clicks only 2 notes)
  { suffix: ' (Majör 3lü)', tr: 'Majör 3’lü aralık', intervals: [0, 4], priority: 40 },
  { suffix: 'm (Minör 3lü)', tr: 'Minör 3’lü aralık', intervals: [0, 3], priority: 40 },
];

/**
 * Identifies chord(s) from an array of played MIDI note numbers.
 */
export function identifyChordFromMidis(midis) {
  if (!midis || midis.length === 0) {
    return { primary: null, alternatives: [], notes: [] };
  }

  const sortedMidis = [...midis].sort((a, b) => a - b);
  const bassMidi = sortedMidis[0];
  const bassPc = ((bassMidi % 12) + 12) % 12;

  const uniquePcs = [];
  for (const m of sortedMidis) {
    const pc = ((m % 12) + 12) % 12;
    if (!uniquePcs.includes(pc)) uniquePcs.push(pc);
  }

  const noteList = uniquePcs.map((pc) => ({
    pc,
    name: pcToNoteName(pc),
    trName: NOTE_NAMES_TR[pcToNoteName(pc)] || pcToNoteName(pc),
  }));

  if (uniquePcs.length === 1) {
    const n = pcToNoteName(uniquePcs[0]);
    return {
      primary: {
        symbol: n,
        turkishName: `${NOTE_NAMES_TR[n] || n} (Tek Nota / Oktav)`,
        rootPc: uniquePcs[0],
        bassPc,
        intervals: [{ note: n, interval: 'R' }],
      },
      alternatives: [],
      notes: noteList,
    };
  }

  const candidates = [];

  for (const rootPc of uniquePcs) {
    const relSet = new Set(uniquePcs.map((pc) => (pc - rootPc + 12) % 12));

    for (const pat of CHORD_PATTERNS) {
      const optional = new Set(pat.optional || []);
      const required = pat.intervals.filter((iv) => !optional.has(iv));
      const allowed = new Set(pat.intervals);

      // Every played note must belong to the pattern
      let allPlayedInPattern = true;
      for (const iv of relSet) {
        if (!allowed.has(iv)) {
          allPlayedInPattern = false;
          break;
        }
      }
      if (!allPlayedInPattern) continue;

      // Every required interval must be present
      let allRequiredPresent = true;
      for (const iv of required) {
        if (!relSet.has(iv)) {
          allRequiredPresent = false;
          break;
        }
      }
      if (!allRequiredPresent) continue;

      const isRootInBass = rootPc === bassPc;
      const missingOptionalCount = pat.intervals.filter((iv) => !relSet.has(iv)).length;

      // Scoring: exact root-in-bass full chord > root-in-bass omitted 5th > slash inversion
      let score = pat.priority;
      if (isRootInBass) score += 32;
      score -= missingOptionalCount * 9;
      if (relSet.size === pat.intervals.length) score += 8;

      const rootName = pcToNoteName(rootPc);
      const bassName = pcToNoteName(bassPc);
      const symbol = isRootInBass
        ? `${rootName}${pat.suffix}`
        : `${rootName}${pat.suffix}/${bassName}`;

      const turkishName = isRootInBass
        ? `${NOTE_NAMES_TR[rootName] || rootName} ${pat.tr}`
        : `${NOTE_NAMES_TR[rootName] || rootName} ${pat.tr} (${NOTE_NAMES_TR[bassName] || bassName} Bas)`;

      const intervalDetails = [...relSet]
        .sort((a, b) => a - b)
        .map((iv) => ({
          note: pcToNoteName((rootPc + iv) % 12),
          interval: INTERVAL_LABELS[iv] || String(iv),
        }));

      candidates.push({
        symbol,
        turkishName,
        rootPc,
        bassPc,
        score,
        intervals: intervalDetails,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Deduplicate symbols
  const deduped = [];
  const seen = new Set();
  for (const c of candidates) {
    if (!seen.has(c.symbol)) {
      seen.add(c.symbol);
      deduped.push(c);
    }
  }

  if (deduped.length === 0) {
    const bassName = pcToNoteName(bassPc);
    const intervalDetails = uniquePcs
      .map((pc) => (pc - bassPc + 12) % 12)
      .sort((a, b) => a - b)
      .map((iv) => ({
        note: pcToNoteName((bassPc + iv) % 12),
        interval: INTERVAL_LABELS[iv] || String(iv),
      }));

    return {
      primary: {
        symbol: `${bassName} (Özel Basım)`,
        turkishName: `${NOTE_NAMES_TR[bassName] || bassName} tabanlı özel akor / aralık`,
        rootPc: bassPc,
        bassPc,
        intervals: intervalDetails,
      },
      alternatives: [],
      notes: noteList,
    };
  }

  return {
    primary: deduped[0],
    alternatives: deduped.slice(1, 5),
    notes: noteList,
  };
}

// =========================================================================
// SCALES & SOLO MAP ENGINE
// =========================================================================

export const SCALES = {
  minor_pentatonic: {
    id: 'minor_pentatonic',
    name: 'Minör Pentatonik',
    intervals: [0, 3, 5, 7, 10],
    characteristic: [],
    relativeOffset: 3, // +3 semitones = Relative Major
    relativeLabel: 'Majör',
    tip: 'Rock, Blues ve Türkçe Rock sololarının ana omurgası. b3 ve 4. derecede bend’ler çok güçlü tınlar.',
  },
  blues: {
    id: 'blues',
    name: 'Blues Gamı',
    intervals: [0, 3, 5, 6, 7, 10],
    characteristic: [6], // Blue note b5
    relativeOffset: 3,
    relativeLabel: 'Majör',
    tip: 'Mavi işaretli b5 (Blue Note) geçiş notası olarak kullanıldığında ifadeli blues/rock cümleleri üretir.',
  },
  major_pentatonic: {
    id: 'major_pentatonic',
    name: 'Majör Pentatonik',
    intervals: [0, 2, 4, 7, 9],
    characteristic: [4],
    relativeOffset: 9, // -3 semitones = Relative Minor
    relativeLabel: 'Minör',
    tip: 'Parlak, sıcak ve melodik sololar için ideal. Yamaha Pacifica Sap (5) veya Sap+Orta (4) ile harika duyulur.',
  },
  natural_minor: {
    id: 'natural_minor',
    name: 'Doğal Minör (Aeolian)',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    characteristic: [8],
    relativeOffset: 3,
    relativeLabel: 'Majör',
    tip: 'Duygusal Türkçe rock ve modern rock soloları için 2 ve b6 notalarıyla pentatonikten daha zengin melodiler verir.',
  },
  major: {
    id: 'major',
    name: 'Majör (Ionian)',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    characteristic: [11],
    relativeOffset: 9,
    relativeLabel: 'Minör',
    tip: 'Pop, indie ve aydınlık melodiler için temel 7 sesli dizi.',
  },
  dorian: {
    id: 'dorian',
    name: 'Dorian',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    characteristic: [9], // Natural 6
    relativeOffset: null,
    relativeLabel: '',
    tip: 'Doğal 6’lı (mavi işaretli) sayesinde havalı, funk/fusion ve Santana tarzı minör sololar üretir.',
  },
  mixolydian: {
    id: 'mixolydian',
    name: 'Mixolydian',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    characteristic: [10], // b7
    relativeOffset: null,
    relativeLabel: '',
    tip: 'Klasik rock, blues-rock ve dominant 7’li akorlar üzerinde enerjik doğaçlama sağlar.',
  },
  harmonic_minor: {
    id: 'harmonic_minor',
    name: 'Harmonik Minör / Hicaz',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    characteristic: [11], // Maj 7
    relativeOffset: null,
    relativeLabel: '',
    tip: 'Anadolu rock, neoklasik ve metal sololarında dramatik doğu tınısı (b6 → 7 aralığı) verir.',
  },
};

/**
 * Computes fret window [minFret, maxFret] for 5 standard playable box positions
 * anchored around the root note on the 6th string.
 */
export function getScaleBoxRange(rootPc, boxIndex, lowStringMidi = 40) {
  if (!boxIndex || boxIndex === 0) return { minFret: 0, maxFret: 15 };
  // Root fret on 6th string (0..11)
  const lowPc = ((lowStringMidi % 12) + 12) % 12;
  let rootFret = (rootPc - lowPc + 12) % 12;
  // Standard 5-box offsets spanning the 12-fret octave (~2.4 frets per box)
  const offsets = [0, 2, 5, 7, 9];
  const startRaw = (rootFret + offsets[boxIndex - 1]) % 12;
  // Keep Box 1 nicely positioned if rootFret === 0 (open E -> frets 0..4, or 12..15)
  const minFret = Math.max(0, startRaw - 1);
  const maxFret = Math.min(15, minFret + 4);
  return { minFret, maxFret };
}

export function getRelativeScaleInfo(rootNote, scaleId) {
  const scale = SCALES[scaleId];
  if (!scale || scale.relativeOffset == null) return '';
  const rootPc = noteNameToPc(rootNote);
  const relPc = (rootPc + scale.relativeOffset) % 12;
  const relNote = pcToNoteName(relPc);
  return `İlgili ton: ${relNote} ${scale.relativeLabel} (${NOTE_NAMES_TR[relNote] || relNote} ${scale.relativeLabel}) aynı notaları paylaşır.`;
}

// =========================================================================
// CHORD VOICING & DIAGRAM GENERATOR (Tappable Chords in Play Sheet)
// =========================================================================

const STANDARD_OPEN_MIDIS = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4

// Open / classic voicings: [6th, 5th, 4th, 3rd, 2nd, 1st] where -1 = muted (X), 0 = open
const OPEN_VOICING_DB = {
  C: [{ label: 'Açık Pozisyon', frets: [-1, 3, 2, 0, 1, 0] }],
  D: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 3, 2] }],
  E: [{ label: 'Açık Pozisyon', frets: [0, 2, 2, 1, 0, 0] }],
  F: [{ label: '1. Perde Bare', frets: [1, 3, 3, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } }, { label: 'Kolay Basım', frets: [-1, -1, 3, 2, 1, 1] }],
  G: [{ label: 'Açık Pozisyon', frets: [3, 2, 0, 0, 0, 3] }, { label: 'Rock Pozisyonu', frets: [3, 2, 0, 0, 3, 3] }],
  A: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 2, 2, 0] }],
  Am: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 2, 1, 0] }],
  Dm: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 3, 1] }],
  Em: [{ label: 'Açık Pozisyon', frets: [0, 2, 2, 0, 0, 0] }],
  A7: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 0, 2, 0] }],
  B7: [{ label: 'Açık Pozisyon', frets: [-1, 2, 1, 2, 0, 2] }],
  C7: [{ label: 'Açık Pozisyon', frets: [-1, 3, 2, 3, 1, 0] }],
  D7: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 1, 2] }],
  E7: [{ label: 'Açık Pozisyon', frets: [0, 2, 0, 1, 0, 0] }],
  G7: [{ label: 'Açık Pozisyon', frets: [3, 2, 0, 0, 0, 1] }],
  Am7: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 0, 1, 0] }],
  Dm7: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 1, 1] }],
  Em7: [{ label: 'Açık Pozisyon', frets: [0, 2, 0, 0, 0, 0] }, { label: 'Dolgun Em7', frets: [0, 2, 2, 0, 3, 0] }],
  Cmaj7: [{ label: 'Açık Pozisyon', frets: [-1, 3, 2, 0, 0, 0] }],
  Dmaj7: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 2, 2] }],
  Fmaj7: [{ label: 'Açık Pozisyon', frets: [-1, -1, 3, 2, 1, 0] }],
  Gmaj7: [{ label: 'Açık Pozisyon', frets: [3, 2, 0, 0, 0, 2] }],
  Amaj7: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 1, 2, 0] }],
  Cadd9: [{ label: 'Açık Pozisyon', frets: [-1, 3, 2, 0, 3, 3] }],
  Dsus2: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 3, 0] }],
  Dsus4: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 3, 3] }],
  Asus2: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 2, 0, 0] }],
  Asus4: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 2, 3, 0] }],
  Esus4: [{ label: 'Açık Pozisyon', frets: [0, 2, 2, 2, 0, 0] }],
  'D/F#': [{ label: 'Başparmak / F# Bas', frets: [2, -1, 0, 2, 3, 2] }],
  'C/G': [{ label: 'G Bas', frets: [3, 3, 2, 0, 1, 0] }],
  'G/B': [{ label: 'B Bas', frets: [-1, 2, 0, 0, 3, 3] }],
  'Am/G': [{ label: 'G Bas', frets: [3, 0, 2, 2, 1, 0] }],
  'Em/G': [{ label: 'G Bas', frets: [3, 2, 2, 0, 0, 0] }],
};

// Movable E-shape (6th string root = E, pc 4) & A-shape (5th string root = A, pc 9) templates
const E_SHAPES = {
  '': { offsets: [0, 2, 2, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  m: { offsets: [0, 2, 2, 0, 0, 0], barreFrom: 0, barreTo: 5 },
  '7': { offsets: [0, 2, 0, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  m7: { offsets: [0, 2, 0, 0, 0, 0], barreFrom: 0, barreTo: 5 },
  maj7: { offsets: [0, -1, 1, 1, 0, -1], barreFrom: null },
  sus4: { offsets: [0, 2, 2, 2, 0, 0], barreFrom: 0, barreTo: 5 },
  sus2: { offsets: [0, 2, 4, 4, 0, 0], barreFrom: 0, barreTo: 5 },
  '5': { offsets: [0, 2, 2, -1, -1, -1], barreFrom: null },
  dim: { offsets: [0, 1, 2, 0, -1, -1], barreFrom: null },
  aug: { offsets: [0, 3, 2, 1, 1, -1], barreFrom: null },
  '6': { offsets: [0, -1, 2, 1, 2, -1], barreFrom: null },
  m6: { offsets: [0, -1, 2, 0, 2, -1], barreFrom: null },
  add9: { offsets: [0, 2, 4, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  m7b5: { offsets: [0, -1, 0, 0, -1, -1], barreFrom: null },
};

const A_SHAPES = {
  '': { offsets: [-1, 0, 2, 2, 2, 0], barreFrom: 1, barreTo: 5 },
  m: { offsets: [-1, 0, 2, 2, 1, 0], barreFrom: 1, barreTo: 5 },
  '7': { offsets: [-1, 0, 2, 0, 2, 0], barreFrom: 1, barreTo: 5 },
  m7: { offsets: [-1, 0, 2, 0, 1, 0], barreFrom: 1, barreTo: 5 },
  maj7: { offsets: [-1, 0, 2, 1, 2, 0], barreFrom: 1, barreTo: 5 },
  sus4: { offsets: [-1, 0, 2, 2, 3, 0], barreFrom: 1, barreTo: 5 },
  sus2: { offsets: [-1, 0, 2, 2, 0, 0], barreFrom: 1, barreTo: 5 },
  '5': { offsets: [-1, 0, 2, 2, -1, -1], barreFrom: null },
  dim: { offsets: [-1, 0, 1, 2, 1, -1], barreFrom: null },
  m7b5: { offsets: [-1, 0, 1, 0, 1, -1], barreFrom: null },
  '9': { offsets: [-1, 0, -1, 0, 0, 0], barreFrom: null },
  add9: { offsets: [-1, 0, 2, 4, 2, 0], barreFrom: 1, barreTo: 5 },
};

const QUALITY_TR_MAP = {
  '': 'Majör',
  m: 'Minör',
  '7': 'Dominant 7',
  m7: 'Minör 7',
  maj7: 'Majör 7',
  sus4: 'Sus4',
  sus2: 'Sus2',
  '5': 'Power Akor (5)',
  dim: 'Eksik (Dim)',
  aug: 'Artık (Aug)',
  '6': 'Majör 6',
  m6: 'Minör 6',
  add9: 'Add9',
  m7b5: 'Yarı Eksik (m7b5)',
  '9': '9’lu',
};

export function parseChordSymbol(rawSymbol) {
  const cleaned = String(rawSymbol || '')
    .trim()
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#');
  const m = cleaned.match(/^([A-Ga-g])([#b]?)(.*?)(?:\/([A-Ga-g][#b]?))?$/);
  if (!m) return null;

  const root = m[1].toUpperCase() + (m[2] || '');
  let qual = (m[3] || '').trim();
  const bass = m[4] ? m[4][0].toUpperCase() + (m[4][1] || '') : null;

  // Normalize common quality aliases
  if (/^min$/i.test(qual) || qual === '-') qual = 'm';
  else if (/^min7$/i.test(qual) || qual === '-7') qual = 'm7';
  else if (/^M7$/.test(qual) || /^Δ7?$/.test(qual)) qual = 'maj7';
  else if (/^maj$/i.test(qual)) qual = '';
  else if (/^m9$/i.test(qual)) qual = 'm7';
  else if (/^dim7$/i.test(qual) || qual === '°') qual = 'dim';
  else if (/^ø/.test(qual)) qual = 'm7b5';
  else if (qual === 'M') qual = ''; // Handle uppercase "G#M" -> check context below

  const rootPc = noteNameToPc(root);
  const canonicalRoot = pcToNoteName(rootPc);
  const bassPc = bass ? noteNameToPc(bass) : null;

  return {
    original: cleaned,
    root,
    canonicalRoot,
    rootPc,
    quality: qual,
    bass,
    bassPc,
  };
}

function buildMovableVoicing(shape, baseFret, label) {
  const frets = shape.offsets.map((off) => (off < 0 ? -1 : baseFret + off));
  const barre =
    shape.barreFrom !== null && baseFret > 0
      ? { fret: baseFret, from: shape.barreFrom, to: shape.barreTo }
      : null;
  return { label, frets, barre };
}

/**
 * Returns playable guitar voicings + musical details for ANY chord symbol.
 */
export function getChordVoicings(rawSymbol) {
  const parsed = parseChordSymbol(rawSymbol);
  if (!parsed) return null;

  const { root, canonicalRoot, rootPc, quality, bass, bassPc } = parsed;
  const voicings = [];

  // 1. Check exact open voicing DB first (both exact spelling & sharp canonical)
  const dbKeys = [
    `${root}${quality}${bass ? `/${bass}` : ''}`,
    `${canonicalRoot}${quality}${bass ? `/${pcToNoteName(bassPc)}` : ''}`,
  ];
  for (const key of dbKeys) {
    if (OPEN_VOICING_DB[key]) {
      for (const v of OPEN_VOICING_DB[key]) {
        voicings.push({ ...v, frets: [...v.frets] });
      }
      break;
    }
  }

  // 2. Movable E-shape (6th string root) & A-shape (5th string root)
  const qKey = E_SHAPES[quality] || A_SHAPES[quality] ? quality : quality.startsWith('m') ? 'm' : '';
  const eFret = (rootPc - 4 + 12) % 12; // E=4
  const aFret = (rootPc - 9 + 12) % 12; // A=9

  const movableCandidates = [];
  if (E_SHAPES[qKey]) {
    const f = eFret === 0 && voicings.length > 0 ? 12 : eFret;
    if (f > 0 || voicings.length === 0) {
      movableCandidates.push({
        fret: f,
        voicing: buildMovableVoicing(
          E_SHAPES[qKey],
          f,
          f === 0 ? 'Açık (E-Tipi)' : `${f}. Perde Bare (6. Tel Kök)`
        ),
      });
    }
  }

  if (A_SHAPES[qKey]) {
    const f = aFret === 0 && voicings.length > 0 ? 12 : aFret;
    if (f > 0 || voicings.length === 0) {
      movableCandidates.push({
        fret: f,
        voicing: buildMovableVoicing(
          A_SHAPES[qKey],
          f,
          f === 0 ? 'Açık (A-Tipi)' : `${f}. Perde Bare (5. Tel Kök)`
        ),
      });
    }
  }

  // Sort movable voicings by lowest comfortable fret first (e.g. G#m -> 4th fret E-shape, C#m -> 4th fret A-shape!)
  movableCandidates.sort((a, b) => a.fret - b.fret);

  for (const cand of movableCandidates) {
    const sig = cand.voicing.frets.join(',');
    if (!voicings.some((v) => v.frets.join(',') === sig)) {
      voicings.push(cand.voicing);
    }
  }

  // 3. Always offer an easy Power Chord (5) rock voicing if not already a power chord
  if (qKey !== '5') {
    const useE = eFret <= aFret || aFret > 9;
    const pFret = useE ? eFret : aFret;
    const pShape = useE ? E_SHAPES['5'] : A_SHAPES['5'];
    const powerV = buildMovableVoicing(
      pShape,
      pFret,
      `Power Akor (${root}5 · ${pFret}. Perde)`
    );
    if (!voicings.some((v) => v.frets.join(',') === powerV.frets.join(','))) {
      voicings.push(powerV);
    }
  }

  // Compute unique note names from primary voicing
  const primaryFrets = voicings[0]?.frets || [-1, -1, -1, -1, -1, -1];
  const noteNames = [];
  primaryFrets.forEach((f, sIdx) => {
    if (f >= 0) {
      const n = pcToNoteName((STANDARD_OPEN_MIDIS[sIdx] + f) % 12);
      if (!noteNames.includes(n)) noteNames.push(n);
    }
  });

  const trRoot = NOTE_NAMES_TR[root] || NOTE_NAMES_TR[canonicalRoot] || root;
  const trQual = QUALITY_TR_MAP[qKey] || quality;
  const trBass = bass ? ` (${NOTE_NAMES_TR[bass] || bass} Bas)` : '';

  return {
    symbol: parsed.original,
    turkishName: `${trRoot} ${trQual}${trBass}`.trim(),
    notes: noteNames,
    voicings: voicings.slice(0, 3),
  };
}

