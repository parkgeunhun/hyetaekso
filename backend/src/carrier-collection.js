import { activeOffers, offer, supportSignature, pickSupport } from './catalog.js';
import { carrierCode, planNetworkIssue } from './carrier-support.js';
import { replace, saveRecord } from './records.js';
import { ApiError, choice, invalid, money, readJson, text } from './security.js';
import { authorizedCollector } from './carrier-sync-auth.js';

export const collectionCarriers = ['SKT', 'KT', 'LGU'];
const freshness = 36 * 3600000;
const koreanDay = now => new Date(now + 9 * 3600000).toISOString().slice(0, 10);
const code = value => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.+-]{1,100}$/.test(value)) throw invalid('공식 식별 코드 누락');
  return value;
};

async function targets(db, carrier) {
  return (await activeOffers(db)).filter(row => !row.sample && !row.closed &&
    carrierCode(row.carrier) === carrier && /^(skt|smartchoice|kt|lgu):/.test(row.source_key)).map(row => ({
      id: row.id, product: row.product_name, carrier: row.carrier, source_key: row.source_key, plan_source: row.plan_source,
      plan: row.plan, fee: row.fee, storage: row.storage, price: row.price, join_type: row.join_type,
      signature: supportSignature(row)
    }));
}

export async function collectionTask(db, carrier, now = Date.now()) {
  choice(carrier, collectionCarriers, '통신사');
  const [state] = await db.all('SELECT * FROM carrier_collection_state WHERE id=?', [carrier]);
  const day = koreanDay(now);
  return { carrier, day, done: state.run_day === day && state.status === 'success', targets: await targets(db, carrier) };
}

function validatedPlans(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 2000) throw invalid('공식 요금제 목록 누락 또는 크기 초과');
  const ids = new Set();
  return rows.map(row => {
    const id = code(row.id);
    if (ids.has(id)) throw invalid('공식 요금제 식별 코드 중복');
    ids.add(id);
    if (!Array.isArray(row.networks) || !row.networks.length || row.networks.length > 2) throw invalid('통신망 누락');
    const networks = [...new Set(row.networks.map(n => choice(n, ['5G', 'LTE'], '통신망')))].sort().join('/');
    return { id, networks, name: text(row.name, '공식 요금제명', 160), fee: money(row.fee, '공식 월정액'),
      allowance: text(row.allowance ?? '', '데이터 제공량', 500, false), source: text(row.source, '요금제 출처', 100) };
  });
}

function validatedSupports(rows, expected, master) {
  if (!Array.isArray(rows) || rows.length !== expected.length) throw invalid('연결한 단말·요금제의 지원금 누락 또는 등록 조건 변경');
  const indexed = new Map(expected.map(row => [row.id, row]));
  const supports = [], issues = [];
  for (const row of rows) {
    const target = indexed.get(row?.id);
    if (!target || row.signature !== target.signature) throw invalid('공식 출고가·요금제 또는 등록 조건 불일치');
    indexed.delete(row.id);
    const plan = master.get(target.plan_source);
    if (!plan) throw invalid('연결된 공식 요금제 누락');
    const message = planNetworkIssue(target, plan.networks.split('/'));
    if (message || row.skip !== undefined) {
      if (!message || row.skip !== 'network' || Object.hasOwn(row, 'amount')) throw invalid('공식 요금제 통신망과 제외 조건이 일치하지 않습니다.');
      issues.push({ offerId: target.id, product: target.product, storage: target.storage, carrier: target.carrier,
        plan: plan.name, join: target.join_type, message });
      continue;
    }
    if (money(row.price, '출고가', 1) !== Number(target.price)) throw invalid('공식 출고가·요금제 또는 등록 조건 불일치');
    if (plan.name !== text(row.plan, '공식 요금제명', 160) || plan.fee !== money(row.fee, '공식 월정액')) {
      throw invalid('지원금 조건과 공식 요금제명·월정액이 일치하지 않습니다.');
    }
    supports.push({ target, amount: money(row.amount, '공통지원금', 0, target.price), source: text(row.source, '지원금 출처', 200) });
  }
  if (issues.length && issues.length >= supports.length) throw invalid('통신망 불일치가 전체 조건의 50% 이상입니다. 기존 자료를 유지했습니다.');
  return { supports, issues };
}

async function applyPlans(db, carrier, plans, now) {
  const found = (await db.all('SELECT id,name FROM carriers')).filter(row => carrierCode(row.name) === carrier);
  if (found.length > 1) throw invalid('중복된 통신사 등록을 확인해 주세요.');
  const provider = found[0] || await saveRecord(db, 'carriers', { name: carrier === 'LGU' ? 'LG U+' : carrier });
  const existing = await db.all('SELECT * FROM plans WHERE carrier_id=?', [provider.id]);
  for (const plan of plans) {
    const matches = existing.filter(row => row.source_key === plan.id);
    if (matches.length > 1) throw invalid('공식 요금제 코드가 여러 등록 요금제에 연결되어 있습니다.');
    let record = matches[0];
    const same = existing.find(row => row.name === plan.name && Number(row.fee) === plan.fee);
    if (same && same.id !== record?.id) {
      // An unlinked/manual plan keeps its identity and settings.
      if (same.source_key || record) throw invalid('공식 요금제가 기존 다른 식별 코드와 충돌합니다.');
      record = same;
    }
    if (record) {
      await db.run('UPDATE plans SET name=?,fee=?,source_key=? WHERE id=?', [plan.name, plan.fee, plan.id, record.id]);
    } else {
      record = await saveRecord(db, 'plans', { carrier_id: provider.id, name: plan.name, fee: plan.fee, source_key: plan.id, enabled: 1 });
      existing.push(record);
    }
    const metadata = { networks: plan.networks, source: plan.source, collected_at: now };
    if (plan.allowance) metadata.allowance = plan.allowance;
    else if (!(await db.all('SELECT id FROM carrier_plan_details WHERE id=?', [record.id])).length) metadata.allowance = '';
    await replace(db, 'carrier_plan_details', record.id, metadata);
  }
}

async function logRun(db, carrier, status, message, now, details) {
  const id = crypto.randomUUID();
  await db.run('INSERT INTO sync_runs(id,status,message,created_at) VALUES(?,?,?,?)', [id, status, carrier + ' · ' + message, now]);
  await db.run('INSERT INTO sync_run_details(run_id,value) VALUES(?,?)', [id, JSON.stringify(details)]);
}

export async function ingestCollection(db, input, now = Date.now()) {
  const carrier = choice(input?.carrier, collectionCarriers, '통신사');
  const day = koreanDay(now);
  if (input.day !== day) throw invalid('오늘의 한국 날짜와 수집 날짜가 다릅니다.');
  const lock = async () => {
    await db.run('UPDATE carrier_collection_state SET status=status WHERE id=?', [carrier]);
    return (await db.all('SELECT * FROM carrier_collection_state WHERE id=?', [carrier]))[0];
  };
  const done = state => state.run_day === day && state.status === 'success';
  try {
    return await db.transaction(async () => {
      const state = await lock();
      if (done(state)) return { status: 'already_applied' };
      if (input.failure) throw invalid(text(input.failure, '수집 실패 사유', 240));
      const plans = validatedPlans(input.plans);
      const master = new Map(plans.map(p => [p.id, p]));
      const { supports, issues } = validatedSupports(input.supports, await targets(db, carrier), master);
      if (state.last_success && (plans.length * 2 <= state.plan_count ||
        (state.support_count > 0 && supports.length * 2 <= state.support_count))) throw invalid('직전 정상 수집 대비 요금제 또는 지원금 건수가 50% 이상 감소했습니다.');
      const changed = [];
      await applyPlans(db, carrier, plans, now);
      for (const { target, amount, source } of supports) {
        await db.run('UPDATE offers SET extra=extra WHERE id=?', [target.id]);
        const row = await offer(db, target.id);
        // A change in the master fee is valid only when the collector verified the new price.
        const plan = master.get(target.plan_source);
        if (!row || row.plan_source !== target.plan_source || row.source_key !== target.source_key ||
          row.storage !== target.storage || row.join_type !== target.join_type || row.price !== target.price ||
          !row.enabled || row.sample || row.closed || row.extra > row.price ||
          row.fee !== (plan?.fee ?? target.fee)) throw invalid('갱신 중 가격 조건이 변경되었습니다.');
        const previous = await db.all('SELECT * FROM supports WHERE offer_id=?', [row.id]);
        const before = previous.find(s => s.mode === 'feed');
        if (before && Number(before.updated_at) > now) throw invalid('더 최근 지원금이 이미 있습니다.');
        const next = { offer_id: row.id, mode: 'feed', amount, source, updated_at: now, expires_at: now + freshness, signature: supportSignature(row) };
        await replace(db, 'supports', row.id + '-feed', next);
        if (!before || before.amount !== amount) {
          const manual = previous.filter(s => s.mode === 'manual');
          changed.push({ offerId: row.id, product: row.product_name, storage: row.storage, carrier: row.carrier, plan: row.plan,
            join: row.join_type, previous: before?.amount ?? null, amount, source, manual: pickSupport(row, manual, now).support_known,
            applied: pickSupport(row, [...manual, next], now).support });
        }
      }
      const status = issues.length ? 'partial' : 'success';
      await db.run('UPDATE carrier_collection_state SET run_day=?,status=?,last_success=?,plan_count=?,support_count=? WHERE id=?',
        [day, status, now, plans.length, supports.length, carrier]);
      const summary = '요금제 ' + plans.length + '개 · 연결 지원금 ' + supports.length + '개 갱신';
      await logRun(db, carrier, status, summary + (issues.length ? ' · 통신망 불일치 ' + issues.length + '개 제외' : ''), now,
        { counts: { updated: supports.length, plans: plans.length, changed: changed.length, excluded: issues.length }, changes: changed, issues: issues.slice(0, 100) });
      return { status, plans: plans.length, supports: supports.length, ...(issues.length ? { excluded: issues.length } : {}) };
    });
  } catch (error) {
    const reason = error instanceof ApiError ? error.message : '동기화 트랜잭션 실패. 기존 자료를 유지했습니다.';
    return db.transaction(async () => {
      const state = await lock();
      if (done(state)) return { status: 'already_applied' };
      await db.run('UPDATE carrier_collection_state SET run_day=?,status=? WHERE id=?', [day, 'failed', carrier]);
      await logRun(db, carrier, 'failed', reason, now, { counts: { updated: 0 }, changes: [], issues: [{ carrier, message: reason }] });
      return { status: 'failed', reason };
    });
  }
}

export async function collectionResponse(request, origin, connect) {
  const respond = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  let db;
  try {
    if (request.method !== 'POST') return respond({ error: 'method' }, 405);
    const input = await readJson(request, 2000000);
    if (!await authorizedCollector(input?.client_assertion, origin)) return respond({ error: 'unauthorized' }, 401);
    db = await connect();
    if (input.action === 'status') return respond(await collectionTask(db, input.carrier));
    if (input.action !== 'apply') return respond({ error: 'action' }, 400);
    const result = await ingestCollection(db, input);
    return respond(result, result.status === 'failed' ? 422 : 200);
  } catch (error) {
    if (error instanceof ApiError) return respond({ error: error.message }, error.status);
    throw error;
  } finally { if (db) await db.close(); }
}
