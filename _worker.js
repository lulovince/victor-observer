// Cloudflare Pages 進階模式：/api/feed 由這裡處理，其餘交給靜態檔案
// /api/feed 每小時自動抓一次：靜慮林法行曆（活動）+ 靜慮林、解脫園 YouTube 最新影片
const SOURCES = {
  events: 'https://www.shineling.org/events/feed/',
  snl: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCdED8fLH3Hq9lgozA8fvx1A', // 靜慮林 Shi Ne Ling Monastery
  jty: 'https://www.youtube.com/feeds/videos.xml?channel_id=UChpAfS_XsgLKSDIVuZvX37A', // 解脫園 Jie Tuo Yuan
};
const CACHE_SECONDS = 3600;

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]) : ''; };
const blocks = (xml, name) => xml.match(new RegExp(`<${name}[\\s>][\\s\\S]*?</${name}>`, 'g')) || [];

export function parseEvents(xml, now = Date.now()) {
  const seen = new Set();
  return blocks(xml, 'item').map(it => ({ title: tag(it, 'title'), link: tag(it, 'link'), date: tag(it, 'pubDate') }))
    .map(e => ({ ...e, t: Date.parse(e.date) }))
    .filter(e => e.title && e.link.startsWith('https://www.shineling.org/') && !isNaN(e.t) && e.t > now - 2 * 3600e3)
    .filter(e => { const k = e.title + e.t; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.t - b.t)
    .slice(0, 6)
    .map(({ t, ...e }) => ({ ...e, date: new Date(t).toISOString() }));
}

export function parseVideos(xml) {
  return blocks(xml, 'entry').map(en => ({ id: tag(en, 'yt:videoId'), title: tag(en, 'title'), published: tag(en, 'published') }))
    .filter(v => /^[\w-]{11}$/.test(v.id)).slice(0, 6);
}

async function get(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (victor-observer.pages.dev feed)' }, cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true } });
    return r.ok ? await r.text() : '';
  } catch { return ''; }
}

async function feed(request, ctx) {
  const cache = caches.default;
  const key = new Request(new URL('/api/feed', request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  const [ev, snl, jty] = await Promise.all([get(SOURCES.events), get(SOURCES.snl), get(SOURCES.jty)]);
  const body = { updated: new Date().toISOString(), events: parseEvents(ev), videos: { snl: parseVideos(snl), jty: parseVideos(jty) } };
  const complete = body.events.length && body.videos.snl.length && body.videos.jty.length;
  const res = new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${complete ? CACHE_SECONDS : 300}` },
  });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/feed') return feed(request, ctx);
    // 原始檔不對外提供
    if (/^\/(gen\.py|article-.*\.txt|README\.md)$/.test(url.pathname)) return new Response('Not found', { status: 404 });
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    out.headers.set('X-Frame-Options', 'SAMEORIGIN');
    return out;
  },
};
