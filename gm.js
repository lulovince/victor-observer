// GM 面板：管理首頁「最新消息與活動」、查看會員
(function(){
  const root = document.getElementById('gm');
  if (!root) return;
  const $ = s => root.querySelector(s);
  const E = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = async (url, opt={}) => { const r = await fetch(url,{headers:{'Content-Type':'application/json'},...opt}); const j = await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||'失敗'); return j; };
  const fmt = v => v ? v.replace('T',' ') : '';
  let LIST = [];

  document.addEventListener('me', e=>{
    const me = e.detail;
    if (!me.gm) { document.title = '找不到頁面｜Victor 只要活著就有希望'; root.innerHTML = '<div class="wrap narrow" style="text-align:center;padding:40px 0"><h1>這一頁不見了</h1><p>但你還在這裡，這才是最重要的。</p><p><a class="btn" href="/">回首頁</a></p></div>'; return; }
    $('#gm-gate').hidden = true; $('#gm-app').hidden = false;
    loadNews();
  }, {once:true});

  async function loadNews(){
    LIST = await api('/api/gm/news');
    $('#n-count').textContent = LIST.length;
    $('#n-list').innerHTML = LIST.length ? LIST.map(n=>`<div class="gm-row${n.visible?'':' off'}">
      <div><b>${n.pinned?'📌 ':''}${E(n.title)}</b> <span class="ntype">${E(n.type)}</span>${n.visible?'':' <span class="small">（已隱藏）</span>'}
      <div class="small">${n.eventAt?'活動時間 '+E(fmt(n.eventAt))+'・':''}${n.showFrom||n.showUntil?'顯示 '+E(fmt(n.showFrom)||'現在')+' ～ '+E(fmt(n.showUntil)||'不限')+'・':''}更新 ${E(new Date(n.updatedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}))}</div></div>
      <div class="gm-actions"><button data-act="pin" data-id="${n.id}">${n.pinned?'取消置頂':'置頂'}</button><button data-act="vis" data-id="${n.id}">${n.visible?'隱藏':'顯示'}</button><button data-act="edit" data-id="${n.id}">編輯</button><button data-act="del" data-id="${n.id}" class="danger">刪除</button></div></div>`).join('')
      : '<p class="small">目前沒有任何公告。用上方表單新增第一則。</p>';
  }

  const form = $('#n-form');
  const F = name => form.elements[name];
  function fill(n={}){
    F('id').value = n.id||''; F('type').value = n.type||'活動'; F('title').value = n.title||''; F('body').value = n.body||'';
    F('link').value = n.link||''; F('linkText').value = n.linkText||''; F('eventAt').value = n.eventAt||'';
    F('showFrom').value = n.showFrom||''; F('showUntil').value = n.showUntil||''; F('pinned').checked = !!n.pinned; F('visible').checked = n.visible!==false;
    $('#n-form-title').textContent = n.id ? '編輯公告' : '新增公告／活動';
    $('#n-cancel').hidden = !n.id;
  }
  fill();
  $('#n-cancel').onclick = e=>{e.preventDefault();fill();};
  form.addEventListener('submit', async e=>{
    e.preventDefault();
    const b = Object.fromEntries(new FormData(form)); b.pinned = F('pinned').checked; b.visible = F('visible').checked; if(!b.id) delete b.id;
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try { await api('/api/gm/news',{method:'POST',body:JSON.stringify(b)}); fill(); await loadNews(); toast('已儲存，首頁已更新'); }
    catch(err){ toast(err.message, true); }
    btn.disabled = false;
  });
  $('#n-list').addEventListener('click', async e=>{
    const b = e.target.closest('button'); if(!b) return;
    const n = LIST.find(x=>x.id===b.dataset.id); if(!n) return;
    try {
      if (b.dataset.act==='edit') { fill(n); form.scrollIntoView({behavior:'smooth'}); return; }
      if (b.dataset.act==='del') { if(!confirm('確定刪除「'+n.title+'」？刪除後無法復原。')) return; await api('/api/gm/news?id='+encodeURIComponent(n.id),{method:'DELETE'}); }
      if (b.dataset.act==='pin') await api('/api/gm/news',{method:'POST',body:JSON.stringify({...n,pinned:!n.pinned})});
      if (b.dataset.act==='vis') await api('/api/gm/news',{method:'POST',body:JSON.stringify({...n,visible:!n.visible})});
      await loadNews(); toast('已更新');
    } catch(err){ toast(err.message,true); }
  });

  // 分頁切換
  root.querySelectorAll('.gm-tabs button').forEach(t=>t.onclick=async ()=>{
    root.querySelectorAll('.gm-tabs button').forEach(x=>x.classList.toggle('on',x===t));
    root.querySelectorAll('.gm-pane').forEach(p=>p.hidden = p.id!==t.dataset.pane);
    if (t.dataset.pane==='p-users') loadUsers();
    if (t.dataset.pane==='p-q') loadQ();
    if (t.dataset.pane==='p-rep') loadRep();
    if (t.dataset.pane==='p-live') loadLive();
    if (t.dataset.pane==='p-msg') loadMsg();
  });

  // ---- 會員（D1）----
  async function loadUsers(){
    const us = await api('/api/gm/members'); $('#u-count').textContent = us.length;
    $('#u-list').innerHTML = us.map(u=>`<div class="gm-row${u.banned?' off':''}"><div><b>${E(u.nick)}</b> <span class="small">${E(u.email)}</span>${u.banned?' <span class="small" style="color:#b3261e">已停權</span>':''}${u.muted_until>Date.now()?' <span class="small" style="color:#b3261e">禁言中</span>':''}
      <div class="small">共修 ${Math.floor(u.total_sec/60)} 分・${u.days} 天・加入 ${E(new Date(u.created).toLocaleDateString('zh-TW'))}${u.status?'・「'+E(u.status)+'」':''}</div></div>
      <div class="gm-actions"><a href="/u?id=${encodeURIComponent(u.sub)}" target="_blank">個人頁</a>${u.muted_until>Date.now()?`<button data-m="unmute" data-id="${E(u.sub)}">解除禁言</button>`:`<button data-m="mute" data-id="${E(u.sub)}">禁言24h</button>`}${u.banned?`<button data-m="unban" data-id="${E(u.sub)}">解除停權</button>`:`<button data-m="ban" data-id="${E(u.sub)}" class="danger">停權</button>`}</div></div>`).join('') || '<p class="small">還沒有會員。</p>';
    $('#u-list').querySelectorAll('[data-m]').forEach(b=>b.onclick=async()=>{ if(b.dataset.m==='ban'&&!confirm('確定停權？'))return; await api('/api/gm/member',{method:'POST',body:JSON.stringify({id:b.dataset.id,act:b.dataset.m,hours:24})}); loadUsers(); toast('已更新'); });
  }
  // ---- 問題 ----
  async function loadQ(){
    const qs = await api('/api/gm/q'); $('#q-count').textContent = qs.filter(q=>!q.answered&&!q.hidden).length;
    $('#q-glist').innerHTML = qs.map(q=>`<div class="gm-row${q.hidden||q.answered?' off':''}"><div><span class="ntype">${E(q.type)}</span> <b>🙏 ${q.votes}</b>　${E(q.text)}<div class="small">${q.anon?'匿名（'+E(q.nick)+'）':E(q.nick)}・${E(new Date(q.ts).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}))}${q.answered?'・✓ 已回答':''}${q.hidden?'・已隱藏':''}</div></div>
      <div class="gm-actions"><button data-a="answered" data-v="${q.answered?0:1}" data-id="${q.id}">${q.answered?'取消已回答':'標為已回答'}</button><button data-a="hide" data-v="${q.hidden?0:1}" data-id="${q.id}">${q.hidden?'顯示':'隱藏'}</button><button data-a="delete" data-id="${q.id}" class="danger">刪除</button></div></div>`).join('') || '<p class="small">還沒有人提問。</p>';
    $('#q-glist').querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{ if(b.dataset.a==='delete'&&!confirm('刪除這個問題？刪除後無法復原。'))return; await api('/api/gm/q',{method:'POST',body:JSON.stringify({id:+b.dataset.id,act:b.dataset.a,v:+b.dataset.v})}); loadQ(); });
  }
  // ---- 檢舉／危機 ----
  async function loadRep(){
    const rs = await api('/api/gm/reports'); $('#r-count').textContent = rs.filter(r=>!r.handled).length;
    $('#r-list').innerHTML = rs.map(r=>`<div class="gm-row${r.handled?' off':''}"><div><b>${r.kind==='crisis'?'🆘 危機字詞':'🚩 檢舉'}</b>　${r.kind==='crisis'?'<b>'+E(r.fnick)+'</b>':E(r.fnick)+' 檢舉 <b>'+E(r.tnick)+'</b>'}<div>${E(r.text)}</div><div class="small">${E(new Date(r.ts).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}))}${r.handled?'・已處理':''}</div></div>
      <div class="gm-actions"><a href="/hall#dm=${encodeURIComponent(r.kind==='crisis'?r.f:r.target)}" target="_blank">私訊${r.kind==='crisis'?'關心':'對方'}</a><a href="/u?id=${encodeURIComponent(r.target)}" target="_blank">個人頁</a>${r.handled?'':`<button data-id="${r.id}">標為已處理</button>`}</div></div>`).join('') || '<p class="small">目前沒有檢舉或危機通知。</p>';
    $('#r-list').querySelectorAll('button[data-id]').forEach(b=>b.onclick=async()=>{ await api('/api/gm/reports',{method:'POST',body:JSON.stringify({id:+b.dataset.id})}); loadRep(); });
  }
  // ---- 直播設定 ----
  const lf = $('#l-form');
  async function loadLive(){
    const L = await api('/api/live'); if (!L) return;
    ['weekday','time','duration','skip','meet','topic','note'].forEach(k=>{ if (lf.elements[k]) lf.elements[k].value = L[k] ?? ''; });
    lf.elements.enabled.checked = L.enabled !== false;
  }
  lf.addEventListener('submit', async e=>{
    e.preventDefault(); const b = Object.fromEntries(new FormData(lf)); b.weekday=+b.weekday; b.duration=+b.duration; b.enabled = lf.elements.enabled.checked;
    try { await api('/api/gm/live',{method:'POST',body:JSON.stringify(b)}); toast('已儲存，首頁已更新'); } catch(err){ toast(err.message,true); }
  });
  // ---- 留言／申請 ----
  async function loadMsg(){
    const ms = await api('/api/gm/messages'); $('#m-count').textContent = ms.filter(x=>!x.handled).length;
    $('#m-list').innerHTML = ms.map(x=>`<div class="gm-row${x.handled?' off':''}"${x.crisis&&!x.handled?' style="border:2px solid #b3261e"':''}><div><b>${x.crisis?'⚠ ':''}${x.kind==='one'?'🧘 一對一申請':'💬 生命支持留言'}</b>　<span class="small">${E(new Date(x.ts).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}))}${x.mailed?'・已轉寄信箱':''}${x.handled?'・已處理':''}</span>
      ${Object.entries(x.data).map(([k,v])=>`<div><span class="small">${E(k)}：</span>${E(v).replace(/\n/g,'<br>')}</div>`).join('')}</div>
      <div class="gm-actions"><button data-id="${x.id}" data-v="${x.handled?0:1}">${x.handled?'改回未處理':'標為已處理'}</button></div></div>`).join('') || '<p class="small">目前沒有留言。</p>';
    $('#m-list').querySelectorAll('button[data-id]').forEach(b=>b.onclick=async()=>{ await api('/api/gm/messages',{method:'POST',body:JSON.stringify({id:+b.dataset.id,v:+b.dataset.v})}); loadMsg(); });
  }
  // 一進來先載入未處理數量
  api('/api/gm/messages').then(ms=>$('#m-count').textContent=ms.filter(x=>!x.handled).length).catch(()=>{});
  api('/api/gm/reports').then(rs=>$('#r-count').textContent=rs.filter(r=>!r.handled).length).catch(()=>{});
  api('/api/gm/q').then(qs=>$('#q-count').textContent=qs.filter(q=>!q.answered&&!q.hidden).length).catch(()=>{});

  function toast(msg, err){ const t=$('#toast'); t.textContent=msg; t.className='toast show'+(err?' err':''); clearTimeout(t._h); t._h=setTimeout(()=>t.className='toast',2600); }
})();
