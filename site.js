// 表單：存進網站資料庫（只有 Victor 在 GM 面板看得到），並轉寄到信箱
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

document.querySelectorAll('form[data-mail]').forEach(form=>{
  const result = document.getElementById(form.dataset.result);
  form.addEventListener('submit', async e=>{
    e.preventDefault();
    if (form.querySelector('[name=_honey]').value) return; // 機器人
    const btn = form.querySelector('button[type=submit]');
    const data = {};
    new FormData(form).forEach((v,k)=>{ if(k!=='_honey') data[k]=v; });
    btn.disabled = true; const old = btn.textContent; btn.textContent = '送出中…';
    let ok = false;
    try {
      const r = await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind: form.dataset.kind || 'now', fields: data})});
      ok = r.ok;
    } catch(err){ ok = false; }
    btn.disabled = false; btn.textContent = old;
    const urgent = (data['目前狀態']||'').includes('想不開') || /(自殺|想死|不想活|活不下去|輕生|結束生命)/.test(Object.values(data).join(' '));
    const lines = '<p><b>如果你此刻有危險，請現在就撥：</b><br><a href="tel:1925">安心專線 1925</a>（24 小時）・<a href="tel:1995">生命線 1995</a>（24 小時）・<a href="tel:119">119</a></p>';
    if (ok) {
      form.style.display = 'none';
      result.className = 'result show';
      result.innerHTML = '<h3>收到了，謝謝你願意說出來。</h3><p>我會親自看，盡快回覆你。在等待的時候，記得先深呼吸、喝一杯水。</p>' + (urgent ? lines : '') ;
    } else {
      result.className = 'result err show';
      result.innerHTML = '<h3>訊息沒有送出去</h3><p>可能是網路的問題。你可以直接寫信到 <a href="mailto:lulofriend@gmail.com">lulofriend@gmail.com</a>，或在 Threads 私訊 <a href="https://www.threads.com/@victor.observer" target="_blank" rel="noopener">@victor.observer</a>。</p>' + lines;
    }
    result.scrollIntoView({behavior:'smooth',block:'center'});
  });
});

// 每月線上禪修指導：報名狀態自動換月；場次時間為台灣時間（曼谷時間 +1 小時）
const GUIDE = [
  {s:'2027-01-04T20:00+08:00', e:'2027-01-04T22:30+08:00', who:'阿姜納 Ajahn Nat'},
  {s:'2027-01-16T15:30+08:00', e:'2027-01-16T18:00+08:00', who:'阿姜沃伊 Ajahn OY'},
  {s:'2027-01-24T15:30+08:00', e:'2027-01-24T18:00+08:00', who:'阿姜妮 Ajahn Nitiya'},
];
const guideBox = document.getElementById('guide-status');
if (guideBox) {
  const now = Date.now(), tw = new Date(now + 8*3600e3);
  const at = (mo, d, h) => Date.UTC(tw.getUTCFullYear(), tw.getUTCMonth()+mo, d, h-8);
  const label = t => { const x = new Date(t + 8*3600e3); return (x.getUTCMonth()+1)+'/'+x.getUTCDate(); };
  const open = at(0,22,12), noon = at(0,25,12), last = at(0,26,0);
  const btn = document.getElementById('guide-btn');
  if (now >= open && now < noon) { guideBox.className = 'gstat on'; guideBox.textContent = '🟢 報名中，請在 ' + label(noon) + ' 中午 12:00 前完成'; }
  else if (now >= noon && now < last) { guideBox.className = 'gstat on'; guideBox.textContent = '🟡 即將截止，是否還能報名以報名表顯示為準'; }
  else { const nx = now < open ? open : at(1,22,12); guideBox.className = 'gstat'; guideBox.textContent = '⏳ 目前未開放，下次報名 ' + label(nx) + ' 中午 12:00 開始'; btn.classList.add('calm'); btn.textContent = '查看報名表'; }
  const wd = ['日','一','二','三','四','五','六'], hm = x => String(x.getUTCHours()).padStart(2,'0')+':'+String(x.getUTCMinutes()).padStart(2,'0');
  const up = GUIDE.filter(g => Date.parse(g.e) > now), list = document.getElementById('guide-list');
  list.innerHTML = up.length ? up.map(g => { const a = new Date(Date.parse(g.s)+8*3600e3), b = new Date(Date.parse(g.e)+8*3600e3);
    return `<div class="ev"><div class="d"><b>${a.getUTCMonth()+1}/${a.getUTCDate()}</b><small>週${wd[a.getUTCDay()]}</small></div><div><b>${esc(g.who)}</b><br><small class="small">台灣時間 ${hm(a)}–${hm(b)}</small></div></div>`; }).join('')
    : '<p class="small">下個月的老師與場次尚未公布，請看靜慮林官方頁面。</p>';
}

// 法訊與影片：自動從 靜慮林、解脫園 抓最新資料
const feedBox = document.getElementById('feed');
if (feedBox) {
  const tz = {timeZone:'Asia/Taipei'};
  const wk = ['日','一','二','三','四','五','六'];
  fetch('/api/feed?v=2').then(r=>r.json()).then(j=>{
    const ev = document.getElementById('events');
    if (j.events && j.events.length) {
      ev.innerHTML = j.events.map(e=>{
        const d = new Date(e.date);
        const md = d.toLocaleDateString('zh-TW',{...tz,month:'numeric',day:'numeric'});
        const w = wk[new Date(d.toLocaleString('en-US',tz)).getDay()];
        const t = d.toLocaleTimeString('zh-TW',{...tz,hour:'2-digit',minute:'2-digit',hour12:false});
        return `<a class="ev" href="${esc(e.link)}" target="_blank" rel="noopener"><div class="d"><b>${esc(md)}</b><small>週${w}</small></div><div><b>${esc(e.title)}</b><br><small class="small">${e.allDay?'全天':'台灣時間 '+esc(t)}・靜慮林法行曆</small></div></a>`;
      }).join('');
    } else ev.innerHTML = '<p class="small">暫時抓不到活動資訊，請直接看 <a href="https://www.shineling.org/upcoming-event/" target="_blank" rel="noopener">靜慮林法行曆</a>。</p>';
    for (const [key,label] of [['snl','靜慮林'],['jty','解脫園']]) {
      const box = document.getElementById('v-'+key);
      const list = (j.videos && j.videos[key]) || [];
      box.innerHTML = list.length ? list.map(v=>{
        const date = new Date(v.published).toLocaleDateString('zh-TW',{...tz});
        return `<a class="vid" href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener"><img loading="lazy" src="https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg" alt=""><div>${esc(v.title)}<br><small>${label}・${esc(date)}</small></div></a>`;
      }).join('') : `<p class="small">暫時抓不到最新影片，請直接到 YouTube 頻道觀看。</p>`;
    }
  }).catch(()=>{
    feedBox.querySelectorAll('.loading').forEach(el=>el.innerHTML='暫時抓不到最新資料，請直接點下方的官方連結。');
  });
}

// ---------- 帳號 ----------
const acct = document.getElementById('acct');
let ME = null;
const PAGE_READY = new Promise(r => document.addEventListener('DOMContentLoaded', r, {once:true}));
async function loadMe(){
  try { ME = await (await fetch('/api/me',{credentials:'same-origin'})).json(); } catch(e){ ME = {user:null}; }
  if (acct) {
    if (ME.user) {
      acct.innerHTML = (ME.gm ? '<a href="/gm" class="gm-link">GM 面板</a>' : '') +
        `<a class="who" href="/u" title="我的頁面與修行日記">${esc(ME.user.name||ME.user.email)}</a><a href="#" id="logout">登出</a>`;
      document.getElementById('logout').onclick = async e=>{e.preventDefault();await fetch('/api/logout',{method:'POST'});location.reload();};
    } else acct.innerHTML = '<a href="/login">登入</a>';
  }
  await PAGE_READY; // 等所有頁面程式都載入，才通知登入狀態，避免頁面停在「載入中」
  document.dispatchEvent(new CustomEvent('me',{detail:ME}));
}
loadMe();

// Google 登入按鈕（/login 與 /gm 使用）
async function mountGoogle(el, after){
  const cfg = await (await fetch('/api/config')).json();
  await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=res;s.onerror=rej;document.head.appendChild(s);});
  google.accounts.id.initialize({client_id:cfg.clientId, callback: async r=>{
    const res = await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:r.credential})});
    const j = await res.json();
    if (!res.ok) { el.insertAdjacentHTML('afterend','<p class="warn">'+esc(j.error||'登入失敗')+'</p>'); return; }
    after(j);
  }});
  google.accounts.id.renderButton(el,{theme:'outline',size:'large',text:'signin_with',shape:'pill',locale:'zh-TW'});
}
const gbtn = document.getElementById('gbtn');
if (gbtn) {
  document.addEventListener('me', e=>{
    if (e.detail.user) { document.getElementById('login-box').innerHTML = `<p>你已登入：<b>${esc(e.detail.user.email)}</b></p>` + (e.detail.gm?'<p><a class="btn" href="/gm">前往 GM 面板</a></p>':'<p><a class="btn" href="/">回首頁</a></p>'); }
    else mountGoogle(gbtn, j=>{ location.href = j.gm ? '/gm' : '/'; });
  }, {once:true});
}

// ---------- 首頁：最新消息與活動 ----------
const newsBox = document.getElementById('news');
if (newsBox) {
  fetch('/api/news').then(r=>r.ok?r.json():[]).then(list=>{
    if (!Array.isArray(list) || !list.length) return;
    const fmt = v => { const d = new Date(v+':00+08:00'); return isNaN(d) ? '' : d.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}); };
    newsBox.querySelector('.news-list').innerHTML = list.map(n=>`<article class="news-item${n.pinned?' pinned':''}">
      <div class="news-tags">${n.pinned?'<span class="pin">📌 置頂</span>':''}<span class="ntype">${esc(n.type)}</span>${n.eventAt?`<span class="when">🗓 ${esc(fmt(n.eventAt))}</span>`:''}</div>
      <h3>${esc(n.title)}</h3>${n.body?`<p>${esc(n.body).replace(/\n/g,'<br>')}</p>`:''}
      ${n.link?`<a class="btn" href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.linkText||'查看詳情')}</a>`:''}</article>`).join('');
    newsBox.hidden = false;
  }).catch(()=>{});
}

// ---------- 首頁：每週直播 + 問題 ----------
const liveCard = document.getElementById('live-card');
if (liveCard) {
  const WD = ['日','一','二','三','四','五','六'];
  // 以台灣時間計算下一場
  function nextSession(L){
    const [hh, mm] = L.time.split(':').map(Number); const now = Date.now();
    const tw = new Date(now + 8*3600e3);
    for (let k = -1; k < 15; k++) {
      const d = new Date(Date.UTC(tw.getUTCFullYear(), tw.getUTCMonth(), tw.getUTCDate() + k, hh, mm) - 8*3600e3);
      const dayTw = new Date(d.getTime() + 8*3600e3);
      if (dayTw.getUTCDay() !== L.weekday) continue;
      if (L.skip && dayTw.toISOString().slice(0,10) === L.skip) continue;
      if (d.getTime() + L.duration*60e3 > now) return d;
    }
    return null;
  }
  function renderLive(L){
    if (!L || !L.enabled) { document.getElementById('live').hidden = true; return; }
    const d = nextSession(L); const now = Date.now();
    const on = d && d.getTime() <= now;
    const fmt = d ? d.toLocaleString('zh-TW', {timeZone:'Asia/Taipei', month:'numeric', day:'numeric', weekday:'short', hour:'2-digit', minute:'2-digit', hour12:false}) : '';
    let cd = '';
    if (d && !on) { const s = Math.floor((d.getTime() - now)/1000); cd = '<div class="cd"><div><b>' + Math.floor(s/86400) + '</b>天</div><div><b>' + Math.floor(s/3600)%24 + '</b>小時</div><div><b>' + Math.floor(s/60)%60 + '</b>分</div></div>'; }
    liveCard.innerHTML = '<div style="opacity:.88">📅 每週' + WD[L.weekday] + ' ' + esc(L.time) + '（台灣時間）・約 ' + L.duration + ' 分鐘・Google Meet</div>' +
      '<div class="big">' + (on ? '🔴 正在進行中' : '下一場：' + esc(fmt)) + '</div>' + cd +
      (L.topic ? '<div>本週主題：' + esc(L.topic) + '</div>' : '') + (L.note ? '<div class="small" style="color:#e8eef6;margin-top:4px">' + esc(L.note) + '</div>' : '') +
      (L.meet ? '<div style="margin-top:14px"><a class="btn" href="' + esc(L.meet) + '" target="_blank" rel="noopener">🔗 加入 Google Meet</a></div>' : '');
  }
  let LIVE = null;
  fetch('/api/live').then(r => r.ok ? r.json() : null).then(L => { LIVE = L; renderLive(L); setInterval(() => renderLive(LIVE), 30000); }).catch(() => renderLive(null));

  const qList = document.getElementById('q-list');
  async function loadQ(){
    const list = await fetch('/api/q').then(r => r.ok ? r.json() : []).catch(() => []);
    qList.innerHTML = list.length ? list.map(q => '<div class="qitem' + (q.answered ? ' done' : '') + '"><button class="qv' + (q.voted ? ' on' : '') + '" data-id="' + q.id + '" title="我也想知道">🙏<br>' + q.votes + '</button><div><span class="ntype">' + esc(q.type) + '</span> ' + esc(q.text) + '<div class="small">' + esc(q.nick) + '・' + new Date(q.ts).toLocaleDateString('zh-TW') + '</div></div>' + (q.answered ? '<span class="qdone">✓ 已在直播回答</span>' : '') + '</div>').join('') : '<p class="small">還沒有問題，來當第一個提問的人吧。</p>';
    qList.querySelectorAll('.qv').forEach(b => b.onclick = async () => {
      if (!ME || !ME.user) { if (confirm('按 🙏 需要先登入，要前往登入頁嗎？')) location.href = '/login'; return; }
      await fetch('/api/q/vote', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:+b.dataset.id})}); loadQ();
    });
  }
  loadQ();
  const qf = document.getElementById('q-form'), qm = document.getElementById('q-msg');
  qf.addEventListener('submit', async e => {
    e.preventDefault();
    if (!ME || !ME.user) { qm.innerHTML = '請先 <a href="/login">登入</a> 再送出問題（可以選匿名顯示）。'; return; }
    const r = await fetch('/api/q', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({type: qf.elements.type.value, text: qf.elements.text.value, anon: qf.elements.anon.checked})});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { qm.textContent = j.error || '送出失敗'; return; }
    qf.elements.text.value = ''; qm.textContent = '已送出，謝謝你 🙏'; loadQ();
    if (j.crisis) alert('謝謝你願意寫下來。如果你此刻很難受，請撥安心專線 1925（24 小時）或生命線 1995；有立即危險請撥 119。也可以到「此刻很難受」留言給 Victor。');
  });
}

// ---------- 桌面版（PWA）：安裝按鈕 ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
const isApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (isApp) document.documentElement.classList.add('isapp');
let installEvt = null;
const appGo = document.getElementById('app-go');
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (appGo) appGo.hidden = false; });
window.addEventListener('appinstalled', () => { installEvt = null; document.documentElement.classList.add('isapp'); if (appGo) appGo.hidden = true; const d = document.getElementById('app-done'); if (d) { d.textContent = '✅ 已加到桌面'; d.hidden = false; } });
document.querySelectorAll('[data-install]').forEach(b => b.addEventListener('click', async e => {
  if (!installEvt) return; // 瀏覽器不支援一鍵安裝時，連到 /app 看步驟
  e.preventDefault(); const ev = installEvt; installEvt = null; ev.prompt(); await ev.userChoice; if (appGo) appGo.hidden = true;
}));
if (appGo) {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'pc';
  const mine = document.querySelector('.appstep[data-os="'+os+'"]'); mine.classList.add('mine'); mine.parentNode.insertBefore(mine, document.querySelector('.appstep'));
  if (isApp) document.getElementById('app-done').hidden = false;
  else if (/Barcelona|Threads|Instagram|FBAN|FBAV|Line\//i.test(ua)) document.getElementById('app-inapp').hidden = false;
}

// ---------- 手機桌布：iPhone 用分享選單存到照片，其他直接下載 ----------
document.querySelectorAll('[data-wp]').forEach(b => {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const inapp = /Barcelona|Threads|Instagram|FBAN|FBAV|Line\//i.test(ua);
  const url = '/wallpaper-' + b.dataset.wp + '.jpg', name = 'Victor-' + b.dataset.name + '.jpg', tip = document.getElementById('wp-tip');
  const say = t => { tip.textContent = t; tip.hidden = false; tip.scrollIntoView({block:'center', behavior:'smooth'}); };
  let file = null; // 先抓好圖片，按下去才能立刻叫出分享選單
  const load = async () => { if (!file) { const r = await fetch(url); if (!r.ok) throw 0; file = new File([await r.blob()], name, {type:'image/jpeg'}); } return file; };
  if (ios && !inapp) { const io = new IntersectionObserver(x => { if (x.some(i => i.isIntersecting)) { io.disconnect(); load().catch(()=>{}); } }, {rootMargin:'200px'}); io.observe(b); }
  b.onclick = async () => {
    if (inapp) { location.href = url; return; } // App 內建瀏覽器不能下載：打開原圖讓使用者長按
    if (ios && navigator.canShare) {
      try { const f = await load(); if (navigator.canShare({files:[f]})) { await navigator.share({files:[f]}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      location.href = url; return;
    }
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    say('✅ 已下載「' + b.dataset.name + '」，照下面的步驟設成桌布。');
  };
});
if (document.querySelector('[data-wp]') && /Barcelona|Threads|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent)) { const t = document.getElementById('wp-tip'); t.textContent = '⚠️ 你正在 App 內建的瀏覽器裡：點圖片打開後，長按圖片儲存；不行的話，點「⋯」用瀏覽器打開這一頁。'; t.hidden = false; }

// ---------- 分享文章 ----------
document.querySelectorAll('[data-share]').forEach(b => b.onclick = async () => {
  const url = document.querySelector('link[rel=canonical]')?.href || location.href, title = document.querySelector('h1').textContent;
  if (navigator.share) { try { await navigator.share({title, url}); } catch (e) {} return; }
  try { await navigator.clipboard.writeText(title + ' ' + url); b.textContent = '✅ 已複製連結'; } catch (e) { prompt('複製連結', url); }
});
