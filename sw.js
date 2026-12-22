// 桌面版用：平常一律抓網站最新內容（不快取），只有斷網時顯示離線頁與求助專線
const OFFLINE = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>目前沒有網路</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f7f2ec;color:#22324a;font-family:system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;text-align:center;line-height:1.8;padding:24px;box-sizing:border-box}a{display:block;margin:10px auto;max-width:300px;padding:12px;border-radius:12px;background:#22324a;color:#fff;text-decoration:none;font-weight:700}button{font:inherit;padding:10px 24px;border-radius:99px;border:1px solid #22324a;background:none;color:inherit;margin-top:14px}</style></head>
<body><div><h1>目前沒有網路</h1><p>先慢慢吐一口氣。<br>連上網路後再試一次就好。</p><p><b>此刻撐不住？電話不用網路也能打：</b></p><a href="tel:1925">安心專線 1925（24h）</a><a href="tel:1995">生命線 1995（24h）</a><a href="tel:119">緊急 119</a><button onclick="location.reload()">重新整理</button></div></body></html>`;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
