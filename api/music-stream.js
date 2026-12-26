import { Readable } from 'node:stream';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end('Method not allowed');
  const id = String(req.query.id || '');
  if (!/^[a-zA-Z0-9_-]{2,100}$/.test(id)) return res.status(400).end('Invalid track id');

  const hosts = ['https://api.audius.co/v1', 'https://discoveryprovider.audius.co/v1'];
  let upstream = null;
  let lastStatus = 502;
  for (const host of hosts) {
    try {
      const headers = { Accept: '*/*', 'User-Agent': 'NEON-Music/1.0' };
      if (req.headers.range) headers.Range = req.headers.range;
      const response = await fetch(host + '/tracks/' + encodeURIComponent(id) + '/stream?app_name=NEON', {
        headers, redirect: 'follow', signal: AbortSignal.timeout(20000)
      });
      if (response.ok || response.status === 206) {
        upstream = response;
        break;
      }
      lastStatus = response.status;
    } catch (_) {
      lastStatus = 502;
    }
  }
  if (!upstream || !upstream.body) return res.status(lastStatus).end('Audio stream unavailable');

  res.status(upstream.status);
  for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const value = upstream.headers.get(name);
    if (value) res.setHeader(name, value);
  }
  res.setHeader('Cache-Control', 'public, max-age=300');
  try {
    await new Promise((resolve, reject) => {
      Readable.fromWeb(upstream.body).on('error', reject).pipe(res).on('finish', resolve).on('error', reject);
    });
  } catch (_) {
    if (!res.headersSent) res.status(502);
    res.end();
  }
}
