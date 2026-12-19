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

// ---------- 帳號登入（Google）與 GM 面板 ----------
// 需要：Cloudflare Pages 綁定一個 KV，變數名稱 DB
const GOOGLE_CLIENT_ID = '730135565626-91hs7muss561k694lbts6dtmq452gl6t.apps.googleusercontent.com';
const GM_EMAILS = ['lulofriend@gmail.com'];
const SESSION_DAYS = 30;
const SITE_ORIGIN = 'https://victor-observer.pages.dev';

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
const cookieOf = (req, name) => { const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? m[1] : ''; };
const isGM = u => !!u && GM_EMAILS.includes((u.email || '').toLowerCase());
const clean = (v, n) => String(v ?? '').trim().slice(0, n);

async function currentUser(req, env) {
  const sid = cookieOf(req, 'vo_sess');
  if (!sid || !/^[\w-]{20,80}$/.test(sid)) return null;
  return await env.DB.get('sess:' + sid, 'json');
}

function sameOrigin(req) {
  const o = req.headers.get('Origin');
  return !o || o === new URL(req.url).origin || o === SITE_ORIGIN;
}

async function login(req, env) {
  const { credential } = await req.json().catch(() => ({}));
  if (!credential) return json({ error: '缺少登入資料' }, 400);
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential));
  if (!r.ok) return json({ error: '登入驗證失敗' }, 401);
  const t = await r.json();
  const okIss = t.iss === 'accounts.google.com' || t.iss === 'https://accounts.google.com';
  if (t.aud !== GOOGLE_CLIENT_ID || !okIss || String(t.email_verified) !== 'true' || Number(t.exp) * 1000 < Date.now()) return json({ error: '登入驗證失敗' }, 401);
  const user = { sub: t.sub, email: (t.email || '').toLowerCase(), name: clean(t.name || t.email, 80), picture: clean(t.picture, 400) };
  const now = new Date().toISOString();
  const prev = await env.DB.get('user:' + user.sub, 'json');
  await env.DB.put('user:' + user.sub, JSON.stringify({ ...user, firstSeen: prev?.firstSeen || now, lastSeen: now, logins: (prev?.logins || 0) + 1 }));
  const sid = crypto.randomUUID() + '-' + crypto.randomUUID();
  await env.DB.put('sess:' + sid, JSON.stringify(user), { expirationTtl: SESSION_DAYS * 86400 });
  return json({ user, gm: isGM(user) }, 200, { 'Set-Cookie': `vo_sess=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}` });
}

// 公告／活動
async function loadNews(env) { return (await env.DB.get('news', 'json')) || []; }
function activeNews(list, now = Date.now()) {
  return list.filter(n => n.visible && (!n.showFrom || Date.parse(n.showFrom + ':00+08:00') <= now) && (!n.showUntil || Date.parse(n.showUntil + ':00+08:00') > now))
    .sort((a, b) => (b.pinned - a.pinned) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
function sanitizeNews(b, old = {}) {
  const dt = v => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v || '') ? v : '';
  const link = clean(b.link, 500);
  return {
    id: old.id || crypto.randomUUID(),
    type: ['宣傳', '活動', '公告'].includes(b.type) ? b.type : '公告',
    title: clean(b.title, 80),
    body: clean(b.body, 1500),
    link: /^https?:\/\//i.test(link) ? link : '',
    linkText: clean(b.linkText, 30),
    eventAt: dt(b.eventAt),
    showFrom: dt(b.showFrom),
    showUntil: dt(b.showUntil),
    pinned: !!b.pinned,
    visible: b.visible !== false,
    createdAt: old.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

async function api(req, env, url) {
  const p = url.pathname, m = req.method;
  if (!env.DB) return json({ error: '資料庫尚未設定' }, 503);
  if (m !== 'GET' && !sameOrigin(req)) return json({ error: 'forbidden' }, 403);

  if (p === '/api/config') return json({ clientId: GOOGLE_CLIENT_ID });
  if (p === '/api/news' && m === 'GET') return json(activeNews(await loadNews(env)).map(({ showFrom, showUntil, visible, createdAt, ...n }) => n));
  if (p === '/api/login' && m === 'POST') return login(req, env);
  if (p === '/api/logout' && m === 'POST') {
    const sid = cookieOf(req, 'vo_sess'); if (sid) await env.DB.delete('sess:' + sid);
    return json({ ok: true }, 200, { 'Set-Cookie': 'vo_sess=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' });
  }
  const user = await currentUser(req, env);
  if (p === '/api/me') return json({ user, gm: isGM(user) });

  if (p.startsWith('/api/gm/')) {
    if (!isGM(user)) return json({ error: '沒有權限' }, 403);
    if (p === '/api/gm/news') {
      let list = await loadNews(env);
      if (m === 'GET') return json(list);
      if (m === 'POST') {
        const b = await req.json().catch(() => ({}));
        const old = b.id ? list.find(n => n.id === b.id) : null;
        const item = sanitizeNews(b, old || {});
        if (!item.title) return json({ error: '請填標題' }, 400);
        list = old ? list.map(n => n.id === old.id ? item : n) : [item, ...list];
        await env.DB.put('news', JSON.stringify(list.slice(0, 200)));
        return json(item);
      }
      if (m === 'DELETE') {
        const id = url.searchParams.get('id');
        await env.DB.put('news', JSON.stringify(list.filter(n => n.id !== id)));
        return json({ ok: true });
      }
    }
    if (p === '/api/gm/users' && m === 'GET') {
      const out = []; let cursor;
      do {
        const r = await env.DB.list({ prefix: 'user:', cursor });
        for (const k of r.keys) { const u = await env.DB.get(k.name, 'json'); if (u) out.push(u); }
        cursor = r.list_complete ? null : r.cursor;
      } while (cursor && out.length < 1000);
      out.sort((a, b) => String(b.lastSeen).localeCompare(String(a.lastSeen)));
      return json(out);
    }
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/feed') return feed(request, ctx);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(request, env, url); } catch (e) { return json({ error: '伺服器錯誤' }, 500); }
    }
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
