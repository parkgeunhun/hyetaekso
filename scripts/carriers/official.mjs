import { officialRequest, parseOfficial } from '../../backend/src/carrier-support.js';

const pages = {
  SKT: 'https://shop.tworld.co.kr/notice',
  KT: 'https://shop.kt.com/smart/supportAmtList.do',
  LGU: 'https://www.lguplus.com/mobile/financing-model'
};
const koreanCarrier = { SKT: 'SKT', KT: 'KT', LGU: 'LG U+' };
const joinsKT = { '01': '신규가입', '02': '번호이동', '04': '기기변경' };
const joinsSKT = { '11': '신규가입', '20': '번호이동', '31': '기기변경' };
const capacity = value => String(value ?? '').trim().toUpperCase().replace(/^(\d+)([GT])$/, '$1$2B');
const capacityFromName = name => capacity(String(name ?? '').match(/(\d+\s*[GT]B)\b/i)?.[1]?.replace(/\s/g, ''));
const planKey = (name, fee) => JSON.stringify([name?.trim(), Number(fee)]);
function displayText(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&#x2f;|&#47;/gi, '/')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#40;/g, '(').replace(/&#41;/g, ')').trim();
}
function networksOf(label = '') {
  if (/통합|5G.*LTE|LTE.*5G/i.test(label)) return ['5G', 'LTE'];
  if (/5G/i.test(label)) return ['5G'];
  if (/LTE/i.test(label)) return ['LTE'];
  return [];
}

function integer(value, label) {
  if (typeof value === 'string' && /^\d{1,3}(,\d{3})+$/.test(value)) value = value.replaceAll(',', '');
  if (!['number', 'string'].includes(typeof value) || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw new Error(label + ' 누락');
  return Number(value);
}

function namedArrays(value, key, out = []) {
  if (value && typeof value === 'object') {
    if (Array.isArray(value[key])) out.push(...value[key]);
    for (const [name, child] of Object.entries(value)) if (name !== key) namedArrays(child, key, out);
  }
  return out;
}

export function readSkt(html, catalog) {
  const read = key => JSON.parse(html.match(new RegExp('_this\\.' + key + '\\s*=\\s*parseObject\\s*\\((.+?)\\)\\s*;', 's'))?.[1] ?? 'null');
  const fee = read('selectedFee'), rows = read('products');
  if (!fee && !rows) return;
  if (!fee?.prodNm?.trim() || !Array.isArray(rows)) throw new Error('SKT 공식 요금제명 또는 단말 목록 누락');
  const selector = html.match(/id="modelNwType"[^>]*value="([^"]+)"/)?.[1];
  const plan = { id: fee.prodId, name: fee.prodNm.trim(), fee: integer(fee.basicCharge, 'SKT 월정액'),
    networks: networksOf(selector === 'PHONE' ? 'LTE' : selector) };
  catalog.plans.set(planKey(plan.name, plan.fee), plan);
  for (const row of rows) {
    if (String(row.dcMthdCd) !== '10') continue;
    if (row.prodId !== plan.id || !row.prodNm?.trim()) throw new Error('SKT 단말 요금제 불일치');
    catalog.offers.push({ model: row.modelCd, storage: capacity(row.productMem), planId: row.prodId,
      join: joinsSKT[row.scrbTypCd], price: integer(row.factoryPrice, 'SKT 출고가'), amount: integer(row.sumSaleAmt, 'SKT 공통지원금') });
  }
}

export function readNativeJson(carrier, data, params, catalog) {
  const isKT = carrier === 'KT';
  if (isKT && data.recommPplBean) {
    const row = data.recommPplBean;
    const name = displayText(row.rcmdPplNm), fee = integer(row.rcmdPplCharge, 'KT 월정액');
    if (!name || !row.onfrmCd) throw new Error('KT 공식 요금제명 또는 코드 누락');
    const key = planKey(name, fee);
    if (!catalog.plans.has(key)) catalog.plans.set(key, { id: row.onfrmCd, name, fee, networks: networksOf(row.pplType) });
  }
  const networkByCode = new Map();
  if (!isKT) for (const group of namedArrays(data, 'dvicMdlbSufuPpList')) {
    for (const plan of group.dvicMdlbSufuPpDetlList || []) {
      networkByCode.set(plan.urcMblPpCd, networksOf(group.trmPpGrpNm));
    }
  }
  for (const row of namedArrays(data, isKT ? 'punoPplList' : 'dvicMdlbSufuPpDetlList')) {
    const plan = isKT ? { id: row.onfrmCd || row.pplId, name: row.pplNm, fee: row.punoMonthUseChage, allowance: row.dataBasic } :
      { id: row.urcMblPpCd, name: row.urcMblPpNm, fee: row.urcPpBasfAmt, allowance: row.mblMcnPpDataScrnEposDscr };
    if (!plan.id || !plan.name?.trim()) throw new Error(koreanCarrier[carrier] + ' 공식 요금제명 또는 코드 누락');
    plan.name = displayText(plan.name);
    if (!plan.name) throw new Error('공식 요금제명 누락');
    plan.fee = integer(plan.fee, '공식 월정액');
    plan.networks = isKT ? networksOf(row.pplGb) : networkByCode.get(plan.id) || [];
    if (plan.allowance != null) plan.allowance = displayText(plan.allowance);
    catalog.plans.set(planKey(plan.name, plan.fee), plan);
  }
  for (const row of namedArrays(data, isKT ? 'LIST_DATA' : 'dvicMdlbSufuDtoList')) {
    const item = isKT ? { model: row.hndsetModelNm, storage: capacity(row.prodCapa) || capacityFromName(row.prodNm), planId: params.prdcCd,
      join: joinsKT[params.sbscTypeCd], price: row.ofwAmt, amount: row.simpleSupotAmnt } :
      { model: row.urcTrmMdlCd, storage: capacityFromName(row.urcTrmMdlNm),
        planId: params.urcMblPpCd, join: catalog.joinLabels.get(params.urcHphnEntrPsblKdCd), price: row.dlvrPrc, amount: row.basicPlanPuanSuptAmt };
    // KT's published simple-course amount excludes store and transfer incentives.
    if (isKT && !['NT', 'MT', 'HT'].includes(params.dscnOptnCd)) continue;
    item.price = integer(item.price, '공식 출고가');
    item.amount = integer(item.amount, '공식 공통지원금');
    if (item.amount > item.price) throw new Error('공통지원금이 출고가를 초과합니다.');
    catalog.offers.push(item);
  }
  if (!isKT) for (const row of namedArrays(data, 'urcHphnEntrPsblKdCd')) {
    if (['기기변경', '신규가입', '번호이동'].includes(row.name)) catalog.joinLabels.set(row.id, row.name);
  }
}

function publicResponse(carrier, response) {
  const url = new URL(response.url());
  if (url.protocol !== 'https:') return false;
  if (carrier === 'KT') return url.hostname === 'shop.kt.com' && [
    '/oneMinuteReform/defaultRecommPplList.json', '/oneMinuteReform/supportAmtChoiceList.json', '/mobile/retvSuFuList.json'
  ].includes(url.pathname);
  return (url.hostname === 'www.lguplus.com' || url.hostname.endsWith('.lguplus.com')) &&
    /(?:sufu|support-fund|financing-model)/i.test(url.pathname) && ['xhr', 'fetch'].includes(response.request().resourceType());
}

export async function officialCatalog(browser, carrier) {
  const page = await browser.newPage({ locale: 'ko-KR' });
  const catalog = { plans: new Map(), offers: [], joinLabels: new Map() };
  const work = [];
  let invalidData;
  page.on('response', response => {
    if (carrier === 'SKT' || !publicResponse(carrier, response) || !response.ok()) return;
    work.push((async () => {
      let data;
      try { data = await response.json(); } catch { return; }
      const request = response.request();
      let form;
      try { form = request.postDataJSON(); } catch { /* GET responses use query parameters. */ }
      const params = { ...Object.fromEntries(new URL(response.url()).searchParams), ...form };
      try { readNativeJson(carrier, data, params, catalog); } catch (e) { invalidData = e; }
    })().catch(() => {}));
  });
  try {
    const response = await page.goto(pages[carrier], { waitUntil: 'commit', timeout: 15000 });
    if (response?.ok()) {
      if (carrier === 'SKT') {
        const html = await response.text();
        readSkt(html, catalog);
      } else if (carrier === 'KT') {
        // The button is in the initial HTML. Its handlers run only after the default plan loads.
        await page.locator('#prodPaymentName').filter({ hasText: /\S/ }).waitFor({ timeout: 18000 });
        await page.locator('#btnPayChange').click({ timeout: 5000 });
        await page.locator('#pplChargeList li').first().waitFor({ timeout: 12000 });
      } else {
        // The LG U+ page requests both catalogs during hydration.
        if (!catalog.offers.length) await page.waitForResponse(r => publicResponse(carrier, r) &&
          new URL(r.url()).pathname.endsWith('/mdlb-sufu-list'), { timeout: 22000 });
      }
    }
  } catch (e) {
    if (carrier === 'SKT' && !/Timeout|net::|closed|Protocol error|aborted/i.test(e.message)) throw e;
  } finally {
    await Promise.all(work);
    await page.close();
  }
  if (invalidData) throw invalidData;
  return catalog;
}

export function matchNative(carrier, catalog, target, plan) {
  if (!plan || target.join_type === '번호이동') return null;
  const nativePlan = catalog.plans.get(planKey(plan.name, plan.fee));
  if (!nativePlan) return null;
  const model = target.source_key.split(':')[1];
  const matches = catalog.offers.filter(row => row.model === model && row.storage === target.storage &&
    row.planId === nativePlan.id && row.join === target.join_type && row.price === Number(target.price));
  if (matches.length !== 1) return null;
  return { amount: matches[0].amount, source: koreanCarrier[carrier] + ' 공식 공시', price: matches[0].price, plan: plan.name, fee: plan.fee };
}

export async function sktLinkedSupport(request, target, cache) {
  const query = officialRequest(target);
  if (!cache.has(query.url)) {
    const response = await request.get(query.url, { timeout: 18000, maxRedirects: 0 });
    if (!response.ok()) throw new Error('SKT 공개 조회 HTTP ' + response.status());
    cache.set(query.url, await response.text());
  }
  const raw = cache.get(query.url);
  const catalog = { plans: new Map(), offers: [] };
  readSkt(raw, catalog);
  const plan = [...catalog.plans.values()].find(row => row.id === target.plan_source);
  if (!plan) throw new Error('SKT 요금제명 누락');
  return { ...parseOfficial({ ...target, fee: plan.fee }, query, raw, Date.now()), plan: plan.name, fee: plan.fee, price: target.price };
}

export function enrichPlans(master, catalog, carrier) {
  const known = new Set([...master.values()].map(plan => planKey(plan.name, plan.fee)));
  for (const plan of master.values()) {
    const native = catalog.plans.get(planKey(plan.name, plan.fee));
    if (native?.allowance) {
      plan.allowance = native.allowance;
      plan.source = koreanCarrier[carrier] + ' 공식 · 스마트초이스';
    }
  }
  for (const [key, native] of catalog.plans) {
    if (known.has(key) || !native.networks?.length) continue;
    const id = carrier === 'SKT' ? native.id : carrier + '.' + native.id;
    if (master.has(id)) throw new Error('공식 요금제 식별 코드 중복');
    master.set(id, { id, name: native.name, fee: native.fee, networks: native.networks,
      allowance: native.allowance || '', source: koreanCarrier[carrier] + ' 공식 공시' });
  }
}
