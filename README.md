# Victor｜只要活著，就還有希望

網站：https://victor-observer.pages.dev

- 文章原稿：article-*.txt；改完執行 python3 gen.py 重新產生頁面
- _worker.js：/api/feed 每小時自動抓靜慮林法行曆與兩個 YouTube 頻道
- 表單存進資料庫，再由 victor-talks 引擎用 Cloudflare Email 寄通知到 lulofriend@gmail.com（寄件網域 haohaolucky.org.uk）
- 帳號登入（Google）與 GM 面板：/login、/gm（GM：lulofriend@gmail.com），資料存在 Cloudflare KV（綁定名稱 DB）
- 每日法談：talks.js（頁面）、gm-talks.js（GM 分頁）；自動處理的後台在 engine/（Cloudflare Worker：victor-talks），以 Service binding `TALKS` 連接
