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
