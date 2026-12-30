# 每日法談引擎（victor-talks）

victor-observer 網站「每日法談」的後台。每天自動挑一集靜慮林官方 Podcast，用 Cloudflare Workers AI 轉成文字、整理重點，並找出對應的 YouTube 影片。

- 沒有公開網址，只有 victor-observer 能透過 Service binding（變數名稱 `TALKS`）呼叫
- 不需要任何金鑰；資料存在 Durable Object 裡
- 每天開始時間、是否寄信、全文開放範圍，都在網站 GM 面板的「每日法談」分頁設定
