# 🏘️ Agent 小鎮

九位 AI 苦力居民住在 3D 小鎮裡真幹活：任務板派下去，真的有模型接單執行、成果寫回卡片。

**▶️ Demo：https://agent-town.vivkersatin.dpdns.org**（公開看，派任務需 Google 登入核准＋人機驗證；舊版 2D 在 `/classic`）

![Agent 小鎮 Blender 渲染](docs/town-preview.png)

## 這是什麼

一個「看得見 AI 在幹嘛」的小鎮。居民不是裝飾：

- **九位居民**：小妹（總經理）、ChatGPT、Gemini、Claude、DeepSeek、NVIDIA Qwen、Cloudflare、Groq、Oracle E2，各有像素形象、專長與 XP
- **真執行任務板**：CRUD 任務卡，依專長派給真模型（寫程式→Claude/Antigravity、生圖→ChatGPT、文案→DeepSeek、分類→Gemini），進度與成果（含成果圖下載）寫回卡片
- **Oracle E2 常駐巡邏**：免費雲端 VM 每 10 分鐘撿任務派 Antigravity 執行，紅燈任務（付款／刪除／登入）自動退回等老闆拍板
- **3D 門面**：Blender 自製模型（9 棟建築）＋ Three.js 黃昏場景，NPC 像素居民在廣場走動、點建築出面板派任務，手機／電腦都能拖曳旋轉縮放
- **活動日誌**：誰接了什麼、做了什麼，全部留痕可篩選

![九位居民像素形象](docs/characters.png)

## 架構

```
GitHub（版控） ──push──▶ GitHub Actions（CI 測試 → CD 部署 → 內容驗證）
                              │
                              ▼
                    Cloudflare Workers + D1（網站本體）
                              │
        Oracle E2（免費 VM）──┘ 每 10 分鐘巡邏派工給免費模型
```

- GitHub 只做版控與 CI/CD，網站全跑在 Cloudflare Workers
- CI：語法檢查＋單元測試；CD：Wrangler 部署，部署後 curl 驗證內容關鍵字
- 寫入保護：Google 登入白名單＋Cloudflare Turnstile 人機驗證；密鑰全放 GitHub Secrets／Worker Secrets，不進 repo

## 技術棧

Cloudflare Workers · D1 · Turnstile · Three.js · Blender（Python 腳本建模）· GitHub Actions · Oracle Cloud Always Free (E2) · Antigravity CLI · jcode

## 授權與來源

- 小鎮架構衍生自 [a16z-infra/ai-town](https://github.com/a16z-infra/ai-town)（MIT），非原版 Convex 部署
- HD-2D 場景概念參考 [Return7-T/hd2d-world-builder](https://github.com/Return7-T/hd2d-world-builder)（MIT）
- 3D 建築模型為 Blender 腳本自製；居民像素形象由 ChatGPT 生成
- 本 repo 程式碼以 MIT 授權釋出
