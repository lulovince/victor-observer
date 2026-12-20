// 會員個人頁：查看他人／編輯自己
(function(){
  const box = document.getElementById('uprof'); if (!box) return;
  const ed = document.getElementById('uedit');
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = async (url, body) => { const r = await fetch(url, body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {}); const j = await r.json().catch(()=>({})); if (!r.ok) throw new Error(j.error || '失敗'); return j; };
  const COLORS = ['#f5f2ea','#c8641c','#8a6fb8','#5f8378','#d98e5f','#4a6fa5','#b84a5a'];
  const ytId = u => { const m = String(u || '').match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/); return m ? m[1] : ''; };
  const id = new URLSearchParams(location.search).get('id') || '';
  function toast(msg, err){ const t = document.getElementById('toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(t._h); t._h = setTimeout(() => t.className = 'toast', 2600); }

  async function load(){
    let u;
    try { u = await api('/api/u' + (id ? '?id=' + encodeURIComponent(id) : '')); }
    catch (e) { box.innerHTML = '<h1>找不到這位會員</h1><p>' + (id ? '' : '請先 <a href="/login">登入</a> 才能看自己的頁面。') + '</p>'; return; }
    document.title = u.nick + '｜線上共修堂';
    const vid = ytId(u.video_url);
    box.innerHTML = '<article class="post uprof">' +
      '<div class="utop"><div class="uava' + (u.mine ? ' click' : '') + '" id="u-ava" title="' + (u.mine ? '寫今天的修行日記' : '') + '" style="background:' + COLORS[u.color % 7] + '">🧘</div><div><h1 style="margin:0">' + (u.gm ? '⭐ ' : '') + E(u.nick) + '</h1>' + (u.status ? '<div class="ustatus">「' + E(u.status) + '」</div>' : '') + '</div></div>' +
      '<div class="ustats"><div><b>' + u.total_min.toLocaleString() + '</b>共修分鐘</div><div><b>' + u.days + '</b>共修天數</div><div><b>' + u.friends + '</b>好友</div></div>' +
      (u.bio ? '<h3>想說的話</h3><p style="white-space:pre-wrap">' + E(u.bio) + '</p>' : (u.mine ? '<p class="small">還沒寫想說的話，按下方「編輯我的頁面」寫一段吧。</p>' : '')) +
      (u.video_url ? '<h3>📺 正在修學</h3><a class="uvid" href="' + E(u.video_url) + '" target="_blank" rel="noopener">' + (vid ? '<img src="https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg" alt="">' : '') + '<span>' + E(u.video_title || '前往觀看') + ' ↗</span></a>' : '') +
      '<div class="uact">' + (u.mine ? '<button class="btn" id="u-edit">✏️ 編輯我的頁面</button> <button class="btn calm" id="u-jr">📔 我的修行日記</button> <a class="btn calm" href="/hall">🪷 回共修堂</a>' : '<button class="btn calm" id="u-jr">📔 修行日記</button> ' + actions(u)) + '</div>' +
      '</article>';
    if (u.mine) document.getElementById('u-edit').onclick = () => edit(u);
    document.getElementById('u-jr').onclick = () => Journal.open(u.id, u.nick);
    if (u.mine) document.getElementById('u-ava').onclick = () => Journal.open(u.id, u.nick);
    box.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act, u));
  }
  function actions(u){
    if (!u.rel) return '<a class="btn" href="/login">登入後可加好友、私訊</a>';
    if (u.rel.blocked) return '<button class="btn calm" data-act="unblock">解除封鎖</button>';
    const f = u.rel.friend;
    return (f === 'none' ? '<button class="btn" data-act="add">➕ 加好友</button>' : f === 'sent' ? '<button class="btn calm" disabled>已送出邀請</button>' : f === 'received' ? '<button class="btn" data-act="accept">接受好友邀請</button>' : '<button class="btn calm" data-act="remove">已是好友（點此解除）</button>') +
      ' <a class="btn calm" href="/hall#dm=' + encodeURIComponent(u.id) + '">💬 私訊</a> <button class="btn ghostb" data-act="block">🙈 封鎖</button> <button class="btn ghostb" data-act="report">🚩 檢舉</button>';
  }
  async function act(a, u){
    try {
      if (a === 'report') { const reason = prompt('請簡單說明檢舉原因（只有管理員看得到）'); if (!reason) return; await api('/api/report', {id: u.id, reason}); toast('已送出檢舉，謝謝你'); return; }
      if (a === 'block' && !confirm('封鎖「' + u.nick + '」？')) return;
      if (a === 'remove' && !confirm('解除和「' + u.nick + '」的好友關係？')) return;
      await api('/api/friends', {id: u.id, act: a}); load();
    } catch (e) { toast(e.message, true); }
  }
  function edit(u){
    ed.hidden = false; box.hidden = true;
    ed.innerHTML = '<form class="card" id="u-form"><h2 style="margin-top:0">編輯我的頁面</h2>' +
      '<label>暱稱 <em>*</em>（顯示在共修堂，不必用真名）<input name="nick" required maxlength="16"></label>' +
      '<label>狀態列（顯示在你頭上的一句話）<input name="status" maxlength="40" placeholder="例如：今天練習經行"></label>' +
      '<label>想說的話<textarea name="bio" maxlength="600" rows="5" placeholder="介紹自己、修行的心得，或想對大家說的話"></textarea></label>' +
      '<label>正在修學的影片（YouTube 連結）<input name="video_url" maxlength="300" placeholder="https://www.youtube.com/watch?v=…"></label>' +
      '<label>影片名稱<input name="video_title" maxlength="120" placeholder="例如：修行：為何？如何？有何結果？"></label>' +
      '<label>衣服顏色</label><div class="colors">' + COLORS.map((c, i) => '<label class="cdot"><input type="radio" name="color" value="' + i + '"><span style="background:' + c + '"></span></label>').join('') + '</div>' +
      '<div style="display:flex;gap:10px;margin-top:10px"><button class="btn" type="submit">儲存</button><a href="#" class="btn calm" id="u-cancel">取消</a></div></form>';
    const f = document.getElementById('u-form');
    ['nick','status','bio','video_url','video_title'].forEach(k => f.elements[k].value = u[k] || '');
    f.querySelector('input[name=color][value="' + (u.color || 0) + '"]').checked = true;
    document.getElementById('u-cancel').onclick = e => { e.preventDefault(); ed.hidden = true; box.hidden = false; };
    f.onsubmit = async e => {
      e.preventDefault(); const b = Object.fromEntries(new FormData(f)); b.color = +b.color;
      try { const j = await api('/api/u', b); ed.hidden = true; box.hidden = false; await load(); toast('已儲存');
        if (j.crisis) alert('謝謝你願意寫下來。如果你此刻很難受，請撥安心專線 1925（24 小時）或生命線 1995；有立即危險請撥 119。也可以到「此刻很難受」留言給 Victor。'); }
      catch (err) { toast(err.message, true); }
    };
  }
  load();
})();
