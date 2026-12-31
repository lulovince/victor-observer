// 每日法談頁：清單、搜尋、單篇（重點＋影片＋全文）
(function(){
const app=document.getElementById('talks');if(!app)return;
const $=s=>app.querySelector(s),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me=null,seq=0;
const toast=(m,err)=>{const t=document.getElementById('toast');t.textContent=m;t.className='toast show'+(err?' err':'');clearTimeout(t._h);t._h=setTimeout(()=>t.className='toast',2800)};
async function api(p,b){const r=await fetch('/api/talks/'+p,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{});const d=await r.json().catch(()=>({error:'連線失敗，請再試一次'}));if(!r.ok)throw Object.assign(Error(d.error||'發生錯誤'),{status:r.status});return d}
const mmss=n=>{n=Math.max(0,Math.round(n||0));const h=n/3600|0,m=(n%3600)/60|0,s=String(n%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+s:m+':'+s};
const d8=t=>{const d=new Date(t+288e5);return d.getUTCFullYear()+'/'+(d.getUTCMonth()+1)+'/'+d.getUTCDate()},yt=(v,t)=>'https://www.youtube.com/watch?v='+encodeURIComponent(v)+(t?'&t='+t+'s':'');
const name=t=>String(t).split(/[｜|]/)[0],meta=p=>[p.date?'開示日期 '+p.date.replaceAll('-','/'):'',p.dur?'片長 '+mmss(p.dur):'',p.done?d8(p.done)+' 整理':''].filter(Boolean).join('　');
const ext='target="_blank" rel="noopener"';
function gate(){app.innerHTML='<h1>每日法談</h1><p>每天整理一場隆波帕默尊者的法談。先看重點，再決定要不要看完整影片。</p><p>這個區塊需要登入才能閱讀，使用 Google 帳號就可以。</p><div id="tg" style="min-height:44px"></div>';mountGoogle($('#tg'),()=>location.reload()).catch(()=>{$('#tg').innerHTML='<a class="btn" href="/login">前往登入</a>'})}
function fail(e){if(e.status===401)return gate();app.innerHTML=`<p class="warn">${E(e.message)}</p><button class="btn" id="re">重試</button>`;$('#re').onclick=route}
let OPEN=false;
// 每篇在本站的網址與說明，放在 YouTube 連結上方
const SITE='https://victor-observer.pages.dev',here=p=>SITE+'/talks#p/'+p.id,label=p=>'（看'+(p.kind==='pod'||p.kind==='cn'?'此篇法談':'這部影片')+(OPEN?'完整逐字稿':'重點整理')+'）';
const links=p=>[here(p),label(p),'',...(p.video?['影片：'+yt(p.video)]:p.src||p.page?['來源：'+(p.src||p.page)]:[])];
const SEEN=new Map();const copy=async(t,ok)=>{try{await navigator.clipboard.writeText(t);toast(ok)}catch{toast('這個瀏覽器不支援複製，請長按選取',1)}};
const sumText=p=>{const s=p.summary;return [p.title,'',...links(p),'',s.hook,'',...s.points.map((x,i)=>`${i+1}. ${x.title}\n${x.detail}${x.t==null?'':'（'+mmss(x.t)+(p.video?' '+yt(p.video,x.t):'')+'）'}`),...(s.fit.length?['','適合這些時候看：',...s.fit.map(x=>'・'+x)]:[])].join('\n')};
const cbtn=p=>{SEEN.set(p.id,p);return `<button type="button" class="btn line" data-c="${p.id}">複製重點</button>`};
app.addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b){const p=SEEN.get(+b.dataset.c);copy(sumText(p),p.pub?'已複製重點、本站網址和影片網址':'已複製。這篇還沒公開，別人點網址會看不到')}});
function pin(p){const s=p.summary;return `<article class="tpin">${p.video?`<a class="tpic" href="#p/${p.id}" aria-label="閱讀${E(name(p.title))}" style="background-image:url(https://i.ytimg.com/vi/${E(p.video)}/hqdefault.jpg)"><span>${mmss(p.dur)}</span></a>`:''}<div class="tin"><div class="small">最新一篇　${E(meta(p))}</div><h2>${E(name(p.title))}</h2><p>${E(s.hook)}</p><ol>${s.points.map(x=>`<li>${E(x.title)}</li>`).join('')}</ol><div class="trow"><a class="btn" href="#p/${p.id}">${OPEN?'看重點和逐字稿':'看重點整理'}</a>${p.video?`<a class="btn line" href="${yt(p.video)}" ${ext}>看影片</a>`:''}${cbtn(p)}</div></div></article>`}
const item=p=>`<div class="tit"><a href="#p/${p.id}"><h3>${E(name(p.title))}</h3><div class="small">${p.pub?'':'只有你看得到　'}${E(meta(p))}</div><p>${E(p.summary.hook)}</p></a>${cbtn(p)}</div>`;
async function home(){const n=++seq;app.innerHTML='<p class="loading">載入中…</p>';let off=0,q='',date='';const first=await api('posts');if(n!==seq)return;OPEN=first.open;document.title='每日法談｜Victor';
 const head='<h1>每日法談</h1><p>每天整理一場隆波帕默尊者的法談。先看重點，再決定要不要看完整影片。</p>';
 if(!first.list.length){app.innerHTML=head+`<p>第一篇還在準備，整理完成後會出現在這裡。</p>${me.gm?'<a class="btn" href="/gm#talks">到 GM 面板產生第一篇</a>':''}`;return}
 const ys=[];for(let i=new Date().getFullYear();i>=2014;i--)ys.push(i);
 const top=first.list.find(p=>p.pub)||first.list[0];
 app.innerHTML=head+(me.gm?'<p><a class="btn line" href="/gm#talks">貼網址整理影片</a></p>':'')+pin(top)+`<h2>過去的法談</h2><form class="tfind" role="search"><input id="tq" type="search" placeholder="搜尋標題、重點${first.full?'或內文':''}" aria-label="搜尋法談"><select id="ty" aria-label="開示年份"><option value="">所有年份</option>${ys.map(v=>`<option>${v}</option>`).join('')}</select><button class="btn line">搜尋</button></form><div id="ls"></div><div id="mr"></div>`;
 const draw=(r,add)=>{const l=off===0&&!q&&!date?r.list.filter(p=>p.id!==top.id):r.list,h=l.map(item).join('');if(add)$('#ls').insertAdjacentHTML('beforeend',h);else $('#ls').innerHTML=h||`<p class="small">${q||date?'找不到符合的法談，換個關鍵字試試。':'之後每天的法談都會留在這裡。'}</p>`;$('#mr').innerHTML=r.more?'<button class="btn line">看更多</button>':'';const b=$('#mr button');if(b)b.onclick=async()=>{b.disabled=true;off+=20;try{draw(await load(),1)}catch(e){off-=20;b.disabled=false;toast(e.message,1)}}};
 const load=()=>api('posts?off='+off+'&q='+encodeURIComponent(q)+'&date='+date);draw(first);
 const go=async()=>{q=$('#tq').value.trim();date=$('#ty').value;off=0;try{draw(await load())}catch(e){toast(e.message,1)}};$('.tfind').onsubmit=e=>{e.preventDefault();go()};$('#ty').onchange=go}
async function show(id){const n=++seq;app.innerHTML='<p class="loading">載入中…</p>';const p=await api('post/'+id);if(n!==seq)return;OPEN=p.open;document.title=name(p.title)+'｜每日法談';const s=p.summary,tl=t=>t==null?'':p.video?`<a class="tt" href="${yt(p.video,t)}" ${ext}>從 ${mmss(t)} 看起</a>`:`<span class="tt">約 ${mmss(t)}</span>`;
 const src=/^https:/.test(p.page||'')?`　<a href="${E(p.page)}" ${ext}>聽原始音檔</a>`:'';
 app.innerHTML=`<a class="tback" href="#">← 所有法談</a><article class="tart"><h1>${E(name(p.title))}</h1><div class="small">${E(meta(p))}</div><p class="small tlink"><a href="${here(p)}" id="tl">${here(p)}</a><br>${label(p)}</p>${p.video?`<iframe class="tvid" src="https://www.youtube-nocookie.com/embed/${E(p.video)}" title="法談影片" loading="lazy" allowfullscreen allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe><p class="small">影片：<a href="${yt(p.video)}" ${ext}>${yt(p.video)}</a>${p.vsrc?`（${E(p.vsrc)}頻道）`:''}</p>`:p.kind!=='pod'?(/^https?:/.test(p.src||'')?`<p class="small">來源：<a href="${E(p.src)}" ${ext}>${E(p.src)}</a></p>`:''):`<p class="small">還沒找到對應的影片。<a href="https://www.youtube.com/results?search_query=${encodeURIComponent(p.title)}" ${ext}>到 YouTube 搜尋</a></p>`}
 <section class="tsum"><div class="trow tsp"><h2>${p.kind==='pod'||p.kind==='cn'?'這場在講什麼':'這部在講什麼'}</h2>${cbtn(p)}</div><p>${E(s.hook)}</p><ol>${s.points.map(x=>`<li><b>${E(x.title)}</b>${E(x.detail)} ${tl(x.t)}</li>`).join('')}</ol>${s.fit.length?`<b>適合這些時候看</b><ul>${s.fit.map(x=>`<li>${E(x)}</li>`).join('')}</ul>`:''}</section>
 ${p.text?`<section class="tfull"><div class="trow tsp"><h2>全文</h2><button class="btn line" id="cp">複製全文</button></div>${p.text.map(x=>`<p>${x.t==null?'':p.video?`<a class="tt" href="${yt(p.video,x.t)}" ${ext}>${mmss(x.t)}</a>`:`<span class="tt">${mmss(x.t)}</span>`}${E(x.x)}</p>`).join('')}</section>`:'<p>完整內容請看上方影片。</p>'}
 <p class="small">重點${p.text?'和全文':''}由 AI ${p.kind==='pod'||p.kind==='cn'?'從官方中文同聲翻譯音檔':''}整理，可能有聽錯或理解不準的地方，時間是約略位置，一切以原影片為準。${p.kind==='pod'?`內容來源：<a href="https://www.shineling.org" ${ext}>靜慮林</a>官方 Podcast${src}。`:p.kind==='cn'?`音檔來源：<a href="${E(p.page||'https://www.dhamma.cn')}" ${ext}>dhamma.cn</a>（CC BY-NC-ND 4.0）。`:''}僅供個人學習，請勿轉載。</p>
 ${me.gm?`<div class="card"><h3>管理這篇</h3><div class="gm-actions"><button data-a="pub">${p.pub?'改成只有我看得到':'公開'}</button><button data-a="video">改影片網址</button><button data-a="resum">重新校對並整理重點</button><button data-a="mail">寄到我的信箱</button><button data-a="delete" class="danger">刪除</button></div><div id="ed"></div></div>`:''}</article>`;
 $('#tl').onclick=e=>{e.preventDefault();(app.querySelector('.tfull')||app.querySelector('.tsum')).scrollIntoView({behavior:'smooth'})};
 if($('#cp'))$('#cp').onclick=()=>copy([p.title,'',...links(p),''].join('\n')+'\n'+p.text.map(x=>x.x).join('\n\n'),'已複製全文');
 app.querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{const a=b.dataset.a;if(a==='video'){$('#ed').innerHTML='<form class="tfind"><input id="vu" aria-label="YouTube 影片網址" placeholder="貼上 YouTube 影片網址"><button class="btn">儲存</button></form>';$('#vu').value=p.video?yt(p.video):'';$('#ed form').onsubmit=async e=>{e.preventDefault();try{await api('gm/act',{id:p.id,act:'video',url:$('#vu').value});toast('已更新影片');show(id)}catch(x){toast(x.message,1)}};return}
 if(a==='delete'&&!b.dataset.sure){b.dataset.sure=1;b.textContent='再按一次確定刪除';return}b.disabled=true;toast('處理中…');try{await api('gm/act',{id:p.id,act:a,v:!p.pub});toast({pub:p.pub?'已改成只有你看得到':'已公開',resum:'已排入處理，完成後會自動更新',mail:'已寄出',delete:'已刪除'}[a]);if(a==='delete')location.hash='';if(a==='pub')show(id);}catch(x){toast(x.message,1)}b.disabled=false})}
async function route(){scrollTo(0,0);try{const m=location.hash.match(/^#p\/(\d+)$/);if(m)await show(m[1]);else await home()}catch(e){fail(e)}}
document.addEventListener('me',e=>{me=e.detail;
 addEventListener('hashchange',route);route()},{once:true});
})();
