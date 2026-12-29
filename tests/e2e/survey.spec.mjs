// 問卷（/survey/）和後台登入（/survey/admin/）：Firebase 全部換成假的，對外連線一律擋掉，不會碰到正式資料庫。
// 併入 fix/survey-admin-auth 時補的：確認和其他改動放在一起之後，填問卷和後台登入照樣能用。
import { test, expect } from '@playwright/test';

const ADMIN = 'admin@example.test', MEMBER = 'member@example.test', PW = 'fake-for-test';

const SDK = {
  'firebase-app.js': `export const initializeApp = c => c;`,
  'firebase-auth.js': `
    const S = window.__fb;
    const auth = { currentUser: null, authStateReady: async () => {} };
    export const getAuth = () => auth;
    export const onAuthStateChanged = () => () => {};
    export const signInAnonymously = async () => { S.anon = true; return { user: auth.currentUser = { uid: 'anon-1', isAnonymous: true } }; };
    export const signInWithEmailAndPassword = async (_, email, pw) => {
      const uid = S.users[email];
      if (!uid || pw !== S.pw) throw Object.assign(new Error('x'), { code: 'auth/invalid-credential' });
      return { user: auth.currentUser = { uid, isAnonymous: false } };
    };
    export const signOut = async () => { S.signOuts++; auth.currentUser = null; };`,
  'firebase-firestore.js': `
    const S = window.__fb;
    export const getFirestore = () => ({});
    export const collection = (_, ...p) => ({ path: p.join('/') });
    export const doc = (base, ...p) => { const path = (base.path ? [base.path, 'new-id'] : p).join('/'); return { path, id: path.split('/').pop() }; };
    export const getDoc = async ref => ({ exists: () => S.admins.includes(ref.path) });
    export const setDoc = async (ref, data) => { S.sets.push({ path: ref.path, data }); };
    export const updateDoc = async (ref, data) => { S.updates.push({ path: ref.path, data }); };
    export const deleteDoc = async () => {};
    export const onSnapshot = (ref, ok) => { S.reads.push(ref.path); ok(S.rows.map(r => ({ id: r.id, data: () => r }))); return () => {}; };`,
};
const SUBMISSIONS = 'artifacts/multi-intelligences-survey-v1/public/data/submissions';

test.beforeEach(async ({ page, baseURL }) => {
  await page.route(u => u.origin !== baseURL, route => {
    const file = new URL(route.request().url()).pathname.split('/').pop();
    return route.request().url().startsWith('https://www.gstatic.com/firebasejs/') && SDK[file]
      ? route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: SDK[file] })
      : route.abort();
  });
  await page.addInitScript(([admin, member, pw]) => {
    window.__fb = {
      pw, users: { [admin]: 'uid-admin', [member]: 'uid-member' }, admins: ['surveyAdmins/uid-admin'],
      rows: [{ id: 'r1', name: '測試甲', contact: 'a@example.test', scores: {}, preferences: [], createdAt: 1 }],
      sets: [], updates: [], reads: [], signOuts: 0,
    };
  }, [ADMIN, MEMBER, PW]);
});

async function login(page, email, pw) {
  await page.getByLabel('管理員 Email').fill(email);
  await page.getByLabel('密碼').fill(pw);
  await page.getByRole('button', { name: '登入' }).click();
}

test('後台：密碼錯、不在名單都進不去；管理員看得到紀錄，也能登出', async ({ page }) => {
  await page.goto('/survey/admin/');
  await login(page, ADMIN, 'wrong');
  await expect(page.getByRole('alert')).toHaveText('帳號或密碼錯誤');

  await login(page, MEMBER, PW);
  await expect(page.getByRole('alert')).toContainText('沒有後台權限');
  expect(await page.evaluate(() => [window.__fb.signOuts, window.__fb.reads.length])).toEqual([1, 0]);

  await login(page, ADMIN, PW);
  await expect(page.getByRole('heading', { name: '答題紀錄' })).toBeVisible();
  await expect(page.locator('#list-container')).toContainText('測試甲');
  expect(await page.evaluate(() => window.__fb.reads)).toEqual([SUBMISSIONS]);

  await page.getByRole('button', { name: '登出' }).click();
  await expect(page.getByLabel('管理員 Email')).toBeVisible();
  await expect(page.locator('#main-content')).not.toContainText('測試甲');
});

test('問卷：送出的紀錄帶著自己的 uid，之後能改志願', async ({ page }) => {
  await page.goto('/survey/');
  await page.waitForFunction(() => window.__fb.anon); // 等連線好，不然按送出只會提示「仍在連線中」
  await page.locator('#user-name').fill('測試乙');
  await page.locator('#user-contact').fill('b@example.test');
  await page.locator('#user-mentor').fill('測試輔導');
  for (const id of ['user-sex', 'user-fellowship', 'user-source', 'user-faith']) {
    await page.locator(`#${id}`).selectOption({ index: 1 });
  }
  await page.evaluate(() => {
    const pick = el => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); };
    pick(document.querySelector('#user-hopes input'));
    for (let i = 0; i < 48; i++) pick(document.querySelector(`input[name="q-${i}"][value="${i < 6 ? 6 : 3}"]`));
  });
  await page.getByRole('button', { name: '送出並查看結果' }).click();
  await expect(page.getByRole('heading', { name: '測試乙 的分析結果' })).toBeVisible();
  const [saved] = await page.evaluate(() => window.__fb.sets);
  expect(saved.path).toBe(`${SUBMISSIONS}/new-id`);
  expect(saved.data).toMatchObject({ name: '測試乙', uid: 'anon-1', preferences: [] });
  expect(saved.data.scores['語文']).toBe(36);

  for (const [i, name] of ['語文', '空間', '人際'].entries()) await page.locator(`#result-pref-${i + 1}`).selectOption(name);
  await page.locator('#save-preferences-btn').click();
  await expect(page.locator('#pref-saved')).toContainText('1. 語文');
  expect(await page.evaluate(() => window.__fb.updates)).toEqual([{ path: `${SUBMISSIONS}/new-id`, data: { preferences: ['語文', '空間', '人際'] } }]);
});
