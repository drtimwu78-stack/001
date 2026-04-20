# Prompt 生成器

用 Claude API 快速生成高品質、繁體中文的 AI Prompt。預設寫作風格：直接、口語、有邏輯、不廢話——像台灣有經驗的中年男老師在說話。

## 功能

- 輸入主題 → 自動生成優化過的 Prompt
- 範本庫：教學類、文章寫作類、圖片生成類、日常工具類
- 一鍵複製輸出結果
- RWD，手機也能用
- API Key 僅存在瀏覽器本地，不會上傳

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
├── index.html                    # 主頁面
├── styles.css                    # 樣式（RWD）
├── app.js                        # 前端邏輯
├── templates.json                # 範本庫資料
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
