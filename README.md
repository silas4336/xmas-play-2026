# 2026 聖誕劇劇本網站

演員用的劇本 PWA：選自己的角色後，劇本中自己的台詞會被標出；有閱讀、背誦、彩排三種模式，以及排練行程。純靜態網站，可離線使用。

## 更新劇本
1. 把 `.doc` 轉成文字：`soffice --headless --convert-to 'txt:Text (encoded):UTF8' 劇本.doc`
2. `python3 tools/build_script.py 劇本.txt` → 產生 `data/script.json`
3. 場景切分在 `tools/scenes.json`（用每場第一句當 anchor），劇本改版後若有警告就更新它
4. 行程編輯 `data/schedule.json`、劇組名單編輯 `data/crew.json`
   - 一天分好幾段（集合、演出、兩次總彩）時加 `parts`，例如 `[{"time":"13:00","label":"集合服化"},{"time":"19:30","label":"正式演出"}]`；第一段要等於 `time`。行事曆檔會每段各一筆，首頁會等最後一段開始 3 小時後才換下一場
5. 改完後把 `sw.js` 的 `VERSION` 加一，手機才會更新快取

## 本機預覽
`python3 -m http.server 8000`，開 http://localhost:8000

## 測試
`npm ci` 之後 `npm test`（資料、對比、DOM 與無障礙、劇本產生器）；視覺回歸見 `tests/visual/`。推送到任何分支都會由 GitHub Actions 自動跑（`.github/workflows/test.yml`），不會部署。

## 部署
推到 `main` 後由 GitHub Actions 發佈到 GitHub Pages（Settings → Pages → Source 選「GitHub Actions」）。

## 問卷後台
`/survey/admin/` 用 Firebase Email/Password 登入，管理員名單在 Firestore `surveyAdmins/{uid}`；資料庫權限在 `firestore.rules`（不會被部署到網站，要在 Firebase Console 發布）。設定與上線順序見 `docs/survey-admin-setup.md`。
