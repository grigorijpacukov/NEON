'use strict';
const { Readable } = require('node:stream');

const ALLOWED_HOST = host =>
  host === 'api.audius.co' || host.endsWith('.audius.co') ||
  host === 'archive.org' || host.endsWith('.archive.org') ||
  host === 'commons.wikimedia.org' ||
  host === 'upload.wikimedia.org' ||
  host === 'cdn.jsdelivr.net' ||
  host === 'unpkg.com';

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const raw = typeof req.query.url === 'string' ? req.query.url : '';
  if (!raw || raw.length > 4096) {
    return res.status(400).json({ error: 'Missing or invalid URL' });
  }

  let target;
  try {
    target = new URL(raw);
  } catch (_) {
    return res.status(400).json({ error: 'Invalid URL' });
  }

  if (target.protocol !== 'https:' || !ALLOWED_HOST(target.hostname.toLowerCase())) {
    return res.status(403).json({ error: 'Source is not allowed' });
  }

  try {
    const headers = { 'User-Agent': 'NEON-Music/1.0' };
    if (req.headers.range) headers.Range = req.headers.range;
    if (req.headers['if-none-match']) headers['If-None-Match'] = req.headers['if-none-match'];
    if (req.headers['if-modified-since']) headers['If-Modified-Since'] = req.headers['if-modified-since'];

    const controller = new AbortController();
    const headerTimeout = setTimeout(() => controller.abort(), 15000);
    let upstream;
    try {
      upstream = await fetch(target.toString(), {
        method: req.method,
        headers,
        redirect: 'follow',
        signal: controller.signal
      });
    } finally {
      clearTimeout(headerTimeout);
    }

    let finalUrl;
    try { finalUrl = new URL(upstream.url); } catch (_) {}
    if (!finalUrl || finalUrl.protocol !== 'https:' || !ALLOWED_HOST(finalUrl.hostname.toLowerCase())) {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      return res.status(502).json({ error: 'Upstream redirect was blocked' });
    }

    res.statusCode = upstream.status;
    const passHeaders = [
      'content-type', 'content-range', 'accept-ranges',
      'last-modified', 'etag', 'expires'
    ];
    for (const name of passHeaders) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    const length = upstream.headers.get('content-length');
    if (length && (req.headers.range || upstream.status === 206)) {
      res.setHeader('Content-Length', length);
    }
    res.setHeader('Cache-Control', target.hostname === 'cdn.jsdelivr.net' || target.hostname === 'unpkg.com'
      ? 'public, max-age=3600, stale-while-revalidate=86400'
      : 'public, max-age=60, stale-while-revalidate=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'HEAD' || !upstream.body) return res.end();
    Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    if (!res.headersSent) return res.status(504).json({ error: 'Source timed out', detail: String(error.message || error).slice(0, 180) });
    res.destroy(error);
  }
};
