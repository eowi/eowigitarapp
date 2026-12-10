/**
 * Kozmos Gitar Asistanı · Ücretsiz Web Akor & Ton Arama Worker'ı (Cloudflare Workers)
 *
 * Kurulum (2 Dakika, Ücretsiz, Kredi Kartı Gerekmez):
 * 1. https://dash.cloudflare.com -> Workers & Pages -> Create -> Create Worker
 * 2. "Edit code" diyerek bu dosyanın tamamını yapıştır -> Deploy.
 * 3. (İsteğe bağlı ama önerilen) Settings -> Variables and Secrets kısmına
 *    ücretsiz https://tavily.com anahtarını `TAVILY_API_KEY` adıyla ekle (ayda 1.000 ücretsiz arama).
 *    Tavily eklemesen bile AkorClub + DuckDuckGo üzerinden doğrudan çalışır!
 * 4. Worker URL'ini (https://....workers.dev) uygulamanın Ayarlar (⚙️) kısmına yapıştır.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS_HEADERS });
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|pre|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function searchWithTavily(query, apiKey) {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query: `${query} gitar akor chords ton key bpm`,
      search_depth: 'advanced',
      max_results: 5,
      include_answer: true,
      include_raw_content: false,
    }),
  });
  if (!res.ok) throw new Error(`Tavily HTTP ${res.status}`);
  const data = await res.json();

  const chunks = [];
  const sources = [];
  if (data.answer) {
    chunks.push(`[Özet]: ${data.answer}`);
  }
  for (const r of data.results || []) {
    if (r.url) sources.push({ title: r.title || r.url, url: r.url });
    if (r.content) {
      chunks.push(`[Kaynak: ${r.title || r.url}]\n${r.content.slice(0, 900)}`);
    }
  }
  return {
    engine: 'tavily',
    context: chunks.join('\n\n').slice(0, 4200),
    sources: sources.slice(0, 5),
  };
}

async function searchAkorClub(query) {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36';
  const searchUrl = `https://akorclub.com/?s=${encodeURIComponent(query)}`;
  const searchRes = await fetch(searchUrl, { headers: { 'User-Agent': ua } });
  if (!searchRes.ok) return null;
  const searchHtml = await searchRes.text();

  // Pick first song link matching akorclub.com/<artist>/<song>-akor/
  const linkMatches = [...searchHtml.matchAll(/href="(https:\/\/akorclub\.com\/[^"#?]+-akor\/?)"/gi)];
  const songUrl = linkMatches[0]?.[1];
  if (!songUrl) return null;

  const pageRes = await fetch(songUrl, { headers: { 'User-Agent': ua } });
  if (!pageRes.ok) return null;
  const pageHtml = await pageRes.text();

  // Extract main chord content (<pre> or article body)
  const preMatch = pageHtml.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  const bodyMatch = pageHtml.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const raw = preMatch ? preMatch[1] : bodyMatch ? bodyMatch[1] : pageHtml;
  const clean = stripHtml(raw).slice(0, 2600);
  if (clean.length < 40) return null;

  return {
    source: { title: 'AkorClub', url: songUrl },
    text: `[Kaynak: AkorClub (${songUrl})]\n${clean}`,
  };
}

async function searchDuckDuckGo(query) {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36';
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${query} chords key bpm akor`)}`;
  const res = await fetch(url, { headers: { 'User-Agent': ua } });
  if (!res.ok) return null;
  const html = await res.text();

  const snippets = [...html.matchAll(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => stripHtml(m[1]))
    .filter((s) => s.length > 20)
    .slice(0, 6);

  if (!snippets.length) return null;
  return {
    source: { title: 'Web Arama (DDG)', url: 'https://duckduckgo.com' },
    text: `[Web Arama Özetleri]\n- ${snippets.join('\n- ')}`,
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    let query = url.searchParams.get('q') || '';

    if (!query && request.method === 'POST') {
      try {
        const body = await request.json();
        query = String(body?.q || body?.query || '');
      } catch {
        // ignore
      }
    }

    query = query.trim();
    if (!query) {
      return jsonResponse({
        ok: true,
        status: 'Kozmos Arama Worker aktif!',
        hasTavily: Boolean(env?.TAVILY_API_KEY),
      });
    }

    try {
      // 1. Use Tavily if configured (highest accuracy for both Turkish & foreign songs)
      if (env?.TAVILY_API_KEY) {
        try {
          const tav = await searchWithTavily(query, env.TAVILY_API_KEY);
          if (tav.context) {
            return jsonResponse({ ok: true, ...tav });
          }
        } catch {
          // fall through to direct scrapers
        }
      }

      // 2. Built-in free AkorClub + DuckDuckGo parallel lookup (zero extra keys needed!)
      const [akorRes, ddgRes] = await Promise.allSettled([
        searchAkorClub(query),
        searchDuckDuckGo(query),
      ]);

      const parts = [];
      const sources = [];

      if (akorRes.status === 'fulfilled' && akorRes.value) {
        parts.push(akorRes.value.text);
        sources.push(akorRes.value.source);
      }
      if (ddgRes.status === 'fulfilled' && ddgRes.value) {
        parts.push(ddgRes.value.text);
        sources.push(ddgRes.value.source);
      }

      return jsonResponse({
        ok: parts.length > 0,
        engine: 'direct',
        context: parts.join('\n\n').slice(0, 4200),
        sources,
      });
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || 'Arama hatası' }, 500);
    }
  },
};
