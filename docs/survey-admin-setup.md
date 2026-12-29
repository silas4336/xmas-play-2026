# 問卷後台：管理員登入與資料庫規則

問卷（`/survey/`）的資料有姓名、聯絡方式和信仰。以前後台密碼只在瀏覽器裡比對，大家都用匿名登入連資料庫，資料庫分不出誰是管理員。
現在改成：

- 後台用 Firebase **Email/Password** 登入，帳號還要在 Firestore 的 `surveyAdmins/{uid}` 名單裡才算管理員。
- `firestore.rules`：只有管理員能讀、能刪；填答者（匿名登入）只能新增，以及修改自己那一筆（重送、選志願），不能讀別人的資料。

## 上線順序（照順序做，後台才不會被鎖住）

Firebase 專案：`multi-35958`（https://console.firebase.google.com/project/multi-35958 ）

1. **備份舊規則**：Firestore Database → 規則，把目前的內容整段複製存起來。看一下裡面有沒有別的網站在用的 `match` 區塊；有的話，第 5 步要把它們併進新規則，否則會被擋掉。
2. **開啟 Email/Password 登入**：Authentication → Sign-in method → 新增供應商 →「電子郵件/密碼」→ 啟用（不用開「電子郵件連結」）。**「匿名」要保持啟用**，填問卷要用。
3. **建立管理員帳號**：Authentication → Users → 新增使用者，輸入 Email 和一組新的長密碼。建立後複製那一列的「使用者 UID」。
4. **加入管理員名單**：Firestore Database → 資料 → 開始集合，集合 ID 填 `surveyAdmins`，文件 ID 貼上剛剛的 UID，加一個欄位 `email`（字串，填帳號 Email，方便辨認）。要加第二位管理員就重複 3–4。
5. **上線新版網頁**：把 `duet/2026-12-28-xmas-play-2026` 分支（已包含 `fix/survey-admin-auth`）併進 `main` 並推送（GitHub Actions 會自動部署）。部署完先試：
   - 開 `/survey/admin/`，用第 3 步的帳號登入，看得到答題紀錄。
   - 開 `/survey/` 填一筆測試資料，再選前三志願，都要成功。
6. **發布規則**：Firestore Database → 規則，貼上 repo 裡的 `firestore.rules`（加上第 1 步要保留的區塊）。發布前先在右上「規則遊樂場」測：

   | 模擬 | 路徑 | 預期 |
   |---|---|---|
   | 未驗證，get | `artifacts/multi-intelligences-survey-v1/public/data/submissions/任意ID` | 拒絕 |
   | 已驗證、供應商 anonymous、任意 UID，get | 同上 | 拒絕 |
   | 已驗證、供應商 anonymous，delete | 同上 | 拒絕 |
   | 已驗證、供應商 password、UID＝第 3 步的 UID，get | 同上 | 允許 |
   | 已驗證、供應商 anonymous，create，內容 `{"name":"測試","contact":"","scores":{},"preferences":[],"uid":"<同一個UID>"}` | 同上 | 允許 |

   都對了再按「發布」。
7. **發布後再測一次**第 5 步的兩項，並在後台把測試資料刪掉。

## 已知影響

- 規則發布前就填過問卷的人，那些舊紀錄沒有 `uid`，之後無法自己改志願，網頁會請他告訴主辦人。管理員照樣看得到、刪得掉。
- 換了瀏覽器或清除網站資料的填答者，也改不了之前那一筆（匿名身分換了）。
- 後台登入狀態會保留在那台瀏覽器；公用電腦用完請按「登出」。
- 要停用某位管理員：刪掉 `surveyAdmins/{uid}` 那份文件，或在 Authentication 停用該帳號。

## 回復

規則出問題時，在 Firestore → 規則 →「版本記錄」可以切回第 1 步備份的版本；網頁可 `git revert` 這個分支的 commit 後推送。
