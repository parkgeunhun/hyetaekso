import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { planNetworkIssue } from '../backend/src/carrier-support.js';
import { smartChoicePlans, smartChoiceSupport } from './carriers/smartchoice.mjs';
import { officialCatalog, matchNative, enrichPlans, sktLinkedSupport } from './carriers/official.mjs';

const endpoint = 'https://hyetaekso.pages.dev/api/carrier-sync';
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

async function callBackend(carrier, payload) {
  const tokenUrl = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  tokenUrl.searchParams.set('audience', endpoint);
  const auth = await fetch(tokenUrl, { headers: { authorization: 'Bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN }, redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!auth.ok) throw new Error('GitHub OIDC 발급 HTTP ' + auth.status);
  const { value } = await auth.json();
  if (!value) throw new Error('GitHub OIDC 토큰 누락');
  // Verify the short-lived assertion at the DB origin, including behind the preview's header-filtering proxy.
  const body = { ...payload, carrier, action: payload ? 'apply' : 'status', client_assertion: value };
  const response = await fetch(endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(90000),
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (response.status === 422) {
    const result = await response.json();
    throw new Error(result.reason || '통신사 자료 검증 실패');
  }
  if (!response.ok) throw new Error('혜택소 동기화 API HTTP ' + response.status);
  return response.json();
}

export async function collectSupports(request, carrier, targets, master, catalog) {
  const cache = new Map(), supports = [];
  for (const target of targets) {
    let reference = master.get(target.plan_source), result;
    const key = { id: target.id, signature: target.signature };
    if (planNetworkIssue(target, reference?.networks)) {
      // Keep the signed row in the snapshot so the API can verify the exclusion independently.
      supports.push({ ...key, skip: 'network' });
      continue;
    }
    try {
      if (target.source_key.startsWith('skt:')) {
        result = await sktLinkedSupport(request, target, cache);
        if (!reference) {
          reference = { id: target.plan_source, name: result.plan, fee: result.fee,
            networks: [target.source_key.endsWith(':5G') ? '5G' : 'LTE'], allowance: '', source: 'SKT 공식 공시' };
          master.set(reference.id, reference);
        }
      } else {
        result = matchNative(carrier, catalog, target, reference);
        if (!result && target.source_key.startsWith('smartchoice:')) result = await smartChoiceSupport(request, target, reference, cache);
        if (!result) throw new Error('공식 단말·용량·요금제·가입유형 연결 조건을 확인할 수 없습니다.');
      }
      supports.push({ ...key, ...result });
    } catch (error) {
      const model = target.source_key.split(':')[1];
      throw new Error([model, target.storage, target.plan, target.join_type, safeReason(error)].join(' · '), { cause: error });
    }
  }
  return supports;
}

export async function collect(browser, { carrier, targets }) {
  const catalog = await officialCatalog(browser, carrier);
  const context = await browser.newContext({ locale: 'ko-KR' });
  try {
    const master = await smartChoicePlans(context.request, carrier);
    enrichPlans(master, catalog, carrier);
    const supports = await collectSupports(context.request, carrier, targets, master, catalog);
    return { plans: [...master.values()], supports, officialPlans: catalog.plans.size, officialOffers: catalog.offers.length };
  } finally { await context.close(); }
}

async function main() {
  const [carrier, flag, file] = process.argv.slice(2);
  if (!['SKT', 'KT', 'LGU'].includes(carrier)) throw new Error('SKT, KT, LGU 중 통신사가 필요합니다.');
  const dry = flag === '--dry-run';
  if (flag && !dry) throw new Error('실행 옵션을 확인해 주세요.');
  const task = dry ? (file ? JSON.parse(await readFile(file, 'utf8')) : { carrier, targets: [] }) : await callBackend(carrier);
  if (task.carrier !== carrier) throw new Error('수집 대상 통신사 불일치');
  if (!dry && task.done) { console.log(carrier + ' 오늘의 정상 수집 완료. 재조회 생략.'); return; }
  let browser, result;
  try {
    browser = await chromium.launch(existsSync(edge) ? { executablePath: edge } : {});
    result = await collect(browser, task);
  } catch (error) {
    const reason = safeReason(error);
    if (!dry) await callBackend(carrier, { carrier, day: task.day, failure: reason });
    throw new Error(reason);
  } finally { await browser?.close(); }
  const { officialPlans, officialOffers, plans, supports } = result;
  const priced = supports.filter(row => !row.skip);
  const sources = [...new Set(priced.map(row => row.source.split(' (')[0]))].join(', ');
  console.log(carrier + ' · 요금제 ' + plans.length + '개 · 연결 지원금 ' + priced.length + '개 · 통신망 불일치 ' + (supports.length - priced.length) + '개 · 통신사 직접 조회 ' + officialPlans + '개 요금제/' + officialOffers + '개 가격 · 지원금 출처 ' + (sources || '연결 없음'));
  if (!dry) {
    const saved = await callBackend(carrier, { carrier, day: task.day, plans, supports });
    console.log(carrier + ' ' + saved.status);
  }
}

function safeReason(error) {
  // Avoid Playwright call logs, request headers and URLs in both CI and the staff log.
  const message = String(error?.message || '');
  if (/timeout|timed out/i.test(message)) return '공식 조회 또는 동기화 응답 시간 초과';
  const line = message.split('\n')[0];
  return !line.includes('://') && !/Bearer|token=|authorization:|password=/i.test(line) ? line.slice(0, 230) : '공개 조회에 연결하지 못했습니다.';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(safeReason(error)); process.exitCode = 1; });
}
