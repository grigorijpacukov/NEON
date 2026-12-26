export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900');
  res.setHeader('Access-Control-Allow-Origin', '*');
  const urls = [
    'https://rss.marketingtools.apple.com/api/v2/ru/music/most-played/100/songs.json',
    'https://rss.applemarketingtools.com/api/v2/ru/music/most-played/100/songs.json'
  ];
  let lastError = 'Chart unavailable';
  for (const url of urls) {
    try {
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'NEON-Music/1.0' },
        signal: AbortSignal.timeout(12000)
      });
      if (!upstream.ok) { lastError = 'Apple chart HTTP ' + upstream.status; continue; }
      const payload = await upstream.json();
      const results = payload?.feed?.results;
      if (!Array.isArray(results) || !results.length) { lastError = 'Apple chart returned no tracks'; continue; }
      return res.status(200).json({ source: 'Apple Music Russia', updatedAt: payload.feed.updated || null, results: results.slice(0, 100) });
    } catch (error) {
      lastError = error?.message || lastError;
    }
  }
  return res.status(502).json({ error: lastError });
}
