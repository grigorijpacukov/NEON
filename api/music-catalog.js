export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const path = String(req.query.path || '');
  if (!['/tracks/search', '/tracks/trending'].includes(path) && !/^\/tracks\/[a-zA-Z0-9_-]{2,100}$/.test(path)) {
    return res.status(400).json({ error: 'Unsupported catalog endpoint' });
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(req.query)) {
    if (key !== 'path' && typeof value === 'string') params.set(key, value);
  }
  params.set('app_name', 'NEON');

  const hosts = ['https://api.audius.co/v1', 'https://discoveryprovider.audius.co/v1'];
  let lastStatus = 502;
  for (const host of hosts) {
    try {
      const upstream = await fetch(host + path + '?' + params.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'NEON-Music/1.0' },
        signal: AbortSignal.timeout(12000)
      });
      if (!upstream.ok) {
        lastStatus = upstream.status;
        continue;
      }
      const data = await upstream.json();
      return res.status(200).json(data);
    } catch (_) {
      lastStatus = 502;
    }
  }
  return res.status(lastStatus).json({ error: 'Audius catalog unavailable', upstreamStatus: lastStatus });
}
