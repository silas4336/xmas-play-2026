# 交接：xmas-play-2026 舊分支收成一支

- **分支**：`duet/2026-12-28-xmas-play-2026`（從 `main` 的 `e785f4c` 開）
- **結果**：遠端 17 支舊分支全部包含在內，併這一支就全部進 `main`。沒有刻意不收的分支。
- **沒做的事**：沒推 `main`、沒開 PR、沒動也沒刪任何舊分支、沒連正式的 Firebase。

## 併之前先看這兩點

1. **不要用 GitHub 的「Squash and merge」。** 當初 14 支舊分支就是因為壓縮合併，內容明明進了 `main`，GitHub 卻一直顯示沒合併。請用下面的指令，或在 GitHub 選「Create a merge commit」。
2. **問卷後台的登入方式會換掉。** 推上 `main` 就會自動更新公開網站，`/survey/admin/` 從「一組密碼」變成 Firebase 的 Email＋密碼。還沒在 Firebase Console 做 `docs/survey-admin-setup.md` 第 1–4 步的話，後台會登不進去。資料不會不見，在 Firebase Console 也看得到。填問卷的網頁多送一個 `uid` 欄位，預期不受影響，但沒有對正式資料庫試過。

## 回併指令

```bash
git fetch origin
git switch main && git pull --ff-only
git merge --no-ff origin/duet/2026-12-28-xmas-play-2026
git push origin main
```

暫時不想換後台登入的話，把第三行換成下面這行。`6dc06d6` 是同一支分支上、還沒併後台登入的版本，其他內容都有：

```bash
git merge --no-ff 6dc06d6
```

## 舊分支核對

| 分支 | 和 `main` 的關係 | 處理 |
|---|---|---|
| `claude/xmas-play-site`、`next-button-fix`、`scenes-notes`、`tts`、`ux-pack`、`onboarding`、`pm-simplify`、`desktop`、`listen`、`unify`、`survey`、`survey2`、`survey3`（#1–#13） | 每支最後的檔案都和 `main` 上對應的壓縮合併完全相同 | 只補歷史關係，檔案不變 |
| `claude/admin-hash`（#14） | 第一筆和 `main` 的 `aa80c26` 相同，第二筆（行程更新）和 `fc13542` 的修改相同 | 同上 |
| `feat/admin-filters`（#15） | 本來就已合併 | 不用處理 |
| `duet/xmas-polish` | 15 筆新的：無障礙、鍵盤操作、對比、台灣時區、行事曆檔、離線更新、測試和 GitHub Actions | 真 merge，沒有衝突 |
| `fix/survey-admin-auth` | 1 筆新的：後台改用 Firebase 登入、`firestore.rules`、設定說明 | 真 merge，`README.md` 自動合併，兩邊的段落都在 |

這次另外加的只有三樣：

- 拿掉 `duet/xmas-polish` 誤收的一個 Python 快取檔，並加進 `.gitignore`。
- `tests/e2e/survey.spec.mjs`：後台登入那支分支沒有附測試，補了「後台登入」和「填問卷」兩項，Firebase 全部用假的。
- 這份文件，以及 `docs/survey-admin-setup.md` 第 5 步的分支名稱。

沒有新增套件，GitHub Actions 照 `duet/xmas-polish` 原本的內容，沒有改。

## 測試

在 GitHub Actions 上跑（[執行 52444391179](https://github.com/silas4336/xmas-play-2026/actions/runs/52444391179)，`06c646e`），四組全過。之後只改了文件。

| 測試 | 結果 |
|---|---|
| 資料、對比、DOM 與無障礙 | Node 40 項、Python 1 項全過 |
| 真瀏覽器（Chrome 手機、Chrome 電腦、WebKit） | 28 項通過，2 項在 WebKit 跳過（原本就這樣設計） |
| 畫面截圖（手機、平板、電腦） | 45 項通過。新分支第一次跑沒有舊圖可比，這次拍的當基準；劇本網站的程式和 `duet/xmas-polish` 完全相同 |
| Lighthouse | 手機效能 96–98、電腦 100；無障礙、最佳做法、SEO 都是 100 |

**沒測到**：真的 iPhone、正式的 Firebase（登入、規則、舊資料），也沒有人看過截圖。

## 需要你本機或線上確認

1. 併完後用手機開一次網站，確認打得開。演出都結束了，首頁會顯示「所有行程都結束了」。
2. 有換後台登入的話，照 `docs/survey-admin-setup.md` 第 5–7 步試登入、填一筆測試問卷，再發布規則。

## 需要你決定

1. **問卷後台登入要現在換，還是先用 `6dc06d6`？** 還在用問卷就先做 Firebase 設定再併。
2. **資料庫規則要不要發布？** 併分支只會換網頁，不會改資料庫權限。現在 `main` 的後台是用匿名身分讀資料，所以我推測目前的規則讓任何打開網站的人都有辦法讀到填答者的姓名、聯絡方式和信仰（沒有連上去確認）。要擋住得在 Firebase Console 發布 `firestore.rules`；問卷不再用的話，也可以匯出後把資料清掉。

## 看到但沒改

- 同一個瀏覽器先填問卷、再開後台，填答者的身分會被登出，規則發布後就改不了自己那筆志願；反過來先登入後台、再開問卷，後台要重新登入。這是讀程式推論的，主辦人用自己的瀏覽器開後台就不會遇到。

## 會不會自己跑

- 沒有任何定時排程。
- 公開網站：`main` 一有推送就會更新 GitHub Pages（`.github/workflows/pages.yml`），最後一次成功是 2026-11-27。
- 併完後，每次推送任何分支都會多跑一次測試（`.github/workflows/test.yml`），不會部署。
