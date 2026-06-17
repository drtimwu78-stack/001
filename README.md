# 錯題庫工作台

一個「清新冷冽、有質感」風格（冰川藍綠 × 米白紙感）的錯題庫控制台，與 Google Drive 上各學生的
錯題庫 / homework 資料夾打通。用 Claude API 產出錯題練習卷，並把實際的 Drive 讀寫交給助理執行。

## 功能

- **錯題輸出**：選學生、設年級/科目/章節與難度分佈（易/中/難），依 `error-rules.json` 產出
  題目卷 + 解答卷；可一鍵複製「交付指令」讓助理寫進該生的 homework 資料夾。
- **批次出題**：多章節一次設定，即時預覽資料夾命名（`{年級}_{科目}_{章節}_{X易Y中Z難}`）
  與難度碼（`E·M·H`），產出批次指令清單。
- **Prompt 生成**：保留原本的範本庫與 Prompt 生成器。
- API Key 僅存在瀏覽器本地，不會上傳；RWD，手機也能用。

## 設定檔

- `students.json` — 學生 ↔ Drive 資料夾對應（錯題庫、homework 的 folder_id）。
- `error-rules.json` — 輸出的風格與規則（檔名、難度碼、資料夾命名、題目/解答格式）。
- `AGENT.md` — 助理執行手冊：存圖、錯題輸出、批次出題的完整流程。

## 架構說明

網頁端負責設定、規則編輯、預覽與產生指令。Google Drive 的實際讀寫（把圖片存進錯題庫、把
題目/解答寫進 homework、批次出題）由助理（Claude）透過 Drive 連線執行，規範來自上述設定檔。
詳見 `AGENT.md`。

## 部署到 Netlify

### 方法一：透過 GitHub 部署（推薦）

1. 把這個 repo push 到你的 GitHub
2. 登入 [Netlify](https://netlify.com)，點 **Add new site → Import an existing project**
3. 選你的 GitHub repo，建置設定不用改（`netlify.toml` 已設好）
4. 部署完成後，到 **Site configuration → Environment variables**，新增：
   ```
   ANTHROPIC_API_KEY = sk-ant-api03-你的key...
   ```
5. 重新部署（Deploys → Trigger deploy）

### 方法二：手動拖拉部署

1. 登入 Netlify，進到 Sites 頁面
2. 把整個專案資料夾拖到頁面中間的區塊
3. 部署好後，到 **Site configuration → Environment variables** 填入 API Key（同上）

### 不設環境變數也可以用

如果不想在 Netlify 設環境變數，直接在網頁右上角點 **API 設定**，把你的 API Key 貼進去儲存。Key 會存在瀏覽器的 localStorage，只有你自己看得到。

## 本機開發

需要安裝 [Netlify CLI](https://docs.netlify.com/cli/get-started/)：

```bash
npm install -g netlify-cli
cd 這個資料夾
netlify dev
```

然後開 `http://localhost:8888`

或者，如果你不想裝 CLI，也可以在本機直接開 `index.html`，但要在 `app.js` 裡把 fetch 的 URL 從 `/.netlify/functions/claude-proxy` 改成直接呼叫 Claude API（這樣 API Key 就會暴露在瀏覽器，本機測試才這樣做）。

## 檔案結構

```
.
├── index.html                    # 主頁面（錯題輸出 / 批次出題 / Prompt 生成）
├── styles.css                    # 樣式（清新冷冽質感 + RWD）
├── app.js                        # 前端邏輯
├── students.json                 # 學生 ↔ Drive 資料夾對應
├── error-rules.json              # 錯題輸出的風格與規則
├── templates.json                # Prompt 範本庫資料
├── AGENT.md                      # 助理執行手冊
├── netlify.toml                  # Netlify 設定
└── netlify/
    └── functions/
        └── claude-proxy.js       # Serverless proxy（繞過 CORS）
```

## 取得 Claude API Key

1. 前往 [console.anthropic.com](https://console.anthropic.com)
2. 登入或註冊帳號
3. 左側選 **API Keys** → **Create Key**
4. 複製 `sk-ant-api03-...` 開頭的 Key

> 注意：API 使用是按量計費，一般使用量費用很低，但記得不要把 Key 公開放在程式碼裡。
