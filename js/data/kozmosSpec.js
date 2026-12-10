export const AMP_MODES = ['Clean', 'Acoustic', 'Driver', 'Distortion', 'Metal'];

export const EQ_BANDS = ['100', '200', '400', '800', '1.6K', '3.2K', '6.4K'];

export const FX_MODES = {
  Bypass: { label: 'Bypass', params: ['Null', 'Null', 'Null'], disabled: true },
  Flanger: { label: 'Flanger', params: ['RATE', 'DEPTH', 'F.BACK'], disabled: false },
  Chorus: { label: 'Chorus', params: ['RATE', 'DEPTH', 'LEVEL'], disabled: false },
  Phaser: { label: 'Phaser', params: ['RATE', 'DEPTH', 'F.BACK'], disabled: false },
  Wah: { label: 'Wah', params: ['SENS', 'DEPTH', 'Q / TONE'], disabled: false },
  Vibrato: { label: 'Vibrato', params: ['RATE', 'DEPTH', 'MIX'], disabled: false },
};

export const REVERB_MODES = ['Plate', 'Room', 'Spring'];

export const PACIFICA_SWITCH_POSITIONS = [
  { pos: 1, short: '1 · Köprü (H)', desc: 'Köprü Humbucker — güçlü, dolgun, distortion ve solo için' },
  { pos: 2, short: '2 · Köprü+Orta', desc: 'Köprü + Orta — parlak, keskin, indie/funk/rock ritim' },
  { pos: 3, short: '3 · Orta (S)', desc: 'Orta Single — dengeli, net temiz ton ve arpej' },
  { pos: 4, short: '4 · Sap+Orta', desc: 'Sap + Orta — cam gibi "quack" tını, yerli rock/pop clean' },
  { pos: 5, short: '5 · Sap (S)', desc: 'Sap Single — sıcak, yuvarlak, blues ve duygusal clean/solo' },
];

export const QUICK_TWEAKS = [
  { id: 'too_bright', label: 'Çok Tiz', prompt: 'Ton kulağı tırmalayacak kadar tiz ve cılız geliyor. 3.2K ve 6.4K bantlarını yumuşat, gerekirse alt-mid sıcaklığı ekle ve Pacifica tone potansını buna göre güncelle.' },
  { id: 'muddy', label: 'Boğuk / Mat', prompt: 'Ton biraz boğuk ve çamurlu geliyor. 100-400 Hz aralığını temizle, 1.6K-3.2K netliğini ve parlaklığını artır.' },
  { id: 'more_gain', label: 'Daha Fazla Gain', prompt: 'Daha güçlü, doygun ve sert bir drive/distortion istiyorum. Gain ve gerekirse amfi modunu yükselt, basların dağılmaması için EQ ayarla.' },
  { id: 'cleaner', label: 'Daha Temiz', prompt: 'Ton fazla kirli/drive geliyor. Gain miktarını düşür, dinamikleri aç, gerekirse Driver yerine Clean veya düşük Gain Driver kullan.' },
  { id: 'more_space', label: 'Daha Fazla Reverb', prompt: 'Tona daha geniş mekan hissi ve atmosfer ekle. Reverb ve hafif destekleyici Delay seviyelerini müzikal biçimde artır.' },
  { id: 'less_bass', label: 'Basları Azalt', prompt: 'Alt frekanslar amfide fazla uğulduyor. 100 ve 200 Hz bantlarını kısarak daha sıkı ve net bir ton oluştur.' },
  { id: 'solo_boost', label: 'Solo Öne Çıkar', prompt: 'Bu tonu solo çalarken miksten öne çıkacak şekilde düzenle: 800 Hz ve 1.6K midlerini hafifçe öne al, biraz sustain/gain ve solo delay ekle.' },
];

export const PROGRESS_STATUSES = [
  { id: 'new', label: 'Yeni Başladım', color: '#94a3b8' },
  { id: 'rhythm', label: 'Ritim Tamam', color: '#38bdf8' },
  { id: 'solo', label: 'Solo Çalışılıyor', color: '#f59e0b' },
  { id: 'mastered', label: 'Baştan Sona', color: '#22c55e' },
];

export function clamp(val, min, max) {
  const num = Number(val);
  if (Number.isNaN(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function createDefaultKozmos() {
  return {
    guitarVolume: 72,
    delayLev: 20,
    reverbLev: 32,
    ampMode: 'Clean',
    gain: 35,
    eq: {
      '100': 0,
      '200': 1,
      '400': 0,
      '800': 1,
      '1.6K': 2,
      '3.2K': 1,
      '6.4K': 0,
    },
    fx: {
      mode: 'Bypass',
      p1: 0,
      p2: 0,
      p3: 0,
    },
    reverb: {
      mode: 'Plate',
      level: 32,
      tone: 55,
      time: 40,
    },
    delay: {
      level: 20,
      feedback: 25,
      time: 38,
    },
  };
}

export function normalizeKozmos(raw = {}) {
  const def = createDefaultKozmos();
  const ampMode = AMP_MODES.includes(raw.ampMode) ? raw.ampMode : def.ampMode;
  const fxMode = FX_MODES[raw.fx?.mode] ? raw.fx.mode : 'Bypass';
  const revMode = REVERB_MODES.includes(raw.reverb?.mode) ? raw.reverb.mode : def.reverb.mode;

  const eq = {};
  for (const band of EQ_BANDS) {
    eq[band] = Math.round(clamp(raw.eq?.[band] ?? def.eq[band], -10, 10));
  }

  return {
    guitarVolume: Math.round(clamp(raw.guitarVolume ?? def.guitarVolume, 0, 100)),
    delayLev: Math.round(clamp(raw.delayLev ?? raw.delay?.level ?? def.delayLev, 0, 100)),
    reverbLev: Math.round(clamp(raw.reverbLev ?? raw.reverb?.level ?? def.reverbLev, 0, 100)),
    ampMode,
    gain: Math.round(clamp(raw.gain ?? def.gain, 0, 100)),
    eq,
    fx: {
      mode: fxMode,
      p1: fxMode === 'Bypass' ? 0 : Math.round(clamp(raw.fx?.p1 ?? 40, 0, 100)),
      p2: fxMode === 'Bypass' ? 0 : Math.round(clamp(raw.fx?.p2 ?? 40, 0, 100)),
      p3: fxMode === 'Bypass' ? 0 : Math.round(clamp(raw.fx?.p3 ?? 40, 0, 100)),
    },
    reverb: {
      mode: revMode,
      level: Math.round(clamp(raw.reverb?.level ?? raw.reverbLev ?? def.reverb.level, 0, 100)),
      tone: Math.round(clamp(raw.reverb?.tone ?? def.reverb.tone, 0, 100)),
      time: Math.round(clamp(raw.reverb?.time ?? def.reverb.time, 0, 100)),
    },
    delay: {
      level: Math.round(clamp(raw.delay?.level ?? raw.delayLev ?? def.delay.level, 0, 100)),
      feedback: Math.round(clamp(raw.delay?.feedback ?? def.delay.feedback, 0, 100)),
      time: Math.round(clamp(raw.delay?.time ?? def.delay.time, 0, 100)),
    },
  };
}

/**
 * Converts 0..100 knob value to angle in degrees (-135 to +135, matching Kozmos 7 o'clock to 5 o'clock)
 */
export function knobPercentToAngle(percent) {
  return -135 + (clamp(percent, 0, 100) / 100) * 270;
}

/**
 * Converts 0..100 knob value to Turkish clock-face reading (Saat 7 = MIN, Saat 12 = %50, Saat 5 = MAX)
 */
export function knobPercentToClock(percent) {
  const p = clamp(percent, 0, 100);
  if (p <= 2) return 'MIN (Saat 7)';
  if (p >= 98) return 'MAX (Saat 5)';
  // 0 -> 7.0 hours, 100 -> 17.0 hours (5.0 PM) => span of 10 clock hours
  const totalHours = 7 + (p / 100) * 10;
  let hour = Math.floor(totalHours);
  const frac = totalHours - hour;
  let mins = frac >= 0.75 ? 60 : frac >= 0.25 ? 30 : 0;
  if (mins === 60) {
    hour += 1;
    mins = 0;
  }
  const displayHour = hour > 12 ? hour - 12 : hour;
  return mins === 30 ? `Saat ${displayHour}:30` : `Saat ${displayHour}`;
}

/**
 * Delay ms <-> Kozmos D.TIME knob mapping (configurable calibration, default 40ms - 1000ms)
 */
export function msToDelayKnob(ms, minMs = 40, maxMs = 1000) {
  const clamped = clamp(ms, minMs, maxMs);
  const pct = ((clamped - minMs) / Math.max(1, maxMs - minMs)) * 100;
  return Math.round(clamp(pct, 0, 100));
}

export function delayKnobToMs(percent, minMs = 40, maxMs = 1000) {
  return Math.round(minMs + (clamp(percent, 0, 100) / 100) * (maxMs - minMs));
}

/**
 * Offline / instant DSP-inspired local tone refinement when user wants quick tweaks without waiting or without API key
 */
export function applyLocalToneTweak(kozmos, tweakId) {
  const next = JSON.parse(JSON.stringify(normalizeKozmos(kozmos)));
  let note = '';

  switch (tweakId) {
    case 'too_bright':
      next.eq['3.2K'] = clamp(next.eq['3.2K'] - 3, -10, 10);
      next.eq['6.4K'] = clamp(next.eq['6.4K'] - 4, -10, 10);
      next.eq['400'] = clamp(next.eq['400'] + 1, -10, 10);
      next.reverb.tone = clamp(next.reverb.tone - 12, 0, 100);
      note = '3.2K (-3) ve 6.4K (-4) tizleri yumuşatıldı, Reverb Tone kısıldı.';
      break;
    case 'muddy':
      next.eq['100'] = clamp(next.eq['100'] - 2, -10, 10);
      next.eq['200'] = clamp(next.eq['200'] - 3, -10, 10);
      next.eq['400'] = clamp(next.eq['400'] - 2, -10, 10);
      next.eq['1.6K'] = clamp(next.eq['1.6K'] + 2, -10, 10);
      next.eq['3.2K'] = clamp(next.eq['3.2K'] + 3, -10, 10);
      note = '100–400 Hz çamuru temizlendi, 1.6K ve 3.2K netlik artırıldı.';
      break;
    case 'more_gain':
      if (next.ampMode === 'Clean' || next.ampMode === 'Acoustic') {
        next.ampMode = 'Driver';
        next.gain = Math.max(48, clamp(next.gain + 18, 0, 100));
      } else if (next.ampMode === 'Driver' && next.gain > 75) {
        next.ampMode = 'Distortion';
        next.gain = 62;
      } else {
        next.gain = clamp(next.gain + 16, 0, 100);
      }
      next.eq['100'] = clamp(next.eq['100'] - 1, -10, 10);
      next.eq['800'] = clamp(next.eq['800'] + 1, -10, 10);
      note = `Gain artırıldı (${next.ampMode} / %${next.gain}), alt uç sıkılaştırıldı.`;
      break;
    case 'cleaner':
      if (next.ampMode === 'Metal') {
        next.ampMode = 'Distortion';
        next.gain = 45;
      } else if (next.ampMode === 'Distortion' && next.gain < 40) {
        next.ampMode = 'Driver';
        next.gain = 38;
      } else if (next.ampMode === 'Driver' && next.gain < 32) {
        next.ampMode = 'Clean';
        next.gain = 42;
      } else {
        next.gain = clamp(next.gain - 18, 0, 100);
      }
      note = `Gain düşürüldü (${next.ampMode} / %${next.gain}), dinamik aralık açıldı.`;
      break;
    case 'more_space':
      next.reverbLev = clamp(next.reverbLev + 16, 0, 100);
      next.reverb.level = next.reverbLev;
      next.reverb.time = clamp(next.reverb.time + 15, 0, 100);
      next.delayLev = clamp(Math.max(next.delayLev, 15) + 10, 0, 100);
      next.delay.level = next.delayLev;
      note = 'Reverb seviyesi ve süresi artırıldı, destekleyici atmosfer eklendi.';
      break;
    case 'less_bass':
      next.eq['100'] = clamp(next.eq['100'] - 4, -10, 10);
      next.eq['200'] = clamp(next.eq['200'] - 3, -10, 10);
      note = '100 Hz (-4) ve 200 Hz (-3) basları azaltıldı.';
      break;
    case 'solo_boost':
      next.eq['800'] = clamp(next.eq['800'] + 3, -10, 10);
      next.eq['1.6K'] = clamp(next.eq['1.6K'] + 3, -10, 10);
      next.gain = clamp(next.gain + 10, 0, 100);
      next.delayLev = clamp(Math.max(next.delayLev, 28) + 10, 0, 100);
      next.delay.level = next.delayLev;
      next.delay.feedback = clamp(Math.max(next.delay.feedback, 32), 0, 100);
      note = '800 Hz ve 1.6K midleri öne çıkarıldı, sustain ve solo delay eklendi.';
      break;
    default:
      note = 'Ton güncellendi.';
  }

  return { kozmos: next, note };
}
