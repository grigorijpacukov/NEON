// Vercel serverless endpoint: keyless public web search via DuckDuckGo HTML.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const query = String(req.query && req.query.q || '').trim().slice(0, 180);
  if (query.length < 2) return res.status(400).json({ error: 'Введите не менее двух символов.' });
  try {
    const url = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query) + '&kl=ru-ru';
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NEONMusicSearch/1.0; +https://neon-red-kappa.vercel.app/)',
        'Accept': 'text/html,application/xhtml+xml'
      },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error('Search provider returned HTTP ' + response.status);
    const html = await response.text();
    const decode = value => String(value || '')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
    const clean = value => decode(String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
    const results = [];
    const linkPattern = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = linkPattern.exec(html)) && results.length < 15) {
      let target = decode(match[1]);
      try {
        const redirect = new URL(target, 'https://duckduckgo.com');
        const encoded = redirect.searchParams.get('uddg');
        if (encoded) target = decodeURIComponent(encoded);
      } catch (_) {}
      let parsed;
      try { parsed = new URL(target); } catch (_) { continue; }
      if (!['http:', 'https:'].includes(parsed.protocol)) continue;
      const title = clean(match[2]);
      if (!title) continue;
      results.push({ title, url: parsed.href, domain: parsed.hostname.replace(/^www\./, '') });
    }
    const snippets = [];
    const snippetPattern = /<(?:a|div)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div)>/gi;
    while ((match = snippetPattern.exec(html)) && snippets.length < 15) snippets.push(clean(match[1]));
    results.forEach((item, index) => { item.snippet = snippets[index] || ''; });
    return res.status(200).json({ query, provider: 'DuckDuckGo', results });
  } catch (error) {
    console.error('NEON music web search:', error && error.message);
    return res.status(502).json({ error: 'Поисковик временно не ответил. Попробуй ещё раз чуть позже.' });
  }
};
