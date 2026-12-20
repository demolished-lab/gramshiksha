export type MediaSource =
  | { kind: 'youtube'; embedUrl: string; sourceUrl: string }
  | { kind: 'direct'; sourceUrl: string }
  | { kind: 'external'; sourceUrl: string };

function youtubeId(url: URL): string | null {
  if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
  if (url.hostname.endsWith('youtube.com')) {
    if (url.pathname === '/watch') return url.searchParams.get('v');
    if (url.pathname.startsWith('/shorts/')) return url.pathname.split('/')[2] || null;
    if (url.pathname.startsWith('/embed/')) return url.pathname.split('/')[2] || null;
  }
  return null;
}

export function classifyMediaUrl(raw: string): MediaSource {
  try {
    const url = new URL(raw);
    const id = youtubeId(url);
    if (id && /^[\w-]{6,}$/.test(id)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1`,
        sourceUrl: raw,
      };
    }
    if (/\.(mp4|webm|m3u8)(\?|#|$)/i.test(url.pathname + url.search + url.hash)) {
      return { kind: 'direct', sourceUrl: raw };
    }
    return { kind: 'external', sourceUrl: raw };
  } catch {
    return { kind: 'external', sourceUrl: raw };
  }
}
