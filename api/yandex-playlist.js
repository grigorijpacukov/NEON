export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const raw = String(req.query.url || '');
  if (!raw || raw.length > 2048) return res.status(400).json({ error: 'Вставь ссылку на публичный плейлист Яндекс Музыки.' });

  let url;
  try { url = new URL(raw); } catch (_) {
    return res.status(400).json({ error: 'Некорректная ссылка.' });
  }
  const allowedHosts = new Set(['music.yandex.ru', 'music.yandex.com', 'music.yandex.kz', 'music.yandex.by', 'music.yandex.uz']);
  if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname)) {
    return res.status(400).json({ error: 'Поддерживаются только ссылки music.yandex.*' });
  }

  const match = url.pathname.match(/^\/playlists\/([a-zA-Z0-9._-]+)\/?$/);
  if (!match) return res.status(400).json({ error: 'Для пробной версии нужна публичная ссылка вида music.yandex.ru/playlists/…' });

  const playlistId = match[1];
  if (playlistId.length > 180) return res.status(400).json({ error: 'Слишком длинный идентификатор плейлиста.' });

  try {
    const upstreamUrl = 'https://api.music.yandex.net/playlist/' + encodeURIComponent(playlistId) + '?resumeStream=false&richTracks=true';
    const upstream = await fetch(upstreamUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'NEON-Music-Playlist-Import/1.0',
        'x-yandex-music-without-invocation-info': '1'
      },
      signal: AbortSignal.timeout(12000)
    });
    if (!upstream.ok) {
      return res.status(upstream.status === 404 ? 404 : 502).json({
        error: upstream.status === 404 ? 'Плейлист не найден или он закрытый.' : 'Яндекс Музыка не ответила на запрос.',
        upstreamStatus: upstream.status
      });
    }

    const payload = await upstream.json();
    const data = payload?.result || payload?.data || payload;
    const entries = Array.isArray(data?.tracks) ? data.tracks : [];
    const tracks = entries.map((entry) => {
      const t = entry?.track || entry;
      if (!t || !t.id) return null;
      const artists = Array.isArray(t.artists) ? t.artists.map(a => a?.name).filter(Boolean) : [];
      const album = Array.isArray(t.albums) ? t.albums[0] : null;
      return {
        id: String(t.id),
        title: String(t.title || 'Без названия').slice(0, 180),
        artists: artists.slice(0, 5),
        album: String(album?.title || '').slice(0, 180),
        albumId: album?.id ? String(album.id) : '',
        durationMs: Number(t.durationMs || 0),
        yandexUrl: 'https://music.yandex.ru/album/' + (album?.id ? encodeURIComponent(album.id) + '/track/' : '') + encodeURIComponent(t.id)
      };
    }).filter(Boolean).slice(0, 500);

    if (!tracks.length) return res.status(422).json({ error: 'В плейлисте не удалось найти доступные треки.' });
    return res.status(200).json({
      playlist: {
        title: String(data?.title || 'Плейлист Яндекс Музыки').slice(0, 180),
        trackCount: Number(data?.trackCount || tracks.length),
        owner: String(data?.owner?.name || data?.owner?.login || '').slice(0, 100)
      },
      tracks
    });
  } catch (error) {
    return res.status(502).json({ error: 'Не удалось получить публичный плейлист. Возможно, Яндекс изменил API или временно недоступен.' });
  }
}
