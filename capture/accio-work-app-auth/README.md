# Accio Work app — authenticated capture

Source: Firecrawl `/v2/scrape` of the five `/work/app` routes using the account owner's
browser session (cookies supplied by the owner, never written to disk or the repo).

| File | Route | Markdown | HTML |
| --- | --- | --- | --- |
| `app.json` | `/work/app` | 13 435 B | 144 476 B |
| `agents.json` | `/work/app/agents` | 14 116 B | 103 348 B |
| `plugins.json` | `/work/app/plugins` | 15 046 B | 97 111 B |
| `design.json` | `/work/app/design` | 23 228 B | 248 149 B |
| `channels.json` | `/work/app/channels` | 11 977 B | 99 663 B |

What the logged-in pages contain (used to fill the clone):

- `plugins` — 12 installed plugins: AAS + Composio Stack, Notion, Cloudflare, GitHub, Accio 采购工具箱, AI建站, 多渠道谈单专家, 文档, 演示文稿, 电商运营工具箱, 社媒运营, 表格.
- `channels` — 6 channels: 钉钉, 微信, 飞书, 企业微信, Telegram, Discord.
- `design` — 65 video templates grouped under 商品视频 (圣诞工厂视频, 产品宣传视频, 色卡换装视频 …).
- `agents` — the 专家 roster behind the agent switcher.
