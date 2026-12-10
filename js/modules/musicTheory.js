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
// CHORD VOICING, FULL CHORD DICTIONARY & SONG HARMONY SUGGESTIONS
// =========================================================================

const STANDARD_OPEN_MIDIS = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4

export const CHORD_CATALOG_GROUPS = [
  {
    id: 'basic',
    label: 'Temel',
    qualities: [
      { id: '', label: 'Majör', sample: '' },
      { id: 'm', label: 'Minör', sample: 'm' },
      { id: '5', label: 'Power (5)', sample: '5' },
      { id: 'sus2', label: 'sus2', sample: 'sus2' },
      { id: 'sus4', label: 'sus4', sample: 'sus4' },
      { id: 'dim', label: 'dim', sample: 'dim' },
      { id: 'aug', label: 'aug', sample: 'aug' },
    ],
  },
  {
    id: 'sevenths',
    label: "6'lı & 7'li",
    qualities: [
      { id: '7', label: '7', sample: '7' },
      { id: 'maj7', label: 'maj7', sample: 'maj7' },
      { id: 'm7', label: 'm7', sample: 'm7' },
      { id: 'm(maj7)', label: 'm(maj7)', sample: 'm(maj7)' },
      { id: '6', label: '6', sample: '6' },
      { id: 'm6', label: 'm6', sample: 'm6' },
      { id: '7sus4', label: '7sus4', sample: '7sus4' },
      { id: 'm7b5', label: 'm7b5', sample: 'm7b5' },
      { id: 'dim7', label: 'dim7', sample: 'dim7' },
    ],
  },
  {
    id: 'extended',
    label: '9 · 11 · 13 & Zengin',
    qualities: [
      { id: 'add9', label: 'add9', sample: 'add9' },
      { id: 'm(add9)', label: 'm(add9)', sample: 'm(add9)' },
      { id: 'add11', label: 'add11', sample: 'add11' },
      { id: '9', label: '9', sample: '9' },
      { id: 'maj9', label: 'maj9', sample: 'maj9' },
      { id: 'm9', label: 'm9', sample: 'm9' },
      { id: '6/9', label: '6/9', sample: '6/9' },
      { id: '7#9', label: '7#9', sample: '7#9' },
      { id: '7b9', label: '7b9', sample: '7b9' },
      { id: '11', label: '11', sample: '11' },
      { id: 'm11', label: 'm11', sample: 'm11' },
      { id: '13', label: '13', sample: '13' },
      { id: 'maj13', label: 'maj13', sample: 'maj13' },
      { id: 'm13', label: 'm13', sample: 'm13' },
    ],
  },
];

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
  Emaj7: [{ label: 'Açık Pozisyon', frets: [0, 2, 1, 1, 0, 0] }],
  Cadd9: [{ label: 'Açık Pozisyon', frets: [-1, 3, 2, 0, 3, 3] }],
  Gadd9: [{ label: 'Açık Pozisyon', frets: [3, 2, 0, 2, 0, 3] }],
  Dadd9: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 3, 0] }],
  Aadd9: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 4, 2, 0] }],
  Eadd9: [{ label: 'Açık Pozisyon', frets: [0, 2, 4, 1, 0, 0] }],
  'Em(add9)': [{ label: 'Açık Pozisyon', frets: [0, 2, 4, 0, 0, 0] }],
  'Am(add9)': [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 4, 1, 0] }],
  Cadd11: [{ label: 'Açık Pozisyon', frets: [-1, 3, 2, 0, 1, 1] }, { label: '3. Perde Bare', frets: [-1, 3, 3, 5, 5, 3], barre: { fret: 3, from: 1, to: 5 } }],
  Dadd11: [{ label: 'Açık (C-Tipi Kaydırma)', frets: [-1, 5, 4, 0, 3, 0] }],
  Aadd11: [{ label: 'Açık Pozisyon', frets: [-1, 0, 0, 2, 2, 0] }],
  Eadd11: [{ label: 'Açık Pozisyon', frets: [0, 0, 2, 1, 0, 0] }],
  Em9: [{ label: 'Açık Pozisyon', frets: [0, 2, 0, 0, 0, 2] }, { label: 'Zengin Em9', frets: [0, 2, 4, 0, 3, 0] }],
  Am9: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 4, 1, 3] }],
  Em11: [{ label: 'Açık Pozisyon', frets: [0, 0, 0, 0, 0, 0] }, { label: 'Sıcak Em11', frets: [0, 2, 0, 2, 3, 0] }],
  Am11: [{ label: 'Açık Pozisyon', frets: [-1, 0, 0, 0, 1, 0] }],
  E9: [{ label: 'Açık Pozisyon', frets: [0, 2, 0, 1, 0, 2] }],
  A9: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 4, 2, 3] }],
  Dsus2: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 3, 0] }],
  Dsus4: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 3, 3] }],
  Asus2: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 2, 0, 0] }],
  Asus4: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 2, 3, 0] }],
  Esus4: [{ label: 'Açık Pozisyon', frets: [0, 2, 2, 2, 0, 0] }],
  A7sus4: [{ label: 'Açık Pozisyon', frets: [-1, 0, 2, 0, 3, 0] }],
  E7sus4: [{ label: 'Açık Pozisyon', frets: [0, 2, 0, 2, 0, 0] }],
  D7sus4: [{ label: 'Açık Pozisyon', frets: [-1, -1, 0, 2, 1, 3] }],
  'D/F#': [{ label: 'Başparmak / F# Bas', frets: [2, -1, 0, 2, 3, 2] }],
  'C/G': [{ label: 'G Bas', frets: [3, 3, 2, 0, 1, 0] }],
  'G/B': [{ label: 'B Bas', frets: [-1, 2, 0, 0, 3, 3] }],
  'Am/G': [{ label: 'G Bas', frets: [3, 0, 2, 2, 1, 0] }],
  'Em/G': [{ label: 'G Bas', frets: [3, 2, 2, 0, 0, 0] }],
};

// Movable E-shape (6th string root = E, pc 4) & A-shape (5th string root = A, pc 9)
// null = muted string; numeric values are relative to baseFret (can be negative like -1 when baseFret >= 1)
const E_SHAPES = {
  '': { offsets: [0, 2, 2, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  m: { offsets: [0, 2, 2, 0, 0, 0], barreFrom: 0, barreTo: 5 },
  '7': { offsets: [0, 2, 0, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  m7: { offsets: [0, 2, 0, 0, 0, 0], barreFrom: 0, barreTo: 5 },
  maj7: { offsets: [0, null, 1, 1, 0, null], barreFrom: null },
  'm(maj7)': { offsets: [0, 2, 1, 0, 0, 0], barreFrom: 0, barreTo: 5 },
  sus4: { offsets: [0, 2, 2, 2, 0, 0], barreFrom: 0, barreTo: 5 },
  sus2: { offsets: [0, 2, 4, 4, 0, 0], barreFrom: 0, barreTo: 5 },
  '7sus4': { offsets: [0, 2, 0, 2, 0, 0], barreFrom: 0, barreTo: 5 },
  '5': { offsets: [0, 2, 2, null, null, null], barreFrom: null },
  dim: { offsets: [0, 1, 2, 0, null, null], barreFrom: null },
  dim7: { offsets: [0, 1, 2, 0, 2, 0], barreFrom: 0, barreTo: 5 },
  aug: { offsets: [0, 3, 2, 1, 1, null], barreFrom: null },
  '6': { offsets: [0, null, 2, 1, 2, null], barreFrom: null },
  m6: { offsets: [0, null, 2, 0, 2, null], barreFrom: null },
  add9: { offsets: [0, 2, 4, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  'm(add9)': { offsets: [0, 2, 4, 0, 0, 0], barreFrom: 0, barreTo: 5 },
  add11: { offsets: [0, 0, 2, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  '11': { offsets: [0, 0, 0, 1, 0, 0], barreFrom: 0, barreTo: 5 },
  m11: { offsets: [0, 0, 0, 0, 0, 0], barreFrom: 0, barreTo: 5 },
  m9: { offsets: [0, 2, 0, 0, 0, 2], barreFrom: 0, barreTo: 5 },
  '13': { offsets: [0, null, 0, 1, 2, null], barreFrom: null },
  maj13: { offsets: [0, null, 1, 1, 2, null], barreFrom: null },
  m13: { offsets: [0, null, 0, 0, 2, null], barreFrom: null },
  m7b5: { offsets: [0, null, 0, 0, -1, null], minBase: 1, barreFrom: null },
};

const A_SHAPES = {
  '': { offsets: [null, 0, 2, 2, 2, 0], barreFrom: 1, barreTo: 5 },
  m: { offsets: [null, 0, 2, 2, 1, 0], barreFrom: 1, barreTo: 5 },
  '7': { offsets: [null, 0, 2, 0, 2, 0], barreFrom: 1, barreTo: 5 },
  m7: { offsets: [null, 0, 2, 0, 1, 0], barreFrom: 1, barreTo: 5 },
  maj7: { offsets: [null, 0, 2, 1, 2, 0], barreFrom: 1, barreTo: 5 },
  'm(maj7)': { offsets: [null, 0, 2, 1, 1, 0], barreFrom: 1, barreTo: 5 },
  sus4: { offsets: [null, 0, 2, 2, 3, 0], barreFrom: 1, barreTo: 5 },
  sus2: { offsets: [null, 0, 2, 2, 0, 0], barreFrom: 1, barreTo: 5 },
  '7sus4': { offsets: [null, 0, 2, 0, 3, 0], barreFrom: 1, barreTo: 5 },
  '5': { offsets: [null, 0, 2, 2, null, null], barreFrom: null },
  dim: { offsets: [null, 0, 1, 2, 1, null], barreFrom: null },
  dim7: { offsets: [null, 0, 1, 2, 1, 2], barreFrom: null },
  aug: { offsets: [null, 0, 3, 2, 2, 1], barreFrom: null },
  '6': { offsets: [null, 0, 2, 2, 2, 2], barreFrom: 1, barreTo: 5 },
  m6: { offsets: [null, 0, 2, 2, 1, 2], barreFrom: null },
  m7b5: { offsets: [null, 0, 1, 0, 1, null], barreFrom: null },
  add9: { offsets: [null, 0, 2, 4, 2, 0], barreFrom: 1, barreTo: 5 },
  'm(add9)': { offsets: [null, 0, 2, 4, 1, 0], barreFrom: 1, barreTo: 5 },
  add11: { offsets: [null, 0, 0, 2, 2, 0], barreFrom: 1, barreTo: 5 },
  '9': { offsets: [null, 0, -1, 0, 0, 0], minBase: 1, barreFrom: null },
  maj9: { offsets: [null, 0, -1, 1, 0, null], minBase: 1, barreFrom: null },
  m9: { offsets: [null, 0, -2, 0, 0, null], minBase: 2, barreFrom: null },
  '6/9': { offsets: [null, 0, -1, -1, 0, 0], minBase: 1, barreFrom: null },
  '7#9': { offsets: [null, 0, -1, 0, 1, null], minBase: 1, barreFrom: null },
  '7b9': { offsets: [null, 0, -1, 0, -1, null], minBase: 1, barreFrom: null },
  '11': { offsets: [null, 0, 0, 0, 0, 0], barreFrom: 1, barreTo: 5 },
  m11: { offsets: [null, 0, 0, 0, 1, 0], barreFrom: 1, barreTo: 5 },
  '13': { offsets: [null, 0, -1, 0, 0, 2], minBase: 1, barreFrom: null },
  maj13: { offsets: [null, 0, -1, 1, 0, 2], minBase: 1, barreFrom: null },
  m13: { offsets: [null, 0, -2, 0, 0, 2], minBase: 2, barreFrom: null },
};

const QUALITY_TR_MAP = {
  '': 'Majör',
  m: 'Minör',
  '7': 'Dominant 7',
  m7: 'Minör 7',
  maj7: 'Majör 7',
  'm(maj7)': 'Minör Majör 7',
  sus4: 'Sus4',
  sus2: 'Sus2',
  '7sus4': '7 Sus4',
  '5': 'Power Akor (5)',
  dim: 'Eksik (Dim)',
  dim7: 'Eksik 7 (Dim7)',
  aug: 'Artık (Aug)',
  '6': 'Majör 6',
  m6: 'Minör 6',
  add9: 'Add9',
  'm(add9)': 'Minör Add9',
  add11: 'Add11',
  '9': 'Dominant 9',
  maj9: 'Majör 9',
  m9: 'Minör 9',
  '6/9': '6/9',
  '7#9': '7#9 (Hendrix)',
  '7b9': '7b9',
  '11': 'Dominant 11',
  m11: 'Minör 11',
  '13': 'Dominant 13',
  maj13: 'Majör 13',
  m13: 'Minör 13',
  m7b5: 'Yarı Eksik (m7b5)',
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

  // Normalize common quality aliases while preserving rich extensions (add11, m11, 13, 7#9, etc.)
  if (/^min$/i.test(qual) || qual === '-') qual = 'm';
  else if (/^min7$/i.test(qual) || qual === '-7') qual = 'm7';
  else if (/^min9$/i.test(qual) || qual === '-9') qual = 'm9';
  else if (/^min11$/i.test(qual) || qual === '-11') qual = 'm11';
  else if (/^min13$/i.test(qual) || qual === '-13') qual = 'm13';
  else if (/^madd9$/i.test(qual)) qual = 'm(add9)';
  else if (/^mmaj7$/i.test(qual) || /^mM7$/.test(qual)) qual = 'm(maj7)';
  else if (/^M7$/.test(qual) || /^Δ7?$/.test(qual)) qual = 'maj7';
  else if (/^M9$/.test(qual) || /^Δ9$/.test(qual)) qual = 'maj9';
  else if (/^M13$/.test(qual)) qual = 'maj13';
  else if (/^maj$/i.test(qual) || qual === 'M') qual = '';
  else if (/^add4$/i.test(qual)) qual = 'add11';
  else if (qual === '°7') qual = 'dim7';
  else if (qual === '°') qual = 'dim';
  else if (/^ø/.test(qual)) qual = 'm7b5';
  else if (qual === '+') qual = 'aug';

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
  const frets = shape.offsets.map((off) => (off === null ? -1 : baseFret + off));
  if (frets.some((f) => f < -1)) return null;
  const barre =
    shape.barreFrom !== null && shape.barreFrom !== undefined && baseFret > 0
      ? { fret: baseFret, from: shape.barreFrom, to: shape.barreTo }
      : null;
  return { label, frets, barre };
}

/**
 * Returns playable guitar voicings + musical details for ANY chord symbol
 * (covering all 29 qualities from basic triads to add11, m11, 13, 7#9, 6/9, etc.).
 */
export function getChordVoicings(rawSymbol) {
  const parsed = parseChordSymbol(rawSymbol);
  if (!parsed) return null;

  const { root, canonicalRoot, rootPc, quality, bass, bassPc } = parsed;
  const voicings = [];

  // 1. Open / curated voicing DB first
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
  const eRaw = (rootPc - 4 + 12) % 12; // E=4
  const aRaw = (rootPc - 9 + 12) % 12; // A=9

  const movableCandidates = [];
  if (E_SHAPES[qKey]) {
    const shape = E_SHAPES[qKey];
    const minB = shape.minBase || 0;
    let f = eRaw;
    if (f < minB || (f === 0 && voicings.length > 0)) f += 12;
    const built = buildMovableVoicing(
      shape,
      f,
      f === 0 ? 'Açık (6. Tel Kök)' : `${f}. Perde (6. Tel Kök)`
    );
    if (built) movableCandidates.push({ fret: f, voicing: built });
  }

  if (A_SHAPES[qKey]) {
    const shape = A_SHAPES[qKey];
    const minB = shape.minBase || 0;
    let f = aRaw;
    if (f < minB || (f === 0 && voicings.length > 0)) f += 12;
    const built = buildMovableVoicing(
      shape,
      f,
      f === 0 ? 'Açık (5. Tel Kök)' : `${f}. Perde (5. Tel Kök)`
    );
    if (built) movableCandidates.push({ fret: f, voicing: built });
  }

  movableCandidates.sort((a, b) => a.fret - b.fret);

  for (const cand of movableCandidates) {
    const sig = cand.voicing.frets.join(',');
    if (!voicings.some((v) => v.frets.join(',') === sig)) {
      voicings.push(cand.voicing);
    }
  }

  // 3. Offer easy Power Chord (5) alternative for rock/distortion if not already a power chord
  if (qKey !== '5') {
    const useE = eRaw <= aRaw || aRaw > 9;
    const pFret = useE ? eRaw : aRaw;
    const pShape = useE ? E_SHAPES['5'] : A_SHAPES['5'];
    const powerV = buildMovableVoicing(
      pShape,
      pFret,
      `Power (${root}5 · ${pFret}. Perde)`
    );
    if (powerV && !voicings.some((v) => v.frets.join(',') === powerV.frets.join(','))) {
      voicings.push(powerV);
    }
  }

  // Compute unique note names + intervals relative to root
  const primaryFrets = voicings[0]?.frets || [-1, -1, -1, -1, -1, -1];
  const noteNames = [];
  const intervalDetails = [];
  primaryFrets.forEach((f, sIdx) => {
    if (f >= 0) {
      const pc = (STANDARD_OPEN_MIDIS[sIdx] + f) % 12;
      const n = pcToNoteName(pc);
      if (!noteNames.includes(n)) {
        noteNames.push(n);
        const iv = (pc - rootPc + 12) % 12;
        intervalDetails.push({ note: n, interval: INTERVAL_LABELS[iv] || String(iv) });
      }
    }
  });

  const trRoot = NOTE_NAMES_TR[root] || NOTE_NAMES_TR[canonicalRoot] || root;
  const trQual = QUALITY_TR_MAP[qKey] || quality;
  const trBass = bass ? ` (${NOTE_NAMES_TR[bass] || bass} Bas)` : '';

  return {
    symbol: parsed.original,
    turkishName: `${trRoot} ${trQual}${trBass}`.trim(),
    notes: noteNames,
    intervals: intervalDetails,
    voicings: voicings.slice(0, 3),
  };
}

/**
 * Generates musically accurate chord suggestions ("Bu şarkıya bunlar da yakışır!")
 * purely from Music Theory based on the song's key & mode — 0 API credits, instant!
 */
export function getSuggestedChordsForKey(rootNote, keyText = '', scaleType = '') {
  const rootPc = noteNameToPc(rootNote || 'E');
  const n = (semitones) => pcToNoteName((rootPc + semitones) % 12);
  const isMinor =
    /minör|minor|\bm\b/i.test(keyText) ||
    /minor|dorian|blues/i.test(scaleType);

  if (isMinor) {
    return [
      {
        group: 'Sıcak & Zengin Renkler (7’li · add9 · add11)',
        chords: [
          { symbol: `${n(0)}m7`, why: 'Ana tonun yumuşak 7’li hali' },
          { symbol: `${n(0)}m(add9)`, why: 'Duygusal arpej & giriş rengi' },
          { symbol: `${n(0)}m11`, why: 'Modern indie / geniş tını' },
          { symbol: `${n(3)}maj7`, why: 'İlgili majörde sıcak parlaklık' },
          { symbol: `${n(3)}add11`, why: 'Açık & ferah köprü akoru' },
          { symbol: `${n(5)}m9`, why: 'IV. derecede derin duygusal geçiş' },
          { symbol: `${n(8)}maj7`, why: 'VI. derecede sinematik hava' },
          { symbol: `${n(10)}add9`, why: 'VII. derecede modern rock rengi' },
        ],
      },
      {
        group: 'Güçlü Geçiş & Sürpriz Akorlar',
        chords: [
          { symbol: `${n(7)}7`, why: 'Ana tona güçlü çeken Dominant 7' },
          { symbol: `${n(7)}7sus4`, why: 'Gerilimli nakarat öncesi hazırlık' },
          { symbol: `${n(2)}m7b5`, why: 'Hüzünlü/dramatik geçiş akoru' },
          { symbol: `${n(5)}7`, why: 'Dorian/Blues parlak renk değişimi' },
          { symbol: `${n(0)}m(maj7)`, why: 'Dramatik bitiş / gerilim rengi' },
        ],
      },
    ];
  }

  // Major key suggestions
  return [
    {
      group: 'Sıcak & Zengin Renkler (maj7 · add9 · add11)',
      chords: [
        { symbol: `${n(0)}maj7`, why: 'Ana tonun sıcak caz/pop hali' },
        { symbol: `${n(0)}add9`, why: 'Parlak akustik/indie ana akor' },
        { symbol: `${n(0)}add11`, why: 'Açık ve modern geniş tını' },
        { symbol: `${n(5)}maj7`, why: 'IV. derecede yumuşak nakarat rengi' },
        { symbol: `${n(5)}add9`, why: 'Ferah köprü geçişi' },
        { symbol: `${n(9)}m7`, why: 'İlgili minörde akıcı geçiş' },
        { symbol: `${n(2)}m11`, why: 'II. derecede zengin modern renk' },
        { symbol: `${n(7)}13`, why: 'V. derecede sofistike çözüm' },
      ],
    },
    {
      group: 'Duygusal & Sürpriz Geçiş Akorları',
      chords: [
        { symbol: `${n(5)}m`, why: 'Minör IV — anında duygusal kırılma!' },
        { symbol: `${n(10)}`, why: 'bVII — güçlü rock/pop enerji geçişi' },
        { symbol: `${n(4)}7`, why: 'İlgili minöre çeken ikincil dominant' },
        { symbol: `${n(7)}7sus4`, why: 'Askıda kalan nakarat hazırlığı' },
        { symbol: `${n(0)}6/9`, why: 'Sıcak final akoru' },
      ],
    },
  ];
}


