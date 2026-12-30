// GM 面板「每日法談」分頁：再產一篇、進度、全文開放、設定
(function(){
const box=document.getElementById('p-talks'),tab=document.querySelector('[data-pane="p-talks"]');if(!box||!tab)return;
const $=s=>box.querySelector(s),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=(m,err)=>{const t=document.getElementById('toast');t.textContent=m;t.className='toast show'+(err?' err':'');clearTimeout(t._h);t._h=setTimeout(()=>t.className='toast',2800)};
async function api(p,b){const r=await fetch('/api/talks/gm/'+p,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{});const d=await r.json().catch(()=>({error:'連線失敗，請再試一次'}));if(!r.ok)throw Error(d.error||'發生錯誤');return d}
const mmss=n=>{const h=n/3600|0,m=(n%3600)/60|0,s=String(n%60|0).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+s:m+':'+s},name=t=>String(t).split(/[｜|]/)[0];
const ST={queued:'排隊中',stt:'語音轉文字',fix:'校對錯字',sum:'整理重點',error:'失敗'};let timer=0;
async function open(){let s;try{s=await api('state')}catch(e){box.innerHTML='<p class="warn">'+E(e.message)+'</p>';return}
 box.innerHTML=`<div class="card"><h3>再產一篇</h3><p class="small">按下去會挑最新一集還沒整理過的。也可以搜尋，指定某一集。</p><div class="trow"><button class="btn" id="mk">再產一篇</button><a class="btn line" href="/talks">看每日法談頁</a></div><form class="tfind" id="ef"><input id="eq" type="search" placeholder="標題或日期，例如 2025.07" aria-label="找某一集"><button class="btn line">找</button></form><div id="es" class="gm-list"></div></div>
 <h3>處理進度</h3><div id="jb" class="gm-list"></div>
 <div class="card"><h3>設定</h3><div class="gm-checks" style="flex-direction:column;align-items:flex-start"><label class="chk"><input type="checkbox" id="c-auto"> 每天自動產一篇</label><label class="chk">開始時間（台灣時間）<input type="time" id="c-time"></label><label class="chk"><input type="checkbox" id="c-mail"> 完成後把重點和連結寄到 lulofriend@gmail.com</label><label class="chk"><input type="checkbox" id="c-fulltext"> 所有登入會員都能看全文</label></div><p class="small">沒勾選時，會員看得到重點和影片，全文只開放給你和下面你指定的人。</p></div>
 <h3>誰可以看全文</h3><div id="us" class="gm-list"></div><p class="small" id="inf"></p>`;
 for(const k of ['auto','mail','fulltext']){const el=$('#c-'+k);el.checked=s.cfg[k];el.onchange=async()=>{try{await api('cfg',{[k]:el.checked});toast('已儲存')}catch(x){el.checked=!el.checked;toast(x.message,1)}}}
 $('#c-time').value=s.cfg.time;$('#c-time').onchange=async e=>{try{await api('cfg',{time:e.target.value});toast('已儲存')}catch(x){toast(x.message,1)}};
 const make=async(b,g)=>{b.disabled=true;try{const r=await api('make',g?{guid:g}:{});toast('開始處理：'+name(r.title));await upd()}catch(e){toast(e.message,1)}b.disabled=false};$('#mk').onclick=e=>make(e.target);
 $('#ef').onsubmit=async e=>{e.preventDefault();try{const l=await api('eps?q='+encodeURIComponent($('#eq').value.trim()));$('#es').innerHTML=l.map((x,i)=>`<div class="gm-row"><div>${E(x.title)}<div class="small">${mmss(x.dur)}</div></div><div class="gm-actions"><button data-i="${i}">產這篇</button></div></div>`).join('')||'<p class="small">找不到還沒整理的集數。</p>';$('#es').querySelectorAll('button').forEach(b=>b.onclick=()=>make(b,l[b.dataset.i].guid))}catch(x){toast(x.message,1)}};
 const paint=s=>{$('#jb').innerHTML=s.jobs.map(j=>`<div class="gm-row"><div style="flex:1;min-width:200px"><b>${E(name(j.title))}</b><div class="small">${ST[j.status]}${j.status==='stt'?' '+j.d+' / '+j.n+' 段':j.status==='fix'?' '+j.f+' / '+j.n+' 段':''}${j.err?'　<span class="warn">'+E(j.err)+'</span>':''}</div>${j.n?`<div class="tbar"><i style="width:${j.status==='sum'?97:j.status==='fix'?Math.round(50+j.f/j.n*45):Math.round(j.d/j.n*50)}%"></i></div>`:''}</div>${j.status==='error'?`<div class="gm-actions"><button data-j="${j.id}" data-k="retry">重試</button><button class="danger" data-j="${j.id}" data-k="delete">移除</button></div>`:''}</div>`).join('')||'<p class="small">目前沒有在處理的法談。</p>';
  $('#jb').querySelectorAll('button').forEach(b=>b.onclick=async()=>{try{await api('act',{id:+b.dataset.j,act:b.dataset.k});upd()}catch(e){toast(e.message,1)}});
  $('#us').innerHTML=s.users.map((u,i)=>`<div class="gm-row"><div><b>${E(u.name)}</b><div class="small">${E(u.email)}　${u.status==='ok'?'可看全文':'只看重點'}</div></div><div class="gm-actions"><button data-u="${i}">${u.status==='ok'?'取消全文':'開放全文'}</button></div></div>`).join('')||'<p class="small">還沒有其他會員看過每日法談。會員打開頁面後會出現在這裡。</p>';
  $('#us').querySelectorAll('button').forEach(b=>b.onclick=async()=>{const u=s.users[b.dataset.u];try{await api('user',{email:u.email,status:u.status==='ok'?'wait':'ok'});upd()}catch(e){toast(e.message,1)}});
  $('#inf').innerHTML=`已整理 ${s.posts} 篇，可選集數共 ${s.eps} 集。${s.mailError?'<br><span class="warn">寄信沒有成功：'+E(s.mailError.m)+'</span>':''}${s.eps===0&&s.lastError?'<br><span class="warn">'+E(s.lastError.m)+'</span>':''}`};
 const upd=async()=>paint(await api('state'));paint(s);clearInterval(timer);timer=setInterval(()=>{if(!document.hidden&&!box.hidden)upd().catch(()=>{})},6000)}
tab.addEventListener('click',open);
document.addEventListener('me',e=>{if(e.detail.gm&&location.hash==='#talks')setTimeout(()=>tab.click(),0)},{once:true});
})();
