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
    if (!me.user) { $('#gm-gate').innerHTML = '<p>請先用 GM 帳號登入。</p><div id="gbtn2"></div>'; mountGoogle(document.getElementById('gbtn2'), ()=>location.reload()); return; }
    if (!me.gm) { $('#gm-gate').innerHTML = `<p>目前登入的是 <b>${E(me.user.email)}</b>，這個帳號沒有 GM 權限。</p>`; return; }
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
    if (t.dataset.pane==='p-users') {
      const us = await api('/api/gm/users');
      $('#u-count').textContent = us.length;
      $('#u-list').innerHTML = us.map(u=>`<div class="gm-row"><div><b>${E(u.name)}</b><div class="small">${E(u.email)}</div></div><div class="small">首次 ${E(new Date(u.firstSeen).toLocaleDateString('zh-TW'))}・最近 ${E(new Date(u.lastSeen).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}))}・登入 ${u.logins||1} 次</div></div>`).join('') || '<p class="small">還沒有會員。</p>';
    }
  });

  function toast(msg, err){ const t=$('#toast'); t.textContent=msg; t.className='toast show'+(err?' err':''); clearTimeout(t._h); t._h=setTimeout(()=>t.className='toast',2600); }
})();
