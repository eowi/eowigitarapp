import { normalizeKozmos } from '../data/kozmosSpec.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export async function listAvailableModels(apiKey) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Önce bir Gemini API anahtarı gir.');
  }
  const url = `${GEMINI_BASE}?key=${encodeURIComponent(apiKey.trim())}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Modeller alınamadı (HTTP ${res.status})`);
  }

  const rawModels = Array.isArray(data?.models) ? data.models : [];
  const usable = rawModels
    .filter((m) => {
      const id = String(m.name || '').replace(/^models\//, '');
      const methods = m.supportedGenerationMethods || [];
      return (
        id.startsWith('gemini-') &&
        methods.includes('generateContent') &&
        !/embedding|imagen|veo|tts|audio|robotics|computer-use|aqa/i.test(id)
      );
    })
    .map((m) => ({
      id: String(m.name || '').replace(/^models\//, ''),
      displayName: m.displayName || String(m.name || '').replace(/^models\//, ''),
    }));

  // Prefer newest flash/pro text models at top
  usable.sort((a, b) => {
    const score = (id) => {
      let s = 0;
      const ver = id.match(/gemini-(\d+(?:\.\d+)?)/);
      if (ver) s += parseFloat(ver[1]) * 100;
      if (id.includes('flash')) s += 20;
      if (id.includes('lite')) s += 5;
      if (id.includes('exp') || id.includes('preview')) s -= 8;
      return s;
    };
    return score(b.id) - score(a.id);
  });

  return usable;
}

function isModelNotSupportedError(status, message = '') {
  if (status === 404) return true;
  return /not found|not supported|deprecated|no longer available|unsupported model/i.test(message);
}

const SONG_TONE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    songTitle: { type: 'STRING' },
    artist: { type: 'STRING' },
    key: { type: 'STRING', description: 'Türkçe ton adı, örn: E Minör veya A Majör' },
    rootNote: { type: 'STRING', description: 'Sadece kök nota: C, C#, D, D#, E, F, F#, G, G#, A, A#, B' },
    scaleType: {
      type: 'STRING',
      description: 'minor_pentatonic | major_pentatonic | blues | natural_minor | major | dorian | mixolydian | harmonic_minor',
    },
    tuning: { type: 'STRING', description: 'Örn: Standart (E A D G B E), Yarım Ses Pes (Eb), Drop D' },
    tuningId: { type: 'STRING', description: 'standard | eb | drop_d | drop_cs | drop_c | open_g | dadgad' },
    bpm: { type: 'INTEGER' },
    timeSignature: { type: 'STRING', description: 'Örn: 4/4, 3/4, 6/8, 9/8' },
    toneSummary: { type: 'STRING', description: 'Kısa, akıcı Türkçe ton açıklaması' },
    kozmos: {
      type: 'OBJECT',
      properties: {
        guitarVolume: { type: 'INTEGER' },
        delayLev: { type: 'INTEGER' },
        reverbLev: { type: 'INTEGER' },
        ampMode: { type: 'STRING', description: 'Clean | Acoustic | Driver | Distortion | Metal' },
        gain: { type: 'INTEGER' },
        eq: {
          type: 'OBJECT',
          properties: {
            '100': { type: 'INTEGER' },
            '200': { type: 'INTEGER' },
            '400': { type: 'INTEGER' },
            '800': { type: 'INTEGER' },
            '1.6K': { type: 'INTEGER' },
            '3.2K': { type: 'INTEGER' },
            '6.4K': { type: 'INTEGER' },
          },
          required: ['100', '200', '400', '800', '1.6K', '3.2K', '6.4K'],
        },
        fx: {
          type: 'OBJECT',
          properties: {
            mode: { type: 'STRING', description: 'Bypass | Flanger | Chorus | Phaser | Wah | Vibrato' },
            p1: { type: 'INTEGER' },
            p2: { type: 'INTEGER' },
            p3: { type: 'INTEGER' },
          },
          required: ['mode', 'p1', 'p2', 'p3'],
        },
        reverb: {
          type: 'OBJECT',
          properties: {
            mode: { type: 'STRING', description: 'Plate | Room | Spring' },
            level: { type: 'INTEGER' },
            tone: { type: 'INTEGER' },
            time: { type: 'INTEGER' },
          },
          required: ['mode', 'level', 'tone', 'time'],
        },
        delay: {
          type: 'OBJECT',
          properties: {
            level: { type: 'INTEGER' },
            feedback: { type: 'INTEGER' },
            time: { type: 'INTEGER' },
          },
          required: ['level', 'feedback', 'time'],
        },
      },
      required: ['guitarVolume', 'delayLev', 'reverbLev', 'ampMode', 'gain', 'eq', 'fx', 'reverb', 'delay'],
    },
    pacifica: {
      type: 'OBJECT',
      properties: {
        verse: {
          type: 'OBJECT',
          properties: {
            switchPos: { type: 'INTEGER' },
            volume: { type: 'INTEGER' },
            tone: { type: 'INTEGER' },
            tip: { type: 'STRING' },
          },
          required: ['switchPos', 'volume', 'tone', 'tip'],
        },
        chorus: {
          type: 'OBJECT',
          properties: {
            switchPos: { type: 'INTEGER' },
            volume: { type: 'INTEGER' },
            tone: { type: 'INTEGER' },
            tip: { type: 'STRING' },
          },
          required: ['switchPos', 'volume', 'tone', 'tip'],
        },
        solo: {
          type: 'OBJECT',
          properties: {
            switchPos: { type: 'INTEGER' },
            volume: { type: 'INTEGER' },
            tone: { type: 'INTEGER' },
            tip: { type: 'STRING' },
          },
          required: ['switchPos', 'volume', 'tone', 'tip'],
        },
      },
      required: ['verse', 'chorus', 'solo'],
    },
    chordProgression: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          section: { type: 'STRING' },
          chords: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['section', 'chords'],
      },
    },
    strummingPattern: {
      type: 'OBJECT',
      properties: {
        arrows: { type: 'STRING', description: 'Ok işaretleri ile ritim kalıbı, örn: ↓ ↓ ↑ ↑ ↓ ↑' },
        counts: { type: 'STRING', description: 'Vuruş sayımı, örn: 1 2 & (3) & 4 &' },
        notes: { type: 'STRING', description: 'Sağ el tekniği hakkında kısa Türkçe ipucu' },
      },
      required: ['arrows', 'counts', 'notes'],
    },
    playTips: { type: 'STRING', description: 'Şarkıyı çalarken dikkat edilecek 1-2 cümle pratik tüyo' },
  },
  required: [
    'songTitle',
    'artist',
    'key',
    'rootNote',
    'scaleType',
    'tuning',
    'tuningId',
    'bpm',
    'timeSignature',
    'toneSummary',
    'kozmos',
    'pacifica',
    'chordProgression',
    'strummingPattern',
    'playTips',
  ],
};

const REFINE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    changeSummary: { type: 'STRING', description: 'Ne değiştirildiğini açıklayan 1-2 cümle Türkçe özet' },
    kozmos: SONG_TONE_SCHEMA.properties.kozmos,
    pacifica: SONG_TONE_SCHEMA.properties.pacifica,
  },
  required: ['changeSummary', 'kozmos', 'pacifica'],
};

const SYSTEM_INSTRUCTION = `Sen deneyimli bir elektro gitar ton mühendisi ve müzik eğitmenisin. Tüm açıklamalarını doğal, net ve müzikal Türkçe ile yaz.
Kullanıcının ekipmanı sabittir:
- Gitar: Yamaha Pacifica HSS (5 yollu switch: 1=Köprü Humbucker, 2=Köprü+Orta, 3=Orta Single, 4=Sap+Orta, 5=Sap Single; Volume 1-10, Tone 1-10).
- Amfi: Kozmos dijital uygulama kontrollü gitar amfisi.
  - Üst Kontroller (0-100): guitarVolume, delayLev, reverbLev.
  - Amfi Modları: Clean, Acoustic, Driver, Distortion, Metal + gain (0-100).
  - 7 Bantlı EQ (-10 ile +10 tam sayı): 100, 200, 400, 800, 1.6K, 3.2K, 6.4K.
  - FX Modları: Bypass, Flanger, Chorus, Phaser, Wah, Vibrato + 3 parametre (p1, p2, p3: 0-100; Bypass ise 0).
  - Reverb: Plate, Room, Spring + level, tone, time (0-100). reverbLev ile reverb.level tutarlı olsun.
  - Delay: level, feedback, time (0-100, yaklaşık 40ms-1000ms). delayLev ile delay.level tutarlı olsun.

Kurallar:
1. Yerli rock/Anadolu rock/indie (Duman, Mor ve Ötesi, Manga, Kurban, Yavuz Çetin, Şebnem Ferah, Teoman, Adamlar, Pinhani, Erkin Koray, Barış Manço vb.) ve yabancı şarkıların gerçek ton karakterini ve armonisini doğru analiz et.
2. EQ ayarlarında aşırı uç değerlerden kaçın (-6 ile +6 arası müzikal değerler tercih et, sadece gerçekten gerekiyorsa uçlara git).
3. Şarkının gerçek BPM'ine uygun bir delay.time (0-100 arası, 40ms=0, 1000ms=100 doğrusal ölçek) hesapla.
4. Sadece geçerli JSON döndür.`;

async function callGemini({ apiKey, model, userPrompt, schema, _retried = false }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API anahtarı girilmemiş. Sağ üstteki Ayarlar (⚙️) simgesinden anahtarını ekleyebilirsin.');
  }

  const activeModel = (model || DEFAULT_GEMINI_MODEL).trim();
  const endpoint = `${GEMINI_BASE}/${encodeURIComponent(activeModel)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const body = {
    system_instruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.45,
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  };

  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('İnternet bağlantısı kurulamadı. Çevrimdışıysan Repertuarındaki kayıtlı tonları ve hızlı yerel ince ayarları kullanabilirsin.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMsg = data?.error?.message || `HTTP ${res.status}`;

    // Auto-discover active model and retry once if model ID is deprecated/unsupported
    if (!_retried && isModelNotSupportedError(res.status, apiMsg)) {
      try {
        const models = await listAvailableModels(apiKey);
        const fallback = models.find((m) => m.id !== activeModel);
        if (fallback) {
          const retryResult = await callGemini({
            apiKey,
            model: fallback.id,
            userPrompt,
            schema,
            _retried: true,
          });
          retryResult._usedModel = fallback.id;
          return retryResult;
        }
      } catch {
        // fall through to readable error
      }
    }

    if (res.status === 400 || res.status === 403) {
      throw new Error(`API anahtarı veya model hatası: ${apiMsg}`);
    }
    if (res.status === 429) {
      throw new Error('Gemini API kota sınırına ulaşıldı. Bir dakika bekleyip tekrar dene.');
    }
    throw new Error(`Gemini yanıt veremedi (${activeModel}): ${apiMsg}`);
  }

  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini boş bir yanıt döndürdü. Lütfen tekrar dene.');
  }

  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('Gemini yanıtı JSON olarak çözümlenemedi.');
  }
}

export async function generateSongTone({ apiKey, model, query, extraContext = '' }) {
  const prompt = `Şu şarkı/sanatçı için Kozmos amfi tonu, Yamaha Pacifica HSS ayarları ve çalım rehberi oluştur:
İstek: "${query}"
${extraContext ? `Ek kullanıcı notu: "${extraContext}"` : ''}

Eğer kullanıcı sadece bir tarz veya atmosfer yazdıysa (ör. "90lar sıcak blues solo"), ona uygun yaratıcı bir başlık ve tam Kozmos + Pacifica ayarı üret.`;

  const result = await callGemini({
    apiKey,
    model,
    userPrompt: prompt,
    schema: SONG_TONE_SCHEMA,
  });

  result.kozmos = normalizeKozmos(result.kozmos);
  return result;
}

export async function refineToneWithAI({ apiKey, model, currentSong, feedback }) {
  const prompt = `Mevcut şarkı: "${currentSong.artist} - ${currentSong.songTitle}" (Ton: ${currentSong.key}, BPM: ${currentSong.bpm}).
Mevcut Kozmos amfi ayarları:
${JSON.stringify(currentSong.kozmos)}
Mevcut Yamaha Pacifica ayarları:
${JSON.stringify(currentSong.pacifica)}

Kullanıcının amfide denedikten sonraki geri bildirimi:
"${feedback}"

Bu geri bildirime göre Kozmos amfi kontrollerini (amfi modu, gain, 7 bant EQ, FX, Reverb, Delay) ve gerekiyorsa Yamaha Pacifica potans/manyetik önerilerini ince ayarla. Küçük ve hedefli düzeltmeler yap, ne değiştirdiğini changeSummary içinde kısaca anlat.`;

  const result = await callGemini({
    apiKey,
    model,
    userPrompt: prompt,
    schema: REFINE_SCHEMA,
  });

  result.kozmos = normalizeKozmos(result.kozmos);
  return result;
}

export async function testGeminiConnection({ apiKey, model }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Önce bir API anahtarı gir.');
  }
  const activeModel = (model || DEFAULT_GEMINI_MODEL).trim();
  const endpoint = `${GEMINI_BASE}/${encodeURIComponent(activeModel)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Sadece "OK" yaz.' }] }],
      generationConfig: { maxOutputTokens: 10 },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Bağlantı hatası (HTTP ${res.status})`;
    // Try discovering a working model automatically
    if (isModelNotSupportedError(res.status, msg)) {
      const models = await listAvailableModels(apiKey);
      if (models.length > 0) {
        const best = models[0].id;
        const retryRes = await fetch(
          `${GEMINI_BASE}/${encodeURIComponent(best)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: 'Sadece "OK" yaz.' }] }],
              generationConfig: { maxOutputTokens: 10 },
            }),
          }
        );
        if (retryRes.ok) {
          return { ok: true, switchedModel: best, availableModels: models };
        }
      }
    }
    throw new Error(msg);
  }
  const availableModels = await listAvailableModels(apiKey).catch(() => []);
  return { ok: true, switchedModel: null, availableModels };
}
