# code-defuse 接手紀錄

## 目標與使用情境

- 《零連線雙機密語拆彈 Code Defuse》（`v002 · Beta`）：雙人雙機、零伺服器／零 WebRTC／完全可離線運作的合作拆彈遊戲。
- 兩台手機只需輸入同一組 4 碼英數任務代碼（如 `K7M2`），透過 `hashSeed`（FNV-1a）→ `mulberry32` 確定性種子生成完全對應的炸彈與決策樹手冊。
- 支援**拆彈員（Defuser）**與**手冊員（Expert）**雙視角切換、一鍵產生新代碼＋本機離線 QR／連結直開手冊員視角（`?code=XXXX&role=expert`）、每日固定挑戰（本地日期種子）、通關剩餘秒數戰報複製與本地通關／今日最佳紀錄。
- 裝置目標：手機直握（`390×844`）與桌機瀏覽器（`1280×800`）雙端適配，純靜態 HTML/CSS/JS，零外部 CDN／圖片／音檔。

## 檔案分工、資料保存、版本與快取機制

- `index.html`：主頁面（含頂列、代碼同步列、拆彈員炸彈機殼、手冊員視覺手冊、說明／分享 QR／結算對話框）。`helpDialog` 置于最前，確保 `site.js` 正確判斷說明視窗開啟狀態。
- `style.css`：工業極簡高對比樣式，無 `url()` / `@import`，保留 `env(safe-area-inset-top)` 與 `--top-gap`，旋鈕區採 `touch-action: none`，數字讀數採 `tabular-nums`。
- `game-core.js`：零 DOM 純邏輯核心（FNV-1a、Mulberry32、代碼正規化、每日代碼、炸彈與 3 模組生成、規則樹驗證、唯一符號欄位驗證、頻率矩陣與偏移評估、遊戲狀態機、倒數與戰報格式化）。
- `symbols.js`：12 組原創幾何向量 SVG 符號與 6 色電線色盲友善標記（● ■ ▲ ◆ × ━）。
- `audio.js`：純 WebAudio 合成音效（滴答、剪線喀擦、按鍵、旋鈕檔位、模組解除和弦、失誤警報、通關和弦、引爆低音），首次手勢啟動並支援靜音鍵保存。
- `qr.js`：提取自本機 `webapp-kit/tools/catalog-qr.mjs`（`@paulmillr/qr` 0.3.0 MIT），直接呼叫 `QrEncode(url, 'svg', { border: 2 })`。
- `app.js`：UI 渲染、指標拖曳旋鈕、計時迴圈、URL 參數匯入（`?code=`、`?role=expert`）、戰報與分享複製、`localStorage` 保存；以 `count = 1/0` 對接 `site.js` 防止拆彈途中自動重載更新。
- `locales.js`：保留 18 語系完整架構與 starter 鍵值，完整實作 `zh-TW` 與 `en` 遊戲 UI 文案（其餘 16 語系含標題與核心鍵及英文回退）。
- `tools/directory-names.json`：已補齊全部 18 語系在地化名稱。
- `tools/icons.mjs`：原創程式生成 `icons/app-{180,192,512}.png`（深灰金屬機殼、LED 條與剪斷紅線）。
- 資料保存（`localStorage` 僅用 `getItem`/`setItem`/`removeItem`）：`code-defuse.language`、`code-defuse.muted`、`code-defuse.stats`。
- 版號：`version.js` 維持 `const RELEASE = 'v003';`，UI 顯示 `v003 · Beta`。
- 快取：`sw.js` 已納入所有靜態資源（含 `game-core.js`、`symbols.js`、`audio.js`、`qr.js`），瀏覽器與獨立安裝版快取隔離。

## 單檔離線版產生與驗收、授權和素材來源

- 執行 `node tools/prepare-preview.mjs` 產生 `offline.html` 並同步 `v002`。
- `qr.js`（`@paulmillr/qr` MIT）已於 `docs/RIGHTS.md` 與 `qr.js` 檔頭完整署名。
- 無 `.github/workflows/verify.yml`（已依指示移除以避免本機 token 缺少 workflow scope 阻擋 push）。

## 正式站瀏覽統計

- 保留 `site.js` GoatCounter 固定路徑 `/code-defuse/` 與標題 `code-defuse`，排除 `?code=`、`?role=` 等查詢參數；離線、預覽與下載版皆停用。

## 本機預覽、測試、建置及發布指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址

- 分支：`main`
- 預計儲存庫：`https://github.com/peterkuo/code-defuse`
- 預計正式網址：`https://peterkuo.github.io/code-defuse/`
- **公開目錄 `webApps`**：依指示本對話不修改 `webApps`，由主排程對話統一處理。

## 已測項目與結果、實機待測項目

- **v003（2026-12-27 Wave 3 煙霧測試修復）**：
  - `style.css`：將 `.hud-sticky` 的 `position: sticky` 限縮於 `.bomb-chassis.is-armed .hud-sticky`（僅拆彈進行中吸頂，待機狀態不再壓住上方電線模組），並於 `html` 與 `.module-card` 補 `scroll-padding-top` / `scroll-margin-top: 140px` 防止焦點捲動被遮擋；重建 `offline.html`（`v003`）。
  - 測試驗證通過：`stability-lint.mjs`（0 error / 2 warn）、`node --test tools/verify.mjs`（19/19）、`stability-smoke.mjs`（8/8 gates）。
- **v002（2026-12-26 依 `docs/REVIEW.md` 修繕）**：
  - 移除待命冗餘綠色「開始／重來」主按鈕並改為低調線框「放棄重來」，進行中所有破壞性操作（重設、切角至手冊員、換題、每日、輸入新 4 碼）改走 `<dialog id="confirmDialog">` 二次確認，切角至手冊員同步重置本局以防作弊暫停。
  - 手機首屏減噪與吸頂：移除常駐 `#syncHint`（移入 `#helpDialog`）、已是每日題時自動隱藏重複 `#dailyBtn`、開局後 `.sync-bar` 自動收折為單行狀態列、`.casing-rail` 與精簡 `.timer-bar` 包為 `.hud-sticky` 吸頂固定。
  - 修復「檢視手冊」頻率表條件偏移未標示問題（高亮 `#expertDialModBadge`、基礎格虛線標示＋內嵌偏移結果）、手冊電線規則補上色盲幾何標記、統一 `formatClock`/`formatReport`/`stats.daily` 秒數取整邏輯（`CORE.getRemainingSeconds`）、修正旋鈕跨越 6 點鐘方向 `atan2` 跳變、補齊無障礙標籤多語翻譯、`#toast` 升級 `popover="manual"` Top Layer 顯示、分享鍵改為「邀隊友 / QR」。
  - 測試驗證通過：`node tools/prepare-preview.mjs`（`v002`）、`node --check`、`node --test tools/verify.mjs`（19/19）、`stability-lint.mjs`（0 error / 0 warn）、`stability-smoke.mjs`（5/5 gates）。
- 實機待測：iOS Safari / Android Chrome 主畫面安裝、兩支實體手機斷網同步實玩、WebAudio 實際音量與震動體感、實機 QR 掃描跳轉。

## 已知限制與下一步

- 僅 `zh-TW`、`en` 完整在地化全部遊戲細節字串，`zh-CN`/`ja`/`ko`/`de`/`ar` 含主要標題與角色名，其餘語系遊戲操作字串暫以英文回退（說明、安裝、更新、作者與歷史版本維持 18 語系完整翻譯）。
- 未來可擴充：更多模組種類（摩斯密碼、記憶按鍵）、難度選單或 2-碼校驗和防輸錯提示。
