import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { sqlite } from '../scripts/local-db.mjs';
import { saveRecord } from '../backend/src/records.js';
import { collectionResponse, collectionTask, ingestCollection } from '../backend/src/carrier-collection.js';
import { authorizedCollector, collectionPath } from '../backend/src/carrier-sync-auth.js';
import { offer, pickSupport } from '../backend/src/catalog.js';
import { collectSupports } from '../scripts/collect-carrier.mjs';
import { smartChoiceSupport } from '../scripts/carriers/smartchoice.mjs';
import { officialRequest } from '../backend/src/carrier-support.js';
import { supportSyncStatus, syncHistory } from '../backend/src/sync.js';
import { readNativeJson, enrichPlans, matchNative } from '../scripts/carriers/official.mjs';

const now = Date.parse('2026-12-03T01:15:00Z');
const day = 86400000;
const plan = (id, fee = 60000) => ({ id, name: '요금제 ' + id, fee, networks: ['5G', 'LTE'], allowance: '50GB', source: '스마트초이스' });
async function linked(db) {
  await saveRecord(db, 'manufacturers', { name: '삼성전자' }, 'maker');
  await saveRecord(db, 'products', { manufacturer_id: 'maker', name: '시험 기기', status: 'published' }, 'phone');
  await saveRecord(db, 'capacities', { product_id: 'phone', name: '256GB', price: 1000000 }, 'capacity');
  await saveRecord(db, 'carriers', { name: 'KT' }, 'kt');
  await saveRecord(db, 'plans', { carrier_id: 'kt', name: '요금제 P1', fee: 60000, enabled: 1, source_key: 'P1' }, 'p1');
  await saveRecord(db, 'offers', { capacity_id: 'capacity', plan_id: 'p1', join_type: '기기변경', source_key: 'smartchoice:PHONE:5G:삼성전자', extra: 123456 }, 'o1');
}
async function report(db, time, fee = 60000) {
  const task = await collectionTask(db, 'KT', time);
  return { carrier: 'KT', day: task.day, plans: [plan('P1', fee), plan('P2'), plan('P3'), plan('P4')],
    supports: task.targets.map(target => ({ id: target.id, signature: target.signature, amount: 0, price: target.price,
      plan: '요금제 P1', fee, source: '스마트초이스' })) };
}

test('one atomic snapshot per carrier and Korean day; exact half, missing values and stale targets preserve previous prices', async () => {
  const db = await sqlite(':memory:');
  try {
    await linked(db);
    const first = await report(db, now);
    assert.deepEqual(await ingestCollection(db, first, now), { status: 'success', plans: 4, supports: 1 });
    assert.equal((await collectionTask(db, 'KT', now)).done, true);
    assert.equal((await collectionTask(db, 'LGU', now)).done, false);
    assert.equal((await ingestCollection(db, { carrier: 'KT', day: first.day, failure: '늦은 재시도' }, now)).status, 'already_applied');
    assert.equal((await db.all('SELECT * FROM sync_runs')).length, 1);
    const feed = () => db.all("SELECT amount,updated_at FROM supports WHERE mode='feed'");
    const unchanged = await feed();
    assert.equal(unchanged[0].amount, 0);
    const next = await report(db, now + day, 62000);
    for (const bad of [
      { ...next, plans: next.plans.slice(0, 2) }, { ...next, supports: [] },
      { ...next, plans: [{ ...next.plans[0], name: '' }, ...next.plans.slice(1)] },
      ...['price', 'amount', 'plan', 'fee'].map(key => ({ ...next, supports: [{ ...next.supports[0], [key]: '' }] })),
      { ...next, supports: [{ ...next.supports[0], signature: 'stale' }] }
    ]) {
      assert.equal((await ingestCollection(db, bad, now + day)).status, 'failed');
      assert.deepEqual(await feed(), unchanged);
      assert.equal((await db.all("SELECT fee FROM plans WHERE id='p1'"))[0].fee, 60000);
    }
    await assert.rejects(ingestCollection(db, first, now + day), /날짜/);
    // Force a failure after plans start updating; transaction rollback restores the catalog.
    await db.run("CREATE TRIGGER injected_failure BEFORE UPDATE ON supports BEGIN SELECT RAISE(ABORT,'test'); END");
    assert.equal((await ingestCollection(db, next, now + day)).status, 'failed');
    assert.equal((await db.all("SELECT fee FROM plans WHERE id='p1'"))[0].fee, 60000);
    await db.run('DROP TRIGGER injected_failure');
    assert.equal((await ingestCollection(db, next, now + day)).status, 'success');
    const current = await offer(db, 'o1');
    assert.equal(current.fee, 62000);
    assert.equal(current.extra, 123456);
    assert.deepEqual({ ...(await db.all("SELECT networks,allowance FROM carrier_plan_details WHERE id='p1'"))[0] }, { networks: '5G/LTE', allowance: '50GB' });
    assert.equal((await collectionTask(db, 'KT', now + day)).done, true);
    assert.equal((await collectionTask(db, 'LGU', now + day)).done, false);
  } finally { await db.close(); }
});

test('only independently verified network conflicts are isolated and listed for staff', async () => {
  const db = await sqlite(':memory:');
  try {
    await linked(db);
    await saveRecord(db, 'plans', { carrier_id: 'kt', name: '요금제 P2', fee: 60000, enabled: 1, source_key: 'P2' }, 'p2');
    const base = { capacity_id: 'capacity', source_key: 'smartchoice:PHONE:5G:삼성전자', extra: 50000 };
    await saveRecord(db, 'offers', { ...base, plan_id: 'p1', join_type: '신규가입' }, 'o2');
    await saveRecord(db, 'offers', { ...base, plan_id: 'p2', join_type: '번호이동' }, 'o3');
    const time = Date.now();
    const input = await report(db, time);
    input.plans[1].networks = ['LTE'];
    const { targets } = await collectionTask(db, 'KT', time);
    const target = targets.find(t => t.id === 'o3');
    const [skip] = await collectSupports(null, 'KT', [target], new Map(input.plans.map(p => [p.id, p])), {});
    assert.deepEqual(skip, { id: 'o3', signature: target.signature, skip: 'network' });
    const prices = input.supports.filter(s => s.id !== 'o3');
    input.supports = [...prices, skip];
    for (const bad of [
      { ...input, supports: prices },
      { ...input, supports: [...prices, { ...skip, amount: 0 }] },
      { ...input, supports: [...prices, { ...skip, signature: 'stale' }] },
      { ...input, plans: input.plans.map(p => ({ ...p, networks: ['5G'] })) },
      { ...input, supports: targets.map(t => ({ id: t.id, signature: t.signature, skip: 'network' })),
        plans: input.plans.map(p => ({ ...p, networks: ['LTE'] })) }
    ]) {
      assert.equal((await ingestCollection(db, bad, time - 1)).status, 'failed');
      assert.deepEqual(await db.all('SELECT * FROM supports'), []);
    }
    assert.deepEqual(await ingestCollection(db, input, time), { status: 'partial', plans: 4, supports: 2, excluded: 1 });
    assert.deepEqual((await db.all('SELECT offer_id FROM supports ORDER BY offer_id')).map(r => r.offer_id), ['o1', 'o2']);
    assert.equal((await offer(db, 'o3')).extra, 50000);
    const [issue] = (await syncHistory(db))[0].issues;
    assert.deepEqual([issue.product, issue.storage, issue.plan, issue.join], ['시험 기기', '256GB', '요금제 P2', '번호이동']);
    assert.match(issue.message, /5G.*LTE/);
    const status = await supportSyncStatus(db, {});
    assert.equal(status.ready, 2);
    assert.deepEqual(status.issues, [issue]);
    const key = officialRequest(target).body;
    for (const [info, reason] of [[null, /지원금 정보가 없습니다/], [{}, /요금제명 누락/], [{ dan_Plan_Name: '다른 요금제' }, /요금제명 불일치/]]) {
      const cache = new Map([[key, [{ priceCompareInfo: info }]]]);
      await assert.rejects(smartChoiceSupport(null, target, plan('P2'), cache), reason);
    }
  } finally { await db.close(); }
});

test('a manual subsidy wins over an imported feed including a legitimate zero', async () => {
  const db = await sqlite(':memory:');
  try {
    await linked(db);
    const input = await report(db, now);
    await db.run('INSERT INTO supports(id,offer_id,mode,amount,source,updated_at,expires_at,signature) VALUES(?,?,?,?,?,?,?,?)',
      ['m', 'o1', 'manual', 31000, '직원', now - 1000, now + day, input.supports[0].signature]);
    await ingestCollection(db, input, now);
    assert.equal(pickSupport(await offer(db, 'o1'), await db.all('SELECT * FROM supports'), now).support, 31000);
    assert.equal((await db.all("SELECT amount FROM supports WHERE mode='feed'"))[0].amount, 0);
  } finally { await db.close(); }
});

test('carrier observations normalize the published network and exclude store incentives', () => {
  const catalog = { plans: new Map(), offers: [], joinLabels: new Map() };
  const lg = { urcMblPpCd: 'L1', urcMblPpNm: '공식 5G', urcPpBasfAmt: 62000, mblMcnPpDataScrnEposDscr: '50GB' };
  readNativeJson('LGU', { dvicMdlbSufuPpList: [{ trmPpGrpNm: '5G 요금제', dvicMdlbSufuPpDetlList: [lg] }] }, {}, catalog);
  const master = new Map();
  enrichPlans(master, catalog, 'LGU');
  assert.deepEqual(master.get('LGU.L1').networks, ['5G']);
  const target = { source_key: 'smartchoice:PHONE:5G:삼성전자', join_type: '기기변경', price: 1000000, storage: '256GB' };
  catalog.joinLabels.set('change', '기기변경');
  const row = { urcTrmMdlCd: 'PHONE', urcTrmMdlNm: '모델 256GB', dlvrPrc: 1000000, basicPlanPuanSuptAmt: 250000, dsnwSupportAmt: 140000 };
  readNativeJson('LGU', { dvicMdlbSufuDtoList: [row] }, { urcMblPpCd: 'L1', urcHphnEntrPsblKdCd: 'change' }, catalog);
  assert.equal(matchNative('LGU', catalog, target, master.get('LGU.L1')).amount, 250000);
  assert.throws(() => readNativeJson('LGU', { dvicMdlbSufuDtoList: [{...row,basicPlanPuanSuptAmt:null}] }, {}, catalog), /누락/);
});

test('KT normalizes displayed monthly prices and matches only the selected common handset amount', () => {
  const catalog = { plans: new Map(), offers: [], joinLabels: new Map() };
  readNativeJson('KT', { recommPplBean: { onfrmCd: 'KT1', rcmdPplNm: '통합 A/B', rcmdPplCharge: 90000 } }, {}, catalog);
  const plan = { onfrmCd: 'KT1', pplNm: '통합 A&#x2F;B', punoMonthUseChage: '90,000', pplGb: '통합', dataBasic: '무제한' };
  readNativeJson('KT', { punoPplList: [plan] }, {}, catalog);
  const master = new Map();
  enrichPlans(master, catalog, 'KT');
  const selected = master.get('KT.KT1');
  assert.deepEqual([selected.name, selected.fee, selected.networks], ['통합 A/B', 90000, ['5G', 'LTE']]);
  const item = { hndsetModelNm: 'DEVICE', prodNm: '기기 256GB', ofwAmt: 1000000, simpleSupotAmnt: '120,000', storSuprtAmt: 35000 };
  readNativeJson('KT', { LIST_DATA: [item] }, { prdcCd: 'KT1', sbscTypeCd: '04', dscnOptnCd: 'HT' }, catalog);
  const target = { source_key: 'smartchoice:DEVICE:5G:삼성전자', join_type: '기기변경', price: 1000000, storage: '256GB' };
  assert.equal(matchNative('KT', catalog, target, selected).amount, 120000);
  assert.throws(() => readNativeJson('KT', { punoPplList: [{ ...plan, punoMonthUseChage: '9,00' }] }, {}, catalog), /누락/);
});

test('only a signed OIDC for the default-branch collection workflow and this audience is accepted', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const origin = 'https://hyetaekso.pages.dev', repo = 'parkgeunhun/hyetaekso';
  const claims = { repository: repo, ref: 'refs/heads/main', workflow_ref: repo + '/.github/workflows/carrier-sync.yml@refs/heads/main', event_name: 'schedule' };
  async function accepted(fields = {}, aud = origin + collectionPath) {
    const jwt = await new SignJWT({ ...claims, ...fields }).setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://token.actions.githubusercontent.com').setAudience(aud).setIssuedAt().setNotBefore('0s').setExpirationTime('5m').sign(privateKey);
    return authorizedCollector(jwt, origin, publicKey);
  }
  assert.equal(await accepted(), true);
  assert.equal(await accepted({ event_name: 'pull_request' }), false);
  assert.equal(await accepted({ repository: 'another/repo' }), false);
  assert.equal(await accepted({ ref: 'refs/heads/develop/react-migration' }), false);
  assert.equal(await accepted({ workflow_ref: repo + '/.github/workflows/ci.yml@refs/heads/main' }), false);
  assert.equal(await accepted({}, 'unrelated'), false);
  const request = new Request(origin + collectionPath, { method: 'POST', body: JSON.stringify({ carrier: 'KT', action: 'status' }) });
  assert.equal((await collectionResponse(request, origin, () => assert.fail('unsigned requests cannot open MySQL'))).status, 401);
});
