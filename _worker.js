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
  const seen = new Set(), count = {};
  // 全天活動（例如每月線上禪修指導報名、禪修營）的 pubDate 是空的，改用 mec:startDate
  return blocks(xml, 'item').map(it => {
    const pub = tag(it, 'pubDate'), sd = tag(it, 'mec:startDate'), ed = tag(it, 'mec:endDate');
    const day = d => /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(d + 'T00:00:00+08:00') : NaN;
    const allDay = isNaN(Date.parse(pub));
    const t = allDay ? day(sd) : Date.parse(pub);
    const end = allDay ? (isNaN(day(ed)) ? t : day(ed)) + 86400e3 : t + 2 * 3600e3;
    return { title: tag(it, 'title'), link: tag(it, 'link'), allDay, t, end };
  })
    .filter(e => e.title && e.link.startsWith('https://www.shineling.org/') && !isNaN(e.t) && e.end > now)
    .filter(e => { const k = e.title + e.t; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.t - b.t)
    .filter(e => (count[e.title] = (count[e.title] || 0) + 1) <= 4) // 每週直播最多列 4 場，不把其他活動擠掉
    .slice(0, 8)
    .map(({ t, end, ...e }) => ({ ...e, date: new Date(t).toISOString() }));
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
  const key = new Request(new URL('/api/feed?v=2', request.url).toString());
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

// ---------- 線上共修堂 / 會員社群（D1 資料庫，綁定名稱 HDB）----------
const MATS = 18;
const STALE_MS = 60000;          // 60 秒沒回應視為離座
const MAX_SIT_SEC = 3 * 3600;    // 單次最多計 3 小時
const CRISIS_RE = /(自殺|自杀|想死|去死|不想活|活不下去|活著好累|活着好累|結束生命|结束生命|輕生|轻生|跳樓|跳楼|割腕|燒炭|烧炭|了結自己|了结自己|想消失|吞藥|吞药|不如死|死了算了|想離開這個世界|離開這世界)/;
const twDay = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
const nowS = () => Math.floor(Date.now() / 1000);

let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS profiles(sub TEXT PRIMARY KEY, email TEXT, nick TEXT, bio TEXT DEFAULT '', status TEXT DEFAULT '', video_url TEXT DEFAULT '', video_title TEXT DEFAULT '', color INTEGER DEFAULT 0, total_sec INTEGER DEFAULT 0, days INTEGER DEFAULT 0, last_day TEXT DEFAULT '', created INTEGER, muted_until INTEGER DEFAULT 0, banned INTEGER DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS seat_act(sub TEXT PRIMARY KEY, act TEXT, x1 INTEGER, y1 INTEGER, x2 INTEGER, y2 INTEGER, t INTEGER)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS seats(mat INTEGER PRIMARY KEY, sub TEXT UNIQUE, since INTEGER, last_seen INTEGER)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT, nick TEXT, text TEXT, ts INTEGER, kind TEXT DEFAULT 'msg', deleted INTEGER DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS dms(id INTEGER PRIMARY KEY AUTOINCREMENT, f TEXT, t TEXT, text TEXT, ts INTEGER, read INTEGER DEFAULT 0)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS dms_t ON dms(t, id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS dms_f ON dms(f, id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS friends(a TEXT, b TEXT, status TEXT, ts INTEGER, PRIMARY KEY(a,b))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS blocks(a TEXT, b TEXT, PRIMARY KEY(a,b))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT, f TEXT, target TEXT, kind TEXT, text TEXT, ts INTEGER, handled INTEGER DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS questions(id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT, nick TEXT, anon INTEGER, type TEXT, text TEXT, votes INTEGER DEFAULT 0, answered INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0, ts INTEGER)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS qvotes(qid INTEGER, sub TEXT, PRIMARY KEY(qid, sub))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS daily(day TEXT PRIMARY KEY, sec INTEGER DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, data TEXT, sub TEXT, crisis INTEGER DEFAULT 0, handled INTEGER DEFAULT 0, mailed INTEGER DEFAULT 0, ts INTEGER)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS parties(id INTEGER PRIMARY KEY AUTOINCREMENT, leader TEXT, alarm_at INTEGER DEFAULT 0, sound TEXT DEFAULT 'bowl', repeat_sec INTEGER DEFAULT 0, label TEXT DEFAULT '', ver INTEGER DEFAULT 0, created INTEGER)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS party_members(sub TEXT PRIMARY KEY, party INTEGER, joined INTEGER, ack_ver INTEGER DEFAULT 0)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS pm_party ON party_members(party)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS party_invites(party INTEGER, f TEXT, t TEXT, ts INTEGER, PRIMARY KEY(party, t))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_daily(sub TEXT, day TEXT, sec INTEGER DEFAULT 0, PRIMARY KEY(sub, day))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS journal(sub TEXT, day TEXT, minutes INTEGER DEFAULT 0, note TEXT DEFAULT '', updated INTEGER, PRIMARY KEY(sub, day))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS journal_prefs(sub TEXT PRIMARY KEY, public INTEGER DEFAULT 0)`),
  ]);
  schemaReady = true;
}

async function getProfile(db, user, create = true) {
  let p = await db.prepare('SELECT * FROM profiles WHERE sub=?').bind(user.sub).first();
  if (!p && create) {
    const nick = '修行者' + String(Math.floor(1000 + Math.random() * 9000));
    await db.prepare('INSERT OR IGNORE INTO profiles(sub,email,nick,color,created) VALUES(?,?,?,?,?)').bind(user.sub, user.email, nick, Math.floor(Math.random() * 7), Date.now()).run();
    p = await db.prepare('SELECT * FROM profiles WHERE sub=?').bind(user.sub).first();
  }
  return p;
}
const pubProfile = (p, gm) => p && ({ id: p.sub, nick: p.nick, bio: p.bio, status: p.status, video_url: p.video_url, video_title: p.video_title, color: p.color, total_min: Math.floor(p.total_sec / 60), days: p.days, gm: !!gm, created: p.created });
const gmSubs = async db => (await db.prepare(`SELECT sub FROM profiles WHERE email IN (${GM_EMAILS.map(() => '?').join(',')})`).bind(...GM_EMAILS).all()).results.map(r => r.sub);

// 起座：把這次打坐時間記進個人與當日總數
async function creditSeat(db, seat, endMs) {
  const sec = Math.max(0, Math.min(MAX_SIT_SEC, Math.floor((endMs - seat.since) / 1000)));
  const day = twDay(endMs);
  const stmts = [db.prepare('DELETE FROM seats WHERE mat=?').bind(seat.mat)];
  if (sec >= 30) {
    stmts.push(db.prepare(`UPDATE profiles SET total_sec=total_sec+?, days=days+(CASE WHEN last_day=? THEN 0 ELSE 1 END), last_day=? WHERE sub=?`).bind(sec, day, day, seat.sub));
    stmts.push(db.prepare('INSERT INTO daily(day,sec) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET sec=sec+excluded.sec').bind(day, sec));
    stmts.push(db.prepare('INSERT INTO user_daily(sub,day,sec) VALUES(?,?,?) ON CONFLICT(sub,day) DO UPDATE SET sec=sec+excluded.sec').bind(seat.sub, day, sec));
  }
  await db.batch(stmts);
}
async function sweepSeats(db) {
  const stale = (await db.prepare('SELECT * FROM seats WHERE last_seen<?').bind(Date.now() - STALE_MS).all()).results;
  for (const s of stale) await creditSeat(db, s, s.last_seen);
}
async function sysMsg(db, text) { await db.prepare(`INSERT INTO chat(sub,nick,text,ts,kind) VALUES('', '', ?, ?, 'sys')`).bind(text, Date.now()).run(); }
async function flagCrisis(db, sub, where, text) {
  await db.prepare(`INSERT INTO reports(f,target,kind,text,ts) VALUES(?,?,?,?,?)`).bind(sub, sub, 'crisis', where + '：' + text.slice(0, 300), Date.now()).run();
}
async function blockedEither(db, a, b) {
  return !!(await db.prepare('SELECT 1 FROM blocks WHERE (a=? AND b=?) OR (a=? AND b=?)').bind(a, b, b, a).first());
}
function cleanText(v, n) { return String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n); }
function canTalk(p) { return p && !p.banned && !(p.muted_until > Date.now()); }
const lastPost = new Map();
function tooFast(sub, ms = 1500) { const t = Date.now(), l = lastPost.get(sub) || 0; if (t - l < ms) return true; lastPost.set(sub, t); return false; }

// ---- 共修小隊與鬧鐘 ----
const PARTY_MAX = 8;
const SOUNDS = ['bowl', 'bell', 'gong', 'drum', 'muyu', 'qing', 'chime'];
const REPEATS = [0, 10, 15, 20, 30, 60];
const INVITE_TTL = 30 * 60e3;
async function myParty(db, sub) {
  const m = await db.prepare('SELECT party FROM party_members WHERE sub=?').bind(sub).first();
  return m ? await db.prepare('SELECT * FROM parties WHERE id=?').bind(m.party).first() : null;
}
async function newParty(db, sub) {
  const r = await db.prepare('INSERT INTO parties(leader,created) VALUES(?,?)').bind(sub, Date.now()).run();
  await db.prepare('INSERT OR REPLACE INTO party_members(sub,party,joined,ack_ver) VALUES(?,?,?,0)').bind(sub, r.meta.last_row_id, Date.now()).run();
  return await db.prepare('SELECT * FROM parties WHERE id=?').bind(r.meta.last_row_id).first();
}
async function leaveParty(db, sub) {
  const pt = await myParty(db, sub); if (!pt) return;
  await db.prepare('DELETE FROM party_members WHERE sub=?').bind(sub).run();
  const left = (await db.prepare('SELECT sub FROM party_members WHERE party=? ORDER BY joined ASC').bind(pt.id).all()).results;
  if (!left.length) await db.batch([db.prepare('DELETE FROM parties WHERE id=?').bind(pt.id), db.prepare('DELETE FROM party_invites WHERE party=?').bind(pt.id)]);
  else if (pt.leader === sub) await db.prepare('UPDATE parties SET leader=? WHERE id=?').bind(left[0].sub, pt.id).run();
}
async function partyState(db, sub) {
  const pt = await myParty(db, sub);
  const invites = (await db.prepare(`SELECT i.party, i.f, p.nick FROM party_invites i JOIN profiles p ON p.sub=i.f WHERE i.t=? AND i.ts>? AND NOT EXISTS(SELECT 1 FROM blocks b WHERE b.a=? AND b.b=i.f) ORDER BY i.ts DESC LIMIT 5`).bind(sub, Date.now() - INVITE_TTL, sub).all()).results.map(r => ({ party: r.party, id: r.f, nick: r.nick }));
  if (!pt) return { party: null, invites };
  const members = (await db.prepare('SELECT m.sub, m.ack_ver, p.nick FROM party_members m JOIN profiles p ON p.sub=m.sub WHERE m.party=? ORDER BY m.joined ASC').bind(pt.id).all()).results
    .map(r => ({ id: r.sub, nick: r.nick, leader: r.sub === pt.leader, awake: pt.alarm_at > 0 && r.ack_ver === pt.ver }));
  const pending = (await db.prepare('SELECT i.t, p.nick FROM party_invites i JOIN profiles p ON p.sub=i.t WHERE i.party=? AND i.ts>?').bind(pt.id, Date.now() - INVITE_TTL).all()).results.map(r => ({ id: r.t, nick: r.nick }));
  return { party: { id: pt.id, leader: pt.leader, members, pending, alarm: pt.alarm_at ? { at: pt.alarm_at, sound: pt.sound, repeat: pt.repeat_sec, label: pt.label, ver: pt.ver } : null }, invites };
}

// 留言通知：交給 victor-talks 引擎寄到 Victor 的信箱，成功才標記 mailed
async function mailMessage(env, db, x) {
  try {
    const d = x.data, late = Date.now() - x.ts > 600e3, mail = Object.values(d).join(' ').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0];
    const subject = (x.kind === 'one' ? '【網站申請】一對一修行交流' : '【網站留言】生命支持') + (x.crisis ? '（⚠ 想不開）' : '') + (d['稱呼'] ? '｜' + d['稱呼'] : '') + (late ? '（補寄）' : '');
    const rows = { ...d, 留言時間: new Date(x.ts).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }), 到GM面板處理: SITE_ORIGIN + '/gm' };
    const r = await env.TALKS.fetch('https://talks/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, rows, replyTo: mail }), signal: AbortSignal.timeout(25000) });
    if (r.ok) await db.prepare('UPDATE messages SET mailed=1 WHERE id=?').bind(x.id).run(); else console.log('mail failed', await r.text());
    return r.ok;
  } catch (e) { console.log('mail failed', e.message); return false; }
}
// 補寄之前沒寄成功、也還沒處理的留言
async function retryMail(env, db) {
  const l = (await db.prepare('SELECT * FROM messages WHERE mailed=0 AND handled=0 AND ts<? ORDER BY id LIMIT 5').bind(Date.now() - 60e3).all()).results;
  for (const x of l) if (!await mailMessage(env, db, { ...x, data: JSON.parse(x.data || '{}') })) break;
}

async function hallApi(req, env, url, user, ctx) {
  const db = env.HDB; if (!db) return json({ error: '資料庫尚未設定' }, 503);
  await ensureSchema(db);
  const p = url.pathname, m = req.method;
  const body = m === 'POST' ? await req.json().catch(() => ({})) : {};
  const gm = isGM(user);
  const me = user ? await getProfile(db, user) : null;
  if (me && me.banned && !gm) return json({ error: '此帳號已被停權' }, 403);
  const needLogin = () => json({ error: '請先登入' }, 401);

  // ---- 直播設定（公開）與問題 ----
  if (p === '/api/live' && m === 'GET') {
    const r = await db.prepare(`SELECT v FROM settings WHERE k='live'`).first();
    return json(r ? JSON.parse(r.v) : null);
  }
  if (p === '/api/q' && m === 'GET') {
    const rows = (await db.prepare(`SELECT id,nick,anon,type,text,votes,answered,ts FROM questions WHERE hidden=0 ORDER BY answered ASC, votes DESC, id DESC LIMIT 60`).all()).results;
    let mine = [];
    if (user) mine = (await db.prepare('SELECT qid FROM qvotes WHERE sub=?').bind(user.sub).all()).results.map(r => r.qid);
    return json(rows.map(q => ({ ...q, nick: q.anon ? '匿名' : q.nick, voted: mine.includes(q.id) })));
  }
  if (p === '/api/q' && m === 'POST') {
    if (!user) return needLogin();
    const text = cleanText(body.text, 500); if (text.length < 4) return json({ error: '請多寫一點內容' }, 400);
    if (tooFast(user.sub + ':q', 20000)) return json({ error: '送出太頻繁，請稍後再試' }, 429);
    const type = body.type === '想聽的主題' ? '想聽的主題' : '疑難雜症';
    await db.prepare('INSERT INTO questions(sub,nick,anon,type,text,ts) VALUES(?,?,?,?,?,?)').bind(user.sub, me.nick, body.anon ? 1 : 0, type, text, Date.now()).run();
    const crisis = CRISIS_RE.test(text); if (crisis) await flagCrisis(db, user.sub, '問題表單', text);
    return json({ ok: true, crisis });
  }
  if (p === '/api/q/vote' && m === 'POST') {
    if (!user) return needLogin();
    const id = body.id | 0;
    const had = await db.prepare('SELECT 1 FROM qvotes WHERE qid=? AND sub=?').bind(id, user.sub).first();
    if (had) await db.batch([db.prepare('DELETE FROM qvotes WHERE qid=? AND sub=?').bind(id, user.sub), db.prepare('UPDATE questions SET votes=MAX(0,votes-1) WHERE id=?').bind(id)]);
    else await db.batch([db.prepare('INSERT INTO qvotes(qid,sub) VALUES(?,?)').bind(id, user.sub), db.prepare('UPDATE questions SET votes=votes+1 WHERE id=?').bind(id)]);
    return json({ ok: true, voted: !had });
  }

  // ---- 個人頁 ----
  if (p === '/api/u' && m === 'GET') {
    const id = url.searchParams.get('id') || (user && user.sub);
    if (!id) return needLogin();
    const prof = await db.prepare('SELECT * FROM profiles WHERE sub=?').bind(id).first();
    if (!prof || (prof.banned && !gm)) return json({ error: '找不到這位會員' }, 404);
    const gms = await gmSubs(db);
    const friends = (await db.prepare(`SELECT COUNT(*) c FROM friends WHERE (a=? OR b=?) AND status='ok'`).bind(id, id).first()).c;
    let rel = null;
    if (user && user.sub !== id) {
      const f = await db.prepare('SELECT a,status FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)').bind(user.sub, id, id, user.sub).first();
      rel = { friend: f ? (f.status === 'ok' ? 'ok' : (f.a === user.sub ? 'sent' : 'received')) : 'none', blocked: !!(await db.prepare('SELECT 1 FROM blocks WHERE a=? AND b=?').bind(user.sub, id).first()) };
    }
    return json({ ...pubProfile(prof, gms.includes(id)), friends, rel, mine: !!user && user.sub === id });
  }
  if (p === '/api/u' && m === 'POST') {
    if (!user) return needLogin();
    const nick = cleanText(body.nick, 16), bio = cleanText(body.bio, 600), status = cleanText(body.status, 40);
    let vurl = cleanText(body.video_url, 300); if (vurl && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(vurl)) return json({ error: '影片連結目前只接受 YouTube' }, 400);
    if (nick.length < 1) return json({ error: '請填暱稱' }, 400);
    if (/gm|管理員|官方|victor/i.test(nick) && !gm) return json({ error: '這個暱稱保留給管理員' }, 400);
    const color = Math.max(0, Math.min(6, body.color | 0));
    await db.prepare('UPDATE profiles SET nick=?, bio=?, status=?, video_url=?, video_title=?, color=? WHERE sub=?').bind(nick, bio, status, vurl, cleanText(body.video_title, 120), color, user.sub).run();
    const crisis = CRISIS_RE.test(bio + status); if (crisis) await flagCrisis(db, user.sub, '個人頁', bio + ' / ' + status);
    return json({ ok: true, crisis });
  }

  // ---- 好友 / 封鎖 / 檢舉 ----
  if (p === '/api/friends' && m === 'GET') {
    if (!user) return needLogin();
    const rows = (await db.prepare(`SELECT f.a,f.b,f.status, p.sub, p.nick, p.status pst, p.color FROM friends f JOIN profiles p ON p.sub = (CASE WHEN f.a=? THEN f.b ELSE f.a END) WHERE f.a=? OR f.b=?`).bind(user.sub, user.sub, user.sub).all()).results;
    return json(rows.map(r => ({ id: r.sub, nick: r.nick, status: r.pst, color: r.color, rel: r.status === 'ok' ? 'ok' : (r.a === user.sub ? 'sent' : 'received') })));
  }
  if (p === '/api/friends' && m === 'POST') {
    if (!user) return needLogin();
    const to = String(body.id || ''), act = body.act;
    if (!to || to === user.sub) return json({ error: '無效' }, 400);
    if (act === 'add') {
      if (await blockedEither(db, user.sub, to)) return json({ error: '無法加這位為好友' }, 403);
      const rev = await db.prepare('SELECT status FROM friends WHERE a=? AND b=?').bind(to, user.sub).first();
      if (rev) await db.prepare(`UPDATE friends SET status='ok' WHERE a=? AND b=?`).bind(to, user.sub).run();
      else await db.prepare(`INSERT OR IGNORE INTO friends(a,b,status,ts) VALUES(?,?,'pending',?)`).bind(user.sub, to, Date.now()).run();
      return json({ ok: true, rel: rev ? 'ok' : 'sent' });
    }
    if (act === 'accept') { await db.prepare(`UPDATE friends SET status='ok' WHERE a=? AND b=?`).bind(to, user.sub).run(); return json({ ok: true, rel: 'ok' }); }
    if (act === 'remove') { await db.prepare('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)').bind(user.sub, to, to, user.sub).run(); return json({ ok: true, rel: 'none' }); }
    if (act === 'block') { await db.batch([db.prepare('INSERT OR IGNORE INTO blocks(a,b) VALUES(?,?)').bind(user.sub, to), db.prepare('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)').bind(user.sub, to, to, user.sub)]); return json({ ok: true }); }
    if (act === 'unblock') { await db.prepare('DELETE FROM blocks WHERE a=? AND b=?').bind(user.sub, to).run(); return json({ ok: true }); }
    return json({ error: '無效' }, 400);
  }
  if (p === '/api/report' && m === 'POST') {
    if (!user) return needLogin();
    if (tooFast(user.sub + ':r', 10000)) return json({ error: '請稍後再試' }, 429);
    await db.prepare('INSERT INTO reports(f,target,kind,text,ts) VALUES(?,?,?,?,?)').bind(user.sub, String(body.id || ''), 'report', cleanText(body.reason, 500), Date.now()).run();
    return json({ ok: true });
  }

  // ---- 私訊 ----
  if (p === '/api/dm' && m === 'GET') {
    if (!user) return needLogin();
    const w = url.searchParams.get('with');
    if (w) {
      const rows = (await db.prepare('SELECT id,f,t,text,ts FROM dms WHERE (f=? AND t=?) OR (f=? AND t=?) ORDER BY id DESC LIMIT 80').bind(user.sub, w, w, user.sub).all()).results.reverse();
      await db.prepare('UPDATE dms SET read=1 WHERE t=? AND f=? AND read=0').bind(user.sub, w).run();
      return json(rows);
    }
    const rows = (await db.prepare(`SELECT CASE WHEN d.f=? THEN d.t ELSE d.f END other, MAX(d.id) last, SUM(CASE WHEN d.t=? AND d.read=0 THEN 1 ELSE 0 END) unread FROM dms d WHERE d.f=? OR d.t=? GROUP BY other ORDER BY last DESC LIMIT 50`).bind(user.sub, user.sub, user.sub, user.sub).all()).results;
    const out = [];
    for (const r of rows) {
      const o = await db.prepare('SELECT nick,color FROM profiles WHERE sub=?').bind(r.other).first();
      const l = await db.prepare('SELECT text,ts,f FROM dms WHERE id=?').bind(r.last).first();
      const fr = await db.prepare(`SELECT 1 FROM friends WHERE ((a=? AND b=?) OR (a=? AND b=?)) AND status='ok'`).bind(user.sub, r.other, r.other, user.sub).first();
      out.push({ id: r.other, nick: o ? o.nick : '（已離開）', color: o ? o.color : 0, last: l && l.text, ts: l && l.ts, unread: r.unread, friend: !!fr });
    }
    return json(out);
  }
  if (p === '/api/dm' && m === 'POST') {
    if (!user) return needLogin();
    if (!canTalk(me) && !gm) return json({ error: '你目前被暫停發言' }, 403);
    const to = String(body.to || ''), text = cleanText(body.text, 500);
    if (!to || to === user.sub || !text) return json({ error: '無效' }, 400);
    if (tooFast(user.sub + ':dm')) return json({ error: '傳太快了，請稍等' }, 429);
    const target = await db.prepare('SELECT banned FROM profiles WHERE sub=?').bind(to).first();
    if (!target || target.banned) return json({ error: '找不到這位會員' }, 404);
    if (await blockedEither(db, user.sub, to)) return json({ error: '無法傳訊給這位會員' }, 403);
    const r = await db.prepare('INSERT INTO dms(f,t,text,ts) VALUES(?,?,?,?)').bind(user.sub, to, text, Date.now()).run();
    const crisis = CRISIS_RE.test(text); if (crisis) await flagCrisis(db, user.sub, '私訊', text);
    return json({ ok: true, id: r.meta.last_row_id, crisis });
  }

  // ---- 共修堂 ----
  if (p === '/api/hall/poll' && m === 'GET') {
    await sweepSeats(db);
    if (user) await db.prepare('UPDATE seats SET last_seen=? WHERE sub=?').bind(Date.now(), user.sub).run();
    const gms = await gmSubs(db);
    const seats = (await db.prepare('SELECT s.mat,s.sub,s.since,p.nick,p.status,p.color,a.act,a.x1,a.y1,a.x2,a.y2,a.t FROM seats s JOIN profiles p ON p.sub=s.sub LEFT JOIN seat_act a ON a.sub=s.sub AND a.t>=s.since').all()).results
      .map(s => ({ act: s.act ? { k: s.act, t: s.t, ...(s.act === 'walk' ? { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 } : {}) } : null, mat: s.mat, id: s.sub, since: s.since, nick: s.nick, status: s.status, color: s.color, gm: gms.includes(s.sub) }));
    const c = Math.max(0, parseInt(url.searchParams.get('c') || '0', 10));
    let chat = c
      ? (await db.prepare('SELECT id,sub,nick,text,ts,kind FROM chat WHERE id>? AND deleted=0 ORDER BY id ASC LIMIT 100').bind(c).all()).results
      : (await db.prepare('SELECT id,sub,nick,text,ts,kind FROM chat WHERE deleted=0 ORDER BY id DESC LIMIT 60').all()).results.reverse();
    let hidden = [];
    if (user) hidden = (await db.prepare('SELECT b FROM blocks WHERE a=?').bind(user.sub).all()).results.map(r => r.b);
    chat = chat.filter(x => !hidden.includes(x.sub)).map(x => ({ ...x, gm: gms.includes(x.sub) }));
    const del = c ? (await db.prepare('SELECT id FROM chat WHERE deleted=1 AND id>? ').bind(Math.max(0, c - 200)).all()).results.map(r => r.id) : [];
    const today = (await db.prepare('SELECT sec FROM daily WHERE day=?').bind(twDay()).first()) || { sec: 0 };
    const live = seats.reduce((a, s) => a + Math.min(MAX_SIT_SEC, (Date.now() - s.since) / 1000), 0);
    let unread = 0, ps = { party: null, invites: [] };
    if (user) ps = await partyState(db, user.sub);
    if (user) unread = (await db.prepare('SELECT COUNT(*) c FROM dms WHERE t=? AND read=0').bind(user.sub).first()).c;
    return json({ now: Date.now(), party: ps.party, invites: ps.invites, seats, chat, deleted: del, today_min: Math.floor((today.sec + live) / 60), unread, me: me ? { id: me.sub, nick: me.nick, status: me.status, color: me.color, muted: me.muted_until > Date.now() } : null, gm });
  }
  if (p === '/api/hall/sit' && m === 'POST') {
    if (!user) return needLogin();
    const mat = body.mat | 0; if (mat < 0 || mat >= MATS) return json({ error: '無效的坐墊' }, 400);
    await sweepSeats(db);
    const taken = await db.prepare('SELECT sub FROM seats WHERE mat=?').bind(mat).first();
    if (taken && taken.sub !== user.sub) return json({ error: '這個坐墊有人了' }, 409);
    const cur = await db.prepare('SELECT * FROM seats WHERE sub=?').bind(user.sub).first();
    if (cur) { await db.batch([db.prepare('UPDATE seats SET mat=? WHERE sub=?').bind(mat, user.sub), db.prepare('DELETE FROM seat_act WHERE sub=?').bind(user.sub)]); return json({ ok: true }); }
    await db.prepare('INSERT INTO seats(mat,sub,since,last_seen) VALUES(?,?,?,?)').bind(mat, user.sub, Date.now(), Date.now()).run();
    await sysMsg(db, '🪷 ' + me.nick + ' 入座，開始共修');
    return json({ ok: true });
  }
  // 動作：bow 頂禮、sit 打坐、walk 經行（在兩點間來回）
  if (p === '/api/hall/act' && m === 'POST') {
    if (!user) return needLogin();
    const act = String(body.act || '');
    if (!['bow', 'sit', 'walk'].includes(act)) return json({ error: '無效的動作' }, 400);
    if (!await db.prepare('SELECT 1 FROM seats WHERE sub=?').bind(user.sub).first()) return json({ error: '請先點一個坐墊入座' }, 409);
    if (tooFast(user.sub + ':act', 500)) return json({ error: '太快了，慢慢來 🙏' }, 429);
    const px = v => Math.max(60, Math.min(1236, Math.round(+v || 0))), py = v => Math.max(520, Math.min(790, Math.round(+v || 0)));
    const w = act === 'walk' ? [px(body.x1), py(body.y1), px(body.x2), py(body.y2)] : [0, 0, 0, 0];
    if (act === 'walk' && Math.hypot(w[2] - w[0], w[3] - w[1]) < 60) return json({ error: '兩端太近了，請點遠一點的地方' }, 400);
    const t = Date.now();
    await db.prepare('INSERT OR REPLACE INTO seat_act(sub,act,x1,y1,x2,y2,t) VALUES(?,?,?,?,?,?,?)').bind(user.sub, act, ...w, t).run();
    return json({ ok: true, t });
  }
  if (p === '/api/hall/stand' && m === 'POST') {
    if (!user) return needLogin();
    const cur = await db.prepare('SELECT * FROM seats WHERE sub=?').bind(user.sub).first();
    if (cur) { await creditSeat(db, cur, Date.now()); const mins = Math.floor(Math.min(MAX_SIT_SEC, (Date.now() - cur.since) / 1000) / 60); if (mins >= 1) await sysMsg(db, '🙏 ' + me.nick + ' 起座，這次共修了 ' + mins + ' 分鐘'); }
    return json({ ok: true });
  }
  if (p === '/api/hall/status' && m === 'POST') {
    if (!user) return needLogin();
    const status = cleanText(body.status, 40);
    await db.prepare('UPDATE profiles SET status=? WHERE sub=?').bind(status, user.sub).run();
    const crisis = CRISIS_RE.test(status); if (crisis) await flagCrisis(db, user.sub, '狀態列', status);
    return json({ ok: true, crisis });
  }
  if (p === '/api/hall/chat' && m === 'POST') {
    if (!user) return needLogin();
    if (!canTalk(me) && !gm) return json({ error: '你目前被暫停發言' }, 403);
    const text = cleanText(body.text, 300); if (!text) return json({ error: '空白訊息' }, 400);
    if (tooFast(user.sub + ':c')) return json({ error: '發言太快了，請稍等' }, 429);
    await db.prepare('INSERT INTO chat(sub,nick,text,ts) VALUES(?,?,?,?)').bind(user.sub, me.nick, text, Date.now()).run();
    const crisis = CRISIS_RE.test(text); if (crisis) await flagCrisis(db, user.sub, '世界頻道', text);
    return json({ ok: true, crisis });
  }
  // ---- 修行日記 ----
  if (p === '/api/journal' && m === 'GET') {
    const id = url.searchParams.get('id') || (user && user.sub);
    if (!id) return needLogin();
    const prof = await db.prepare('SELECT nick, banned FROM profiles WHERE sub=?').bind(id).first();
    if (!prof || (prof.banned && !gm)) return json({ error: '找不到這位會員' }, 404);
    const mine = !!user && user.sub === id;
    const pub = !!((await db.prepare('SELECT public FROM journal_prefs WHERE sub=?').bind(id).first()) || {}).public;
    if (!mine && (!pub || (user && await blockedEither(db, user.sub, id)))) return json({ mine, public: false, nick: prof.nick, private: true, entries: [] });
    const entries = (await db.prepare('SELECT day, minutes, note, updated FROM journal WHERE sub=? ORDER BY day DESC LIMIT 120').bind(id).all()).results;
    const out = { mine, public: pub, nick: prof.nick, today: twDay(), entries };
    if (mine) {
      const online = {};
      (await db.prepare('SELECT day, sec FROM user_daily WHERE sub=? ORDER BY day DESC LIMIT 120').bind(id).all()).results.forEach(r => online[r.day] = r.sec);
      const seat = await db.prepare('SELECT since FROM seats WHERE sub=?').bind(id).first();
      if (seat) online[twDay()] = (online[twDay()] || 0) + Math.min(MAX_SIT_SEC, Math.floor((Date.now() - seat.since) / 1000));
      out.online = Object.fromEntries(Object.entries(online).map(([d, sec]) => [d, Math.floor(sec / 60)]));
    }
    return json(out);
  }
  if (p === '/api/journal' && m === 'POST') {
    if (!user) return needLogin();
    if (body.act === 'privacy') {
      await db.prepare('INSERT INTO journal_prefs(sub, public) VALUES(?,?) ON CONFLICT(sub) DO UPDATE SET public=excluded.public').bind(user.sub, body.public ? 1 : 0).run();
      return json({ ok: true, public: !!body.public });
    }
    const day = String(body.day || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > twDay() || day < twDay(Date.now() - 366 * 86400e3)) return json({ error: '日期不正確' }, 400);
    if (body.act === 'delete') { await db.prepare('DELETE FROM journal WHERE sub=? AND day=?').bind(user.sub, day).run(); return json({ ok: true }); }
    if (tooFast(user.sub + ':j', 1500)) return json({ error: '存太快了，請稍等' }, 429);
    const minutes = Math.max(0, Math.min(1440, Math.round(+body.minutes || 0)));
    const note = String(body.note ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, 2000);
    if (!minutes && !note.trim()) return json({ error: '寫一點時間或筆記再儲存吧' }, 400);
    await db.prepare('INSERT INTO journal(sub,day,minutes,note,updated) VALUES(?,?,?,?,?) ON CONFLICT(sub,day) DO UPDATE SET minutes=excluded.minutes, note=excluded.note, updated=excluded.updated').bind(user.sub, day, minutes, note, Date.now()).run();
    const crisis = CRISIS_RE.test(note);
    // 只有公開的日記才通知管理者；私人日記只在本人畫面顯示求助專線
    if (crisis && ((await db.prepare('SELECT public FROM journal_prefs WHERE sub=?').bind(user.sub).first()) || {}).public) await flagCrisis(db, user.sub, '修行日記（公開）', note);
    return json({ ok: true, crisis });
  }
  if (p === '/api/hall/party' && m === 'POST') {
    if (!user) return needLogin();
    const act = String(body.act || '');
    let pt = await myParty(db, user.sub);
    const isLeader = pt && pt.leader === user.sub;
    if (act === 'invite') {
      const to = String(body.id || '');
      if (!to || to === user.sub) return json({ error: '無效' }, 400);
      if (tooFast(user.sub + ':pi', 2000)) return json({ error: '邀請太快了，請稍等' }, 429);
      const target = await db.prepare('SELECT nick, banned FROM profiles WHERE sub=?').bind(to).first();
      if (!target || target.banned) return json({ error: '找不到這位會員' }, 404);
      if (await blockedEither(db, user.sub, to)) return json({ error: '無法邀請這位會員' }, 403);
      if (pt && !isLeader) return json({ error: '只有隊長可以邀請' }, 403);
      if (!pt) pt = await newParty(db, user.sub);
      const n = (await db.prepare('SELECT COUNT(*) c FROM party_members WHERE party=?').bind(pt.id).first()).c;
      if (n >= PARTY_MAX) return json({ error: '小隊最多 ' + PARTY_MAX + ' 人' }, 400);
      if (await db.prepare('SELECT 1 FROM party_members WHERE sub=? AND party=?').bind(to, pt.id).first()) return json({ error: '他已經在你的小隊裡' }, 400);
      await db.prepare('INSERT OR REPLACE INTO party_invites(party,f,t,ts) VALUES(?,?,?,?)').bind(pt.id, user.sub, to, Date.now()).run();
      return json({ ok: true, nick: target.nick });
    }
    if (act === 'accept' || act === 'decline') {
      const pid = body.party | 0;
      const inv = await db.prepare('SELECT * FROM party_invites WHERE party=? AND t=? AND ts>?').bind(pid, user.sub, Date.now() - INVITE_TTL).first();
      await db.prepare('DELETE FROM party_invites WHERE party=? AND t=?').bind(pid, user.sub).run();
      if (act === 'decline') return json({ ok: true });
      if (!inv) return json({ error: '邀請已失效' }, 410);
      const target = await db.prepare('SELECT id FROM parties WHERE id=?').bind(pid).first();
      if (!target) return json({ error: '這個小隊已解散' }, 410);
      const n = (await db.prepare('SELECT COUNT(*) c FROM party_members WHERE party=?').bind(pid).first()).c;
      if (n >= PARTY_MAX) return json({ error: '小隊已滿' }, 400);
      if (pt && pt.id !== pid) await leaveParty(db, user.sub);
      await db.prepare('INSERT OR REPLACE INTO party_members(sub,party,joined,ack_ver) VALUES(?,?,?,0)').bind(user.sub, pid, Date.now()).run();
      return json({ ok: true });
    }
    if (act === 'leave') { await leaveParty(db, user.sub); return json({ ok: true }); }
    if (act === 'kick') {
      if (!isLeader) return json({ error: '只有隊長可以移出隊員' }, 403);
      const id = String(body.id || ''); if (id === user.sub) return json({ error: '無效' }, 400);
      await db.prepare('DELETE FROM party_members WHERE sub=? AND party=?').bind(id, pt.id).run();
      return json({ ok: true });
    }
    if (act === 'uninvite') {
      if (!isLeader) return json({ error: '只有隊長可以取消邀請' }, 403);
      await db.prepare('DELETE FROM party_invites WHERE party=? AND t=?').bind(pt.id, String(body.id || '')).run();
      return json({ ok: true });
    }
    if (act === 'alarm') {
      if (pt && !isLeader) return json({ error: '鬧鐘由隊長設定' }, 403);
      const at = Math.round(+body.at || 0), now = Date.now();
      if (!(at > now - 5000 && at < now + 24 * 3600e3)) return json({ error: '時間要在 24 小時內' }, 400);
      const sound = SOUNDS.includes(body.sound) ? body.sound : 'bowl';
      const rep = REPEATS.includes(body.repeat | 0) ? body.repeat | 0 : 0;
      if (!pt) pt = await newParty(db, user.sub);
      await db.prepare('UPDATE parties SET alarm_at=?, sound=?, repeat_sec=?, label=?, ver=ver+1 WHERE id=?').bind(at, sound, rep, cleanText(body.label, 30), pt.id).run();
      return json({ ok: true });
    }
    if (act === 'clear') {
      if (!pt) return json({ ok: true });
      if (!isLeader) return json({ error: '鬧鐘由隊長設定' }, 403);
      await db.prepare('UPDATE parties SET alarm_at=0, ver=ver+1 WHERE id=?').bind(pt.id).run();
      return json({ ok: true });
    }
    if (act === 'ack') {
      if (pt) await db.prepare('UPDATE party_members SET ack_ver=? WHERE sub=? AND party=?').bind(body.ver | 0, user.sub, pt.id).run();
      return json({ ok: true });
    }
    return json({ error: '無效' }, 400);
  }


  // ---- 網站留言／一對一申請：存進資料庫（GM 面板看得到），再寄通知到信箱 ----
  if (p === '/api/contact' && m === 'POST') {
    const kind = body.kind === 'one' ? 'one' : 'now';
    if (body._honey) return json({ ok: true });
    const ip = req.headers.get('CF-Connecting-IP') || '';
    if (ip && tooFast('ip:' + ip, 8000)) return json({ error: '送出太頻繁，請稍後再試' }, 429);
    const data = {};
    for (const [k, v] of Object.entries(body.fields || {})) { if (Object.keys(data).length < 12) data[cleanText(k, 20)] = cleanText(v, 5000); }
    const all = Object.values(data).join(' ');
    if (all.trim().length < 2) return json({ error: '請填寫內容' }, 400);
    const crisis = CRISIS_RE.test(all) || data['目前狀態'] === '有想不開的念頭';
    const r = await db.prepare('INSERT INTO messages(kind,data,sub,crisis,ts) VALUES(?,?,?,?,?)').bind(kind, JSON.stringify(data), user ? user.sub : '', crisis ? 1 : 0, Date.now()).run();
    const id = r.meta.last_row_id;
    const mail = mailMessage(env, db, { id, kind, data, crisis, ts: Date.now() });
    if (ctx && ctx.waitUntil) ctx.waitUntil(mail);
    return json({ ok: true, crisis });
  }

  // ---- GM 管理 ----
  if (p.startsWith('/api/gm/') && !gm) return json({ error: '沒有權限' }, 403);
  if (p === '/api/gm/live' && m === 'POST') {
    const v = {
      enabled: body.enabled !== false, weekday: Math.max(0, Math.min(6, body.weekday | 0)),
      time: /^\d{2}:\d{2}$/.test(body.time || '') ? body.time : '20:30', duration: Math.max(15, Math.min(240, body.duration | 0 || 60)),
      meet: /^https:\/\/meet\.google\.com\/[\w-]+/.test(body.meet || '') ? body.meet.trim() : '',
      topic: cleanText(body.topic, 80), note: cleanText(body.note, 300), skip: /^\d{4}-\d{2}-\d{2}$/.test(body.skip || '') ? body.skip : '',
    };
    await db.prepare(`INSERT INTO settings(k,v) VALUES('live',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v`).bind(JSON.stringify(v)).run();
    return json(v);
  }
  if (p === '/api/gm/q' && m === 'GET') return json((await db.prepare('SELECT * FROM questions ORDER BY answered ASC, votes DESC, id DESC LIMIT 200').all()).results);
  if (p === '/api/gm/q' && m === 'POST') {
    const id = body.id | 0;
    if (body.act === 'answered') await db.prepare('UPDATE questions SET answered=? WHERE id=?').bind(body.v ? Date.now() : 0, id).run();
    if (body.act === 'hide') await db.prepare('UPDATE questions SET hidden=? WHERE id=?').bind(body.v ? 1 : 0, id).run();
    if (body.act === 'delete') await db.batch([db.prepare('DELETE FROM questions WHERE id=?').bind(id), db.prepare('DELETE FROM qvotes WHERE qid=?').bind(id)]);
    return json({ ok: true });
  }
  if (p === '/api/gm/reports' && m === 'GET') {
    const rows = (await db.prepare('SELECT r.*, pf.nick fnick, pt.nick tnick, pt.email temail FROM reports r LEFT JOIN profiles pf ON pf.sub=r.f LEFT JOIN profiles pt ON pt.sub=r.target ORDER BY r.handled ASC, r.id DESC LIMIT 200').all()).results;
    return json(rows);
  }
  if (p === '/api/gm/reports' && m === 'POST') { await db.prepare('UPDATE reports SET handled=1 WHERE id=?').bind(body.id | 0).run(); return json({ ok: true }); }
  if (p === '/api/gm/chat' && m === 'POST') { await db.prepare('UPDATE chat SET deleted=1 WHERE id=?').bind(body.id | 0).run(); return json({ ok: true }); }
  if (p === '/api/gm/member' && m === 'POST') {
    const id = String(body.id || '');
    if (body.act === 'mute') await db.prepare('UPDATE profiles SET muted_until=? WHERE sub=?').bind(Date.now() + Math.max(1, body.hours | 0 || 24) * 3600e3, id).run();
    if (body.act === 'unmute') await db.prepare('UPDATE profiles SET muted_until=0 WHERE sub=?').bind(id).run();
    if (body.act === 'ban') await db.batch([db.prepare('UPDATE profiles SET banned=1 WHERE sub=?').bind(id), db.prepare('DELETE FROM seats WHERE sub=?').bind(id)]);
    if (body.act === 'unban') await db.prepare('UPDATE profiles SET banned=0 WHERE sub=?').bind(id).run();
    return json({ ok: true });
  }
  if (p === '/api/gm/messages' && m === 'GET' && ctx && ctx.waitUntil) ctx.waitUntil(retryMail(env, db).catch(() => {}));
  if (p === '/api/gm/messages' && m === 'GET') return json((await db.prepare('SELECT * FROM messages ORDER BY handled ASC, id DESC LIMIT 200').all()).results.map(x => ({ ...x, data: JSON.parse(x.data || '{}') })));
  if (p === '/api/gm/messages' && m === 'POST') { await db.prepare('UPDATE messages SET handled=? WHERE id=?').bind(body.v ? 1 : 0, body.id | 0).run(); return json({ ok: true }); }
  if (p === '/api/gm/members' && m === 'GET') {
    return json((await db.prepare('SELECT sub,email,nick,status,total_sec,days,created,muted_until,banned FROM profiles ORDER BY created DESC LIMIT 500').all()).results);
  }
  return null;
}

async function api(req, env, url, ctx) {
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
  if (p === '/api/me') {
    let prof = null;
    if (user && env.HDB) { try { await ensureSchema(env.HDB); prof = await getProfile(env.HDB, user); } catch (e) {} }
    return json({ user: user && { id: user.sub, email: user.email, name: prof ? prof.nick : user.name, picture: user.picture }, gm: isGM(user), nick: prof && prof.nick });
  }
  // ---- 每日法談：公開範圍由 GM 設定（不用登入／要登入），轉給 victor-talks 引擎（Service binding：TALKS）----
  if (p.startsWith('/api/talks/')) {
    const sub = p.slice('/api/talks'.length);
    if (!user) { // 沒登入：只能讀清單和單篇，要不要開放由引擎依 GM 設定決定
      if (m !== 'GET' || !/^\/(posts|post\/\d+)$/.test(sub)) return json({ error: '請先登入' }, 401);
      if (!env.TALKS) return json({ error: '每日法談還沒接上，請稍後再試' }, 503);
      return env.TALKS.fetch('https://talks/api' + sub + url.search, { headers: { 'X-Talks-User': encodeURIComponent('{"anon":true}') } });
    }
    const gm = isGM(user);
    if (sub.startsWith('/gm/') && !gm) return json({ error: '沒有權限' }, 403);
    if (!env.TALKS) return json({ error: '每日法談還沒接上，請稍後再試' }, 503);
    let nick = user.name;
    if (env.HDB && !gm) { await ensureSchema(env.HDB); const pr = await getProfile(env.HDB, user); if (pr && pr.banned) return json({ error: '此帳號已被停權' }, 403); if (pr) nick = pr.nick; }
    return env.TALKS.fetch('https://talks/api' + sub + url.search, { method: m, headers: { 'Content-Type': 'application/json', 'X-Talks-User': encodeURIComponent(JSON.stringify({ email: user.email, name: nick, gm })) }, body: m === 'POST' ? await req.text() : undefined });
  }
  if (/^\/api\/(live|q|q\/vote|u|friends|report|dm|journal|hall\/\w+|contact|gm\/(live|q|reports|chat|member|members|messages))$/.test(p)) {
    const h = await hallApi(req, env, url, user, ctx);
    if (h) return h;
  }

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

// 共修堂背景（解脫園寺大殿，取自 LULO 1，第一次讀取後存進 KV）
const HALL_BG_SRC = ['https://lulo1.pages.dev/assets/jietuo/vimokkha_hall.e25a42573e69.webp', 'https://lulo3new.netlify.app/assets/jietuo/vimokkha_hall.e25a42573e69.webp'];
async function hallBg(env) {
  let buf = env.DB ? await env.DB.get('asset:hallbg', 'arrayBuffer') : null;
  if (!buf) {
    for (const u of HALL_BG_SRC) {
      try { const r = await fetch(u); if (r.ok && (r.headers.get('content-type') || '').includes('image')) { buf = await r.arrayBuffer(); break; } } catch (e) {}
    }
    if (buf && env.DB) await env.DB.put('asset:hallbg', buf);
  }
  if (!buf) return new Response('not found', { status: 404 });
  return new Response(buf, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=604800' } });
}

// 網站內容更新（sitemap 有變）時，自動通知 Bing 等支援 IndexNow 的搜尋引擎
const INDEXNOW_KEY = '330ee9d613cb4dd04fbd58f0b81e677b';
let indexNowDone = false;
async function indexNow(env) {
  if (indexNowDone) return; indexNowDone = true;
  const xml = await (await env.ASSETS.fetch(new Request(SITE_ORIGIN + '/sitemap.xml'))).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)/g)].map(m => [m[1], m[2]]);
  if (!urls.length) return;
  const old = (await env.DB.get('indexnow', 'json')) || {};
  const changed = urls.filter(([u, d]) => old[u] !== d).map(x => x[0]);
  if (!changed.length) return;
  const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: new URL(SITE_ORIGIN).host, key: INDEXNOW_KEY, keyLocation: SITE_ORIGIN + '/' + INDEXNOW_KEY + '.txt', urlList: changed }) });
  if (r.ok) await env.DB.put('indexnow', JSON.stringify(Object.fromEntries(urls)));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/feed') return feed(request, ctx);
    if (url.pathname === '/hall-bg.webp') return hallBg(env);
    // Google Search Console 擁有權驗證（請保留，移除會失去驗證）
    if (url.pathname === '/google73abeca29a8a0840.html') return new Response('google-site-verification: google73abeca29a8a0840.html', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    if (url.pathname.startsWith('/api/')) {
      try { return await api(request, env, url, ctx); } catch (e) { return json({ error: '伺服器錯誤' }, 500); }
    }
    // 原始檔不對外提供
    if (/^\/engine(\/|$)/i.test(url.pathname)) return new Response('Not found', { status: 404 });
    if (/^\/(gen\.py|content-.*\.html|article-.*\.txt|README\.md)$/.test(url.pathname)) return new Response('Not found', { status: 404 });
    if (url.pathname === '/' && url.origin === SITE_ORIGIN) ctx.waitUntil(indexNow(env).catch(() => {}));
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    out.headers.set('X-Frame-Options', 'SAMEORIGIN');
    return out;
  },
};
