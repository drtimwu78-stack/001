# 錯題庫工作台 — 助理執行手冊

這個 repo 是一個「錯題庫控制台」網頁：負責**設定、規則編輯、預覽、產生指令**。
Google Drive 的實際讀寫（存圖、寫 homework、批次出題）由助理（Claude）透過 Drive 連線執行，
規範來自本 repo 的兩個設定檔。

## 設定檔
- `students.json` — 學生 ↔ Drive 資料夾對應（`error_bank_folder_id`、`homework_folder_id`）。
- `error-rules.json` — 輸出風格與規則（檔名、難度碼、資料夾命名、題目/解答格式、寫作風格）。

兩者皆可自由編輯；網頁與助理都讀同一份。

## 四個工作流程

### 1. 存錯題（圖片 / 文字 → 錯題庫）
使用者在對話丟圖片或錯題文字並指定學生時：
1. 查 `students.json` 取得該生 `error_bank_folder_id`。
2. 把圖片上傳到該錯題庫資料夾（沿用既有 `IMG_*.JPG` 慣例，檔名可保留原名或加日期）。
3. 回報已存入與 Drive 連結。

### 2. 錯題輸出（→ 寫進該生 homework）
依 `error-rules.json` 產出**題目卷**與**解答卷**：
- 檔名：`審題_{學生}_{日期}_題目`、`審題_{學生}_{日期}_解答`（日期 YYYYMMDD）。
- 難度嚴格依設定的易/中/難數量；同主題、同難度層級，換數字／換情境，不照抄。
- 解答卷每題附《答案》與「詳解：」步驟。
- 寫進該生 `homework_folder_id`；若為空，先建立 homework 子資料夾並**回填 `students.json`**。
- 回報兩份檔案的 Drive 連結。

網頁「錯題輸出」分頁的「複製交付指令」會輸出一份含上述所有參數的指令，可直接貼給助理。

### 3. 批次出題
針對多個章節，每章各產一份題目卷+解答卷：
- 資料夾命名：`{年級}_{科目}_{章節}_{X易Y中Z難}`（對應難度碼 `E{X}M{Y}H{Z}`）。
- 沿用 `操作記錄` 慣例，可帶 `--source "會考,基測"` 等出處。
- 放進對應章節資料夾。

### 4. 風格
所有輸出套用 `error-rules.json > style`：繁體中文（台灣用語）、簡潔直接、純文字數學符號
（分數 a/b、次方 x^2），避免排版失真。視覺風格（網頁）為「清新冷冽、有質感」的冰川藍綠 × 米白紙感。

## 已知 Drive ID（共用硬碟 root：`0AIpJcDHgK0G-Uk9PVA`）
- 牛王錯題庫：`1q9cXUI93-A2P6JiyH1toiF5FE6ddt1w3`
- 澤王錯題庫：`1tXkiCsx2eJXi1aXxvXjnTO1kR6Of_zLy`
- JIMMY homework：`1k-bbYLQDqYCoQ7cvnZ1mEJkFGb3wfKpA`
