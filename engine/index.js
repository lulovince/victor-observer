// 每日法談引擎：每天自動把一集靜慮林官方 Podcast 轉成文字、整理重點，附上 YouTube 影片
// 沒有公開網址，只有 victor-observer 網站能透過 Service binding（名稱 TALKS）呼叫；登入由網站負責
import { DurableObject } from 'cloudflare:workers';
import * as OpenCC from 'opencc-js/cn2t';
import { VIDEO_INDEX } from './videos.js';

const MAIL_TO = 'lulofriend@gmail.com', SITE = 'https://victor-observer.pages.dev';
const RSS = 'https://anchor.fm/s/15ce9248/podcast/rss';
const STT = '@cf/openai/whisper-large-v3-turbo';
const LLMS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/zai-org/glm-4.7-flash'];
const NOTHINK = { chat_template_kwargs: { enable_thinking: false } }; // 不關掉思考，額度會多用約 40 倍
const GEMINI = 'gemini-3.8-flash', GEM_SEC = 600, FREE = 9300; // Cloudflare 每天免費 10,000 點，留一點餘裕
const CHUNK_SEC = 90, PARALLEL = 4, HOUR = 3600e3, TW = 8 * HOUR, MAX_QUEUE = 3;
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36', 'Accept-Language': 'zh-TW,zh;q=0.9' };
const ME = { 'User-Agent': 'VictorObserverTalks/1.0 (+https://victor-observer.pages.dev)' }; // 向音檔網站如實表明身分
const HINT = '以下是隆波帕默尊者的佛法開示，由譯者同聲翻譯成中文，使用繁體中文與標點符號。常見用語：覺性、覺知、知者、觀者、心、所緣、名色、五蘊、三法印、無常、苦、無我、四念處、經行、念誦「佛陀」、戒定慧、禪定、心安住、昏沉、散亂、道與果、初果、阿羅漢、隆布敦長老、解脫園。';

const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h } });
const clean = (v, n) => String(v ?? '').trim().slice(0, n);
let conv; const AMBI = '只后里干系台余云冲范谷丑斗松升据表制症郁折卷仆朴姜凶借准面了才向回舍', cv = s => (conv ||= OpenCC.Converter({ from: 'cn', to: 'tw' }))(s);
// 簡轉繁；原文本來就是繁體時，「只、后、里」這類一字多用的字保留原樣，避免變成「隻會」
export const tw = v => {
  const s = String(v || ''), o = cv(s), a = [...s], b = [...o]; if (a.length !== b.length) return o;
  let ch = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !AMBI.includes(a[i])) ch++;
  return ch > Math.max(1, a.length * .02) ? o : b.map((c, i) => AMBI.includes(a[i]) ? a[i] : c).join('');
};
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
  s = tw(s).replace(/\uFFFD/g, '').replace(/[ＢB﹑]+/g, '，').replace(/隆[坡破]/g, '隆波').replace(/脫波/g, '托缽').replace(/(?<![一二三四五六七八九十兩幾這那每\d])隻(?=[會是有要能求靠需看知想做聽])/g, '只').replace(/(請不吝|請勿吝嗇)?[^，。]*?(點贊|點讚|訂閱|打賞支持明鏡|Amara\.org|字幕志願者|字幕由)[^。，]*[。，]?/g, '');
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
const PROOF = '你是佛法法談逐字稿的校對員。只做三件事：改正語音辨識的同音錯字、補上通順的標點、刪掉口吃造成的重複字詞。不可改寫句子、不可增加內容、不可摘要、不可漏掉任何一句。聽不懂的地方保留原字，不要猜。使用台灣繁體中文。常見詞：隆波、隆波帕默、隆布敦、覺性、覺知、知者、觀者、觀身、觀心、所緣、名色、五蘊、三法印、無常、苦、無我、四念處、經行、念誦佛陀、出入息、戒定慧、禪定、安住、昏沉、散亂、開發智慧、證悟、初果、三果、阿羅漢、梵天、托缽、迦葉佛、波羅蜜、解脫園。現場提問會叫號碼，例如「7號」，保留即可。只輸出校對後的文字，不要任何說明。';
const PROOF2 = '你是逐字稿編輯。如果原文是中文：只改正語音辨識的錯字、補標點、刪掉重複字詞，不可改寫、增加、摘要或漏掉任何一句。如果原文是其他語言：完整、忠實地翻譯成台灣繁體中文，不可摘要。一律使用台灣繁體中文，只輸出整理後的文字，不要任何說明。';
const han = s => (s.match(/\p{Script=Han}/gu) || []).length / Math.max(1, s.replace(/[\s\p{P}\d]/gu, '').length);
const ytId = u => { const m = String(u).match(/^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i); return m ? m[1] : ''; };
// 把貼上的逐字稿切段；YouTube「顯示轉錄稿」複製出來的時間（0:05、1:02:30）會保留
export function splitText(raw) {
  const out = []; let t = null, cur = null; const push = () => { if (cur && cur.x.trim()) out.push({ t: cur.t, x: cur.x.trim() }); cur = null; };
  for (const line of String(raw).replace(/\r/g, '').split('\n')) {
    const m = line.trim().match(/^\[?((?:\d{1,2}:)?\d{1,3}:\d{2})\]?\s*(.*)$/); let x = line.trim();
    if (m) { t = secs(m[1]); x = m[2]; } if (!x) continue;
    if (cur && ((t !== null && cur.t !== null && t - cur.t >= CHUNK_SEC) || cur.x.length > 700)) push();
    if (!cur) cur = { t, x: '' };
    while (cur.x.length + x.length > 1100) { const k = 700 - cur.x.length > 0 ? 700 - cur.x.length : 0; let p = x.slice(k, k + 200).search(/[。！？.!?]/); p = p < 0 ? k + 100 : k + p + 1; cur.x += x.slice(0, p); x = x.slice(p); push(); cur = { t, x: '' }; }
    cur.x += (cur.x && /[A-Za-z,.!?]$/.test(cur.x) ? ' ' : '') + x;
  }
  push(); return out;
}
const strip = x => String(x || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim().replace(/^(?:標題|逐字稿)[：:].*\n+/, '').replace(/^逐字稿[：:]\s*/, '').trim();
// 寄信：Cloudflare Email，寄件網域 haohaolucky.org.uk，只能寄到 wrangler.jsonc 指定的信箱
const FROM = { email: 'victor-observer@haohaolucky.org.uk', name: 'Victor Observer' };
const eh = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function sendMail(env, subject, rows, replyTo) {
  const e = Object.entries(rows).filter(x => String(x[1] ?? '').trim());
  const html = '<div style="font:16px/1.8 sans-serif;color:#1f2a36;max-width:640px">' + e.map(([k, v]) => `<p style="margin:0 0 14px"><b>${eh(k)}</b><br>${/^https:\/\/\S+$/.test(v) ? `<a href="${eh(v)}">${eh(v)}</a>` : eh(v).replace(/\n/g, '<br>')}</p>`).join('') + '</div>';
  await env.MAIL.send({ from: FROM, to: MAIL_TO, subject: String(subject).replace(/[\r\n]+/g, ' ').slice(0, 200), text: e.map(([k, v]) => k + '\n' + v).join('\n\n'), html, ...(replyTo ? { replyTo } : {}) });
}
const isTalk = k => k === 'pod' || k === 'cn';
// 從標題認出講者；兩個官方站用字不同（宋猜／宋彩、庫巴默／塔努宋、奧蘭努／奥兰努）
const SPEAK = [['帕默', /隆[波布]帕默/], ['宋猜', /宋[猜彩]/], ['塔努宋', /塔努宋|庫巴[默摩]/], ['奧蘭努', /[奧奥][蘭兰]努/], ['巴山', /阿姜巴山/], ['沃伊', /阿姜沃伊/], ['蘇納瓦', /阿姜[蘇苏][納纳]瓦/], ['納', /阿姜[納纳](?![瓦])/], ['妮', /阿姜妮/], ['松', /阿姜松/], ['給', /阿姜[給给]/], ['萍道', /阿姜萍道/]];
export const speaker = t => SPEAK.find(x => x[1].test(t))?.[0] || '';
const part = t => String(t).match(/\d\s*[日号號]\s*([A-Da-d])(?![A-Za-z])/)?.[1]?.toUpperCase() || '';
export function pickAudio(names, title) {
  const who = speaker(title), day = talkDate(title); if (!who || !day) return '';
  const c = names.filter(n => /\.mp3$/i.test(n) && talkDate(n) === day && speaker(n) === who && /晨/.test(n) === /晨/.test(title)); const p = part(title);
  const e = c.filter(n => part(n) === p); return e.length === 1 ? e[0] : c.length === 1 && (!p || !part(c[0])) ? c[0] : '';
}
// 直播影片的標題常常沒有講題（例如「Live 直播｜日期 講者」）：同一天、同一位講者、同一場次只有一集，就是它
export function pickEp(eps, title) {
  const who = speaker(title), p = part(title); if (!who) return null;
  const c = eps.filter(e => speaker(e.title) === who && (!p || !part(e.title) || part(e.title) === p)); return c.length === 1 ? c[0] : null;
}
const isQuota = e => /4006|neuron|daily free|quota|allocation/i.test(String(e?.message || e));

export class Engine extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.q = (s, ...a) => ctx.storage.sql.exec(s, ...a).toArray();
    ctx.blockConcurrencyWhile(async () => {
      this.q(`CREATE TABLE IF NOT EXISTS ep(guid TEXT PRIMARY KEY,title TEXT,date TEXT,pub INTEGER,audio TEXT,page TEXT,len INTEGER,dur INTEGER)`);
      this.q(`CREATE TABLE IF NOT EXISTS post(id INTEGER PRIMARY KEY AUTOINCREMENT,guid TEXT UNIQUE,title TEXT,date TEXT,dur INTEGER,audio TEXT,page TEXT,len INTEGER,via TEXT,status TEXT,n INTEGER DEFAULT 0,video TEXT DEFAULT '',vtitle TEXT DEFAULT '',vsrc TEXT DEFAULT '',summary TEXT DEFAULT '',text TEXT DEFAULT '',err TEXT DEFAULT '',tries INTEGER DEFAULT 0,mailed INTEGER DEFAULT 0,created INTEGER,done INTEGER DEFAULT 0)`);
      this.q(`CREATE TABLE IF NOT EXISTS chunk(post INTEGER,i INTEGER,text TEXT,PRIMARY KEY(post,i))`);
      for (const c of ['chunk ADD COLUMN fx INTEGER DEFAULT 0', 'chunk ADD COLUMN t INTEGER', 'chunk ADD COLUMN du REAL DEFAULT 0', `post ADD COLUMN kind TEXT DEFAULT 'pod'`, `post ADD COLUMN src TEXT DEFAULT ''`, 'post ADD COLUMN pub INTEGER DEFAULT 1']) { try { this.q('ALTER TABLE ' + c); } catch (e) { /* 已經有這欄 */ } }
      this.q(`CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT)`);
      this.q(`CREATE TABLE IF NOT EXISTS user(email TEXT PRIMARY KEY,name TEXT,status TEXT,first INTEGER,last INTEGER)`);
      if (await ctx.storage.getAlarm() === null) await ctx.storage.setAlarm(Date.now() + 1000);
    });
  }
  get(k, d) { const r = this.q('SELECT v FROM kv WHERE k=?', k)[0]; return r ? JSON.parse(r.v) : d; }
  set(k, v) { this.q('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); }
  cfg() { return { auto: true, time: '08:10', mail: true, fulltext: false, public: false, cap: true, ...this.get('cfg', {}) }; }
  wake(ms = 0) { return this.ctx.storage.setAlarm(Date.now() + ms); }

  // ---------- 免費額度 ----------
  used() { const u = this.get('use', {}); return u.d === new Date().toISOString().slice(0, 10) ? u.n : 0; }
  spend(n) { this.set('use', { d: new Date().toISOString().slice(0, 10), n: this.used() + (n || 0) }); }
  async ai(model, input) {
    const o = await this.env.AI.run(model, input); const u = o?.usage;
    if (model === STT) this.spend((o?.transcription_info?.duration || CHUNK_SEC) / 60 * 46.63); else this.spend(u?.neurons ?? ((u?.prompt_tokens || 2000) * .009 + (u?.completion_tokens || 1000) * .027));
    return o;
  }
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
    if (this.cfg().cap && this.used() > FREE) { this.set('hold', Math.ceil((now + 1) / 86400e3) * 86400e3 + 5 * 60e3); this.q('UPDATE post SET err=? WHERE id=?', '今天的免費額度用完了，早上 8 點重置後會自動繼續', job.id); return 10 * 60e3; }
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
    const e = guid ? this.q('SELECT * FROM ep WHERE guid=?', guid)[0] : this.q('SELECT * FROM ep WHERE guid NOT IN(SELECT guid FROM post) ORDER BY pub DESC LIMIT 30').find(x => !x.date || !this.q('SELECT title FROM post WHERE date=?', x.date).some(p => sim(p.title, x.title) > .5));
    if (!e || this.q('SELECT 1 FROM post WHERE guid=?', e.guid).length) return null;
    return this.q(`INSERT INTO post(guid,title,date,dur,audio,page,len,via,status,created) VALUES(?,?,?,?,?,?,?,?,'queued',?) RETURNING id,title`, e.guid, e.title, e.date, e.dur, e.audio, e.page, e.len, via, Date.now())[0];
  }
  async prepare(job) {
    if (job.kind === 'gem') { this.q(`UPDATE post SET n=?,status='stt',err='',tries=0 WHERE id=?`, Math.max(1, Math.ceil((job.dur || 4 * 3600) / GEM_SEC)), job.id); return; }
    const r = await fetch(job.audio, { headers: { ...ME, Range: 'bytes=0-1' } }); await r.arrayBuffer().catch(() => {});
    if (!r.ok) throw new Error('音檔讀取失敗 ' + r.status);
    const len = +(r.headers.get('Content-Range')?.split('/')[1] || 0) || job.len; if (!len) throw new Error('音檔長度不明');
    const n = job.kind === 'file' ? 1 : Math.max(1, Math.ceil((job.dur || len / 14000) / CHUNK_SEC));
    const v = job.kind !== 'pod' || job.video ? { id: job.video, title: job.vtitle, src: job.vsrc } : await this.findVideo(job).catch(() => null);
    this.q(`UPDATE post SET len=?,n=?,status='stt',err='',tries=0,video=?,vtitle=?,vsrc=? WHERE id=?`, len, n, v?.id || '', v?.title || '', v?.src || '', job.id);
  }
  // Google 官方支援公開 YouTube 網址；每次處理 10 分鐘
  async gemini(job, i) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(240e3), body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ file_data: { file_uri: 'https://www.youtube.com/watch?v=' + job.video }, video_metadata: { start_offset: i * GEM_SEC + 's', end_offset: Math.min((i + 1) * GEM_SEC, job.dur || 1e6) + 's' } }, { text: '把這段影片裡說的話完整轉成逐字稿。中文照實轉成台灣繁體中文，其他語言忠實翻譯成台灣繁體中文。加上標點。每講到一個段落（約一到兩分鐘）換一行。不要摘要、不要時間碼、不要說明。如果這段沒有人說話，只輸出 [無]。' }] }],
      generationConfig: { mediaResolution: 'MEDIA_RESOLUTION_LOW', temperature: 0, maxOutputTokens: 16000 } }) });
    const o = await r.json().catch(() => ({})); if (!r.ok) { const m = o.error?.message || r.status; if (i > 0 && !job.dur && r.status === 400) return null; throw new Error('Gemini：' + String(m).slice(0, 200)); }
    const t = (o.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim(); return !t || t === '[無]' ? null : t;
  }
  async transcribe(job) {
    if (job.kind === 'gem') {
      const i = this.q('SELECT COUNT(*) n FROM chunk WHERE post=?', job.id)[0].n; if (i >= job.n) { this.q(`UPDATE post SET status='sum',tries=0,err='' WHERE id=?`, job.id); return; }
      const t = await this.gemini(job, i); if (!t && !job.dur && i > 0) { this.q('UPDATE post SET n=? WHERE id=?', i, job.id); return; }
      this.q('INSERT OR REPLACE INTO chunk(post,i,text,fx,t) VALUES(?,?,?,1,?)', job.id, i, tw(t || ''), i * GEM_SEC); if (job.tries) this.q(`UPDATE post SET tries=0,err='' WHERE id=?`, job.id); return;
    }
    const done = new Set(this.q('SELECT i FROM chunk WHERE post=?', job.id).map(x => x.i));
    const todo = []; for (let i = 0; i < job.n && todo.length < PARALLEL; i++) if (!done.has(i)) todo.push(i);
    if (!todo.length) { this.q(`UPDATE post SET status='fix',tries=0,err='' WHERE id=?`, job.id); return; }
    const size = Math.ceil(job.len / job.n);
    const res = await Promise.allSettled(todo.map(async i => {
      const a = i * size, b = Math.min(job.len, a + size) - 1;
      const r = await fetch(job.audio, { headers: { ...ME, Range: `bytes=${a}-${b}` } }); if (r.status !== 206) { await r.body?.cancel(); throw new Error('音檔分段讀取失敗 ' + r.status); }
      const audio = Buffer.from(await r.arrayBuffer()).toString('base64');
      const o = await this.ai(STT, { audio, task: 'transcribe', vad_filter: true, condition_on_previous_text: false, ...(isTalk(job.kind) ? { language: 'zh', initial_prompt: HINT } : {}) });
      this.q('INSERT OR REPLACE INTO chunk(post,i,text,t,du) VALUES(?,?,?,?,?)', job.id, i, joinSegments(o), job.dur ? Math.round(i * job.dur / job.n) : null, o?.transcription_info?.duration || 0);
    }));
    const bad = res.find(x => x.status === 'rejected'); if (bad) throw bad.reason;
    if (job.tries) this.q(`UPDATE post SET tries=0,err='' WHERE id=?`, job.id);
  }
  async proof(job) {
    const todo = this.q('SELECT i,text FROM chunk WHERE post=? AND fx=0 ORDER BY i LIMIT ?', job.id, PARALLEL);
    if (!todo.length) { this.q(`UPDATE post SET status='sum',tries=0,err='' WHERE id=?`, job.id); return; }
    const talk = isTalk(job.kind);
    const res = await Promise.allSettled(todo.map(async c => {
      let t = talk || han(c.text) > .5 ? tidy(c.text) : c.text;
      if (t.length > 20) { try { const o = await this.ai(LLMS[0], { messages: [{ role: 'system', content: talk || /隆[波布]|阿姜|法談/.test(job.title) ? PROOF : PROOF2 }, { role: 'user', content: `標題：${job.title}\n\n逐字稿：\n${t}` }], max_tokens: 3000, temperature: 0.1, ...NOTHINK }); const x = strip(o?.response ?? o?.choices?.[0]?.message?.content); t = strip(t); t = han(t) > .5 ? accept(t, x) : tw(String(x || '').trim()) || t; } catch (e) { if (isQuota(e) || job.tries < 2) throw e; } }
      this.q('UPDATE chunk SET text=?,fx=1 WHERE post=? AND i=?', t, job.id, c.i);
    }));
    const bad = res.find(x => x.status === 'rejected'); if (bad) throw bad.reason;
    if (job.tries) this.q(`UPDATE post SET tries=0,err='' WHERE id=?`, job.id);
  }
  async finish(job) {
    const segs = this.q('SELECT i,text,t,du FROM chunk WHERE post=? ORDER BY i', job.id), step = job.dur ? job.dur / job.n : 0; let clock = 0, text = [];
    for (const c of segs) { const t = c.t ?? (step ? Math.round(c.i * step) : c.du ? Math.round(clock) : null); clock += c.du || 0; if (c.text) text.push({ t, x: c.text }); }
    if (job.kind === 'gem') text = text.flatMap(c => { const ls = c.x.split(/\n+/).map(x => x.trim()).filter(Boolean), tot = ls.join('').length || 1; let n = 0; return ls.map(x => { const o = { t: Math.round(c.t + n / tot * GEM_SEC), x }; n += x.length; return o; }); });
    if (!job.dur && clock) this.q('UPDATE post SET dur=? WHERE id=?', Math.round(clock), job.id);
    if (text.reduce((a, s) => a + s.x.length, 0) < 80) { this.q(`UPDATE post SET status='error',err='幾乎沒有聽到說話內容，沒辦法整理' WHERE id=?`, job.id); return; }
    const summary = await this.summarize(job.title, text, isTalk(job.kind) || /隆[波布]|阿姜|法談/.test(job.title));
    this.q(`UPDATE post SET status='done',err='',tries=0,text=?,summary=?,done=? WHERE id=?`, JSON.stringify(text), JSON.stringify(summary), job.done || Date.now(), job.id);
    this.q('DELETE FROM chunk WHERE post=?', job.id);
    if (this.cfg().mail && !job.mailed && job.via === 'daily') await this.mail(job.id).catch(e => this.set('mailError', { t: Date.now(), m: String(e?.message || e).slice(0, 200) }));
  }
  async summarize(title, text, talk = true) {
    const sys = (talk ? '你是佛法法談的編輯。' : '你是影片內容編輯。') + '只能根據提供的逐字稿整理，不可加入逐字稿沒有的內容或自己的解釋。逐字稿由語音辨識產生，可能有同音錯字，請依上下文理解，聽不懂的段落就略過。用自己的話濃縮，不要整句照抄。一律使用台灣繁體中文，語氣平實，不誇大、不承諾效果。只輸出 JSON。';
    const ask = `標題：${title}\n\n逐字稿（每段開頭的 [數字] 是段落編號）：\n${text.map((s, i) => `[${i}] ${s.x}`).join('\n')}\n\n請輸出 JSON，格式：\n{"hook":"一到兩句，說這${talk ? '場法談' : '部影片'}在回答什麼問題或講什麼，60 字內，不要用「本場」「本影片」開頭","points":[{"title":"重點標題，15 字內","detail":"這個重點在講什麼，40 到 80 字","seg":最先談到這個重點的段落編號}],"fit":["適合什麼情況的人看，每項 20 字內"]}\npoints 給 4 到 6 個，依出現順序；fit 給 2 到 3 個。`;
    let last;
    for (const model of LLMS) {
      try {
        const o = await this.ai(model, { messages: [{ role: 'system', content: sys }, { role: 'user', content: ask }], max_tokens: 3000, temperature: 0.2, ...NOTHINK });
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
    const body = { 法談: p.title }; const pts = { 這場在講什麼: s.hook }; s.points.forEach((x, i) => pts[`重點 ${i + 1}`] = `${x.title}：${x.detail}`);
    body['看此篇法談完整逐字稿'] = site + '/talks#p/' + p.id; if (p.video) body['觀看影片'] = 'https://www.youtube.com/watch?v=' + p.video;
    await sendMail(this.env, '【每日法談】' + p.title, { ...body, ...pts });
    this.q('UPDATE post SET mailed=1 WHERE id=?', id); this.set('mailError', null);
  }

  // dhamma.cn（隆波帕默尊者中文法談官方資料庫）的公開查詢介面
  async dhammaCn(title) {
    const d = talkDate(title); if (!d || !speaker(title)) return null; const [y, m, x] = d.split('-').map(Number);
    const api = async q => {
      for (let i = 0; ; i++) {
        try { const r = await fetch('https://www.dhamma.cn/api.php?format=json&' + q, { headers: ME, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('dhamma.cn ' + r.status); return await r.json(); }
        catch (e) { if (i >= 1) throw e; }
      }
    };
    const o = await api('action=query&list=search&srnamespace=6&srlimit=50&srsearch=' + encodeURIComponent(`${y}年${m}月${x}日`));
    const name = pickAudio((o.query?.search || []).map(v => v.title), title); if (!name) return null;
    const i = await api('action=query&prop=imageinfo&iiprop=url%7Csize&titles=' + encodeURIComponent(name)); const f = Object.values(i.query?.pages || {})[0]?.imageinfo?.[0];
    return f?.url && /^https:\/\/[\w.-]*dhamma\.cn\//.test(f.url) ? { audio: f.url, len: f.size || 0, page: f.descriptionurl || '' } : null;
  }
  // ---------- 主動貼網址／逐字稿 ----------
  async addLink(b) {
    if (this.q(`SELECT 1 FROM post WHERE status IN('queued','stt','fix','sum')`).length >= MAX_QUEUE) return json({ error: `最多同時排 ${MAX_QUEUE} 篇，請等前面的完成` }, 429);
    const url = clean(b.url, 1000), raw = String(b.text || '').slice(0, 400000).trim(); if (!url && !raw) return json({ error: '請貼上影片網址' }, 400);
    if (url && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) return json({ error: '這不像網址，請貼上完整的 https:// 開頭網址' }, 400);
    const vid = ytId(url), key = 'url:' + (vid || url || crypto.randomUUID());
    const exists = this.q('SELECT id,title,status FROM post WHERE guid=? OR (?!=\'\' AND video=?)', key, vid, vid)[0]; if (exists) return json({ id: exists.id, title: exists.title, done: exists.status === 'done', exists: true });
    let title = tw(clean(b.title, 200)), ch = '', html = '', type = '', len = 0;
    if (vid) { const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + vid), { headers: UA }); if (!r.ok && !raw) return json({ error: '找不到這部影片，可能是私人影片或網址有誤' }, 400); if (r.ok) { const o = await r.json(); title ||= tw(o.title); ch = tw(o.author_name); } }
    else if (url && !raw) {
      const r = await fetch(url, { headers: { ...UA, Range: 'bytes=0-1500000' }, signal: AbortSignal.timeout(20000) }).catch(() => null); if (!r || (!r.ok && r.status !== 206)) return json({ error: '這個網址打不開或拒絕讀取。可以改貼逐字稿。', needText: true }, 400);
      type = r.headers.get('Content-Type') || ''; len = +(r.headers.get('Content-Range')?.split('/')[1] || r.headers.get('Content-Length') || 0);
      if (/html/i.test(type)) { html = await r.text(); title ||= tw(decode(html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)?.[1] || html.match(/<title[^>]*>([^<]+)/i)?.[1] || '')); } else await r.body?.cancel();
    }
    title ||= url ? decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() || url).slice(0, 120) : '貼上的逐字稿 ' + twDay(Date.now()); const date = talkDate(title), now = Date.now();
    const add = (o, chunks) => {
      const r = this.q(`INSERT INTO post(guid,title,date,dur,audio,page,len,via,status,n,created,kind,src,pub,video,vtitle,vsrc) VALUES(?,?,?,?,?,?,?,'link',?,?,?,?,?,?,?,?,?) RETURNING id,title`, o.guid || key, o.title || title, o.date ?? date, o.dur || 0, o.audio || '', o.page || (vid ? '' : url), o.len || 0, o.status || 'queued', o.n || 0, now, o.kind, url, o.pub || 0, vid, vid ? title : '', ch)[0];
      (chunks || []).forEach((c, i) => this.q('INSERT INTO chunk(post,i,text,t) VALUES(?,?,?,?)', r.id, i, c.x, c.t)); return r;
    };
    let r;
    if (raw) { const cs = splitText(raw); if (raw.length < 80) return json({ error: '逐字稿太短了，至少要 80 字' }, 400); r = add({ kind: 'text', status: 'fix', n: cs.length }, cs); }
    else {
      const day = date || (vid ? (VIDEO_INDEX.match(new RegExp('(\\d{6})[sj]' + vid))?.[1] || '').replace(/(..)(..)(..)/, '20$1-$2-$3') : '');
      if (!this.q('SELECT 1 FROM ep LIMIT 1').length) await this.refresh();
      const eps = day ? this.q('SELECT * FROM ep WHERE date=?', day).map(e => ({ ...e, s: sim(e.title, title) + (VIDEO_INDEX.includes(day.slice(2).replace(/-/g, '') + 's' + vid) || VIDEO_INDEX.includes(day.slice(2).replace(/-/g, '') + 'j' + vid) ? .5 : 0) })).sort((x, y) => y.s - x.s) : []; const e = eps.find(x => x.s >= .4) || pickEp(eps, title);
      if (e) { const old = this.q('SELECT id,title,status FROM post WHERE guid=?', e.guid)[0]; if (old) return json({ id: old.id, title: old.title, done: old.status === 'done', exists: true }); r = add({ kind: 'pod', guid: e.guid, title: e.title, date: e.date, dur: e.dur, audio: e.audio, page: e.page, len: e.len, pub: 1 }); }
      else if (vid) {
        let slow = false; const cn = await this.dhammaCn(title).catch(e => { slow = true; this.set('lastError', { t: now, m: String(e.message || e) }); return null; });
        if (cn) { r = add({ kind: 'cn', audio: cn.audio, len: cn.len, page: cn.page }); await this.wake(); return json(r); }
        if (slow && !this.env.GEMINI_API_KEY) return json({ error: '官方音檔網站 dhamma.cn 現在沒有回應，還不能確定有沒有這一場。請過幾分鐘再按一次「開始整理」。', title }, 503);
        if (!this.env.GEMINI_API_KEY) return json({ error: '找不到這部影片的官方音檔，YouTube 又不讓雲端讀取。影片如果有字幕，可以複製「轉錄稿」貼到下面；沒有字幕的影片，要先設定 Gemini 金鑰才能轉。', needText: true, title }, 400);
        let dur = 0; try { const h = await (await fetch('https://www.youtube.com/results?search_query=' + vid, { headers: UA, signal: AbortSignal.timeout(12000) })).text(); const k = h.indexOf('"videoRenderer":{"videoId":"' + vid); if (k > 0) dur = secs(h.slice(k, k + 6000).match(/"lengthText":\{.*?"simpleText":"([\d:]+)"/)?.[1]); } catch (e) {}
        r = add({ kind: 'gem', dur });
      } else {
        let audio = /^(audio|video)\//i.test(type) || /octet-stream/i.test(type) && /\.(mp3|m4a|mp4|wav|ogg|webm)(\?|$)/i.test(url) ? url : ''; if (!audio && html) { const m = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').match(/https?:\/\/[^\s"'<>\\]+?\.mp3(?:\?[^\s"'<>\\]*)?/i); audio = m ? decode(m[0]) : ''; }
        if (!audio) return json({ error: '這個網頁裡找不到可以讀取的影音檔。請改貼逐字稿。', needText: true, title }, 400);
        const mp3 = /mpeg|mp3/i.test(type) || /\.mp3/i.test(audio); if (!mp3 && !(len && len < 15e6)) return json({ error: '這個檔案太大，目前長片只支援 MP3。請改貼逐字稿。', needText: true, title }, 400);
        r = add({ kind: mp3 ? 'audio' : 'file', audio, len });
      }
    }
    await this.wake(); return json(r);
  }

  // ---------- 網站 API ----------
  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, post = req.method === 'POST', body = post ? await req.json().catch(() => ({})) : {};
    let v; try { v = JSON.parse(decodeURIComponent(req.headers.get('X-Talks-User') || '')); } catch { return json({ error: '請先登入' }, 401); }
    const anon = v?.anon === true && !v.email; if (!v?.email && !anon) return json({ error: '請先登入' }, 401);
    if (anon && (!this.cfg().public || post || !/^\/api\/(posts|post\/\d+)$/.test(p))) return json({ error: '請先登入' }, 401);
    let row = anon ? { status: 'wait', last: Date.now() } : this.q('SELECT * FROM user WHERE email=?', v.email)[0]; const now = Date.now();
    if (!row) { this.q(`INSERT INTO user VALUES(?,?,'wait',?,?)`, v.email, clean(v.name || v.email, 80), now, now); row = { status: 'wait', last: now }; }
    else if (now - row.last > HOUR) this.q('UPDATE user SET last=?,name=? WHERE email=?', now, clean(v.name || v.email, 80), v.email);
    const u = { email: v.email, gm: !anon && v.gm === true };
    const c = this.cfg(), open = c.fulltext || c.public, full = u.gm || open || row.status === 'ok';
    if (p === '/api/posts') {
      const s = clean(url.searchParams.get('q'), 40), off = Math.max(0, +url.searchParams.get('off') || 0), day = clean(url.searchParams.get('date'), 10); let w = `summary!=''` + (u.gm ? '' : ' AND pub=1'); const a = [];
      if (s) { const like = '%' + tw(s).replace(/[\\%_]/g, '\\$&') + '%'; w += ` AND (title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\'${full ? ` OR text LIKE ? ESCAPE '\\'` : ''})`; a.push(like, like); if (full) a.push(like); }
      if (/^\d{4}(-\d\d)?(-\d\d)?$/.test(day)) { w += ' AND date LIKE ?'; a.push(day + '%'); }
      const rows = this.q(`SELECT id,title,date,dur,video,vsrc,summary,done,pub,kind,src,page FROM post WHERE ${w} ORDER BY done DESC LIMIT 21 OFFSET ?`, ...a, off);
      return json({ full, open, more: rows.length > 20, list: rows.slice(0, 20).map(r => ({ ...r, summary: JSON.parse(r.summary) })) });
    }
    let m = p.match(/^\/api\/post\/(\d+)$/);
    if (m && !post) { const r = this.q(`SELECT id,title,date,dur,video,vtitle,vsrc,page,summary,text,done,pub,kind,src,status FROM post WHERE id=? AND summary!=''${u.gm ? '' : ' AND pub=1'}`, +m[1])[0]; if (!r) return json({ error: '找不到這篇' }, 404); return json({ ...r, open, summary: JSON.parse(r.summary), text: full ? JSON.parse(r.text) : null }); }

    if (!p.startsWith('/api/gm/')) return json({ error: '找不到' }, 404); if (!u.gm) return json({ error: '沒有權限' }, 403);
    if (p === '/api/gm/state') return json({
      cfg: c, jobs: this.q(`SELECT id,title,status,n,err,kind,(SELECT COUNT(*) FROM chunk WHERE post=post.id) d,(SELECT COUNT(*) FROM chunk WHERE post=post.id AND fx=1) f FROM post WHERE status!='done' ORDER BY id`),
      users: this.q('SELECT email,name,status,last FROM user ORDER BY status DESC,last DESC LIMIT 200').filter(x => x.email !== u.email),
      eps: this.q('SELECT COUNT(*) n FROM ep')[0].n, posts: this.q(`SELECT COUNT(*) n FROM post WHERE status='done'`)[0].n, feedAt: this.get('feedAt', 0), hold: this.get('hold', 0), used: Math.round(this.used()), gemini: !!this.env.GEMINI_API_KEY, mailError: this.get('mailError'), lastError: this.get('lastError') });
    if (p === '/api/gm/eps') { const s = '%' + tw(clean(url.searchParams.get('q'), 40)).replace(/[\\%_]/g, '\\$&') + '%'; return json(this.q(`SELECT guid,title,dur FROM ep WHERE title LIKE ? ESCAPE '\\' AND guid NOT IN(SELECT guid FROM post) ORDER BY pub DESC LIMIT 20`, s)); }
    if (!post) return json({ error: '找不到' }, 404);
    if (p === '/api/gm/make') {
      if (this.q(`SELECT 1 FROM post WHERE status IN('queued','stt','fix','sum')`).length >= MAX_QUEUE) return json({ error: `最多同時排 ${MAX_QUEUE} 篇，請等前面的完成` }, 429);
      if (!this.q('SELECT 1 FROM ep LIMIT 1').length) await this.refresh();
      const r = this.enqueue('manual', body.guid ? String(body.guid) : ''); if (!r) return json({ error: '沒有可以產生的集數了' }, 400); await this.wake(); return json(r);
    }
    if (p === '/api/gm/link') { try { return await this.addLink(body); } catch (e) { return json({ error: String(e.message || e).slice(0, 200) }, 400); } }
    if (p === '/api/gm/cfg') { const n = { ...c }; for (const k of ['auto', 'mail', 'fulltext', 'public', 'cap']) if (typeof body[k] === 'boolean') n[k] = body[k]; if (/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time || '')) n.time = body.time; this.set('cfg', n); if (body.cap === false) this.set('hold', 0); await this.wake(); return json(n); }
    if (p === '/api/gm/user') { const e = clean(body.email, 200).toLowerCase(); if (!['ok', 'wait'].includes(body.status)) return json({ error: '資料不正確' }, 400); this.q('UPDATE user SET status=? WHERE email=?', body.status, e); return json({ ok: true }); }
    if (p === '/api/gm/act') {
      const r = this.q('SELECT * FROM post WHERE id=?', body.id | 0)[0]; if (!r) return json({ error: '找不到這篇' }, 404);
      if (body.act === 'retry') { this.q(`UPDATE post SET status=?,tries=0,err='' WHERE id=?`, r.kind === 'text' || (r.n && r.summary) ? 'fix' : r.n ? 'stt' : 'queued', r.id); this.set('hold', 0); }
      else if (body.act === 'delete') { this.q('DELETE FROM chunk WHERE post=?', r.id); this.q('DELETE FROM post WHERE id=?', r.id); }
      else if (body.act === 'video') { const v = String(body.url || ''), id = v ? v.match(/(?:v=|youtu\.be\/|live\/|shorts\/|embed\/)([\w-]{11})(?![\w-])/)?.[1] : ''; if (v && !id) return json({ error: '這不是 YouTube 影片網址' }, 400); this.q(`UPDATE post SET video=?,vtitle='',vsrc='' WHERE id=?`, id, r.id); }
      else if (body.act === 'resum') {
        if (r.status !== 'done') return json({ error: '還沒完成' }, 400); 
        JSON.parse(r.text).forEach((x, i) => this.q('INSERT OR REPLACE INTO chunk(post,i,text,fx,t) VALUES(?,?,?,0,?)', r.id, i, x.x, x.t)); this.q('UPDATE post SET n=? WHERE id=?', JSON.parse(r.text).length, r.id);
        this.q(`UPDATE post SET status='fix',tries=0,mailed=1 WHERE id=?`, r.id); await this.wake();
      }
      else if (body.act === 'pub') this.q('UPDATE post SET pub=? WHERE id=?', body.v ? 1 : 0, r.id);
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
    // 網站留言通知。只有網站後端能走到這裡（沒有公開網址，/api/talks/* 也轉不到 /notify）
    if (new URL(req.url).pathname === '/notify' && req.method === 'POST') {
      try { const b = await req.json(); await sendMail(env, b.subject, b.rows || {}, b.replyTo); return json({ ok: true }); } catch (e) { return json({ error: String(e?.code || '') + ' ' + String(e?.message || e) }, 502); }
    }
    try { return await env.ENGINE.get(env.ENGINE.idFromName('main')).fetch(req); } catch (e) { return json({ error: '系統忙碌，請再試一次' }, 500); }
  },
};
