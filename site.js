// 表單：寄到 Victor 的信箱（經 FormSubmit 轉寄，網站本身不保存任何資料）
const MAIL_ENDPOINT = 'https://formsubmit.co/ajax/lulofriend@gmail.com';

function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

document.querySelectorAll('form[data-mail]').forEach(form=>{
  const result = document.getElementById(form.dataset.result);
  form.addEventListener('submit', async e=>{
    e.preventDefault();
    if (form.querySelector('[name=_honey]').value) return; // 機器人
    const btn = form.querySelector('button[type=submit]');
    const data = {};
    new FormData(form).forEach((v,k)=>{ if(k!=='_honey') data[k]=v; });
    data._subject = form.dataset.subject + (data['稱呼'] ? '｜' + data['稱呼'] : '');
    data._template = 'table';
    data._captcha = 'false';
    btn.disabled = true; const old = btn.textContent; btn.textContent = '送出中…';
    let ok = false;
    try {
      const r = await fetch(MAIL_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(data)});
      const j = await r.json().catch(()=>({}));
      ok = r.ok && String(j.success) !== 'false';
    } catch(err){ ok = false; }
    btn.disabled = false; btn.textContent = old;
    const urgent = (data['目前狀態']||'').includes('想不開');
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

// 法訊與影片：自動從 靜慮林、解脫園 抓最新資料
const feedBox = document.getElementById('feed');
if (feedBox) {
  const tz = {timeZone:'Asia/Taipei'};
  const wk = ['日','一','二','三','四','五','六'];
  fetch('/api/feed').then(r=>r.json()).then(j=>{
    const ev = document.getElementById('events');
    if (j.events && j.events.length) {
      ev.innerHTML = j.events.map(e=>{
        const d = new Date(e.date);
        const md = d.toLocaleDateString('zh-TW',{...tz,month:'numeric',day:'numeric'});
        const w = wk[new Date(d.toLocaleString('en-US',tz)).getDay()];
        const t = d.toLocaleTimeString('zh-TW',{...tz,hour:'2-digit',minute:'2-digit',hour12:false});
        return `<a class="ev" href="${esc(e.link)}" target="_blank" rel="noopener"><div class="d"><b>${esc(md)}</b><small>週${w}</small></div><div><b>${esc(e.title)}</b><br><small class="small">台灣時間 ${esc(t)}・靜慮林法行曆</small></div></a>`;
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
async function loadMe(){
  try { ME = await (await fetch('/api/me',{credentials:'same-origin'})).json(); } catch(e){ ME = {user:null}; }
  if (acct) {
    if (ME.user) {
      acct.innerHTML = (ME.gm ? '<a href="/gm" class="gm-link">GM 面板</a>' : '') +
        `<span class="who">${esc(ME.user.name||ME.user.email)}</span><a href="#" id="logout">登出</a>`;
      document.getElementById('logout').onclick = async e=>{e.preventDefault();await fetch('/api/logout',{method:'POST'});location.reload();};
    } else acct.innerHTML = '<a href="/login">登入</a>';
  }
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
