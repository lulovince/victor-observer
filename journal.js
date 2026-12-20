// 修行日記：共修堂與個人頁共用的視窗
(function(){
'use strict';
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api = async (url, body) => { const r = await fetch(url, body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {}); const j = await r.json().catch(()=>({})); if (!r.ok) throw Object.assign(new Error(j.error || '失敗'), {status:r.status}); return j; };
const WD = ['日','一','二','三','四','五','六'];
const dayLabel = d => { const [y, m, dd] = d.split('-').map(Number); const w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); return m + '/' + dd + '（' + WD[w] + '）'; };
const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };

let box = null, D = null, who = null, cur = null;
function el(){
  if (box) return box;
  box = document.createElement('div'); box.className = 'jmodal'; box.id = 'journal';
  box.innerHTML = '<div class="jcard"><div class="jhead"><b id="j-title">📔 修行日記</b><a href="#" class="jx" aria-label="關閉">✕</a></div><div id="j-body"></div></div>';
  document.body.appendChild(box);
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('.jx')) { e.preventDefault(); close(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && box.style.display === 'flex') close(); });
  return box;
}
function close(){ if (box) box.style.display = 'none'; }
function msg(t, err){ const n = document.getElementById('j-msg'); if (!n) return; n.textContent = t; n.className = 'jmsg' + (err ? ' err' : ''); clearTimeout(n._h); n._h = setTimeout(() => { n.textContent = ''; }, 3000); }

function stats(entries){
  const days = entries.length, mins = entries.reduce((a, e) => a + (e.minutes || 0), 0);
  let streak = 0; if (D.today) { const set = new Set(entries.map(e => e.day)); let d = set.has(D.today) ? D.today : addDays(D.today, -1); while (set.has(d)) { streak++; d = addDays(d, -1); } }
  return '<div class="jstats"><div><b>' + days + '</b>記錄天數</div><div><b>' + mins.toLocaleString() + '</b>累計分鐘</div><div><b>' + streak + '</b>連續天數</div></div>';
}
function list(entries, mine){
  if (!entries.length) return '<p class="small" style="text-align:center;margin:14px 0">' + (mine ? '還沒有日記，寫下今天的第一篇吧 🙏' : '還沒有公開的日記。') + '</p>';
  return '<div class="jlist">' + entries.map(e => '<div class="jent' + (mine ? ' mine' : '') + (cur === e.day ? ' on' : '') + '" data-day="' + e.day + '"><div class="jdate">' + dayLabel(e.day) + (e.minutes ? '<span class="jmin">🧘 ' + e.minutes + ' 分鐘</span>' : '') + '</div>' + (e.note ? '<div class="jnote">' + E(e.note) + '</div>' : '') + '</div>').join('') + '</div>';
}
function render(){
  const b = document.getElementById('j-body');
  document.getElementById('j-title').textContent = '📔 ' + (D.mine ? '我的修行日記' : who.nick + ' 的修行日記');
  if (!D.mine) {
    b.innerHTML = D.private ? '<p style="text-align:center;margin:22px 0">🔒 這位同修的修行日記沒有公開。</p>' : stats(D.entries) + list(D.entries, false);
    return;
  }
  const ent = D.entries.find(e => e.day === cur) || {minutes: '', note: ''};
  const online = (D.online || {})[cur] || 0;
  b.innerHTML =
    '<div class="jpriv"><label><input type="radio" name="jpub" value="0"' + (D.public ? '' : ' checked') + '> 🔒 只有自己看得到</label><label><input type="radio" name="jpub" value="1"' + (D.public ? ' checked' : '') + '> 🌏 公開（別人點我可以看）</label></div>' +
    '<form id="j-form" class="jform">' +
    '<div class="jrow"><label>日期 <input type="date" id="j-day" value="' + cur + '" max="' + D.today + '" min="' + addDays(D.today, -365) + '"></label>' + (cur === D.today ? '<span class="jtag">今天</span>' : '') + '</div>' +
    '<div class="jrow"><label>修了多久 <input type="number" id="j-min" min="0" max="1440" inputmode="numeric" value="' + (ent.minutes || '') + '" placeholder="0"> 分鐘</label>' +
    '<button type="button" class="hbtn ghost" id="j-fill"' + (online ? '' : ' disabled') + '>帶入線上共修 ' + online + ' 分</button></div>' +
    '<label class="jlab">今天的筆記<textarea id="j-note" maxlength="2000" rows="5" placeholder="例如：今天坐了 20 分鐘，心一直跑去想工作，但每次都有知道。經行時比較能看見身體在動。">' + E(ent.note || '') + '</textarea></label>' +
    '<div class="jrow"><button class="hbtn">💾 儲存</button>' + (D.entries.find(e => e.day === cur) ? '<a href="#" class="small" id="j-del">刪除這天</a>' : '') + '<span id="j-msg" class="jmsg"></span></div>' +
    '</form>' +
    '<div id="j-crisis" class="jcrisis" hidden>謝謝你寫下來。如果此刻很難受、有傷害自己的念頭，請先打電話，電話那頭有人 24 小時在：<br><a href="tel:1925">安心專線 1925</a>・<a href="tel:1995">生命線 1995</a>・<a href="tel:119">緊急 119</a><br>也可以到 <a href="/now">此刻很難受</a> 留言給 Victor。</div>' +
    stats(D.entries) + list(D.entries, true);
  b.querySelectorAll('input[name=jpub]').forEach(r => r.onchange = async () => {
    try { const j = await api('/api/journal', {act:'privacy', public: r.value === '1'}); D.public = j.public; msg(j.public ? '已公開：別人點你可以看日記' : '已設為只有自己看得到'); } catch (e) { msg(e.message, true); }
  });
  document.getElementById('j-day').onchange = e => { if (e.target.value) { cur = e.target.value > D.today ? D.today : e.target.value; render(); } };
  document.getElementById('j-fill').onclick = () => { document.getElementById('j-min').value = online; };
  const del = document.getElementById('j-del');
  if (del) del.onclick = async e => { e.preventDefault(); if (!confirm('刪除 ' + dayLabel(cur) + ' 的日記？')) return; try { await api('/api/journal', {act:'delete', day: cur}); await load(); msg('已刪除'); } catch (err) { msg(err.message, true); } };
  document.getElementById('j-form').onsubmit = async e => {
    e.preventDefault();
    try {
      const j = await api('/api/journal', {day: cur, minutes: +document.getElementById('j-min').value || 0, note: document.getElementById('j-note').value});
      await load(); msg('已儲存 🙏');
      if (j.crisis) document.getElementById('j-crisis').hidden = false;
    } catch (err) { msg(err.message, true); }
  };
  b.querySelectorAll('.jent.mine').forEach(x => x.onclick = () => { cur = x.dataset.day; render(); document.getElementById('j-form').scrollIntoView({block:'nearest'}); });
}
async function load(){
  D = await api('/api/journal' + (who.id ? '?id=' + encodeURIComponent(who.id) : ''));
  if (!cur || (D.today && cur > D.today)) cur = D.today;
  render();
}
window.Journal = {
  async open(id, nick){
    el(); who = {id, nick: nick || ''}; cur = null; box.style.display = 'flex';
    document.getElementById('j-body').innerHTML = '<p class="loading">讀取中…</p>';
    try { await load(); }
    catch (e) { document.getElementById('j-body').innerHTML = '<p style="text-align:center">' + (e.status === 401 ? '請先 <a href="/login">登入</a>，就能寫修行日記。' : E(e.message)) + '</p>'; }
  }
};
})();
