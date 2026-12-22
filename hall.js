// 線上共修堂（解脫園寺）— 場景、入座、狀態、世界頻道、私訊、好友
(function(){
'use strict';
const root = document.getElementById('hall'); if (!root) return;
const cv = document.getElementById('hcv'); const ctx = cv.getContext('2d'); let tick = 0;
const W = 1296, H = 816;
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = s => root.querySelector(s);
const api = async (url, body) => { const r = await fetch(url, body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {}); const j = await r.json().catch(()=>({})); if (!r.ok) throw Object.assign(new Error(j.error || '失敗'), {status:r.status}); return j; };
const bg = new Image(); bg.src = '/hall-bg.webp';

function b(t,e,l,c){var i=typeof tick==="number"?tick:0,n=.5+.5*Math.sin(i*.03);ctx.save();ctx.translate(t,e);ctx.scale(l,l);var r=c?-34:-44;var a=ctx.createRadialGradient(0,r+12,4,0,r+12,58+n*6);a.addColorStop(0,"rgba(255,240,190,"+(.55+.15*n)+")");a.addColorStop(.45,"rgba(255,214,120,.22)");a.addColorStop(1,"rgba(255,200,90,0)");ctx.fillStyle=a;ctx.beginPath();ctx.arc(0,r+12,64+n*6,0,6.283);ctx.fill();ctx.save();ctx.translate(0,r);ctx.rotate(i*.004);for(var o=0;o<12;o++){ctx.rotate(Math.PI/6);var f=ctx.createLinearGradient(0,0,0,-54);f.addColorStop(0,"rgba(255,236,170,.35)");f.addColorStop(1,"rgba(255,236,170,0)");ctx.fillStyle=f;ctx.beginPath();ctx.moveTo(-3,0);ctx.lineTo(0,-54-o%2*10);ctx.lineTo(3,0);ctx.closePath();ctx.fill()}ctx.restore();ctx.strokeStyle="rgba(255,230,150,"+(.7+.2*n)+")";ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,r,11,0,6.283);ctx.stroke();ctx.fillStyle="rgba(255,245,210,.35)";ctx.beginPath();ctx.arc(0,r,10,0,6.283);ctx.fill();if(c){var x=["#f7c6d8","#f2a8c4","#ffe0ea"];for(var s=0;s<9;s++){var d=Math.PI+s/8*Math.PI;ctx.fillStyle=x[s%3];ctx.beginPath();ctx.ellipse(Math.cos(d)*17,2+Math.sin(d)*4,6,3.4,d+Math.PI/2,0,6.283);ctx.fill()}ctx.fillStyle="#e8b84a";ctx.beginPath();ctx.ellipse(0,1,18,3.5,0,0,6.283);ctx.fill();ctx.fillStyle="#c86a1e";ctx.beginPath();ctx.ellipse(0,-5,16,7,0,0,6.283);ctx.fill();ctx.fillStyle="#b35a16";ctx.beginPath();ctx.ellipse(-3,-4,10,4,.2,0,6.283);ctx.fill();ctx.fillStyle="#d0762a";ctx.beginPath();ctx.moveTo(-10,-8);ctx.lineTo(10,-8);ctx.lineTo(8,-26);ctx.lineTo(-8,-26);ctx.closePath();ctx.fill();ctx.fillStyle="#a84e14";ctx.beginPath();ctx.moveTo(-8,-26);ctx.lineTo(2,-26);ctx.lineTo(9,-10);ctx.lineTo(4,-9);ctx.closePath();ctx.fill();ctx.fillStyle="#e6c09a";ctx.beginPath();ctx.ellipse(0,-11,5,2.4,0,0,6.283);ctx.fill()}else{ctx.fillStyle="#c86a1e";ctx.beginPath();ctx.moveTo(-8,0);ctx.lineTo(8,0);ctx.lineTo(7,-36);ctx.lineTo(-7,-36);ctx.closePath();ctx.fill();ctx.fillStyle="#a84e14";ctx.beginPath();ctx.moveTo(-7,-36);ctx.lineTo(1,-36);ctx.lineTo(8,-8);ctx.lineTo(3,-6);ctx.closePath();ctx.fill();ctx.fillStyle="#e6c09a";ctx.beginPath();ctx.ellipse(0,-24,3.2,4,0,0,6.283);ctx.fill();ctx.fillStyle="#d9d0c0";ctx.fillRect(-6,-1,5,2);ctx.fillRect(1,-1,5,2)}ctx.fillStyle="#e8c49c";ctx.beginPath();ctx.arc(0,r,7,0,6.283);ctx.fill();ctx.fillStyle="rgba(0,0,0,.08)";ctx.beginPath();ctx.arc(1.5,r+1,6,0,6.283);ctx.fill();ctx.strokeStyle="#6a4a30";ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(-4,r);ctx.quadraticCurveTo(-2.5,r+1.2,-1,r);ctx.moveTo(1,r);ctx.quadraticCurveTo(2.5,r+1.2,4,r);ctx.stroke();ctx.beginPath();ctx.moveTo(-1.8,r+3.4);ctx.quadraticCurveTo(0,r+4.4,1.8,r+3.4);ctx.stroke();ctx.fillStyle="#e8c49c";ctx.fillRect(-2,r+6,4,3);for(var p=0;p<7;p++){var u=(i*.5+p*23)%90/90,y=Math.sin(p*1.7+i*.01)*(18+p*2);ctx.globalAlpha=(1-u)*.8;ctx.fillStyle=p%2?"#fff4c8":"#ffe08a";ctx.beginPath();ctx.arc(y,-u*70,1.4,0,6.283);ctx.fill()}ctx.globalAlpha=1;ctx.restore()}

const MATS = []; [[255,383,518],[780,918,1062]].forEach(cols => [558,633,720].forEach(y => cols.forEach(x => MATS.push({x, y}))));
const COLORS = ['#f5f2ea','#c8641c','#8a6fb8','#5f8378','#d98e5f','#4a6fa5','#b84a5a'];
const MONK = {x:648, y:478};
const TEAM = new Set();
let S = {seats:[], me:null, gm:false, today:0, unread:0}, lastChat = 0, mySeat = null, menuFor = null, dmWith = null, tab = 'chat';

// ---------- 人物：位置、方向、動作 ----------
const BOW_MS = 3400, WALK_V = .045, TURN_MS = 1600; // 頂禮三拜；經行每毫秒移動量；到端點停一下再轉身
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const floorPt = p => ({x: clampN(p.x, 60, 1236), y: clampN(p.y, 520, 790)});
// 回傳 {x,y,mode,k,face,step}；k 是面向隆波的左右偏轉（-1 左 ~ 1 右）
function pose(s){
  const m = MATS[s.mat], a = s.act, now = nowS();
  const home = {x: m.x, y: m.y + 6, mode: 'idle', k: clampN((MONK.x - m.x) / 330, -1, 1)};
  if (!a) return home;
  const e = Math.max(0, now - a.t);
  if (a.k === 'sit') return {...home, mode: 'sit'};
  if (a.k === 'bow') return e < BOW_MS * 3 ? {...home, mode: 'bow', e: e % BOW_MS / BOW_MS} : home;
  if (a.k === 'walk') {
    const dx = a.x2 - a.x1, dy = a.y2 - a.y1, T = Math.hypot(dx, dy) / WALK_V, c = e % (2 * (T + TURN_MS));
    let f, sg, step = 0;
    if (c < T) { f = c / T; sg = 1; step = c; }
    else if (c < T + TURN_MS) { f = 1; sg = c < T + TURN_MS / 2 ? 1 : -1; }
    else if (c < 2 * T + TURN_MS) { f = 1 - (c - T - TURN_MS) / T; sg = -1; step = c; }
    else { f = 0; sg = c < 2 * T + 1.5 * TURN_MS ? -1 : 1; }
    const vx = dx * sg, vy = dy * sg;
    return {x: a.x1 + dx * f, y: a.y1 + dy * f, mode: 'walk', step, face: Math.abs(vx) > Math.abs(vy) * .8 ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'front' : 'back')};
  }
  return home;
}
const SKIN = '#e6c09a', HAIR = '#3a2a1a';
const oval = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.3); ctx.fill(); };
const poly = (pts, c) => { ctx.fillStyle = c; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); };
// 從背後看的頭：頭髮為主，朝隆波那一側露出一點臉頰
function headBack(x, y, k){ oval(x - 7.6, y + 1, 1.8, 2.6, SKIN); oval(x + 7.6, y + 1, 1.8, 2.6, SKIN); oval(x + k*2.4, y + .6, 7.7, 7.9, SKIN); oval(x - k*1.6, y - .8, 8.1, 8.3, HAIR); }
function figSit(col, k){
  oval(0, -6, 20, 9, col); oval(-15, -3, 5, 3, 'rgba(0,0,0,.08)'); oval(15, -3, 5, 3, 'rgba(0,0,0,.08)');
  const br = Math.sin(tick * .035) * .5, t = k * 2;
  oval(t, -34, 2.8, 4, SKIN);
  poly([[-12,-8],[12,-8],[11.5,-22],[9.5+t,-33-br],[4+t,-36-br],[-4+t,-36-br],[-9.5+t,-33-br],[-11.5,-22]], col);
  ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(t, -34); ctx.quadraticCurveTo(t*.5 - 1, -22, 0, -9); ctx.stroke();
  poly([[-9.5+t,-33],[-6+t,-35],[10,-13],[11,-9]], 'rgba(0,0,0,.07)');
  headBack(t*1.4, -43 - br, k);
}
function figBow(col, k, e){
  const sm = v => { v = clampN(v, 0, 1); return v*v*(3 - 2*v); };
  const d = e < .5 ? sm((e - .22) / .24) : 1 - sm((e - .68) / .22); // 0 跪直合十，1 額頭貼地
  const hx = k * (3 + 15*d), hy = -49 + 27*d, top = -39 + 21*d;
  if (d > .35) { oval(hx - 11, hy + 5, 5, 2.4, SKIN); oval(hx + 11, hy + 5, 5, 2.4, SKIN); }
  if (d > .5) headBack(hx, hy, k);
  oval(0, -5, 15, 7, col); oval(-5, 0, 4, 2.6, SKIN); oval(5, 0, 4, 2.6, SKIN);
  const w = 9.5 + 3.5*d, tx = k * (2 + 11*d);
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-13, -5); ctx.quadraticCurveTo(-14, (top - 5)/2 - 4, tx - w, top + 4); ctx.quadraticCurveTo(tx, top - 5, tx + w, top + 4); ctx.quadraticCurveTo(14, (top - 5)/2 - 4, 13, -5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tx, top); ctx.lineTo(0, -7); ctx.stroke();
  if (d < .35) { poly([[-9,-34],[-14,-25],[-9,-22]], col); poly([[9,-34],[14,-25],[9,-22]], col); }
  if (d <= .5) headBack(hx, hy, k);
}
function figWalk(col, face, step){
  const sw = step ? Math.sin(step * .0062) : 0, bob = Math.abs(sw) * 1.1; // 慢步，配合移動速度
  if (face === 'left' || face === 'right') {
    const q = face === 'right' ? 1 : -1; ctx.scale(q, 1);
    oval(sw*7 + 1.5, -1, 4.6, 2.4, SKIN); oval(-sw*7 + 1.5, -1.4, 4.6, 2.4, SKIN);
    poly([[-6,-49-bob],[5,-49-bob],[7.5 + Math.max(0, sw)*3,-4],[-7.5 - Math.max(0, -sw)*3,-4]], col);
    poly([[-5,-46-bob],[2,-46-bob],[7,-31-bob],[3,-28-bob]], 'rgba(0,0,0,.1)'); oval(7.5, -29.5-bob, 3, 2.3, SKIN);
    oval(-.6, -58.8-bob, 8.1, 8.4, HAIR); oval(3.2, -56.8-bob, 5, 6.2, SKIN); oval(-1.6, -56.6-bob, 1.7, 2.4, SKIN);
    ctx.strokeStyle = '#6a4a30'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4, -57-bob); ctx.lineTo(7, -56.6-bob); ctx.stroke();
    return;
  }
  oval(-5, -1 - Math.max(0, sw)*3, 4, 2.6, SKIN); oval(5, -1 - Math.max(0, -sw)*3, 4, 2.6, SKIN);
  poly([[-9.5,-48-bob],[-4,-51-bob],[4,-51-bob],[9.5,-48-bob],[11,-4],[-11,-4]], col);
  if (face === 'back') { poly([[-9,-47-bob],[-5,-49-bob],[9.5,-20],[10,-14]], 'rgba(0,0,0,.08)'); headBack(0, -58-bob, 0); }
  else {
    poly([[-9,-46-bob],[-5,-48-bob],[5,-30-bob],[2,-27-bob]], 'rgba(0,0,0,.1)'); poly([[9,-46-bob],[5,-48-bob],[-5,-30-bob],[-2,-27-bob]], 'rgba(0,0,0,.1)'); oval(0, -29-bob, 5, 2.8, SKIN);
    oval(0, -58-bob, 7.8, 8, SKIN); ctx.fillStyle = HAIR; ctx.beginPath(); ctx.arc(0, -60-bob, 8.1, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#6a4a30'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-5, -57-bob); ctx.lineTo(-2, -57-bob); ctx.moveTo(2, -57-bob); ctx.lineTo(5, -57-bob); ctx.stroke();
  }
}
function person(s){
  const P = s.P, x = P.x, y = P.y, col = COLORS[s.color % 7];
  ctx.save(); ctx.translate(x, y); ctx.scale(1.25, 1.25);
  const g = ctx.createRadialGradient(0, -26, 4, 0, -26, 42 + 4*Math.sin(tick*.04 + s.mat)); g.addColorStop(0,'rgba(255,236,170,.45)'); g.addColorStop(1,'rgba(255,236,170,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -26, 48, 0, 6.3); ctx.fill();
  oval(0, P.mode === 'walk' ? 0 : 2, P.mode === 'walk' ? 14 : 22, P.mode === 'walk' ? 4.5 : 6, 'rgba(60,40,20,.25)');
  if (P.mode === 'walk') figWalk(col, P.face, P.step); else if (P.mode === 'bow') figBow(col, P.k, P.e); else figSit(col, P.k);
  ctx.restore();
  const mins = Math.floor((Date.now() - s.since) / 60000);
  const nm = (s.gm ? '⭐ ' : '') + (TEAM.has(s.id) ? '🤝 ' : '') + s.nick + '・' + mins + '分';
  ctx.save(); ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.92)';
  ctx.strokeText(nm, x, y+22); ctx.fillStyle = s.gm ? '#a8321e' : (S.me && s.id === S.me.id ? '#1f5fa8' : '#3a2410'); ctx.fillText(nm, x, y+22); ctx.restore();
}
const ACT_LABEL = {sit:'🧘 打坐中', walk:'🚶 經行中', bow:'🙇 頂禮中'};
function pill(t, x, by, h, font, fill, ink){
  ctx.font = font; const w = Math.min(ctx.measureText(t).width + 18, 240), bx = x - w/2;
  ctx.fillStyle = fill; ctx.strokeStyle = '#d8a24a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, w, h, 10); else ctx.rect(bx, by, w, h); ctx.fill(); ctx.stroke();
  ctx.fillStyle = ink; ctx.fillText(t, x, by + h - 7);
}
function bubble(s){
  const P = s.P, x = P.x; let top = P.y - (P.mode === 'walk' ? 90 : P.mode === 'bow' ? 80 : 71);
  ctx.save(); ctx.textAlign = 'center';
  const lb = ACT_LABEL[P.mode];
  if (lb) { top -= 24; pill(lb, x, top, 22, 'bold 13px sans-serif', 'rgba(60,34,12,.9)', '#ffe9a8'); }
  if (s.status) { const t = s.status.length > 16 ? s.status.slice(0, 16) + '…' : s.status; pill(t, x, top - 28, 24, '13px sans-serif', 'rgba(255,252,244,.95)', '#3a2410'); }
  ctx.restore();
}
// 選經行路線：picking 時點地板任一處，就在「目前位置」與「點的位置」之間來回
let picking = false, pickP = null;
function pathLine(a, b, strong){
  ctx.save(); ctx.strokeStyle = strong ? '#ffd84d' : 'rgba(255,216,77,.55)'; ctx.lineWidth = strong ? 5 : 3; ctx.setLineDash([12, 9]); ctx.lineDashOffset = strong ? -tick * .5 : 0;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
  [a, b].forEach(p => { ctx.beginPath(); ctx.ellipse(p.x, p.y, strong ? 16 : 9, strong ? 8 : 4.5, 0, 0, 6.3); ctx.stroke(); }); ctx.restore();
}
function draw(){
  tick++; ctx.clearRect(0, 0, W, H);
  if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, W, H); else { ctx.fillStyle = '#efe9df'; ctx.fillRect(0, 0, W, H); }
  b(MONK.x, MONK.y, 2.4, true);
  ctx.save(); ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,248,225,.95)';
  ctx.strokeText('隆波尊者', MONK.x, MONK.y+30); ctx.fillStyle = '#5a2a08'; ctx.fillText('隆波尊者', MONK.x, MONK.y+30); ctx.restore();
  MATS.forEach((m, i) => { if (!S.seats.find(s => s.mat === i)) { ctx.save(); ctx.globalAlpha = .3 + .2*Math.sin(tick*.05); ctx.strokeStyle = '#fff6d0'; ctx.lineWidth = 2; ctx.setLineDash([6,5]); ctx.strokeRect(m.x-38, m.y-20, 76, 40); ctx.restore(); } });
  const L = S.seats.filter(s => MATS[s.mat]); L.forEach(s => { s.P = pose(s); }); L.sort((a, b) => a.P.y - b.P.y);
  const mine = mySeat && L.find(s => s.id === mySeat.id);
  if (mine && mine.act && mine.act.k === 'walk' && !picking) pathLine({x: mine.act.x1, y: mine.act.y1}, {x: mine.act.x2, y: mine.act.y2});
  if (mine && picking) pathLine(mine.P, pickP || mine.P, true);
  L.forEach(person); L.forEach(bubble);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

// ---------- 輪詢 ----------
async function poll(){
  try {
    const j = await api('/api/hall/poll?c=' + lastChat);
    S.seats = j.seats; S.me = j.me; S.gm = j.gm; S.today = j.today_min; S.unread = j.unread;
    mySeat = S.me ? S.seats.find(s => s.id === S.me.id) : null;
    $('#h-count').textContent = j.seats.length; $('#h-today').textContent = j.today_min.toLocaleString();
    $('#t-dm').innerHTML = '💬 私訊' + (j.unread ? ' <span class="badge">' + j.unread + '</span>' : '');
    if (j.chat.length) { addChat(j.chat); lastChat = j.chat[j.chat.length-1].id; }
    (j.deleted || []).forEach(id => { const el = document.getElementById('c' + id); if (el) el.remove(); });
    renderBar();
    if (tab === 'dm' && dmWith) loadThread(true);
    alarmData(j);
  } catch (e) { if (e.status === 403) { $('#sitbar').innerHTML = E(e.message); stopPoll(); } }
}
// 用背景 Worker 計時：分頁在背景時，瀏覽器不會把它拖慢（鬧鐘才準）
let lastPollAt = 0, pollBusy = false, pollOff = false;
async function pollNow(){ if (pollBusy || pollOff) return; pollBusy = true; lastPollAt = Date.now(); try { await poll(); } finally { pollBusy = false; } }
function onTick(){ if (Date.now() - lastPollAt >= (document.hidden ? 20000 : 3000)) pollNow(); alarmTick(); }
function startPoll(){ pollOff = false; pollNow(); }
function stopPoll(){ pollOff = true; }
try { const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(1)},1000)'], {type:'text/javascript'}))); wk.onmessage = onTick; } catch (e) { setInterval(onTick, 1000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollNow(); });

// ---------- 世界頻道 ----------
const chatBox = $('#h-chat');
function addChat(list){
  const atBottom = chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight < 60;
  list.forEach(c => {
    if (document.getElementById('c' + c.id)) return;
    const d = document.createElement('div'); d.id = 'c' + c.id; d.className = 'msg' + (c.kind === 'sys' ? ' sys' : '') + (c.gm ? ' gm' : '');
    const t = new Date(c.ts).toLocaleTimeString('zh-TW', {hour:'2-digit', minute:'2-digit', hour12:false});
    d.innerHTML = c.kind === 'sys' ? E(c.text) : '<b data-id="' + E(c.sub) + '" data-nick="' + E(c.nick) + '">' + (c.gm ? '⭐ ' : '') + E(c.nick) + '</b>：' + E(c.text) + '<span class="t">' + t + '</span>' + (S.gm ? ' <a href="#" class="del" data-cid="' + c.id + '" title="刪除">🗑</a>' : '');
    chatBox.appendChild(d);
  });
  while (chatBox.children.length > 150) chatBox.firstChild.remove();
  if (atBottom) chatBox.scrollTop = chatBox.scrollHeight;
}
chatBox.addEventListener('click', async e => {
  const del = e.target.closest('.del'); if (del) { e.preventDefault(); if (confirm('刪除這則訊息？')) { await api('/api/gm/chat', {id: +del.dataset.cid}); document.getElementById('c' + del.dataset.cid)?.remove(); } return; }
  const n = e.target.closest('b[data-id]'); if (n) openMenu(n.dataset.id, n.dataset.nick, e.clientX, e.clientY);
});
$('#h-form').addEventListener('submit', async e => {
  e.preventDefault(); const inp = $('#h-input'); const text = inp.value.trim(); if (!text) return;
  if (!S.me) return needLogin();
  try { const j = await api('/api/hall/chat', {text}); inp.value = ''; if (j.crisis) crisis(); poll(); } catch (err) { toast(err.message, true); }
});

// ---------- 入座／狀態 ----------
function renderBar(){
  const bar = $('#sitbar');
  if (!S.me) { bar.dataset.k = 'guest'; bar.innerHTML = '<span>想一起共修？</span><a class="hbtn" href="/login">登入後入座</a>'; return; }
  if (!mySeat && picking) setPick(false);
  if (!mySeat) { if (bar.dataset.k !== 'free') { bar.dataset.k = 'free'; bar.innerHTML = '<span>點一個空的坐墊入座</span><button class="hbtn ghost" id="h-jr">📔 我的日記</button>'; $('#h-jr').onclick = () => Journal.open(S.me.id, S.me.nick); } return; }
  if (bar.dataset.k !== 'sit') {
    bar.dataset.k = 'sit';
    bar.innerHTML = '<span id="h-timer">🧘 00:00</span><input id="h-status" maxlength="40" placeholder="寫下你的狀態，例如：今天練習經行"><button class="hbtn" id="h-st">更新狀態</button><span class="hacts"><button class="hbtn act" data-act="bow"><kbd>1</kbd>🙇 頂禮</button><button class="hbtn act" data-act="sit"><kbd>2</kbd>🧘 打坐</button><button class="hbtn act" data-act="walk"><kbd>3</kbd>🚶 經行</button><button class="hbtn ghost" id="h-jr">📔 日記</button><button class="hbtn ghost" id="h-stand">起座</button></span>';
    bar.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { b.blur(); doAct(b.dataset.act); });
    $('#h-jr').onclick = () => Journal.open(S.me.id, S.me.nick);
    $('#h-status').value = S.me.status || '';
    $('#h-st').onclick = async () => { try { const j = await api('/api/hall/status', {status: $('#h-status').value}); if (j.crisis) crisis(); toast('狀態已更新'); poll(); } catch (e) { toast(e.message, true); } };
    $('#h-status').addEventListener('keydown', e => { if (e.key === 'Enter') $('#h-st').click(); });
    $('#h-stand').onclick = async () => { await api('/api/hall/stand', {}); toast('🙏 起座，隨喜你的用功'); poll(); };
  }
  const md = pose(mySeat).mode; bar.querySelectorAll('[data-act]').forEach(b => b.classList.toggle('on', picking ? b.dataset.act === 'walk' : b.dataset.act === md));
  const sec = Math.floor((Date.now() - mySeat.since) / 1000);
  $('#h-timer').textContent = '🧘 ' + String(Math.floor(sec/3600)).padStart(2,'0') + ':' + String(Math.floor(sec/60)%60).padStart(2,'0') + ':' + String(sec%60).padStart(2,'0');
}
setInterval(() => { if (mySeat && $('#h-timer')) renderBar(); }, 1000);

// ---------- 動作：1 頂禮、2 打坐、3 經行 ----------
function setPick(on){ picking = on; pickP = null; $('#h-pick').hidden = !on; $('.hstage').classList.toggle('picking', on); if (mySeat) renderBar(); }
async function sendAct(body){
  try { const j = await api('/api/hall/act', body); if (mySeat) mySeat.act = {k: body.act, t: j.t, x1: body.x1, y1: body.y1, x2: body.x2, y2: body.y2}; renderBar(); }
  catch (e) { toast(e.message, true); }
}
function doAct(k){
  if (!S.me) return needLogin();
  if (!mySeat) return toast('請先點一個坐墊入座', true);
  if (k === 'walk') { setPick(!picking); if (picking) cv.scrollIntoView({block:'nearest', behavior:'smooth'}); return; }
  setPick(false); sendAct({act: k});
}
$('#h-pick').onclick = () => setPick(false);
cv.addEventListener('pointermove', e => { if (picking) pickP = floorPt(pos(e)); });
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === 'Escape' && picking) return setPick(false);
  const k = {1:'bow', 2:'sit', 3:'walk'}[e.key]; if (!k || !mySeat) return;
  if ([...document.querySelectorAll('.hmodal,.jmodal')].some(m => getComputedStyle(m).display !== 'none')) return;
  e.preventDefault(); doAct(k);
});
window.addEventListener('pagehide', () => { if (mySeat) navigator.sendBeacon('/api/hall/stand', new Blob(['{}'], {type:'application/json'})); });

function pos(e){ const r = cv.getBoundingClientRect(); return {x:(e.clientX - r.left) * W / r.width, y:(e.clientY - r.top) * H / r.height}; }
function hitSeat(p){ return S.seats.find(s => { const P = pose(s); return Math.abs(p.x - P.x) < 36 && p.y > P.y - 78 && p.y < P.y + 24; }); }
function hitMat(p){ return MATS.findIndex(m => Math.abs(p.x - m.x) < 42 && Math.abs(p.y - m.y) < 24); }
cv.addEventListener('click', async e => {
  closeMenu(); const p = pos(e);
  if (picking) {
    if (!mySeat) return setPick(false);
    const a = floorPt(pose(mySeat)), b = floorPt(p);
    if (Math.hypot(b.x - a.x, b.y - a.y) < 60) return toast('再點遠一點的地板 🙏', true);
    setPick(false); return sendAct({act:'walk', x1: Math.round(a.x), y1: Math.round(a.y), x2: Math.round(b.x), y2: Math.round(b.y)});
  }
  if (Math.abs(p.x - MONK.x) < 70 && p.y > MONK.y - 120 && p.y < MONK.y + 36) return teach(0);
  const s = hitSeat(p); if (s) return (S.me && s.id === S.me.id) ? Journal.open(s.id, s.nick) : openMenu(s.id, s.nick, e.clientX, e.clientY);
  const i = hitMat(p); if (i < 0) return;
  if (!S.me) return needLogin();
  try { await api('/api/hall/sit', {mat: i}); await poll(); } catch (err) { toast(err.message, true); }
});
cv.addEventListener('contextmenu', e => { const s = hitSeat(pos(e)); if (s) { e.preventDefault(); openMenu(s.id, s.nick, e.clientX, e.clientY); } });
let lp = null; cv.addEventListener('touchstart', e => { const t = e.touches[0]; if (picking) return; lp = setTimeout(() => { const s = hitSeat(pos(t)); if (s) openMenu(s.id, s.nick, t.clientX, t.clientY); }, 550); }, {passive:true});
['touchend','touchmove'].forEach(ev => cv.addEventListener(ev, () => clearTimeout(lp), {passive:true}));

// ---------- 右鍵選單 ----------
const menu = document.getElementById('h-menu');
function closeMenu(){ menu.style.display = 'none'; }
document.addEventListener('click', e => { if (!menu.contains(e.target) && !e.target.closest('b[data-id]') && e.target !== cv) closeMenu(); });
function openMenu(id, nick, x, y){
  menuFor = {id, nick}; const mine = S.me && S.me.id === id;
  menu.innerHTML = '<div class="hd">' + E(nick) + '</div><a href="/u?id=' + encodeURIComponent(id) + '" target="_blank">👤 查看個人頁</a><a data-a="journal">📔 ' + (mine ? '寫今天的修行日記' : '修行日記') + '</a>' +
    (mine ? '' : (S.me ? '<a data-a="friend">➕ 加為好友</a><a data-a="dm">💬 私訊</a><a data-a="party">🤝 邀請一起共修</a><a data-a="block">🙈 封鎖</a><a data-a="report" class="danger">🚩 檢舉</a>' : '<a href="/login">登入後可加好友、私訊</a>')) +
    (S.gm && !mine ? '<a data-a="mute" class="danger">🔇 禁言 24 小時</a><a data-a="ban" class="danger">⛔ 停權</a>' : '');
  menu.style.display = 'block';
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  menu.style.left = Math.min(x, innerWidth - mw - 8) + 'px'; menu.style.top = Math.min(y, innerHeight - mh - 8) + 'px';
}
menu.addEventListener('click', async e => {
  const a = e.target.closest('a[data-a]'); if (!a || !menuFor) return; e.preventDefault(); const {id, nick} = menuFor; closeMenu();
  try {
    if (a.dataset.a === 'friend') { const j = await api('/api/friends', {id, act:'add'}); toast(j.rel === 'ok' ? '你們已經是好友了' : '已送出好友邀請'); }
    if (a.dataset.a === 'dm') openDm(id, nick);
    if (a.dataset.a === 'party') inviteParty(id, nick);
    if (a.dataset.a === 'journal') Journal.open(id, nick);
    if (a.dataset.a === 'block' && confirm('封鎖「' + nick + '」？封鎖後你不會再看到他的訊息，他也無法私訊你。')) { await api('/api/friends', {id, act:'block'}); toast('已封鎖'); chatBox.querySelectorAll('b[data-id="' + CSS.escape(id) + '"]').forEach(b => b.parentElement.remove()); }
    if (a.dataset.a === 'report') { const reason = prompt('請簡單說明檢舉原因（只有管理員看得到）'); if (reason) { await api('/api/report', {id, reason}); toast('已送出檢舉，謝謝你'); } }
    if (a.dataset.a === 'mute' && confirm('禁言「' + nick + '」24 小時？')) { await api('/api/gm/member', {id, act:'mute', hours:24}); toast('已禁言'); }
    if (a.dataset.a === 'ban' && confirm('停權「' + nick + '」？他將無法再使用共修堂與私訊。')) { await api('/api/gm/member', {id, act:'ban'}); toast('已停權'); poll(); }
  } catch (err) { toast(err.message, true); }
});

// ---------- 分頁：私訊、好友 ----------
root.querySelectorAll('.htabs [data-tab]').forEach(t => t.onclick = () => showTab(t.dataset.tab));
function showTab(name){
  tab = name; root.querySelectorAll('.htabs [data-tab]').forEach(t => t.classList.toggle('on', t.dataset.tab === name));
  root.querySelectorAll('.hpane').forEach(p => p.hidden = p.id !== 'p-' + name);
  if (name === 'dm') { if (!S.me) return paneLogin('p-dm'); dmWith ? loadThread() : loadDmList(); }
  if (name === 'fr') { if (!S.me) return paneLogin('p-fr'); loadFriends(); }
  if (name === 'al') renderAlarm(true);
}
function paneLogin(id){ document.getElementById(id).innerHTML = '<p class="small" style="padding:12px">請先 <a href="/login">登入</a>。</p>'; }
async function loadDmList(){
  const pane = $('#p-dm'); const list = await api('/api/dm');
  pane.innerHTML = '<div class="small" style="padding:8px 12px">對人物或名字按右鍵（手機長按）可以開始私訊。</div>' + (list.map(c => '<a class="row" data-id="' + E(c.id) + '" data-nick="' + E(c.nick) + '"><b>' + E(c.nick) + '</b>' + (c.friend ? '' : ' <span class="tagx">非好友</span>') + (c.unread ? ' <span class="badge">' + c.unread + '</span>' : '') + '<br><span class="small">' + E((c.last || '').slice(0, 30)) + '</span></a>').join('') || '<p class="small" style="padding:12px">還沒有私訊。</p>');
  pane.querySelectorAll('.row').forEach(r => r.onclick = () => openDm(r.dataset.id, r.dataset.nick));
}
function openDm(id, nick){ dmWith = {id, nick}; showTab('dm'); }
async function loadThread(quiet){
  const pane = $('#p-dm'); const rows = await api('/api/dm?with=' + encodeURIComponent(dmWith.id));
  const html = rows.map(m => '<div class="dmsg ' + (m.f === S.me.id ? 'me' : '') + '">' + E(m.text) + '<span class="t">' + new Date(m.ts).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:false}) + '</span></div>').join('');
  if (quiet && pane.dataset.h === html) return; pane.dataset.h = html;
  const keep = pane.querySelector('#dm-in')?.value || '';
  pane.innerHTML = '<div class="dmhead"><a href="#" id="dm-back">←</a> <b>' + E(dmWith.nick) + '</b> <a href="/u?id=' + encodeURIComponent(dmWith.id) + '" target="_blank" class="small">個人頁</a></div><div class="dmbody">' + (html || '<p class="small">打聲招呼吧 🙏</p>') + '</div><form id="dm-f" class="hform"><input id="dm-in" maxlength="500" placeholder="寫訊息…"><button class="hbtn">送出</button></form>';
  pane.querySelector('#dm-in').value = keep; const body = pane.querySelector('.dmbody'); body.scrollTop = body.scrollHeight;
  pane.querySelector('#dm-back').onclick = e => { e.preventDefault(); dmWith = null; loadDmList(); };
  pane.querySelector('#dm-f').onsubmit = async e => { e.preventDefault(); const t = pane.querySelector('#dm-in').value.trim(); if (!t) return; try { const j = await api('/api/dm', {to: dmWith.id, text: t}); pane.querySelector('#dm-in').value = ''; if (j.crisis) crisis(); loadThread(); } catch (err) { toast(err.message, true); } };
}
async function loadFriends(){
  const pane = $('#p-fr'); const list = await api('/api/friends');
  const sec = (title, arr, extra) => arr.length ? '<div class="small" style="padding:8px 12px 2px">' + title + '</div>' + arr.map(f => '<div class="row"><a href="/u?id=' + encodeURIComponent(f.id) + '" target="_blank"><b>' + E(f.nick) + '</b></a>' + (f.status ? '<br><span class="small">「' + E(f.status) + '」</span>' : '') + '<div class="ract">' + extra(f) + '</div></div>').join('') : '';
  pane.innerHTML = (sec('好友邀請', list.filter(f => f.rel === 'received'), f => '<button class="hbtn" data-acc="' + E(f.id) + '">接受</button>') +
    sec('好友', list.filter(f => f.rel === 'ok'), f => '<button class="hbtn ghost" data-pt="' + E(f.id) + '" data-nick="' + E(f.nick) + '">🤝 組隊</button> <button class="hbtn ghost" data-dm="' + E(f.id) + '" data-nick="' + E(f.nick) + '">私訊</button>') +
    sec('已送出邀請', list.filter(f => f.rel === 'sent'), () => '<span class="small">等待回覆</span>')) || '<p class="small" style="padding:12px">還沒有好友。對人物按右鍵（手機長按）就能加好友。</p>';
  pane.querySelectorAll('[data-acc]').forEach(b => b.onclick = async () => { await api('/api/friends', {id: b.dataset.acc, act:'accept'}); loadFriends(); });
  pane.querySelectorAll('[data-dm]').forEach(b => b.onclick = () => openDm(b.dataset.dm, b.dataset.nick));
  pane.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => inviteParty(b.dataset.pt, b.dataset.nick));
}

// ---------- 尊者開示 ----------
const TEACH = [["修行的原則","事實上，如果我們明白修行的原則我們在哪裡都可以修行，因為佛陀的教導，以及祖師大德們傳承下來的方法，這條路我們可以繼續走下去，比如隆波教導大家：先持五戒，每天在固定形式當中訓練，哪天心散亂就去修習寧靜，哪天心寧靜就去開發智慧。\n\n怎樣修習寧靜呢？就是帶領心去和有快樂的單一所緣在一起，持續不斷地帶領心和讓心有快樂的所緣在一起。看我們跟哪個所緣在一起會有快樂，如果跟佛號在一起有快樂，我們就帶領心跟佛號在一起，但是不要去強迫心，一旦強迫心就不會寧靜了。如果明白了，這修習有什麼難的呢？那些不會修習[定]的人，是因為不知道原則。\n\n要帶領心去覺知讓心有快樂的所緣，然後舒舒服服地去覺知，就是這樣簡單，只是這樣而已。"],["毗婆舍那的修行","最初要有覺性：覺知身、覺知心。覺性是知道有什麼在身上生起、有什麼在心上生起。這個覺性，是指四念處的覺性，不是普通的覺性。覺性怎樣才會生起呢？這也教得非常細膩，覺性的生起是因為心牢牢記得[身心現象]和狀態。常常覺知身、覺知心後，覺性就會自動生起，比如常常呼氣覺知，吸氣覺知後，一旦我們迷失，[煩惱]生起時，呼吸就會變換節奏，呼吸會加強、會變重：我們生氣的時候，呼吸是不是比平時更加強烈呢？或者貪心的時候，呼吸的節奏是不是比平時更加強烈呢？如果我們自己不斷覺知呼吸，一旦呼吸的節奏變了，馬上就可以意識到，而覺性就生起了，因為已經記得普通狀態的節奏是怎樣的。或者我們不斷覺知身體的呼吸，記得普通狀態的身體呼吸的節奏，一旦節奏變了，覺性就會生起。覺性的生起，取決於我們常常去覺知這些[現象]和狀態：常常覺知身、常常覺知心。…有覺性，取決於我們常常去覺知這些[現象]和狀態，比如我們是容易生氣的人，我們只要生氣了知道，生氣滅掉了知道，我們一直知道下去，然後心就會記得生氣的模樣是怎樣的，下次一旦生氣從胸口這邊生起出來，我們就會看到。貪心也是一樣，只是貪心會柔軟一點。這個生氣一旦生起，我們記得它的臉是這個樣子的，這個覺性就馬上生起、記得，就可以認出它。觀呼吸也一樣，你已經習慣了呼吸的這個節奏，一旦節奏改變，你就馬上可以意識到了。如此去訓練覺性。\n\n覺性的職責是知道，知道什麼？知道身、知道心。……泰國一百多年以前翻譯的語言：正念（覺性）是記得，正知的意思是覺知自己。到現代已經不是這樣去理解了。在現代，覺知身、覺知心，就是有覺性。比如開車，不要掉到溝裡，這個也是有覺性。以前說的覺知自己是怎樣呢？覺知自己是要伴隨著智慧去知道：知道什麼是有意義、什麼沒有意義，什麼適合我們、什麼不適合我們，怎樣選擇適合我們的所緣，這個稱之為「有正知」，這跟現代的覺知自己已經是兩回事，因為這個語言已經變化了。\n\n我們要覺知自己身體動了，覺知自己心動了，不用全部都知道，覺知身的時候就覺知身，已經可以了。當[煩惱]生起時，這個身體的狀態就會發生變化，我們可以覺知到，比如生氣的時候，感覺到嗎？這個身體是不一樣的。如果我們平時常態是覺知身體，當身體一變化我們就會覺知到：「唉，生氣了」，如此就可以知道。如果我們平時常態是觀心，一旦瞋心生起，就會覺得有一奇怪的東西生起了。覺性就是去知道有什麼奇怪的東西在身上生起、在心上生起。覺性就像公司的門衛。門衛對門前走來走去的人，每個人都去看嗎？不會的，只有某些奇奇怪怪的人，門衛才會去關注，覺性也是一樣，不是什麼都去看，當很奇怪的東西出現了，覺性就會去看是什麼東西，好還是不好。有時候門衛不在，[煩惱]就進來了，就會去做一些錯事。流程就是這樣的。覺性就是去知道，在身在心有什麼生起了，有不自然的、不正常的事情生起後，就及時地知道。如果平時常態是呼氣了覺知、吸氣了覺知，常常去覺知，一旦生氣生起了，馬上就可以意識到「生氣了」，這時覺性就自動生起了。\n\n有覺性：覺知身、覺知心，怎麼樣去知道呢？是如其本來地去知道身、如其本來地去知道心，如其本來地去知道，不干涉身、干涉心。我們觀身觀心，有的時候是有在覺知，有的時候沒有覺知，因為覺性有時候會生起，有時候沒有生起，不需要一直是生起的。如果想要覺性一直生起，那只有一個做法就是緊盯身、緊盯心，這個已經不是毗婆舍那了。我們要舒舒服服地去覺知[身心]，如其本來地去覺知[身心]。這個如其本來的心是：一會兒壞、一會兒好、一會兒快樂、一會兒痛苦，一會兒迷失。這個身體是一會兒吸氣、一會兒呼氣、一會兒行住坐臥，一會兒動停，要如其本來地去知道，常常去知道而不去干涉、不去對治，也不需要一直都知道。如果一直都知道，那就是在緊盯。知道之後不要去干涉、不要去對治，[煩惱]生起了，就知道[煩惱]生起了，不是說[煩惱]生起之後想要怎樣讓它不生起，想要怎樣去處理它，這個不是覺性的職責。覺性的職責是知道有什麼生起了：覺知身上有什麼生起了、覺知心上有什麼生起了，有什麼生起在身、有什麼生起在心，及時地去知道，但是有個條件，就是要有[定]，要有正確的[定]，心要安住。"],["安住的心","[定]的意思就是安住，而不是寧靜。[定]就是安住，但是我們的心不太安住，感覺到了嗎？我們的心一直變來變去、動來動去。我們看的時候心跑嗎？心是跑的（跑到色去）。我們聽的時候心跑嗎？心是跑的（跑到聲去）。眼、耳、鼻、舌、身，心[意]接觸所緣的時候，這個心一直在跑，這個稱之為心沒有安住。如何是心安住呢？看的時候，看到色在那邊，心是觀者，遠遠地看，舒舒服服地去看。就像我們站在河岸邊看著河裡的漂流物，不跳到河裡去，心安住成為觀者，遠遠地看著。\n\n怎樣做才可以得到安住的心呢？怎樣做才可以有[定]呢？那是有方法的。怎樣做才可以有覺性呢？有覺性的方法就是常常去看[現象]和狀態。有[定]的方法就是覺知[現象]時，要及時地知道[心跑了]，比如我們唸誦佛陀、佛陀時，要覺知自己的心，心跑去想了要及時地知道，心跑到佛號上了要及時地知道，或者心跑到呼吸上了要及時地知道，心跑到腹部了要及時地知道，心跑到腳上了要及時地知道。要知道心的跑動，跑去想也好，跑去緊盯也好，我們要及時地知道心的跑來跑去，一旦知道了心的跑動，那個心就不再跑，心就安住了，因為跑動的心是迷失的心，是散亂的心。心迷失時沒有覺性，及時地知道心的迷失，那個心就會安住，而且不是刻意的。\n\n覺性要訓練到自動的，沒有什麼刻意；知道什麼生起在身，什麼生起在心，沒有刻意地去知道，這個才稱之為好的覺性。\n\n心跑動後，我們有覺性及時地知道，心就會安住，就會得到好的[定]，這是心安住的定。那方法就是去知道沒有安住的心，知道跑動的心，就會得到安住的心，因為跑動的心是不善心，如果[以覺性]及時地知道心跑了，心就會安住。"]];
const VIDEO = 'https://www.youtube.com/watch?v=ClCGNVB8xX4';
function teach(i){
  const m = document.getElementById('h-teach');
  m.querySelector('.tabs2').innerHTML = TEACH.map((t, j) => '<a data-i="' + j + '" class="' + (j === i ? 'on' : '') + '">' + (j+1) + '. ' + E(t[0]) + '</a>').join('') + '<a data-i="9" class="' + (i === 9 ? 'on' : '') + '">' + (TEACH.length+1) + '. 了解更多</a>';
  m.querySelector('.tbody').innerHTML = i === 9 ? '邀請你聽隆波帕默尊者談談，如何開始學習自己的身與心。<br><br>修行：為何？如何？有何結果？——隆波帕默尊者｜2013年5月8日<br><a href="' + VIDEO + '" target="_blank" rel="noopener">聽這場法談 ↗</a>　<a href="/dhamma">看最新法談與直播 →</a>' : E(TEACH[i][1]).replace(/\n/g, '<br>');
  m.querySelectorAll('.tabs2 a').forEach(a => a.onclick = () => teach(+a.dataset.i));
  m.style.display = 'flex';
}
document.getElementById('h-teach').addEventListener('click', e => { if (e.target.id === 'h-teach' || e.target.closest('.close')) e.currentTarget.style.display = 'none'; });

// ---------- 共修鬧鐘：鈴聲（瀏覽器即時合成，不用音檔） ----------
const SND = {bowl:'頌缽', bell:'寺鐘', gong:'鑼', drum:'鼓', muyu:'木魚', qing:'引磬', chime:'風鈴'};
let AC = null, MASTER = null;
function ac(){
  if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); MASTER = AC.createGain(); MASTER.connect(AC.destination); }
  return AC;
}
function tone(t, f, amp, dec, att){
  att = att || .004; const o = AC.createOscillator(), g = AC.createGain();
  o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + att + dec);
  o.connect(g); g.connect(MASTER); o.start(t); o.stop(t + att + dec + .05); return o;
}
function hiss(t, dur, amp, type, f, q){
  const n = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const src = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
  src.buffer = buf; fl.type = type; fl.frequency.value = f; fl.Q.value = q || 1; g.gain.value = amp;
  src.connect(fl); fl.connect(g); g.connect(MASTER); src.start(t);
}
const PLAY = {
  bowl(t){ [[1,.42,9],[2.76,.2,6],[5.4,.09,4],[8.9,.04,2.5]].forEach(([r,a,d]) => { tone(t, 196*r, a, d, .03); tone(t, 196*r + 1.4, a*.6, d, .03); }); return 9; },
  bell(t){ [[.5,.32,10],[1,.42,8],[1.19,.22,6],[1.5,.18,5],[2,.16,4],[2.5,.09,3],[3,.07,2.5],[4.1,.04,2]].forEach(([r,a,d]) => tone(t, 196*r, a, d, .006)); hiss(t, .08, .25, 'lowpass', 2000); return 10; },
  gong(t){ [1,1.47,1.93,2.61,3.17,3.94,4.62,5.31,6.12,7.4].forEach((r, i) => { const o = tone(t, 73*r, .32/(1 + i*.4), 7 - i*.4, .08 + i*.02); o.frequency.setValueAtTime(73*r*.985, t); o.frequency.linearRampToValueAtTime(73*r, t + .6); }); hiss(t, .4, .12, 'bandpass', 400, .7); return 7; },
  drum(t){ [0, .6, 1.1].forEach(d => { const o = tone(t + d, 90, .9, .7, .002); o.frequency.setValueAtTime(115, t + d); o.frequency.exponentialRampToValueAtTime(48, t + d + .25); hiss(t + d, .06, .3, 'lowpass', 900); }); return 2; },
  muyu(t){ [0, .4, .8, 1.2].forEach(d => { tone(t + d, 820, .55, .11, .001); tone(t + d, 1370, .18, .06, .001); hiss(t + d, .03, .22, 'bandpass', 1200, 3); }); return 1.5; },
  qing(t){ [0, 1.8].forEach(d => [[1,.3,3.5],[2.32,.13,2.2],[4.1,.06,1.4],[6.2,.03,.9]].forEach(([r,a,dd]) => { tone(t + d, 1046*r, a, dd, .002); tone(t + d, 1046*r + 2, a*.5, dd, .002); })); return 5.5; },
  chime(t){ const ns = [1568,1760,2093,2349,2637,3136]; for (let i = 0; i < 9; i++) { const f = ns[Math.floor(Math.random()*ns.length)], tt = t + i*.2 + Math.random()*.12; tone(tt, f, .16, 2.2, .002); tone(tt, f*2.76, .045, 1, .002); } return 4; },
};
const vol = () => { const v = +(localStorage.getItem('vo_vol') ?? 80); return isNaN(v) ? .8 : v / 100; };
function playSound(name){
  const c = ac(); if (!c) return false;
  if (c.state !== 'running') { c.resume(); if (c.state !== 'running') return false; }
  MASTER.gain.value = vol(); (PLAY[name] || PLAY.bowl)(c.currentTime + .05); return true;
}
// 瀏覽器規定：要先點過頁面才能出聲，所以第一次點擊時就把聲音喚醒
['pointerdown','keydown','touchend'].forEach(ev => document.addEventListener(ev, () => { const c = ac(); if (c && c.state !== 'running') c.resume(); }, {passive:true}));

// ---------- 共修鬧鐘：小隊、倒數、叫醒 ----------
let PT = null, INV = [], SKEW = 0, RING = null, seenInv = new Set(), alarmHash = '';
const SELF_ACK = 'vo_ack';
const localAcked = a => localStorage.getItem(SELF_ACK) === PT.id + ':' + a.ver;
function alarmData(j){
  const sk = j.now ? j.now - Date.now() : 0; if (Math.abs(sk - SKEW) > 400) SKEW = sk; // 小誤差不調整，經行才不會抖動
  if (!S.me) return;
  PT = j.party; INV = j.invites || [];
  TEAM.clear(); if (PT && PT.members.length > 1) PT.members.forEach(m => { if (m.id !== S.me.id) TEAM.add(m.id); });
  INV.forEach(i => { const k = i.party + ':' + i.id; if (!seenInv.has(k)) { seenInv.add(k); toast('🤝 ' + i.nick + ' 邀請你一起共修，到「⏰ 鬧鐘」分頁接受'); } });
  $('#t-al').innerHTML = '⏰ 鬧鐘' + (INV.length ? ' <span class="badge">' + INV.length + '</span>' : '');
  if (tab === 'al') renderAlarm();
}
const nowS = () => Date.now() + SKEW;
const fmtLeft = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2,'0') : m) + ':' + String(x).padStart(2,'0'); };
const fmtClock = t => new Date(t).toLocaleTimeString('zh-TW', {hour:'2-digit', minute:'2-digit', hour12:false});
const iLead = () => !PT || PT.leader === S.me.id;

function alarmTick(){
  if (!S.me) return;
  const al = PT && PT.alarm, now = nowS();
  if (RING && (!al || al.ver !== RING.ver)) stopRing(false);
  if (al && !RING && now >= al.at && now - al.at < 120000) {
    const me = PT.members.find(m => m.id === S.me.id);
    if (!(me && me.awake) && !localAcked(al)) startRing(al);
  }
  if (RING && RING.rep && now >= RING.next && now - RING.start < 600000) { RING.next += RING.rep * 1000; ringOnce(); }
  const pill = $('#h-alarm');
  if (al && al.at > now) { pill.hidden = false; pill.textContent = '⏰ ' + fmtLeft(al.at - now); }
  else pill.hidden = true;
  const cd = document.getElementById('al-cd'); if (cd && al) cd.textContent = al.at > now ? fmtLeft(al.at - now) : '時間到';
  $('#al-unlock').hidden = !(al && al.at > now && (!AC || AC.state !== 'running'));
}
function ringOnce(){
  const ok = playSound(RING.sound); $('#ring-tap').hidden = ok;
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { new Notification('⏰ 共修鬧鐘：時間到了', {body: RING.label || '回到共修堂按「停止」', tag: 'vo-alarm', renotify: true}); } catch (e) {}
  }
}
let titleFlash = null; const baseTitle = document.title;
function startRing(al){
  RING = {ver: al.ver, sound: al.sound, rep: al.repeat, label: al.label, start: nowS(), next: nowS() + al.repeat * 1000};
  $('#ring-label').textContent = al.label || '共修時間到了，慢慢睜開眼睛 🙏';
  const leader = PT.members.find(m => m.leader);
  $('#ring-who').textContent = PT.members.length > 1 ? '小隊鬧鐘・隊長 ' + (leader ? leader.nick : '') + ' 設定' : '個人鬧鐘';
  document.getElementById('h-ring').style.display = 'flex';
  ringOnce();
  clearInterval(titleFlash); let f = 0; titleFlash = setInterval(() => { document.title = (f++ % 2) ? '⏰ 時間到了' : baseTitle; }, 1000);
}
function stopRing(byUser){
  if (!RING) return; const ver = RING.ver; RING = null;
  document.getElementById('h-ring').style.display = 'none';
  clearInterval(titleFlash); document.title = baseTitle;
  if (byUser && PT) { localStorage.setItem(SELF_ACK, PT.id + ':' + ver); api('/api/hall/party', {act:'ack', ver}).then(pollNow).catch(() => {}); }
}
$('#ring-stop').onclick = () => stopRing(true);
$('#ring-play').onclick = () => { if (RING) ringOnce(); };
function askNotify(){ try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {} }

async function inviteParty(id, nick){
  if (!S.me) return needLogin();
  try { await api('/api/hall/party', {act:'invite', id}); askNotify(); toast('已邀請 ' + nick + '，對方接受後，鬧鐘會一起響'); pollNow(); } catch (e) { toast(e.message, true); }
}
async function partyAct(body, msg){ try { await api('/api/hall/party', body); if (msg) toast(msg); await pollNow(); renderAlarm(true); } catch (e) { toast(e.message, true); } }

function renderAlarm(force){
  const pane = $('#p-al');
  if (!S.me) { if (!pane.querySelector('.needlogin')) pane.insertAdjacentHTML('afterbegin', '<p class="small needlogin" style="padding:12px">請先 <a href="/login">登入</a>，就能設定鬧鐘、和別人組隊共修。</p>'); $('#al-form').hidden = true; return; }
  const al = PT && PT.alarm, now = nowS(), multi = PT && (PT.members.length > 1 || PT.pending.length);
  const h = JSON.stringify([PT, INV]); if (!force && h === alarmHash) return; alarmHash = h;
  $('#al-inv').innerHTML = INV.map(i => '<div class="alinv">🤝 <b>' + E(i.nick) + '</b> 邀請你加入共修小隊，時間到大家會一起響。<div style="margin-top:8px"><button class="hbtn" data-acc="' + i.party + '">加入</button> <button class="hbtn ghost" data-dec="' + i.party + '">婉拒</button></div></div>').join('');
  $('#al-team').innerHTML = multi
    ? '<div class="allab">🤝 我的共修小隊（' + PT.members.length + '/8）</div>' + PT.members.map(m => '<div class="almem"><span>' + (m.leader ? '👑 ' : '') + E(m.nick) + (m.id === S.me.id ? '（我）' : '') + (al ? (m.awake ? ' <span class="small">✓ 醒了</span>' : '') : '') + '</span>' + (iLead() && m.id !== S.me.id ? '<a href="#" class="small" data-kick="' + E(m.id) + '">移出</a>' : '') + '</div>').join('') +
      PT.pending.map(m => '<div class="almem small"><span>⏳ ' + E(m.nick) + '（邀請中）</span>' + (iLead() ? '<a href="#" data-unv="' + E(m.id) + '">取消</a>' : '') + '</div>').join('') +
      '<div style="margin-top:6px"><a href="#" class="small" id="al-leave">離開小隊</a></div>'
    : '<div class="allab">⏰ 個人鬧鐘</div><p class="small" style="margin:0">想和別人一起？對人物按右鍵（手機長按）選「🤝 邀請一起共修」，或在好友名單按「組隊」。組隊後由隊長設定，時間到大家一起響。</p>';
  $('#al-now').innerHTML = al && al.at > now - 120000
    ? '<div class="allab">目前的鬧鐘</div><div class="alcount" id="al-cd">' + (al.at > now ? fmtLeft(al.at - now) : '時間到') + '</div><div class="small">' + fmtClock(al.at) + ' 響・' + SND[al.sound] + '・' + (al.repeat ? '每 ' + al.repeat + ' 秒再響，直到按停止' : '只響一次') + (al.label ? '・' + E(al.label) : '') + '</div>' + (iLead() ? '<button class="hbtn ghost" id="al-clear" style="margin-top:8px">取消鬧鐘</button>' : '')
    : '<div class="small">目前沒有鬧鐘。</div>';
  $('#al-form').hidden = !iLead();
  const mem = $('#al-member'); mem.hidden = iLead();
  if (!iLead()) { const l = PT.members.find(m => m.leader); mem.innerHTML = '<p class="small" style="margin:0">鬧鐘由隊長 <b>' + E(l ? l.nick : '') + '</b> 設定，時間到你也會一起響。你可以在下面調自己的音量。</p>'; }
  const pane2 = pane;
  pane2.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { askNotify(); ac(); partyAct({act:'accept', party:+b.dataset.acc}, '已加入小隊 🙏'); });
  pane2.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => partyAct({act:'decline', party:+b.dataset.dec}));
  pane2.querySelectorAll('[data-kick]').forEach(b => b.onclick = e => { e.preventDefault(); if (confirm('把這位隊員移出小隊？')) partyAct({act:'kick', id:b.dataset.kick}); });
  pane2.querySelectorAll('[data-unv]').forEach(b => b.onclick = e => { e.preventDefault(); partyAct({act:'uninvite', id:b.dataset.unv}); });
  const lv = document.getElementById('al-leave'); if (lv) lv.onclick = e => { e.preventDefault(); if (confirm('離開這個共修小隊？')) partyAct({act:'leave'}, '已離開小隊'); };
  const cl = document.getElementById('al-clear'); if (cl) cl.onclick = () => partyAct({act:'clear'}, '鬧鐘已取消');
}
let selMin = 20;
$('#al-mins').addEventListener('click', e => { const a = e.target.closest('a[data-m]'); if (!a) return; selMin = +a.dataset.m; $('#al-time').value = ''; $('#al-mins').querySelectorAll('a').forEach(x => x.classList.toggle('on', x === a)); });
$('#al-time').addEventListener('input', () => { if ($('#al-time').value) $('#al-mins').querySelectorAll('a').forEach(x => x.classList.remove('on')); });
$('#al-try').onclick = () => { if (!playSound($('#al-sound').value)) toast('這個瀏覽器無法播放聲音', true); };
$('#al-vol').value = Math.round(vol() * 100);
$('#al-vol').addEventListener('input', () => { localStorage.setItem('vo_vol', $('#al-vol').value); if (MASTER) MASTER.gain.value = vol(); });
$('#al-vol').addEventListener('change', () => playSound((PT && PT.alarm && PT.alarm.sound) || $('#al-sound').value));
$('#al-unlock').onclick = () => { playSound((PT && PT.alarm && PT.alarm.sound) || 'qing'); toast('鈴聲已啟用'); };
$('#h-alarm').onclick = () => showTab('al');
// 迴向文、早晚課
const mm = document.getElementById('h-meritm'), cm = document.getElementById('h-chantm'), cf = document.getElementById('chant-frame');
$('#h-merit').onclick = () => { mm.style.display = 'flex'; mm.querySelector('.hcard').scrollTop = 0; };
mm.addEventListener('click', e => { if (e.target === mm || e.target.closest('.close')) { e.preventDefault(); mm.style.display = 'none'; } });
$('#h-chant').onclick = () => { cf.src = 'https://www.youtube-nocookie.com/embed/pvRi_herFI8'; cm.style.display = 'flex'; };
cm.addEventListener('click', e => { if (e.target === cm || e.target.closest('.close')) { e.preventDefault(); cm.style.display = 'none'; cf.src = 'about:blank'; } });
$('#al-form').addEventListener('submit', async e => {
  e.preventDefault(); if (!S.me) return needLogin();
  let at; const tv = $('#al-time').value;
  if (tv) { const [hh, mm] = tv.split(':').map(Number); const d = new Date(); d.setHours(hh, mm, 0, 0); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); at = d.getTime(); }
  else at = Date.now() + selMin * 60000;
  ac(); askNotify();
  try {
    await api('/api/hall/party', {act:'alarm', at: at + SKEW, sound: $('#al-sound').value, repeat: +$('#al-rep').value, label: $('#al-label').value});
    toast('⏰ 鬧鐘設定好了，' + fmtClock(at) + ' 響' + (PT && PT.members.length > 1 ? '，小隊會一起響' : ''));
    await pollNow(); renderAlarm(true);
  } catch (err) { toast(err.message, true); }
});

// ---------- 其他 ----------
function needLogin(){ if (confirm('入座、發言、私訊需要先登入。要前往登入頁嗎？')) location.href = '/login'; }
function crisis(){ document.getElementById('h-crisis').style.display = 'flex'; }
document.getElementById('h-crisis').addEventListener('click', e => { if (e.target.closest('.close')) e.currentTarget.style.display = 'none'; });
function toast(msg, err){ const t = document.getElementById('h-toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(t._h); t._h = setTimeout(() => t.className = 'toast', 2600); }
startPoll();
if (/^#dm=/.test(location.hash)) { const id = decodeURIComponent(location.hash.slice(4)); api('/api/u?id=' + encodeURIComponent(id)).then(u => { setTimeout(() => openDm(u.id, u.nick), 800); }).catch(() => {}); }
})();
