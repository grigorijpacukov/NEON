// Keyless web search for NEON Music. Try Google, Bing RSS, then DuckDuckGo HTML.
// This commit also triggers a fresh Vercel Preview build after the parser fix.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const query = String(req.query && req.query.q || '').trim().slice(0, 180);
  if (query.length < 2) return res.status(400).json({ error: 'Введите не менее двух символов.' });

  const decode = value => String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;|&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
  const clean = value => decode(String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  const safeResult = (title, rawUrl, snippet) => {
    try {
      const parsed = new URL(decode(rawUrl));
      if (!['http:', 'https:'].includes(parsed.protocol)) return null;
      return { title: clean(title), url: parsed.href, domain: parsed.hostname.replace(/^www\./, ''), snippet: clean(snippet).slice(0, 320) };
    } catch (_) { return null; }
  };
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
    'Accept': 'application/rss+xml, application/xml, text/html;q=0.9, */*;q=0.8',
    'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8'
  };
  const providers = [
    {
      name: 'Google',
      url: 'https://www.google.com/search?q=' + encodeURIComponent(query) + '&num=15',
      parse: body => {
        const results = [];
        const pattern = /<a[^>]+href="([^"]+)"[^>]*>[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>[\s\S]*?<\/a>/gi;
        let match;
        while ((match = pattern.exec(body)) && results.length < 15) {
          let target = decode(match[1]);
          if (target.startsWith('/url?')) {
            try { target = new URL(target, 'https://www.google.com').searchParams.get('q') || target; } catch (_) {}
          }
          const result = safeResult(match[2], target, '');
          if (result && result.title && !/(^|\.)google\./i.test(result.domain)) results.push(result);
        }
        return results;
      }
    },
    {
      name: 'Bing',
      url: 'https://www.bing.com/search?format=rss&q=' + encodeURIComponent(query),
      parse: body => {
        const results = [];
        const pattern = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
        let match;
        while ((match = pattern.exec(body)) && results.length < 15) {
          const item = match[1];
          const title = (item.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [,''])[1];
          const link = (item.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [,''])[1];
          const desc = (item.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [,''])[1];
          const result = safeResult(title, link, desc);
          if (result && result.title) results.push(result);
        }
        return results;
      }
    },
    {
      name: 'DuckDuckGo',
      url: 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query) + '&kl=ru-ru',
      parse: body => {
        const results = [];
        const pattern = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        let match;
        while ((match = pattern.exec(body)) && results.length < 15) {
          let target = decode(match[1]);
          try {
            const redirect = new URL(target, 'https://duckduckgo.com');
            const encoded = redirect.searchParams.get('uddg');
            if (encoded) target = decodeURIComponent(encoded);
          } catch (_) {}
          const result = safeResult(match[2], target, '');
          if (result && result.title) results.push(result);
        }
        return results;
      }
    }
  ];
  const failures = [];
  for (const provider of providers) {
    try {
      const response = await fetch(provider.url, { headers, signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        failures.push(provider.name + ' HTTP ' + response.status);
        continue;
      }
      const body = await response.text();
      const results = provider.parse(body);
      if (results.length) return res.status(200).json({ query, provider: provider.name, results });
      failures.push(provider.name + ' returned no parseable results (' + response.headers.get('content-type') + ', ' + body.length + ' bytes, ' + body.slice(0, 100).replace(/\s+/g, ' ') + ')');
    } catch (error) {
      failures.push(provider.name + ': ' + (error && error.message || 'request failed'));
    }
  }
  console.error('NEON music web search providers failed:', failures.join('; '));
  return res.status(502).json({ error: 'Сейчас поисковые сайты не отвечают серверу NEON. Попробуй ещё раз позже.' });
};
