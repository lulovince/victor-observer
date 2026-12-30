// 每日法談引擎：每天自動把一集靜慮林官方 Podcast 轉成文字、整理重點，附上 YouTube 影片
// 沒有公開網址，只有 victor-observer 網站能透過 Service binding（名稱 TALKS）呼叫；登入由網站負責
import { DurableObject } from 'cloudflare:workers';
import * as OpenCC from 'opencc-js/cn2t';
import { VIDEO_INDEX } from './videos.js';

const MAIL_TO = 'lulofriend@gmail.com', SITE = 'https://victor-observer.pages.dev';
const RSS = 'https://anchor.fm/s/15ce9248/podcast/rss';
const STT = '@cf/openai/whisper-large-v3-turbo';
const LLMS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/zai-org/glm-4.7-flash', '@cf/qwen/qwen3-30b-a3b-fp8'];
const CHUNK_SEC = 90, PARALLEL = 4, HOUR = 3600e3, TW = 8 * HOUR, MAX_QUEUE = 3;
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36', 'Accept-Language': 'zh-TW,zh;q=0.9' };
const HINT = '以下是隆波帕默尊者的佛法開示，由譯者同聲翻譯成中文，使用繁體中文與標點符號。常見用語：覺性、覺知、知者、觀者、心、所緣、名色、五蘊、三法印、無常、苦、無我、四念處、經行、念誦「佛陀」、戒定慧、禪定、心安住、昏沉、散亂、道與果、初果、阿羅漢、隆布敦長老、解脫園。';

const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h } });
const clean = (v, n) => String(v ?? '').trim().slice(0, n);
let conv; const tw = s => (conv ||= OpenCC.Converter({ from: 'cn', to: 'tw' }))(String(s || ''));
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
const tag = (x, n) => { const m = x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`)); return m ? decode(m[1]) : ''; };
const secs = s => String(s || '').split(':').reduce((a, b) => a * 60 + (+b || 0), 0);
export const talkDate = t => { const m = String(t).match(/(20\d\d)\s*[年.\/-]\s*(\d{1,2})\s*[月.\/-]\s*(\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const twDay = t => new Date(t + TW).toISOString().slice(0, 10);

export function parseRss(xml) {
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(it => {
    const e = it.match(/<enclosure\s[^>]*>/)?.[0] || '', raw = decode(e.match(/url="([^"]+)"/)?.[1] || '');
    const inner = raw.match(/\/play\/\d+\/(https?%3A.+)$/i);
    const title = tag(it, 'title');
    return { guid: tag(it, 'guid') || raw, title, date: talkDate(title), pub: Date.parse(tag(it, 'pubDate')) || 0, audio: inner ? decodeURIComponent(inner[1]) : raw, page: tag(it, 'link'), len: +(e.match(/length="(\d+)"/)?.[1] || 0), dur: secs(tag(it, 'itunes:duration')) };
  }).filter(e => e.title && /^https:\/\//.test(e.audio));
}
const core = t => tw(t).split(/::|——|—|｜|\||:/)[0].replace(/^(中文字幕|同聲字幕|清晰版|D\d+)/, '').replace(/[^\p{L}\p{N}]/gu, '');
export function sim(a, b) {
  a = core(a); b = core(b); if (a.length < 2 || b.length < 2) return 0;
  const g = s => new Set([...s].slice(1).map((c, i) => [...s][i] + c)), A = g(a), B = g(b); let n = 0; for (const x of A) if (B.has(x)) n++;
  return 2 * n / (A.size + B.size);
}
// 清掉 Whisper 在靜音處常見的幻聽與重複
export function tidy(s) {
  s = tw(s).replace(/\uFFFD/g, '').replace(/[ＢB﹑]+/g, '，').replace(/隆[坡破]/g, '隆波').replace(/脫波/g, '托缽').replace(/(請不吝|請勿吝嗇)?[^，。]*?(點贊|點讚|訂閱|打賞支持明鏡|Amara\.org|字幕志願者|字幕由)[^。，]*[。，]?/g, '');
  s = s.replace(/(.{2,20}?)(?:[，。、\s]*\1){3,}/g, '$1');
  s = s.replace(/([\p{Script=Han}，。！？、；：])\s+(?=[\p{Script=Han}，。！？、；：「」])/gu, '$1').replace(/,/g, '，').replace(/\?/g, '？').replace(/!/g, '！').replace(/([，。！？])\1+/g, '$1');
  return s.trim();
}
export function joinSegments(r) {
  const seg = (r?.segments || []).map(x => String(x.text || '').trim()).filter(Boolean);
  if (!seg.length) return tidy(r?.text || '');
  return tidy(seg.map(x => /[，。！？、；：,.!?…」]$/.test(x) ? x : x + '，').join('')).replace(/，$/, '');
}
// 校對結果只有在長度合理、大部分字相同時才採用，避免 AI 改寫或漏段
export function accept(a, b) {
  b = tw(String(b || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()); const n = s => [...s.replace(/[^\p{Script=Han}]/gu, '')], x = n(a), y = n(b);
  if (!y.length || y.length < x.length * .75 || y.length > x.length * 1.12) return a;
  const c = new Map(); for (const k of x) c.set(k, (c.get(k) || 0) + 1); let same = 0; for (const k of y) if (c.get(k) > 0) { c.set(k, c.get(k) - 1); same++; }
  return same / y.length >= .82 ? b : a;
}
const PROOF = '你是佛法法談逐字稿的校對員。只做三件事：改正語音辨識的同音錯字、補上通順的標點、刪掉口吃造成的重複字詞。不可改寫句子、不可增加內容、不可摘要、不可漏掉任何一句。聽不懂的地方保留原字。使用台灣繁體中文。常見詞：隆波、隆波帕默、隆布敦、覺性、覺知、知者、觀者、觀身、觀心、所緣、名色、五蘊、三法印、無常、苦、無我、四念處、經行、念誦佛陀、出入息、戒定慧、禪定、安住、昏沉、散亂、開發智慧、證悟、初果、三果、阿羅漢、梵天、托缽、迦葉佛、波羅蜜、解脫園。現場提問會叫號碼，例如「7號」，保留即可。只輸出校對後的文字，不要任何說明。';
const isQuota = e => /4006|neuron|daily free|quota|allocation/i.test(String(e?.message || e));

export class Engine extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.q = (s, ...a) => ctx.storage.sql.exec(s, ...a).toArray();
    ctx.blockConcurrencyWhile(async () => {
      this.q(`CREATE TABLE IF NOT EXISTS ep(guid TEXT PRIMARY KEY,title TEXT,date TEXT,pub INTEGER,audio TEXT,page TEXT,len INTEGER,dur INTEGER)`);
      this.q(`CREATE TABLE IF NOT EXISTS post(id INTEGER PRIMARY KEY AUTOINCREMENT,guid TEXT UNIQUE,title TEXT,date TEXT,dur INTEGER,audio TEXT,page TEXT,len INTEGER,via TEXT,status TEXT,n INTEGER DEFAULT 0,video TEXT DEFAULT '',vtitle TEXT DEFAULT '',vsrc TEXT DEFAULT '',summary TEXT DEFAULT '',text TEXT DEFAULT '',err TEXT DEFAULT '',tries INTEGER DEFAULT 0,mailed INTEGER DEFAULT 0,created INTEGER,done INTEGER DEFAULT 0)`);
      this.q(`CREATE TABLE IF NOT EXISTS chunk(post INTEGER,i INTEGER,text TEXT,PRIMARY KEY(post,i))`);
      try { this.q('ALTER TABLE chunk ADD COLUMN fx INTEGER DEFAULT 0'); } catch (e) { /* 已經有這欄 */ }
      this.q(`CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT)`);
      this.q(`CREATE TABLE IF NOT EXISTS user(email TEXT PRIMARY KEY,name TEXT,status TEXT,first INTEGER,last INTEGER)`);
      if (await ctx.storage.getAlarm() === null) await ctx.storage.setAlarm(Date.now() + 1000);
    });
  }
  get(k, d) { const r = this.q('SELECT v FROM kv WHERE k=?', k)[0]; return r ? JSON.parse(r.v) : d; }
  set(k, v) { this.q('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); }
  cfg() { return { auto: true, time: '08:10', mail: true, fulltext: false, ...this.get('cfg', {}) }; }
  wake(ms = 0) { return this.ctx.storage.setAlarm(Date.now() + ms); }

  // ---------- 自動流程 ----------
  async alarm() {
    let next = 60e3;
    try { next = await this.step(); } catch (e) { this.set('lastError', { t: Date.now(), m: String(e?.message || e).slice(0, 300) }); }
    await this.wake(next);
  }
  dailyDue(now = Date.now()) {
    const c = this.cfg(), day = twDay(now);
    return c.auto && this.get('lastDaily') !== day && new Date(now + TW).toISOString().slice(11, 16) >= c.time;
  }
  async step() {
    const now = Date.now();
    if (now - this.get('feedAt', 0) > 6 * HOUR && now - this.get('feedTry', 0) > 10 * 60e3) { this.set('feedTry', now); await this.refresh(); }
    if (this.dailyDue(now)) { if (this.enqueue('daily')) this.set('lastDaily', twDay(now)); }
    const job = this.q(`SELECT * FROM post WHERE status IN('queued','stt','fix','sum') ORDER BY id LIMIT 1`)[0];
    if (!job) return 60e3;
    const hold = this.get('hold', 0); if (hold > now) return Math.min(hold - now, 10 * 60e3);
    try {
      if (job.status === 'queued') await this.prepare(job);
      else if (job.status === 'stt') await this.transcribe(job);
      else if (job.status === 'fix') await this.proof(job);
      else await this.finish(job);
      return 300;
    } catch (e) {
      const m = String(e?.message || e).slice(0, 300);
      if (isQuota(e)) { // 免費額度用完：等台灣早上 8 點重置
        const reset = Math.ceil((now + 1) / 86400e3) * 86400e3 + 5 * 60e3; this.set('hold', reset); this.q('UPDATE post SET err=? WHERE id=?', '今天的免費額度用完了，早上 8 點重置後會自動繼續', job.id); return 10 * 60e3;
      }
      const t = job.tries + 1;
      this.q('UPDATE post SET tries=?,err=?,status=? WHERE id=?', t, m, t >= 8 ? 'error' : job.status, job.id);
      return Math.min(5e3 * 2 ** t, 5 * 60e3);
    }
  }
  async refresh() {
    const r = await fetch(RSS, { headers: UA }); if (!r.ok) throw new Error('Podcast 清單讀取失敗 ' + r.status);
    const list = parseRss(await r.text()); if (!list.length) throw new Error('Podcast 清單是空的');
    const have = new Set(this.q('SELECT guid FROM ep').map(x => x.guid));
    for (const e of list) if (!have.has(e.guid)) this.q('INSERT INTO ep VALUES(?,?,?,?,?,?,?,?)', e.guid, tw(e.title), e.date, e.pub, e.audio, e.page, e.len, e.dur);
    this.set('feedAt', Date.now());
  }
  enqueue(via, guid) {
    const e = guid ? this.q('SELECT * FROM ep WHERE guid=?', guid)[0] : this.q('SELECT * FROM ep WHERE guid NOT IN(SELECT guid FROM post) ORDER BY pub DESC LIMIT 1')[0];
    if (!e || this.q('SELECT 1 FROM post WHERE guid=?', e.guid).length) return null;
    return this.q(`INSERT INTO post(guid,title,date,dur,audio,page,len,via,status,created) VALUES(?,?,?,?,?,?,?,?,'queued',?) RETURNING id,title`, e.guid, e.title, e.date, e.dur, e.audio, e.page, e.len, via, Date.now())[0];
  }
  async prepare(job) {
    const r = await fetch(job.audio, { headers: { Range: 'bytes=0-1' } }); await r.arrayBuffer().catch(() => {});
    if (!r.ok) throw new Error('音檔讀取失敗 ' + r.status);
    const len = +(r.headers.get('Content-Range')?.split('/')[1] || 0) || job.len; if (!len) throw new Error('音檔長度不明');
    const n = Math.max(1, Math.ceil((job.dur || len / 12000) / CHUNK_SEC));
    const v = await this.findVideo(job).catch(() => null);
    this.q(`UPDATE post SET len=?,n=?,status='stt',err='',tries=0,video=?,vtitle=?,vsrc=? WHERE id=?`, len, n, v?.id || '', v?.title || '', v?.src || '', job.id);
  }
  async transcribe(job) {
    const done = new Set(this.q('SELECT i FROM chunk WHERE post=?', job.id).map(x => x.i));
    const todo = []; for (let i = 0; i < job.n && todo.length < PARALLEL; i++) if (!done.has(i)) todo.push(i);
    if (!todo.length) { this.q(`UPDATE post SET status='fix',tries=0,err='' WHERE id=?`, job.id); return; }
    const size = Math.ceil(job.len / job.n);
    const res = await Promise.allSettled(todo.map(async i => {
      const a = i * size, b = Math.min(job.len, a + size) - 1;
      const r = await fetch(job.audio, { headers: { Range: `bytes=${a}-${b}` } }); if (r.status !== 206) { await r.body?.cancel(); throw new Error('音檔分段讀取失敗 ' + r.status); }
      const audio = Buffer.from(await r.arrayBuffer()).toString('base64');
      const o = await this.env.AI.run(STT, { audio, language: 'zh', task: 'transcribe', vad_filter: true, initial_prompt: HINT, condition_on_previous_text: false });
      this.q('INSERT OR REPLACE INTO chunk(post,i,text) VALUES(?,?,?)', job.id, i, joinSegments(o));
    }));
    const bad = res.find(x => x.status === 'rejected'); if (bad) throw bad.reason;
    if (job.tries) this.q(`UPDATE post SET tries=0,err='' WHERE id=?`, job.id);
  }
  async proof(job) {
    const todo = this.q('SELECT i,text FROM chunk WHERE post=? AND fx=0 ORDER BY i LIMIT ?', job.id, PARALLEL);
    if (!todo.length) { this.q(`UPDATE post SET status='sum',tries=0,err='' WHERE id=?`, job.id); return; }
    const res = await Promise.allSettled(todo.map(async c => {
      let t = tidy(c.text);
      if (t.length > 20) { try { const o = await this.env.AI.run(LLMS[0], { messages: [{ role: 'system', content: PROOF }, { role: 'user', content: `法談標題：${job.title}\n\n逐字稿：\n${t}` }], max_tokens: 3000, temperature: 0.1 }); t = accept(t, o?.response ?? o?.choices?.[0]?.message?.content); } catch (e) { if (isQuota(e) || job.tries < 2) throw e; } }
      this.q('UPDATE chunk SET text=?,fx=1 WHERE post=? AND i=?', t, job.id, c.i);
    }));
    const bad = res.find(x => x.status === 'rejected'); if (bad) throw bad.reason;
    if (job.tries) this.q(`UPDATE post SET tries=0,err='' WHERE id=?`, job.id);
  }
  async finish(job) {
    const segs = this.q('SELECT i,text FROM chunk WHERE post=? ORDER BY i', job.id), step = (job.dur || job.n * CHUNK_SEC) / job.n;
    const text = segs.filter(s => s.text).map(s => ({ t: Math.round(s.i * step), x: s.text }));
    if (text.reduce((a, s) => a + s.x.length, 0) < 200) { this.q(`UPDATE post SET status='error',err='這集幾乎聽不出中文內容，可能沒有中文翻譯' WHERE id=?`, job.id); return; }
    const summary = await this.summarize(job.title, text);
    this.q(`UPDATE post SET status='done',err='',tries=0,text=?,summary=?,done=? WHERE id=?`, JSON.stringify(text), JSON.stringify(summary), job.done || Date.now(), job.id);
    this.q('DELETE FROM chunk WHERE post=?', job.id);
    if (this.cfg().mail && !job.mailed) await this.mail(job.id).catch(e => this.set('mailError', { t: Date.now(), m: String(e?.message || e).slice(0, 200) }));
  }
  async summarize(title, text) {
    const sys = '你是佛法法談的編輯。只能根據提供的逐字稿整理，不可加入逐字稿沒有的內容或自己的解釋。逐字稿由語音辨識產生，可能有同音錯字，請依上下文理解，聽不懂的段落就略過。用自己的話濃縮，不要整句照抄。一律使用台灣繁體中文，語氣平實，不誇大、不承諾效果。只輸出 JSON。';
    const ask = `法談標題：${title}\n\n逐字稿（每段開頭的 [數字] 是段落編號）：\n${text.map((s, i) => `[${i}] ${s.x}`).join('\n')}\n\n請輸出 JSON，格式：\n{"hook":"一到兩句，說這場法談在回答什麼問題，60 字內","points":[{"title":"重點標題，15 字內","detail":"這個重點在講什麼，40 到 80 字","seg":最先談到這個重點的段落編號}],"fit":["適合什麼情況的人看，每項 20 字內"]}\npoints 給 4 到 6 個，依出現順序；fit 給 2 到 3 個。`;
    let last;
    for (const model of LLMS) {
      try {
        const o = await this.env.AI.run(model, { messages: [{ role: 'system', content: sys }, { role: 'user', content: ask }], max_tokens: 6000, temperature: 0.2 });
        const raw = o?.response ?? o?.choices?.[0]?.message?.content ?? '';
        return checkSummary(raw, text, model);
      } catch (e) { if (isQuota(e)) throw e; last = e; }
    }
    throw new Error('重點整理失敗：' + String(last?.message || last).slice(0, 200));
  }
  async findVideo(job) {
    if (!job.date) return null; const cands = [];
    const lp = /隆[波布]帕默/.test(job.title), m = lp && VIDEO_INDEX.match(new RegExp('(?:^|\\s)' + job.date.slice(2).replace(/-/g, '') + '([sj])([\\w-]{11})'));
    const who = job.title.match(/(阿姜\S{1,4}|麥琪\S{2,4}|隆[波布]帕默)/)?.[1] || '';
    try {
      const h = await (await fetch('https://www.youtube.com/results?hl=zh-TW&search_query=' + encodeURIComponent(job.title.replace(/[—｜|]+/g, ' ')), { headers: UA, signal: AbortSignal.timeout(15000) })).text();
      const d = JSON.parse(h.match(/ytInitialData = (\{.*?\});<\/script>/s)[1]);
      const walk = x => { if (!x || typeof x !== 'object') return; const v = x.videoRenderer; if (v) cands.push({ id: v.videoId, title: v.title?.runs?.map(r => r.text).join('') || '', ch: v.ownerText?.runs?.[0]?.text || '', dur: secs(v.lengthText?.simpleText) }); for (const k in x) walk(x[k]); }; walk(d);
    } catch (e) { /* 搜尋被擋時改用內建對照表 */ }
    const good = cands.filter(c => /^[\w-]{11}$/.test(c.id) && /靜慮林|静虑林|Shi Ne Ling|解脫園|解脱园|Jie Tuo Yuan/i.test(c.ch) && talkDate(c.title) === job.date && (!who || tw(c.title).includes(who.replace(/^隆[波布]/, '').slice(0, 3))))
      .map(c => ({ ...c, s: sim(c.title, job.title) + (job.dur && Math.abs(c.dur - job.dur) < 120 ? .6 : 0) + (/靜慮林|静虑林|Shi Ne Ling/i.test(c.ch) ? .1 : 0) })).filter(c => c.s >= .4).sort((a, b) => b.s - a.s)[0];
    if (good) return { id: good.id, title: tw(good.title), src: /靜慮林|静虑林|Shi Ne Ling/i.test(good.ch) ? '靜慮林' : '解脫園' };
    if (m) { let t = ''; try { const o = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + m[2]), { headers: UA }); if (o.ok) t = tw((await o.json()).title); } catch (e) {} return { id: m[2], title: t, src: m[1] === 's' ? '靜慮林' : '解脫園' }; }
    return null;
  }
  async mail(id) {
    const p = this.q('SELECT * FROM post WHERE id=?', id)[0], s = JSON.parse(p.summary), site = SITE;
    const body = { 法談: p.title, 這場在講什麼: s.hook }; s.points.forEach((x, i) => body[`重點 ${i + 1}`] = `${x.title}：${x.detail}`);
    if (p.video) body['觀看影片'] = 'https://www.youtube.com/watch?v=' + p.video; body['閱讀全文'] = site + '/talks#p/' + p.id;
    const r = await fetch('https://formsubmit.co/ajax/' + MAIL_TO, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', Origin: site, Referer: site + '/' }, body: JSON.stringify({ ...body, _subject: '【每日法談】' + p.title, _template: 'table', _captcha: 'false' }), signal: AbortSignal.timeout(25000) });
    const o = await r.json().catch(() => ({})); if (!r.ok || String(o.success) !== 'true') throw new Error(o.message || '寄信失敗 ' + r.status);
    this.q('UPDATE post SET mailed=1 WHERE id=?', id); this.set('mailError', null);
  }

  // ---------- 網站 API ----------
  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, post = req.method === 'POST', body = post ? await req.json().catch(() => ({})) : {};
    let v; try { v = JSON.parse(decodeURIComponent(req.headers.get('X-Talks-User') || '')); } catch { return json({ error: '請先登入' }, 401); }
    if (!v?.email) return json({ error: '請先登入' }, 401);
    let row = this.q('SELECT * FROM user WHERE email=?', v.email)[0]; const now = Date.now();
    if (!row) { this.q(`INSERT INTO user VALUES(?,?,'wait',?,?)`, v.email, clean(v.name || v.email, 80), now, now); row = { status: 'wait', last: now }; }
    else if (now - row.last > HOUR) this.q('UPDATE user SET last=?,name=? WHERE email=?', now, clean(v.name || v.email, 80), v.email);
    const u = { email: v.email, gm: v.gm === true };
    const c = this.cfg(), full = u.gm || c.fulltext || row.status === 'ok';
    if (p === '/api/posts') {
      const s = clean(url.searchParams.get('q'), 40), off = Math.max(0, +url.searchParams.get('off') || 0), day = clean(url.searchParams.get('date'), 10); let w = `summary!=''`; const a = [];
      if (s) { const like = '%' + tw(s).replace(/[\\%_]/g, '\\$&') + '%'; w += ` AND (title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\'${full ? ` OR text LIKE ? ESCAPE '\\'` : ''})`; a.push(like, like); if (full) a.push(like); }
      if (/^\d{4}(-\d\d)?(-\d\d)?$/.test(day)) { w += ' AND date LIKE ?'; a.push(day + '%'); }
      const rows = this.q(`SELECT id,title,date,dur,video,vsrc,summary,done FROM post WHERE ${w} ORDER BY done DESC LIMIT 21 OFFSET ?`, ...a, off);
      return json({ full, more: rows.length > 20, list: rows.slice(0, 20).map(r => ({ ...r, summary: JSON.parse(r.summary) })) });
    }
    let m = p.match(/^\/api\/post\/(\d+)$/);
    if (m && !post) { const r = this.q(`SELECT id,title,date,dur,video,vtitle,vsrc,page,summary,text,done FROM post WHERE id=? AND summary!=''`, +m[1])[0]; if (!r) return json({ error: '找不到這篇' }, 404); return json({ ...r, summary: JSON.parse(r.summary), text: full ? JSON.parse(r.text) : null }); }

    if (!p.startsWith('/api/gm/')) return json({ error: '找不到' }, 404); if (!u.gm) return json({ error: '沒有權限' }, 403);
    if (p === '/api/gm/state') return json({
      cfg: c, jobs: this.q(`SELECT id,title,status,n,err,(SELECT COUNT(*) FROM chunk WHERE post=post.id) d,(SELECT COUNT(*) FROM chunk WHERE post=post.id AND fx=1) f FROM post WHERE status!='done' ORDER BY id`),
      users: this.q('SELECT email,name,status,last FROM user ORDER BY status DESC,last DESC LIMIT 200').filter(x => x.email !== u.email),
      eps: this.q('SELECT COUNT(*) n FROM ep')[0].n, posts: this.q(`SELECT COUNT(*) n FROM post WHERE status='done'`)[0].n, feedAt: this.get('feedAt', 0), hold: this.get('hold', 0), mailError: this.get('mailError'), lastError: this.get('lastError') });
    if (p === '/api/gm/eps') { const s = '%' + tw(clean(url.searchParams.get('q'), 40)).replace(/[\\%_]/g, '\\$&') + '%'; return json(this.q(`SELECT guid,title,dur FROM ep WHERE title LIKE ? ESCAPE '\\' AND guid NOT IN(SELECT guid FROM post) ORDER BY pub DESC LIMIT 20`, s)); }
    if (!post) return json({ error: '找不到' }, 404);
    if (p === '/api/gm/probe') { // 暫時測試用
      const t0 = Date.now();
      if (body.model) { try { const o = await this.env.AI.run(body.model, body.input); return json({ ms: Date.now() - t0, o }); } catch (e) { return json({ err: String(e.message || e) }); } }
      if (!/^https:\/\/(www\.youtube\.com|itunes\.apple\.com|open\.spotify\.com)\//.test(body.url || '')) return json({ error: 'no' }, 400);
      const r = await fetch(body.url, { method: body.method || 'GET', headers: { ...UA, ...(body.headers || {}) }, body: body.body }); const x = await r.text(); const m = body.re ? x.match(new RegExp(body.re, 's')) : null; return json({ s: r.status, n: x.length, m: m ? m[0].slice(0, 1500) : null, head: x.slice(0, 300) });
    }
    if (p === '/api/gm/make') {
      if (this.q(`SELECT 1 FROM post WHERE status IN('queued','stt','fix','sum')`).length >= MAX_QUEUE) return json({ error: `最多同時排 ${MAX_QUEUE} 篇，請等前面的完成` }, 429);
      if (!this.q('SELECT 1 FROM ep LIMIT 1').length) await this.refresh();
      const r = this.enqueue('manual', body.guid ? String(body.guid) : ''); if (!r) return json({ error: '沒有可以產生的集數了' }, 400); await this.wake(); return json(r);
    }
    if (p === '/api/gm/cfg') { const n = { ...c }; for (const k of ['auto', 'mail', 'fulltext']) if (typeof body[k] === 'boolean') n[k] = body[k]; if (/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time || '')) n.time = body.time; this.set('cfg', n); await this.wake(); return json(n); }
    if (p === '/api/gm/user') { const e = clean(body.email, 200).toLowerCase(); if (!['ok', 'wait'].includes(body.status)) return json({ error: '資料不正確' }, 400); this.q('UPDATE user SET status=? WHERE email=?', body.status, e); return json({ ok: true }); }
    if (p === '/api/gm/act') {
      const r = this.q('SELECT * FROM post WHERE id=?', body.id | 0)[0]; if (!r) return json({ error: '找不到這篇' }, 404);
      if (body.act === 'retry') { this.q(`UPDATE post SET status=?,tries=0,err='' WHERE id=?`, r.n ? 'stt' : 'queued', r.id); this.set('hold', 0); }
      else if (body.act === 'delete') { this.q('DELETE FROM chunk WHERE post=?', r.id); this.q('DELETE FROM post WHERE id=?', r.id); }
      else if (body.act === 'video') { const v = String(body.url || ''), id = v ? v.match(/(?:v=|youtu\.be\/|live\/|shorts\/|embed\/)([\w-]{11})(?![\w-])/)?.[1] : ''; if (v && !id) return json({ error: '這不是 YouTube 影片網址' }, 400); this.q(`UPDATE post SET video=?,vtitle='',vsrc='' WHERE id=?`, id, r.id); }
      else if (body.act === 'resum') {
        if (r.status !== 'done') return json({ error: '還沒完成' }, 400); const step = (r.dur || r.n * CHUNK_SEC) / r.n;
        for (const x of JSON.parse(r.text)) this.q('INSERT OR REPLACE INTO chunk(post,i,text,fx) VALUES(?,?,?,0)', r.id, Math.round(x.t / step), x.x);
        this.q(`UPDATE post SET status='fix',tries=0,mailed=1 WHERE id=?`, r.id); await this.wake();
      }
      else if (body.act === 'mail') { try { await this.mail(r.id); } catch (e) { return json({ error: String(e.message || e) }, 502); } }
      else return json({ error: '不支援' }, 400);
      if (body.act === 'retry') await this.wake(); return json({ ok: true });
    }
    return json({ error: '找不到' }, 404);
  }
}
export function checkSummary(raw, text, model) {
  let o = raw; if (typeof raw === 'string') { const s = raw.replace(/<think>[\s\S]*?<\/think>/g, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0) throw new Error('沒有輸出 JSON'); o = JSON.parse(s.slice(a, b + 1)); }
  const points = (o.points || []).filter(p => p?.title && p?.detail).slice(0, 6).map(p => ({ title: tw(clean(p.title, 40)), detail: tw(clean(p.detail, 220)), t: Number.isInteger(+p.seg) && text[+p.seg] ? text[+p.seg].t : null }));
  if (!o.hook || points.length < 3) throw new Error('重點不足'); return { hook: tw(clean(o.hook, 200)), points, fit: (o.fit || []).slice(0, 3).map(x => tw(clean(x, 50))), model };
}
export default {
  async fetch(req, env) {
    try { return await env.ENGINE.get(env.ENGINE.idFromName('main')).fetch(req); } catch (e) { return json({ error: '系統忙碌，請再試一次' }, 500); }
  },
};
