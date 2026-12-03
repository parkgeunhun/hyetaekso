import assert from 'node:assert/strict';
import {test} from 'node:test';
import {handleApi} from '../backend/src/api.js';
import {digest, token} from '../backend/src/security.js';
import {applySchema, sqlite} from '../scripts/local-db.mjs';
import {connectMysql} from '../backend/src/db.js';

const origin = 'https://staff.example.test';

async function scenario(db, t, checkPagination) {
  const account = crypto.randomUUID();
  const author = '직원-' + account.slice(0, 8);
  const ownReports = [];
  t.after(async () => {
    try {
      for (const id of ownReports) {
        await db.run('DELETE FROM staff_feedback_updates WHERE feedback_id = ?', [id]);
        await db.run('DELETE FROM staff_feedback WHERE id = ?', [id]);
      }
      await db.run('DELETE FROM sessions WHERE account_id = ?', [account]);
      await db.run('DELETE FROM accounts WHERE id = ?', [account]);
    } finally {
      await db.close();
    }
  });
  const session = token();
  await db.run('INSERT INTO accounts (id, username, password_hash) VALUES (?, ?, ?)', [account, author, 'unused']);
  await db.run('INSERT INTO sessions (id, account_id, expires_at) VALUES (?, ?, ?)', [digest(session), account, Date.now() + 3600000]);
  const cookie = 'hyetaekso_session=' + session;
  async function call(path, {method = 'GET', data, auth = cookie} = {}) {
    return handleApi(new Request(origin + '/api' + path, {
      method, headers: {origin, cookie: auth, 'content-type': 'application/json'},
      body: data === undefined ? undefined : JSON.stringify(data)
    }), {APP_ORIGIN: origin}, db);
  }
  const list = '/admin/feedback';
  const input = {requestId: crypto.randomUUID(), kind: 'bug', title: '  저장 버튼  ', details: '두 번째 화면에서 저장되지 않습니다.', author: '다른 이름'};
  ownReports.push(input.requestId);
  const report = list + '/' + input.requestId;
  const post = (path, data, auth) => call(path, {method: 'POST', data, auth});
  for (const path of [list, report]) {
    assert.equal((await call(path, {auth: ''})).status, 401);
    assert.equal((await post(path, input, '')).status, 401);
  }
  assert.equal((await post(list, {...input, kind: 'other'})).status, 400);
  assert.equal((await post(list, {...input, title: ' '})).status, 400);
  assert.equal((await post(list, {...input, details: '가'.repeat(4001)})).status, 400);
  assert.equal((await post(list, input)).status, 201);
  assert.equal((await post(list, input)).status, 201);
  assert.equal((await post(list, {...input, title: '다른 내용'})).status, 409);
  const first = await (await call(report)).json();
  assert.deepEqual([first.title, first.author, first.status, first.updates.length], ['저장 버튼', author, 'open', 0]);
  const publicPosts = await (await call('/content/qna', {auth: ''})).json();
  assert.equal(publicPosts.some(row => row.id === input.requestId), false);
  assert.equal((await call('/feedback', {auth: ''})).status, 404);
  assert.equal((await call(list + '/' + crypto.randomUUID())).status, 404);
  assert.equal((await call(list + '?page=0')).status, 400);
  assert.equal((await call(list + '?status=unknown')).status, 400);

  const change = {requestId: crypto.randomUUID(), previousStatus: 'open', status: 'in_progress', note: '현상을 확인했습니다.'};
  assert.equal((await post(report, change)).status, 201);
  assert.equal((await post(report, change)).status, 201);
  assert.equal((await post(report, {...change, requestId: crypto.randomUUID(), status: 'done'})).status, 409);
  assert.equal((await post(report, {requestId: crypto.randomUUID(), note: '  '})).status, 400);
  const note = {requestId: crypto.randomUUID(), note: '수정본 검토 중'};
  assert.equal((await post(report, note)).status, 201);
  assert.equal((await post(report, note)).status, 201);
  assert.equal((await post(report, {...note, note: '다른 메모'})).status, 409);
  const complete = {requestId: crypto.randomUUID(), status: 'done', previousStatus: 'in_progress'};
  assert.equal((await post(report, complete)).status, 400);
  assert.equal((await post(report, {...complete, note: '   '})).status, 400);
  const unchanged = await (await call(report)).json();
  assert.deepEqual([unchanged.status, unchanged.revision], ['in_progress', 2]);
  const completed = {...complete, note: '날짜 표시를 반영했습니다.'};
  assert.equal((await post(report, completed)).status, 201);
  assert.equal((await post(report, completed)).status, 201);
  const saved = await (await call(report)).json();
  assert.equal(saved.status, 'done');
  assert.equal(saved.revision, 3);
  assert.deepEqual(saved.updates.map(row => [row.status, row.note, row.author]), [
    ['in_progress', '현상을 확인했습니다.', author], [null, '수정본 검토 중', author], ['done', completed.note, author]
  ]);

  const page = query => call(list + '?' + query).then(response => response.json());
  const listed = async (id, query) => (await page(query)).items.find(item => item.id === id);
  assert.equal((await post(report, {requestId: crypto.randomUUID(), note: '후속 확인'})).status, 201);
  const entry = await listed(input.requestId, 'kind=bug&status=done');
  assert.deepEqual([entry.details, entry.completion_note], [input.details, completed.note]);
  assert.equal(await listed(input.requestId, 'kind=bug&status=open'), undefined);
  const remove = (revision, auth) => call(report, {method: 'DELETE', data: {revision}, auth});
  const restore = (revision, auth) => call(report, {method: 'PATCH', data: {action: 'restore', revision}, auth});
  assert.equal((await remove(entry.revision, '')).status, 401);
  assert.equal((await restore(entry.revision, '')).status, 401);
  assert.equal((await remove(saved.revision)).status, 409);
  assert.equal((await remove(null)).status, 400);
  assert.equal((await remove(entry.revision)).status, 200);
  assert.equal((await remove(entry.revision)).status, 409);
  assert.equal((await call(report)).status, 404);
  assert.equal(await listed(input.requestId, ''), undefined);
  assert.equal(await listed(input.requestId, 'status=done'), undefined);
  assert.equal((await post(report, {requestId: crypto.randomUUID(), note: '삭제 후 메모'})).status, 404);
  const trashed = await listed(input.requestId, 'status=trash&kind=bug');
  assert.equal(trashed.title, first.title);
  assert.equal((await restore(entry.revision)).status, 409);
  assert.equal((await restore(trashed.revision)).status, 200);
  assert.equal(await listed(input.requestId, 'status=trash'), undefined);
  assert.equal((await listed(input.requestId, 'status=done')).completion_note, completed.note);
  const restored = await (await call(report)).json();
  assert.equal(restored.updates.at(-2).status, 'trash');
  assert.equal(restored.updates.at(-2).author, author);
  assert.match(restored.updates.at(-1).note, /처리완료/);

  assert.equal((await post(report, {requestId: crypto.randomUUID(), previousStatus: 'done', status: 'open'})).status, 201);
  assert.equal((await listed(input.requestId, 'status=open')).completion_note, null);
  const second = {...completed, requestId: crypto.randomUUID(), previousStatus: 'open', note: '재확인 후 완료'};
  assert.equal((await post(report, second)).status, 201);
  assert.equal((await listed(input.requestId, 'status=done')).completion_note, second.note);

  const plain = {requestId: crypto.randomUUID(), title: '제목만 분류 없이', details: '일반 제보의 내용'};
  ownReports.push(plain.requestId);
  assert.equal((await post(list, plain)).status, 201);
  assert.equal((await post(list, plain)).status, 201);
  const unclassified = await listed(plain.requestId, 'kind=general&status=open');
  assert.deepEqual([unclassified.kind, unclassified.details], ['general', plain.details]);
  const simple = list + '/' + plain.requestId;
  for (const state of ['open', 'in_progress']) {
    if (state === 'in_progress') assert.equal((await post(simple, {...change, requestId: crypto.randomUUID()})).status, 201);
    const row = await listed(plain.requestId, 'status=' + state);
    assert.equal((await call(simple, {method: 'DELETE', data: {revision: row.revision}})).status, 200);
    const result = await call(simple, {method: 'PATCH', data: {action: 'restore', revision: row.revision + 1}});
    assert.equal((await result.json()).status, state);
  }
  if (!checkPagination) return;
  for (let i = 0; i < 21; i++) {
    const requestId = crypto.randomUUID();
    ownReports.push(requestId);
    assert.equal((await post(list, {...input, requestId, kind: 'request', title: '요청 ' + i})).status, 201);
  }
  const one = await page('kind=request'), two = await page('kind=request&page=2');
  assert.deepEqual([one.items.length, one.hasMore, two.page, two.items.length, two.hasMore], [20, true, 2, 1, false]);
  assert.equal(new Set([...one.items, ...two.items].map(row => row.id)).size, 21);
}

test('staff reports keep private submissions, status changes and notes together', async t => {
  await scenario(await sqlite(':memory:'), t, true);
});

test('MySQL persists staff reports and orders their updates', {skip: !process.env.MYSQL_TEST_URL}, async t => {
  const db = await connectMysql(process.env.MYSQL_TEST_URL);
  try {
    await applySchema(db);
  } catch (error) {
    await db.close();
    throw error;
  }
  await scenario(db, t, false);
});
