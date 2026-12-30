#!/usr/bin/env python3
"""產生整個網站的 HTML。改了 article-*.txt 之後執行 python3 gen.py 重新產生。"""
import html, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT
SITE = 'https://victor-observer.pages.dev'
VER = '16'
E = html.escape
UPDATED = '2026-12-22'   # 內容有改時更新，會寫進 sitemap
LEARN_EXTRA = [('/know-the-mind','心是什麼？五個小實驗，認識自己的心','從這裡開始最好懂：一到兩分鐘的小實驗，自己看見心','入門'),
               ('/faq','打坐修行，新手常見問題','怎樣算心跑掉、怎麼更快知道、昏沉、頭脹，一次回答','問答'),
               ('/dedication','南傳迴向文：滴水功德回向','精簡版全文，什麼時候念、怎麼念','課誦')]
SITEMAP = []
PERSON = {'@type':'Person','@id':SITE+'/about#victor','name':'Victor','alternateName':'victor.observer','url':SITE+'/about','sameAs':['https://www.threads.com/@victor.observer'],
          'description':'分享源自學習隆波帕默尊者的覺性修行，並提供免費的一對一修行交流與生命支持。'}

MENU = [('/now', '此刻很難受'), ('/hall', '🪷 共修堂'), ('/learn', '修行教學'), ('/one-on-one', '一對一交流'),
        ('/talks', '每日法談'), ('/dhamma', '法訊與影片'), ('/about', '關於我')]

CRISIS = '''<div class="crisis" role="region" aria-label="求助專線"><div class="wrap">
  <b>此刻有危險或撐不住？請先打電話，有人在：</b>
  <a href="tel:1925">安心專線 1925（24h）</a>
  <a href="tel:1995">生命線 1995（24h）</a>
  <a href="tel:1980">張老師 1980</a>
  <a href="tel:119">緊急 119</a>
</div></div>'''

HOTLINES = '''<div class="hotlines">
  <a class="hl" href="tel:1925"><b>1925</b><span>衛福部安心專線・24 小時・免付費</span></a>
  <a class="hl" href="tel:1995"><b>1995</b><span>生命線・24 小時</span></a>
  <a class="hl" href="tel:1980"><b>1980</b><span>張老師專線</span></a>
  <a class="hl" href="tel:119"><b>119 / 110</b><span>有立即危險時</span></a>
</div>
<p class="small">不在台灣？請撥打你所在地的緊急電話。</p>'''

SEO = {'/': '只要活著，就還有希望｜Victor 修行教學、線上共修、生命陪伴', '/now': '活著好累、不想活了怎麼辦？先給自己三分鐘', '/dhamma': '隆波帕默尊者直播時間、最新法談影片與線上禪修報名', '/hall': '線上共修堂：免費線上打坐、經行，和大家一起修行', '/learn': '修行方法入門：覺性、經行、觀心，從日常開始', '/one-on-one': '免費一對一修行交流，零經驗也可以', '/wallpaper': '禪意修行手機桌布免費下載、隆波帕默尊者法語桌布', '/about': '關於 Victor（@victor.observer）', '/learn-01-daily-awareness': '覺性是什麼？日常生活中培養覺性的方法', '/learn-02-walking': '經行怎麼走？經行要領三原則與 6 種常見體驗', '/learn-03-enlightenment': '我開悟了嗎？渴望開悟的人請先讀這篇', '/learn-04-buddha-anatta': '開悟是什麼？佛、阿羅漢與無我的意思', '/learn-05-start': '修行怎麼開始？修行不難，難在不修行的人', '/know-the-mind': '心是什麼？五個小實驗，認識自己的心', '/faq': '打坐昏沉、雜念多怎麼辦？修行新手常見問題', '/dedication': '南傳迴向文全文：滴水功德回向怎麼念、什麼時候念'}
DESC = {'/':'想不開的時候，這裡有人陪你；想修行的時候，這裡有方法。Victor 免費分享覺性修行教學、線上共修堂、每週直播問答與一對一交流。','/know-the-mind':'心就是那個知道的。用聽聲音、數念頭跑掉、翻手、看情緒、當觀眾五個小實驗，每個一到兩分鐘，自己看見心，再開始每天的練習。','/faq':'怎樣算心跑掉、怎麼更快知道？打坐昏沉、頭脹胸悶怎麼辦、每天要坐多久、有憂鬱症可以打坐嗎？修行新手最常問的 16 個問題一次回答。','/dedication':'南傳滴水功德回向文精簡版全文，說明迴向是什麼意思、什麼時候念、怎麼念，以及時間很短時的一句迴向。','/dhamma': '隆波帕默尊者每週六、日上午 10:00（台灣時間）法談直播，附中文同聲翻譯。這裡每小時更新靜慮林、解脫園最新影片、法訊，以及每月線上禪修指導報名時間。', '/now': '活著好累、很想消失的時候，先不用做決定。這裡有三分鐘穩住自己的方法、24 小時求助專線 1925 與 1995，也可以匿名留言給 Victor。', '/hall': '免費的線上共修堂：在解脫園寺場景入座打坐、頂禮、經行，有共修計時、組隊鬧鐘、修行日記，隨時都能和大家一起用功。', '/learn': '從日常開始的修行方法：認識心、培養覺性、經行三原則、新手常見問題、開悟的盲點。沒有修行背景也能做。', '/one-on-one': '免費一對一線上修行交流，語音約一小時，每天一個名額，零經驗也可以。帶你認識心、設計每天做得到的練習。', '/about': 'Victor（Threads @victor.observer）分享源自學習隆波帕默尊者的覺性修行，並提供免費一對一修行交流與生命支持。', '/learn-01-daily-awareness': '覺性不是平靜，也不是專注，而是知道心和身體正在做什麼。從觀心跑掉、觀情緒生起到每天 3 個練習，任何人都能做。', '/learn-02-walking': '經行的核心是走路時，知道自己正在走路。三原則：不緊盯、不刻意聚焦、不干預身心，並說明經行時的 6 種常見體驗。', '/learn-03-enlightenment': '只要還想知道「我是不是開悟了」，那個「我」就還在。與其找驗證，不如把時間花在真正有價值的練習上。', '/learn-04-buddha-anatta': '佛是完全覺悟者，阿羅漢是依佛陀方法走到終點的人。用白話說明無明、無我，以及開悟為什麼不是只有一次。', '/learn-05-start': '修行像訓練一門技術：打好地基、調整生活方式，把修行融入日常，讓賺錢、生活、修行取得動態平衡。'}

def page(path, title, desc, body, active='', extra_js='', noindex=False, seo='', ld=None, date=UPDATED, crumb=None):
    menu = ''.join(f'<a href="{u}"{" class=on" if u == active else ""}>{t}</a>' for u, t in MENU)
    seo = seo or SEO.get(path, ''); desc = DESC.get(path, desc)
    full_title = f'{seo or title}｜Victor' if title else (seo or 'Victor｜只要活著，就還有希望')
    url = SITE + path
    graph = list(ld or [])
    if crumb:
        steps = [('首頁', SITE + '/')] + [(t, SITE + u) for t, u in crumb] + [(title, url)]
        graph.append({'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':i,'name':t,'item':u} for i, (t, u) in enumerate(steps, 1)]})
    ldjson = '<script type="application/ld+json">' + json.dumps({'@context':'https://schema.org','@graph':graph}, ensure_ascii=False).replace('</', '<\\/') + '</script>' if graph else ''
    if not noindex and path != '/404': SITEMAP.append((path, date))
    robots = '<meta name="robots" content="noindex">' if noindex or path == '/404' else '<meta name="robots" content="max-image-preview:large">\n<link rel="canonical" href="' + url + '">'
    ogtype = 'article' if any(g.get('@type') == 'Article' for g in graph) else 'website'
    doc = f'''<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(full_title)}</title>
<meta name="description" content="{E(desc)}">
<meta property="og:title" content="{E(full_title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:type" content="{ogtype}">
<meta property="og:image" content="{SITE}/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="Victor 只要活著就有希望">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:url" content="{SITE}{path}">
<meta name="theme-color" content="#22324a">
{robots}
<link rel="alternate" type="application/rss+xml" title="Victor 修行教學" href="/feed.xml">
{ldjson}
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🌅</text></svg>">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="Victor 共修">
<link rel="stylesheet" href="/style.css?v={VER}">
</head>
<body>
{CRISIS}
<nav class="top"><div class="wrap">
  <a class="logo" href="/">Victor<small>只要活著，就還有希望</small></a>
  <div class="menu">{menu}</div>
  <div class="acct" id="acct"></div>
</div></nav>
<main>
{body}
</main>
<footer><div class="wrap">
  <p><b>只要活著，就還有希望。</b></p>
  <p>Threads：<a href="https://www.threads.com/@victor.observer" target="_blank" rel="noopener">@victor.observer</a>　｜　Email：<a href="mailto:lulofriend@gmail.com">lulofriend@gmail.com</a></p>
  <p>24 小時求助：安心專線 <a href="tel:1925">1925</a>・生命線 <a href="tel:1995">1995</a>・緊急 <a href="tel:119">119</a></p>
  <p>所有分享源自學習隆波帕默尊者的教導；若有錯誤，是我個人解讀能力有限。這裡的陪伴不能取代醫療與心理專業。</p>
  <p><a href="/know-the-mind">認識心</a>　｜　<a href="/faq">新手問答</a>　｜　<a href="/dedication">迴向文</a>　｜　<a href="/learn-02-walking">經行方法</a></p>
  <p><a href="/wallpaper">📱 手機桌布</a>　｜　<span class="a2hs"><a href="/app">📲 加到手機／電腦桌面</a>　｜　</span><a href="/privacy">隱私權政策</a></p>
</div></footer>
<script src="/site.js?v={VER}" defer></script>{extra_js}
</body>
</html>
'''
    name = path.strip('/') or 'index'
    out = ROOT / (name + '.html')
    out.write_text(doc, encoding='utf-8')

# ---------- 文章 ----------
def load_articles():
    arts = []
    for f in sorted(SRC.glob('article-*.txt')):
        head, body = f.read_text(encoding='utf-8').split('===\n', 1)
        meta = dict(l.split(': ', 1) for l in head.strip().splitlines())
        meta['slug'] = 'learn-' + f.stem[len('article-'):]
        meta['body'] = body
        arts.append(meta)
    return arts

def render_body(text):
    out = []
    for chunk in re.split(r'\n\s*\n', text.strip()):
        lines = chunk.strip().splitlines()
        buf = []
        def flush():
            if buf: out.append('<p>' + '<br>'.join(E(x) for x in buf) + '</p>'); buf.clear()
        for l in lines:
            if l.strip() == '---': flush(); out.append('<hr>')
            elif l.startswith('### '): flush(); out.append(f'<h3>{E(l[4:])}</h3>')
            else: buf.append(l)
        flush()
    return '\n'.join(out)

FORM_NOTE = '<div class="warn">我會親自看每一則，但<b>不是即時回覆</b>。如果你此刻有危險，請先撥 <a href="tel:1925">1925</a> 或 <a href="tel:119">119</a>。</div>'
HONEY = '<input class="hp" type="text" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true">'

SHARE = '<div class="share"><button class="btn calm" type="button" data-share>分享這篇</button> <a class="btn" href="/hall">🪷 到共修堂練一下</a></div>'
RELATED = '<div class="related"><b>接著讀</b>' + ''.join(f'<a href="{p}">{E(t)}</a>' for p, t, *_ in LEARN_EXTRA) + '<a href="/learn-01-daily-awareness">覺性是什麼？日常培養覺性的方法</a><a href="/learn-02-walking">經行怎麼走？三原則</a></div>'
def article_ld(path, title, date):
    return {'@type':'Article','headline':title,'mainEntityOfPage':SITE+path,'datePublished':date,'dateModified':UPDATED,'inLanguage':'zh-Hant','image':[SITE+'/og.jpg'],'author':PERSON,'publisher':PERSON}

def build():
    SITEMAP.clear()
    arts = load_articles()

    # 首頁
    first = arts[0]
    page('/', '', '只要活著，就還有希望。想不開的時候，這裡有人陪你；想修行的時候，這裡有方法。', f'''
<div class="hero">
  <h1>只要活著，就還有希望。</h1>
  <p>絕望會欺騙我們，讓我們以為它是永恆的。<br>但它不是。它來了就走，生了就滅。</p>
  <div class="doors">
    <a class="door warm" href="/now"><h3>我現在很難受</h3><span>先陪你穩住這一刻，再慢慢說</span></a>
    <a class="door calm" href="/learn"><h3>我想開始修行</h3><span>覺察、經行，走向解脫的路</span></a>
  </div>
</div>
<section id="news" class="news" hidden><div class="wrap">
  <div class="tag">最新消息</div>
  <h2>宣傳與活動</h2>
  <div class="news-list"></div>
</div></section>
<section id="live" class="livesec"><div class="wrap">
  <div class="tag">每週線上互動</div>
  <h2>每週 Google Meet 共修問答</h2>
  <div class="live2">
    <div class="lcard" id="live-card"><p class="loading" style="color:#fff">讀取中…</p></div>
    <form id="q-form" class="card">
      <b>想問什麼？想聽什麼？</b>
      <p class="small" style="margin:.3em 0 .6em">每週直播時，我會挑大家最想知道的問題回答。</p>
      <label>類型<select name="type"><option>疑難雜症</option><option>想聽的主題</option></select></label>
      <label>內容 <em>*</em><textarea name="text" required maxlength="500" rows="3" placeholder="例如：打坐時一直昏沉怎麼辦？"></textarea></label>
      <label class="chk"><input type="checkbox" name="anon" checked> 匿名顯示</label>
      <button class="btn" type="submit">送出問題</button>
      <p class="small" id="q-msg" style="margin:0"></p>
    </form>
  </div>
  <h3 style="margin-top:26px">大家的問題 <span class="small">（按 🙏 表示你也想知道）</span></h3>
  <div id="q-list" class="qlist"><p class="loading">讀取中…</p></div>
</div></section>
<section class="hallcta"><div class="wrap" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;justify-content:space-between">
  <div><div class="tag">線上共修堂</div><h2 style="margin:0">一個人修行，也可以不孤單</h2><p class="small" style="margin:.4em 0 0">在解脫園寺坐上一個坐墊，和大家一起靜靜用功。</p></div>
  <a class="btn" href="/hall">🪷 進入共修堂</a>
</div></section>
<section><div class="wrap">
  <div class="grid">
    <div class="card"><div class="tag">生命支持</div><h3>給自己一個機會</h3><p>如果你有想不開的念頭，先別急著做任何決定。留言給我，我會親自回覆你。</p><a href="/now">先停一下 →</a></div>
    <div class="card"><div class="tag">修行教學</div><h3>從日常開始的覺性訓練</h3><p>不依賴任何宗教形式，任何人都能做：知道心正在做什麼。</p><a href="/{first['slug']}">從第一篇開始 →</a><br><a href="/know-the-mind">五個小實驗認識心 →</a><br><a href="/faq">打坐新手問答 →</a></div>
    <div class="card"><div class="tag">回饋世間時間</div><h3>一對一修行交流</h3><p>每天一個名額，線上語音約一小時，免費。</p><a href="/one-on-one">了解與申請 →</a></div>
  </div>
</div></section>
<section><div class="wrap narrow" style="text-align:center">
  <blockquote style="text-align:left">修行不是逃避生活，而是讓生活本身成為修行的道場。</blockquote>
  <p class="small">每週六、日上午 10:00（台灣時間）有隆波帕默尊者法談直播（中文同聲翻譯）。<a href="/dhamma">看最新法訊與影片 →</a></p>
</div></section>
''', ld=[{'@type':'WebSite','@id':SITE+'/#site','name':'Victor 只要活著就有希望','alternateName':['Victor 共修','victor.observer'],'url':SITE+'/','inLanguage':'zh-Hant','publisher':PERSON}])

    # 此刻很難受
    page('/now', '此刻很難受', '先停一下，給自己三分鐘。有想不開的念頭時，這裡有專線，也可以留言給 Victor。', f'''
<div class="page-hero warm"><div class="wrap narrow">
  <div class="tag" style="color:#ffe2cc">生命支持</div>
  <h1>先停一下，給自己三分鐘</h1>
  <p>不管你現在在想什麼，都先不用做任何決定。跟著做就好。</p>
</div></div>
<section><div class="wrap">
  <div class="grid">
    <div class="card step"><div class="num">1</div><div><h3>好好深呼吸三次</h3>慢慢吸，慢慢吐。只要知道自己正在呼吸就好。</div></div>
    <div class="card step"><div class="num">2</div><div><h3>想像一個安全的地方</h3>你最放鬆、最安全、最舒服的地方。讓自己在那裡待一下。</div></div>
    <div class="card step"><div class="num">3</div><div><h3>好好喝一杯水</h3>感受水的溫度，感受身體還在這裡。</div></div>
  </div>
  <blockquote>絕望會騙我們，說它是永恆的。但它不是。<br>不管什麼感受，都會過去的。很快會過去的。<br>給自己一個機會，也給我一個機會。</blockquote>
</div></section>
<section><div class="wrap">
  <h2>現在就想找人說話</h2>
  <p>電話那頭是受過訓練的人，24 小時都有人接。你不需要想好要說什麼。</p>
  {HOTLINES}
</div></section>
<section id="contact"><div class="wrap two">
  <div>
    <h2>或者，留言給我</h2>
    <p>有什麼困難，讓你還是有想不開的念頭？什麼都可以說，想到哪寫到哪。</p>
    <div class="card"><b>送出之後</b><p class="small" style="margin:.5em 0 0">・訊息只有我看得到，同時會轉寄到我的信箱。<br>・我會親自看每一則，盡快回覆你。<br>・也可以直接在 Threads 私訊我：<a href="https://www.threads.com/@victor.observer" target="_blank" rel="noopener">@victor.observer</a></p></div>
  </div>
  <div>
    <form data-mail data-kind="now" data-result="r-now">
      {FORM_NOTE}
      {HONEY}
      <label>怎麼稱呼你（可匿名）<input name="稱呼" maxlength="40" placeholder="例如：小雨"></label>
      <label>我要怎麼聯絡你 <em>*</em><input name="聯絡方式" required maxlength="120" placeholder="Email、LINE 或 Threads 帳號，至少一個"></label>
      <label>你現在的狀態
        <select name="目前狀態"><option>想找人聊聊</option><option>有想不開的念頭</option><option>只是想說謝謝</option></select>
      </label>
      <label>想跟我說的話 <em>*</em><textarea name="想說的話" required maxlength="5000" placeholder="什麼都可以，想到哪寫到哪"></textarea></label>
      <button class="btn" type="submit">送出給 Victor</button>
    </form>
    <div class="result" id="r-now" role="status" aria-live="polite"></div>
  </div>
</div></section>
''', '/now')

    # 修行教學列表
    extra = ''.join(f'<a class="item" href="{p}"><div><b>{E(t)}</b><br><small>{E(d)}</small></div><span class="pill">{l}</span></a>' for p, t, d, l in LEARN_EXTRA)
    items = ''.join(f'<a class="item" href="/{a["slug"]}"><div><b>{i:02d}｜{E(a["title"])}</b><br><small>{E(a["summary"])}</small></div><span class="pill">{E(a["level"])}</span></a>' for i, a in enumerate(arts, 1))
    page('/learn', '修行教學', '從日常開始的覺性訓練：日常發展覺性、經行三原則、開悟的盲點、無我與輪迴。', f'''
<div class="page-hero"><div class="wrap narrow">
  <div class="tag" style="color:#ffd9bd">修行教學</div>
  <h1>從日常開始的覺性訓練</h1>
  <p>修行從日常起心動念的覺知開始。建議依序閱讀。</p>
</div></div>
<section><div class="wrap narrow">
  <h2>新手從這裡開始</h2>
  <div class="list">{extra}</div>
  <h2 style="margin-top:30px">Victor 的文章</h2>
  <div class="list">{items}</div>
  <div class="card" style="margin-top:28px"><b>註</b><p class="small" style="margin:.4em 0 0">我所有的分享，都源自於學習隆波帕默尊者。由於我修證水平有限，若有任何錯誤，都是我個人能力有限、解讀的問題。詳細還請直接參考<a href="/dhamma">隆波帕默尊者的教導</a>，更為保險。我只為拋磚引玉，盡一份力。</p></div>
</div></section>
''', '/learn')

    # 各篇文章
    for i, a in enumerate(arts):
        prev = f'<a href="/{arts[i-1]["slug"]}">← {E(arts[i-1]["title"])}</a>' if i else '<span></span>'
        nxt = f'<a href="/{arts[i+1]["slug"]}">{E(arts[i+1]["title"])} →</a>' if i + 1 < len(arts) else '<a href="/one-on-one">想進一步交流？申請一對一 →</a>'
        page(f'/{a["slug"]}', a['title'], a['summary'], f'''
<div class="wrap narrow">
  <article class="post">
    <div class="tag">{i+1:02d}｜{E(a["level"])}</div>
    <h1>{E(a["title"])}</h1>
    <div class="meta"><a href="/about" rel="author">Victor</a>・<time datetime="{E(a["date"])}">{E(a["date"])}</time>・<a href="{E(a["source"])}" target="_blank" rel="noopener">Threads 原文</a></div>
    {render_body(a["body"])}
    {SHARE}
  </article>
  {RELATED}
  <div class="pager">{prev}{nxt}</div>
</div>
''', '/learn', ld=[article_ld(f'/{a["slug"]}', a['title'], a['date'])], date=UPDATED, crumb=[('修行教學','/learn')])

    # 新增教學頁
    for path, title, summary, level in LEARN_EXTRA:
        upd = {'/faq': '2026-12-26'}.get(path, UPDATED)
        if path == '/dedication':
            merit = re.search(r'(<p class="small" style="margin:6px 0 10px;color:#e9d3a8">[先]念.*?Sàdhu！</p>)', pathlib.Path(__file__).read_text(encoding='utf-8'), re.S)[1]
            merit = re.sub(r' style="[^"]*"', '', merit)
            body = '''<p class="lead"><b>迴向，是把自己做的功德分享給一切眾生。</b>下面是滴水功德回向文的精簡版，由我整理原文重點而成，可以在打坐、經行、聞法或早晚課之後念。</p>
<h2>什麼時候念、怎麼念？</h2><ol><li>做完一段練習後，先讓心安定下來。</li><li>依照原文的做法，先念十二遍 na mie dei（大地媽媽）。</li><li>慢慢念下面的迴向文，知道自己正在念；心跑掉了，知道，再回來。</li><li>最後念三聲 Sàdhu（善哉）。</li></ol>
<h2>迴向文全文（精簡版）</h2><div class="card merittext">''' + merit + '''</div>
<h2>時間很短，可以只念一句嗎？</h2><p>可以。例如：「願將今天修行的功德，回向給父母、師長與一切眾生，願大家平安、離苦。」用自己的話，真心說就好。</p>
<p>想邊聽邊念，可以到<a href="/hall">線上共修堂</a>，裡面有迴向文和南傳早晚課影片。</p>'''
        else:
            body = (ROOT / f'content-{path[1:]}.html').read_text(encoding='utf-8')
        page(path, title, summary, f'''
<div class="wrap narrow">
  <article class="post">
    <div class="tag">{level}</div>
    <h1>{E(title)}</h1>
    <div class="meta"><a href="/about" rel="author">Victor</a>・<time datetime="{upd}">{upd}</time></div>
    {body}
    {SHARE}
    <p class="small">以上源自我學習隆波帕默尊者教導的整理，若有錯誤是我個人理解的問題，請以<a href="/dhamma">尊者的法談</a>為準。這裡的內容不能取代醫療與心理專業。</p>
  </article>
  {RELATED}
</div>
''', '/learn', ld=[article_ld(path, title, UPDATED) | {'dateModified': upd}], date=upd, crumb=[('修行教學','/learn')])

    # 一對一
    page('/one-on-one', '一對一修行交流', '回饋世間時間：每天一個名額，線上語音約一小時，免費。', f'''
<div class="page-hero"><div class="wrap narrow">
  <div class="tag" style="color:#ffd9bd">回饋世間時間</div>
  <h1>一對一修行交流</h1>
  <p>每天一個名額，給真的想修行的人。</p>
</div></div>
<section><div class="wrap two">
  <div>
    <h2>方式</h2>
    <p>線上語音通話，約一小時。<br>無經驗也可以。</p>
    <h2>費用</h2>
    <p><b>免費</b><br>等你有能力支援的時候，衡量自身能力去支持任意公益項目。</p>
    <div class="card"><p class="small" style="margin:0">如果你現在是因為很難受、有想不開的念頭，不用填這份表，請直接到 <a href="/now">此刻很難受</a>。</p></div>
  </div>
  <div>
    <form data-mail data-kind="one" data-result="r-one">
      {HONEY}
      <label>怎麼稱呼你 <em>*</em><input name="稱呼" required maxlength="40"></label>
      <label>你的修行目標 <em>*</em><input name="修行目標" required maxlength="300"></label>
      <label>現在的修行方式（無經驗可）<textarea name="現在的修行方式" maxlength="2000" style="min-height:90px"></textarea></label>
      <label>之後每天願意投資的時間 <em>*</em>
        <select name="每天投入時間" required><option value="">請選擇</option><option>15 分鐘以內</option><option>15–30 分鐘</option><option>30–60 分鐘</option><option>1–3 小時</option><option>3 小時以上</option></select>
      </label>
      <label>你有多少決心？<em>*</em><textarea name="決心" required maxlength="2000" style="min-height:90px" placeholder="用自己的話說，你願意堅持多久"></textarea></label>
      <label>通訊聯絡方式 <em>*</em><input name="聯絡方式" required maxlength="120" placeholder="Email、LINE 或 Threads 帳號"></label>
      <button class="btn calm" type="submit">送出申請</button>
    </form>
    <div class="result" id="r-one" role="status" aria-live="polite"></div>
  </div>
</div></section>
''', '/one-on-one')

    # 法訊與影片
    page('/dhamma', '法訊與影片', '隆波帕默尊者法談直播時間、靜慮林最新法訊，以及靜慮林、解脫園的最新開示影片，每小時自動更新。', '''
<div class="page-hero"><div class="wrap narrow">
  <div class="tag" style="color:#ffd9bd">隆波帕默尊者體系</div>
  <h1>法訊與影片</h1>
  <p>直接從靜慮林、解脫園的官方頻道自動更新。</p>
  <p class="a2hs" style="margin-top:16px"><a class="btn" href="/app" data-install>📲 加到桌面，隨時打開</a></p>
</div></div>
<div id="feed">
<section><div class="wrap">
  <h2>法談直播</h2>
  <div class="card" style="margin-bottom:18px"><b>隆波帕默尊者法談直播（中文同聲翻譯）</b><br>每週六、日 上午 10:00–11:00（台灣時間）<br><span class="small">直播平台：<a href="https://www.youtube.com/@ShiNeLing" target="_blank" rel="noopener">靜慮林 YouTube</a>・<a href="https://www.youtube.com/@JieTuoYuan" target="_blank" rel="noopener">解脫園 YouTube</a></span></div>
  <h3 id="guide">每月線上禪修指導（開放報名）</h3>
  <div class="card" style="margin-bottom:18px">
    <p style="margin:0 0 10px">由隆波帕默尊者指定的指導老師，用 Zoom 一對一指導禪修，每月錄取十位學員。</p>
    <p id="guide-status" class="gstat">報名時間：每月 22 日中午 12:00 – 25 日中午 12:00</p>
    <div class="events" id="guide-list" style="margin:12px 0"></div>
    <p style="margin:0 0 4px"><b>報名資格</b></p>
    <ul style="margin:0 0 12px;padding-left:22px"><li>持守五戒</li><li>完整聽完或看完至少一屆「泰國四念處禪修課程」（<a href="https://www.shineling.org/dhamma-audio/" target="_blank" rel="noopener">音頻</a>・<a href="https://www.shineling.org/dhamma-video/" target="_blank" rel="noopener">視頻</a>）</li></ul>
    <a class="btn" id="guide-btn" href="https://hk.mikecrm.com/1yHFtpZ" target="_blank" rel="noopener">前往官方報名表</a>
    <p class="small" style="margin:12px 0 0">每月 22 日中午開放、25 日截止，新老學員都可以報名，錄取後由官方法工聯繫。詳情以<a href="https://www.shineling.org/events/interview/" target="_blank" rel="noopener">靜慮林官方頁面</a>為準。</p>
  </div>
  <h3>南傳早晚課</h3>
  <div class="card" style="margin-bottom:18px;padding:0;overflow:hidden"><div style="position:relative;padding-top:56.25%"><iframe src="https://www.youtube-nocookie.com/embed/pvRi_herFI8" title="南傳早晚課" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div><div style="padding:12px 16px" class="small">早晚課可以跟著影片一起念誦。影片來源：台灣四念處學會・<a href="https://www.youtube.com/watch?v=pvRi_herFI8" target="_blank" rel="noopener">在 YouTube 開啟 →</a></div></div>
  <h3>近期法訊</h3>
  <div class="events" id="events"><p class="loading">讀取中…</p></div>
  <p class="small" style="margin-top:12px">來源：<a href="https://www.shineling.org/upcoming-event/" target="_blank" rel="noopener">靜慮林法行曆</a>，每小時自動更新。</p>
</div></section>
<section><div class="wrap">
  <h2>靜慮林 最新影片</h2>
  <div class="videos" id="v-snl"><p class="loading">讀取中…</p></div>
  <p class="small"><a href="https://www.youtube.com/@ShiNeLing" target="_blank" rel="noopener">前往 靜慮林 Shi Ne Ling Monastery 頻道 →</a></p>
</div></section>
<section><div class="wrap">
  <h2>解脫園 最新影片</h2>
  <div class="videos" id="v-jty"><p class="loading">讀取中…</p></div>
  <p class="small"><a href="https://www.youtube.com/@JieTuoYuan" target="_blank" rel="noopener">前往 解脫園 Jie Tuo Yuan 頻道 →</a></p>
</div></section>
<section><div class="wrap">
  <h2>更多官方資源</h2>
  <div class="grid">
    <a class="card" href="https://www.shineling.org/" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><h3>靜慮林官網</h3><p class="small">影視廳、法音泉、法文庫：隆波帕默尊者及指定導師的法談與文字。</p></a>
    <a class="card" href="/wallpaper" style="text-decoration:none;color:inherit"><h3>📱 修行手機桌布</h3><p class="small">免費下載修行桌布，以及靜慮林官方的尊者法語桌布。</p></a>
    <a class="card" href="https://www.shineling.org/biography/" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><h3>師承錄</h3><p class="small">隆波帕默尊者生平，以及為華人學員指定的指導老師。</p></a>
    <a class="card" href="https://www.youtube.com/@JieTuoYuan" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><h3>解脫園 YouTube</h3><p class="small">隆波帕默尊者中文弘法基金會：法談、禪修營開示（中文同聲翻譯）。</p></a>
  </div>
</div></section>
</div>
''', '/dhamma')

    # 手機桌布
    WP = [('夜裡的蓮花','跑掉了，知道，就是在修。'),('黎明','只要活著，就還有希望。'),('菩提葉','修行，是看見自己的身心，不是控制它。'),
          ('呼吸','吸氣，知道。吐氣，知道。'),('月下經行','一步一步，再一小步。'),('晨水','剛剛那一下，你在。')]
    cards = ''.join(f'<figure class="wp"><a href="/wallpaper-{i}.jpg" target="_blank" rel="noopener"><img loading="lazy" src="/wallpaper-{i}s.jpg" width="360" height="780" alt="桌布「{n}」：{q}"></a><figcaption>{n}</figcaption><button class="btn" data-wp="{i}" data-name="{n}">⬇ 儲存</button></figure>' for i,(n,q) in enumerate(WP,1))
    offi = ''.join(f'<a href="https://www.shineling.org/wp-content/uploads/2021/03/HP{i}.jpg" target="_blank" rel="noopener">{i}</a>' for i in range(1,19))
    page('/wallpaper', '修行手機桌布', '每次打開手機，就提醒自己醒過來一次。免費下載修行桌布，以及靜慮林官方的隆波帕默尊者法語桌布。', '''
<div class="page-hero"><div class="wrap narrow">
  <div class="tag" style="color:#ffd9bd">把手機變成提醒</div>
  <h1>修行手機桌布</h1>
  <p>每次打開手機，就提醒自己：現在，心在哪裡？</p>
</div></div>
<section><div class="wrap">
  <h2>Victor 修行桌布</h2>
  <p class="small">免費使用。上方留白給時間，文字不會被擋住。</p>
  <div class="wps">''' + cards + '''</div>
  <p id="wp-tip" class="gstat" hidden></p>
</div></section>
<section><div class="wrap">
  <h2>隆波帕默尊者法語桌布（官方）</h2>
  <div class="card"><p style="margin:0 0 10px">由<b>靜慮林</b>提供、禪窗製作，共 18 張，金色底配上尊者的法語。點號碼會打開官方原圖，長按圖片就能儲存。</p>
  <div class="wpnums">''' + offi + '''</div>
  <p style="margin:14px 0 0"><a class="btn calm" href="https://www.shineling.org/quotes-phone-screensaver/" target="_blank" rel="noopener">到靜慮林官方頁面看全部</a></p>
  <p class="small" style="margin:10px 0 0">圖片版權屬於靜慮林與製作者，這裡只提供官方連結。</p></div>
</div></section>
<section><div class="wrap">
  <h2>怎麼設成桌布</h2>
  <div class="two">
  <div class="card"><h3>iPhone</h3><ol><li>按「儲存」→ 選「<b>儲存影像</b>」</li><li>打開「照片」，點那張圖</li><li>點左下角「分享」→「<b>用作背景圖片</b>」</li><li>點「加入」</li></ol></div>
  <div class="card"><h3>Android</h3><ol><li>按「儲存」，圖片會下載到手機</li><li>打開「相簿」或「檔案」，點那張圖</li><li>點「⋮」或「更多」→「<b>設為桌布</b>」</li><li>選鎖定畫面或主畫面</li></ol></div>
  </div>
  <p class="small">手機不允許網站直接更換桌布，所以最後一步要自己按。</p>
</div></section>
''')

    # 加到桌面
    page('/app', '加到手機／電腦桌面', '把網站加到手機或電腦桌面，像 App 一樣點一下就打開，不用下載。', '''
<section><div class="wrap narrow">
  <div style="text-align:center"><img src="/icon-192.png" width="96" height="96" alt="Victor 共修圖示" style="display:block;margin:0 auto">
  <h1 style="margin:10px 0 6px">加到桌面</h1>
  <p>像 App 一樣點一下就打開「法訊與影片」。<br>免費、不用到商店下載，內容永遠是最新的。</p>
  <p id="app-done" class="gstat on" hidden>✅ 你現在就是從桌面版打開的</p>
  <p><button class="btn" data-install id="app-go" hidden>📲 一鍵加到桌面</button></p></div>
  <p id="app-inapp" class="gstat" hidden>⚠️ 你正在 App 內建的瀏覽器裡（例如 Threads、LINE、Instagram），這裡沒辦法加到桌面。請點右上角或右下角的「⋯」，選「在瀏覽器中打開」，再照下面的步驟做。</p>
  <div class="card appstep" data-os="ios"><h3>iPhone／iPad</h3><ol><li>用 <b>Safari</b> 打開這個網站</li><li>點「分享」按鈕（方框加向上箭頭；找不到就先點「⋯」）</li><li>往下找到「<b>加入主畫面</b>」</li><li>點右上角「<b>加入</b>」</li></ol></div>
  <div class="card appstep" data-os="android"><h3>Android 手機</h3><ol><li>用 <b>Chrome</b> 打開這個網站</li><li>點右上角「<b>⋮</b>」</li><li>點「<b>加到主畫面</b>」或「<b>安裝應用程式</b>」</li><li>點「<b>安裝</b>」</li></ol></div>
  <div class="card appstep" data-os="pc"><h3>電腦（Windows／Mac）</h3><ol><li>用 <b>Chrome</b> 或 <b>Edge</b> 打開這個網站</li><li>點網址列右邊的「<b>安裝</b>」圖示（螢幕加向下箭頭）</li><li>點「<b>安裝</b>」，就會變成獨立視窗</li><li>Mac 的 Safari：上方選單「檔案」→「<b>加入 Dock</b>」</li></ol></div>
  <p class="small">之後網站更新時，桌面版會自動是最新的，不用重新安裝。想移除時，像一般 App 一樣刪除就好。</p>
</div></section>
''')

    # 關於
    page('/about', '關於我', 'Victor｜Observer：分享真正的修行，也持續進行免費的生命支持與公益協助。', '''
<div class="page-hero"><div class="wrap narrow">
  <div class="tag" style="color:#ffd9bd">關於我</div>
  <h1>Victor｜Observer</h1>
  <p>看見自己，理解生命。</p>
</div></div>
<section><div class="wrap narrow">
  <p>分享真正的修行：覺察習氣、破解修行盲點、因果與輪迴、解脫之道。</p>
  <p>提供一對一修行交流與指導，也持續進行免費的生命支持與公益協助。</p>
  <blockquote>能救一個是一個。不要放棄生命，只要活著，就還有希望。</blockquote>
  <p>每次講完真實的方法，都會耗費大量的心力，有氣力放盡的感覺。但很值得，我會繼續做下去。</p>
  <div class="card">
    <b>聲明</b>
    <p class="small" style="margin:.4em 0 0">我所有的分享，都源自於學習<a href="/dhamma">隆波帕默尊者</a>。由於我修證水平有限，若有任何錯誤，都是我個人能力有限、解讀的問題。<br>
    我不是醫師或心理師，這裡的陪伴不能取代醫療與心理專業。需要專業協助時，請找身心科，或撥打安心專線 1925。</p>
  </div>
  <p style="margin-top:24px"><a class="btn" href="/now#contact">聯絡我</a>　<a href="https://www.threads.com/@victor.observer" target="_blank" rel="noopener">Threads @victor.observer</a></p>
</div></section>
''', '/about', ld=[{'@type':'ProfilePage','url':SITE+'/about','mainEntity':PERSON}])



    page('/hall', '線上共修堂', '在解脫園寺的線上共修堂，和大家一起靜坐、經行、互相鼓勵。', '''
<h1 class="sr">線上共修堂</h1>
<div id="hall" class="hall">
  <div class="hstage">
    <canvas id="hcv" width="1296" height="816" aria-label="解脫園寺共修堂"></canvas>
    <div class="hhud"><span class="hpill">🪷 線上共修堂・解脫園寺</span><span class="hpill">🧘 此刻 <b id="h-count">0</b> 人共修</span><span class="hpill">今日共修 <b id="h-today">0</b> 分鐘</span><a class="hpill alpill" id="h-merit">🙏 迴向文</a><a class="hpill alpill" id="h-chant">📿 早晚課</a><a class="hpill alpill" id="h-alarm" hidden></a></div>
    <button class="hpick" id="h-pick" hidden>👆 點地板任一處，就會在那裡和你現在的位置之間來回經行　✕ 取消</button>
    <div class="sitbar" id="sitbar"><span>讀取中…</span></div>
  </div>
  <div class="hside">
    <div class="htabs"><a data-tab="chat" class="on">🌏 世界頻道</a><a data-tab="dm" id="t-dm">💬 私訊</a><a data-tab="fr">👥 好友</a><a data-tab="al" id="t-al">⏰ 鬧鐘</a></div>
    <div class="hpane" id="p-chat">
      <div class="hrules">共修守則：彼此尊重、不批評他人修行、不談政治與商業。<a href="/now">此刻很難受？</a></div>
      <div class="hchat" id="h-chat"></div>
      <form id="h-form" class="hform"><input id="h-input" maxlength="300" placeholder="說點什麼…"><button class="hbtn">送出</button></form>
    </div>
    <div class="hpane" id="p-dm" hidden></div>
    <div class="hpane" id="p-fr" hidden></div>
    <div class="hpane" id="p-al" hidden>
      <div id="al-inv"></div>
      <div class="alsec" id="al-team"></div>
      <div class="alsec" id="al-now"></div>
      <form class="alsec" id="al-form" autocomplete="off">
        <div class="allab">多久後叫醒</div>
        <div class="alchips" id="al-mins"><a data-m="10">10 分</a><a data-m="15">15 分</a><a data-m="20" class="on">20 分</a><a data-m="30">30 分</a><a data-m="45">45 分</a><a data-m="60">60 分</a></div>
        <div class="alrow"><span class="small">或指定時間</span><input type="time" id="al-time"></div>
        <div class="allab">鈴聲</div>
        <div class="alrow"><select id="al-sound"><option value="bowl">頌缽</option><option value="bell">寺鐘</option><option value="gong">鑼</option><option value="drum">鼓（三聲）</option><option value="muyu">木魚</option><option value="qing">引磬</option><option value="chime">風鈴</option></select><button type="button" class="hbtn ghost" id="al-try">▶ 試聽</button></div>
        <div class="allab">按停止前，重複響</div>
        <div class="alrow"><select id="al-rep"><option value="0">只響一次</option><option value="10">每 10 秒</option><option value="15">每 15 秒</option><option value="20" selected>每 20 秒</option><option value="30">每 30 秒</option><option value="60">每 60 秒</option></select></div>
        <div class="allab">備註（大家都看得到）</div>
        <div class="alrow"><input id="al-label" maxlength="30" placeholder="例如：下座經行"></div>
        <button class="hbtn" id="al-set" style="margin-top:10px;width:100%">⏰ 設定鬧鐘</button>
      </form>
      <div class="alsec" id="al-member" hidden></div>
      <div class="alsec"><div class="allab">我的音量</div><div class="alrow"><input type="range" id="al-vol" min="0" max="100" value="80"><button type="button" class="hbtn ghost" id="al-unlock" hidden>🔈 啟用鈴聲</button></div>
      <p class="small" style="margin:8px 0 0">要聽到鈴聲，共修堂頁面要開著（可以切到別的分頁）。手機鎖住畫面或關掉瀏覽器時不會響。</p></div>
    </div>
  </div>
  <div class="hmenu" id="h-menu"></div>
  <div class="hmodal" id="h-teach"><div class="hcard dark"><div style="display:flex;justify-content:space-between"><b style="color:#ffd84d;font-size:17px">🙏 隆波尊者</b><a href="#" class="close" style="color:#ffe9a8">✕</a></div><div class="tabs2"></div><div class="tbody"></div><button class="hbtn close" style="margin-top:12px">合十 🙏</button></div></div>
  <div class="hmodal" id="h-crisis"><div class="hcard">
    <h3 style="margin-top:0">謝謝你說出來。</h3>
    <p>如果你此刻很難受、有傷害自己的念頭，請先打電話，電話那頭有人 24 小時在：</p>
    <p><a class="btn" href="tel:1925">安心專線 1925</a> <a class="btn calm" href="tel:1995">生命線 1995</a> <a class="btn" style="background:#b3261e" href="tel:119">緊急 119</a></p>
    <p class="small">你也可以到 <a href="/now">此刻很難受</a> 留言給 Victor。這個視窗只有你看得到。</p>
    <button class="hbtn close">我知道了</button>
  </div></div>
  <div class="hmodal" id="h-meritm"><div class="hcard dark merit"><div style="display:flex;justify-content:space-between;align-items:center"><b style="color:#ffd84d;font-size:17px">🙏 滴水功德回向文</b><a href="#" class="close" style="color:#ffe9a8">✕</a></div>
<p class="small" style="margin:6px 0 10px;color:#e9d3a8">先念十二遍 na mie dei（大地媽媽）</p>
<p>我從生生世世直到今生此刻，所累積的一切功德，無論持戒、修行、佈施、聞法，現在彙集一處，供養一切佛陀、獨覺佛、法與聖僧，供養四雙八輩聖者、諸菩薩與護法龍天。</p>
<p>供養隆波帕默尊者與教導正法的聖者老師們。特別供養我的師父，祈願師父法體安康、長久住世，為世間的利益繼續引導眾生。</p>
<p>願將功德回向給守護佛法的天神與人們，回向給生生世世的父母、師長、親友，以及所有幫助過我的人。</p>
<p>祈請大地媽媽，將我過去生飄散在外的功德帶回給我，作為修行的資本，讓我在世間與法上都能繼續進步。若過去的不善業讓我偏離正見，願這些功德幫助我做出正確的決定，不離開通往道果與涅槃的正道。</p>
<p>對於我曾以身口意傷害過的眾生，我真心懺悔，請接受我的懺悔，並分享我的善行。對於傷害過我的人，我也寬恕他們。願我們彼此原諒，不再結怨，我的每一份功德，你們都有份。</p>
<p>願功德回向給四惡道的眾生，願他們隨喜，得到與我同等的快樂。祈請大地媽媽將功德轉告我已往生的親人，願他們離苦得樂。願三界六道一切眾生都能分享這份功德，受苦的遠離痛苦，快樂的更加快樂。</p>
<p>願我平安、平靜、健康，善自珍重。願一切眾生遠離傷害與仇恨，幸福吉祥，直至涅槃。</p>
<p>在輪迴結束之前，願我生生世世都生在有佛法的地方，值遇善知識。願我與一切眾生早日照見身心的實相。</p>
<p style="text-align:center;font-weight:700;color:#ffd84d">Sàdhu！Sàdhu！Sàdhu！</p>
<button class="hbtn close" style="margin-top:8px;width:100%">合十 🙏</button></div></div>
  <div class="hmodal" id="h-chantm"><div class="hcard dark" style="max-width:720px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="color:#ffd84d;font-size:17px">📿 南傳早晚課</b><a href="#" class="close" style="color:#ffe9a8">✕</a></div>
<div style="position:relative;padding-top:56.25%;border-radius:10px;overflow:hidden;background:#000"><iframe id="chant-frame" title="南傳早晚課" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div>
<p class="small" style="margin:8px 0 0;color:#e9d3a8">可以留在共修堂跟著念誦。影片來源：台灣四念處學會・<a href="https://www.youtube.com/watch?v=pvRi_herFI8" target="_blank" rel="noopener">在 YouTube 開啟 ↗</a></p></div></div>
  <div class="hmodal" id="h-ring"><div class="hcard dark" style="text-align:center">
    <div class="ringbell">🔔</div>
    <h3 style="color:#ffd84d;margin:6px 0">時間到了</h3>
    <p id="ring-label" style="font-size:17px;margin:4px 0"></p>
    <p class="small" id="ring-who" style="color:#e9d3a8"></p>
    <p id="ring-tap" hidden><button class="hbtn" id="ring-play">🔈 點這裡播放鈴聲</button></p>
    <button class="hbtn" id="ring-stop" style="font-size:18px;padding:12px 32px;margin-top:6px">停止 🙏</button>
  </div></div>
  <div id="h-toast" class="toast"></div>
</div>
<section><div class="wrap narrow">
  <h2>線上共修堂怎麼用？</h2>
  <p>這是免費的線上打坐、經行空間。場景是泰國解脫園寺的大殿，大家各自坐上一個坐墊，一起用功。</p>
  <ol><li>用 Google 帳號<a href="/login">登入</a>，其他人只會看到你的暱稱。</li><li>點一個空的坐墊入座，計時就開始。</li><li>按 1 頂禮、2 打坐、3 經行；經行時點地板，決定來回的方向。</li><li>可以設鬧鐘、和朋友組隊，時間到一起響。</li><li>按「起座」結束，再寫下今天的修行日記。</li></ol>
  <p>第一次修行？先看<a href="/know-the-mind">心是什麼</a>和<a href="/faq">新手常見問題</a>。</p>
</div></section>
''', '/hall', extra_js=f'<script src="/journal.js?v={VER}" defer></script><script src="/hall.js?v={VER}" defer></script>')

    page('/u', '會員個人頁', '線上共修堂的會員個人頁', '''
<section><div class="wrap narrow">
  <div id="uprof"><p class="loading">讀取中…</p></div>
  <div id="uedit" hidden></div>
  <div id="toast" class="toast"></div>
</div></section>
''', '/hall', extra_js=f'<script src="/journal.js?v={VER}" defer></script><script src="/u.js?v={VER}" defer></script>', noindex=True)

    page('/talks', '每日法談', '每天一場靜慮林的隆波帕默尊者法談：先看重點，再決定要不要看完整影片。', '''
<section class="tk"><div class="wrap narrow" id="talks"><p class="loading">載入中…</p></div><div id="toast" class="toast"></div></section>
''', '/talks', extra_js=f'<script src="/talks.js?v={VER}" defer></script>', noindex=True)

    page('/login', '登入', '登入 Victor 網站帳號', '''
<section><div class="wrap narrow" style="text-align:center">
  <h1>登入</h1>
  <p class="small">使用 Google 帳號登入。<br>需要幫助或想留言，<b>不需要登入</b>，直接到 <a href="/now">此刻很難受</a> 就可以。</p>
  <div id="login-box" style="display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:20px"><div id="gbtn"></div></div>
  <p class="small" style="margin-top:24px">登入只會取得你的名字、Email 與大頭貼，用來辨識帳號。詳見<a href="/privacy">隱私權政策</a>。</p>
</div></section>
''', noindex=True)

    page('/gm', 'GM 面板', 'GM 面板', '''
<section id="gm"><div class="wrap">
  <h1>GM 面板</h1>
  <div id="gm-gate"><p class="loading">確認登入中…</p></div>
  <div id="gm-app" hidden>
    <div class="gm-tabs"><button class="on" data-pane="p-news">公告與活動（<span id="n-count">0</span>）</button><button data-pane="p-talks">每日法談</button><button data-pane="p-msg">留言／申請（<span id="m-count">-</span>）</button><button data-pane="p-live">直播設定</button><button data-pane="p-q">問題（<span id="q-count">-</span>）</button><button data-pane="p-rep">檢舉／危機（<span id="r-count">-</span>）</button><button data-pane="p-users">會員（<span id="u-count">-</span>）</button><a href="/" target="_blank" rel="noopener">看首頁 ↗</a></div>
    <div class="gm-pane" id="p-news">
      <form id="n-form" class="card">
        <h3 id="n-form-title">新增公告／活動</h3>
        <input type="hidden" name="id">
        <div class="gm-grid">
          <label>類型<select name="type"><option>活動</option><option>宣傳</option><option>公告</option></select></label>
          <label>活動時間（選填，台灣時間）<input type="datetime-local" name="eventAt"></label>
        </div>
        <label>標題 <em>*</em><input name="title" required maxlength="80" placeholder="例如：12/28 線上修行分享會"></label>
        <label>內容<textarea name="body" maxlength="1500" placeholder="活動說明、報名方式…"></textarea></label>
        <div class="gm-grid">
          <label>連結（選填）<input name="link" type="url" placeholder="https://…"></label>
          <label>按鈕文字（選填）<input name="linkText" maxlength="30" placeholder="例如：立即報名"></label>
          <label>開始顯示（選填）<input type="datetime-local" name="showFrom"></label>
          <label>停止顯示（選填）<input type="datetime-local" name="showUntil"></label>
        </div>
        <div class="gm-checks"><label class="chk"><input type="checkbox" name="pinned"> 📌 置頂</label><label class="chk"><input type="checkbox" name="visible" checked> 顯示在首頁</label></div>
        <div style="display:flex;gap:10px"><button class="btn" type="submit">儲存</button><a href="#" id="n-cancel" class="btn calm" hidden>取消編輯</a></div>
      </form>
      <div id="n-list" class="gm-list"></div>
    </div>
    <div class="gm-pane tk" id="p-talks" hidden></div>
    <div class="gm-pane" id="p-msg" hidden><p class="small">「此刻很難受」留言與「一對一交流」申請。⚠ 標記是對方選了「有想不開的念頭」或內容有危機字詞。</p><div id="m-list" class="gm-list"></div></div>
    <div class="gm-pane" id="p-live" hidden>
      <form id="l-form" class="card">
        <h3>每週 Google Meet 直播</h3>
        <div class="gm-grid">
          <label>星期<select name="weekday"><option value="0">日</option><option value="1">一</option><option value="2">二</option><option value="3">三</option><option value="4">四</option><option value="5">五</option><option value="6">六</option></select></label>
          <label>開始時間（台灣時間）<input type="time" name="time" value="20:30"></label>
          <label>長度（分鐘）<input type="number" name="duration" min="15" max="240" value="60"></label>
          <label>本週暫停（選填，填那天日期）<input type="date" name="skip"></label>
        </div>
        <label>Google Meet 連結<input name="meet" type="url" placeholder="https://meet.google.com/xxx-xxxx-xxx"></label>
        <label>本週主題（選填）<input name="topic" maxlength="80"></label>
        <label>備註（選填）<input name="note" maxlength="300" placeholder="例如：歡迎帶著問題來"></label>
        <div class="gm-checks"><label class="chk"><input type="checkbox" name="enabled" checked> 在首頁顯示</label></div>
        <button class="btn" type="submit">儲存</button>
      </form>
    </div>
    <div class="gm-pane" id="p-q" hidden><div id="q-glist" class="gm-list"></div></div>
    <div class="gm-pane" id="p-rep" hidden><p class="small">「危機」是系統偵測到有人在聊天、私訊、狀態或問題裡寫到想不開的字詞，對方已經自動看到求助專線。建議你主動私訊關心。</p><div id="r-list" class="gm-list"></div></div>
    <div class="gm-pane" id="p-users" hidden><div id="u-list" class="gm-list"></div></div>
  </div>
  <div id="toast" class="toast"></div>
</div></section>
''', extra_js=f'<script src="/gm.js?v={VER}" defer></script><script src="/gm-talks.js?v={VER}" defer></script>', noindex=True)


    page('/privacy', '隱私權政策', 'Victor 只要活著就有希望 網站的隱私權政策', '''
<section><div class="wrap narrow">
  <h1>隱私權政策</h1>
  <p class="small">最後更新：2026 年 12 月 31 日</p>
  <h3>留言與申請表單</h3>
  <p>你在「此刻很難受」或「一對一修行交流」填寫的內容，會存放在網站的資料庫，只有網站管理者（Victor）看得到，並透過 Cloudflare 的寄信服務通知到 lulofriend@gmail.com。你可以不留真實姓名。</p>
  <h3>帳號登入</h3>
  <p>登入是選擇性的，求助專線、留言與修行教學都不需要登入；「每日法談」需要登入才能閱讀。若你使用 Google 帳號登入，我們只會取得你的名字、Email 與大頭貼，用來辨識帳號與記錄登入時間；在共修堂只會顯示你自己設定的暱稱。這些資料不會用於行銷，也不會提供給第三方。</p>\n  <h3>共修堂、聊天與私訊</h3>\n  <p>你在共修堂的狀態、世界頻道訊息、私訊、個人頁與提問，會存放在網站資料庫。為了保護大家的安全，管理者可以刪除違規訊息、處理檢舉；當訊息中出現可能有自身安全危險的字詞時，系統會提醒你求助專線，並通知管理者關心。</p>\n  <h3>修行日記</h3>\n  <p>修行日記預設只有你自己看得到，網站不會把它顯示給其他會員，管理面板也看不到；即使私人日記裡出現可能有安全危險的字詞，系統也只會在你自己的畫面提醒求助專線，不會通知管理者。若你把日記設為公開，其他會員點你的人物或個人頁就能閱讀，這時若出現危險字詞，會和聊天一樣通知管理者關心。你可以隨時改回只有自己、或刪除任何一天的日記。</p>
  <h3>Cookie</h3>
  <p>登入後，網站會設定一個登入用的 Cookie，讓你不用每頁重新登入。網站沒有使用廣告或追蹤 Cookie。</p>
  <h3>外部內容</h3>
  <p>「法訊與影片」頁會顯示靜慮林、解脫園的公開活動與 YouTube 影片縮圖，點開影片時會前往 YouTube，並適用 YouTube 的隱私權政策。</p>
  <h3>查詢或刪除你的資料</h3>
  <p>如果你想查詢或刪除你的帳號資料，請寫信到 <a href="mailto:lulofriend@gmail.com">lulofriend@gmail.com</a>，我會在收到後處理。</p>
</div></section>
''')

    page('/404', '找不到頁面', '找不到頁面', '''
<section><div class="wrap narrow" style="text-align:center">
  <h1>這一頁不見了</h1>
  <p>但你還在這裡，這才是最重要的。</p>
  <p><a class="btn" href="/">回首頁</a></p>
</div></section>
''')

if __name__ == '__main__':
    build()
    SITEMAP.append(('/class', UPDATED))
    SITEMAP.append(('/class2', '2026-12-26'))
    (ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'  <url><loc>{SITE}{p}</loc><lastmod>{d}</lastmod></url>\n' for p, d in SITEMAP) + '</urlset>\n', encoding='utf-8')
    posts = [(p, t, d, UPDATED) for p, t, d, _ in LEARN_EXTRA] + [('/' + a['slug'], a['title'], a['summary'], a['date']) for a in load_articles()]
    from datetime import datetime
    from email.utils import format_datetime
    from datetime import timezone, timedelta
    rfc = lambda d: format_datetime(datetime.strptime(d, '%Y-%m-%d').replace(tzinfo=timezone(timedelta(hours=8))))
    posts.sort(key=lambda x: x[3], reverse=True)
    (ROOT / 'feed.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Victor 修行教學</title><link>' + SITE + '</link><description>源自學習隆波帕默尊者的覺性修行教學</description><language>zh-Hant</language>' + ''.join(f'<item><title>{E(t)}</title><link>{SITE}{p}</link><guid>{SITE}{p}</guid><description>{E(d)}</description><pubDate>{rfc(dt)}</pubDate></item>' for p, t, d, dt in posts) + '</channel></rss>\n', encoding='utf-8')
    print('done')
