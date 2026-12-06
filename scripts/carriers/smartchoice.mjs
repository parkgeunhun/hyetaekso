import { officialRequest, parseOfficial } from '../../backend/src/carrier-support.js';

const origin = 'https://m.smartchoice.or.kr';
const endpoint = path => origin + '/smc/mobile/' + path + '.do';

export async function publicJson(request, path, form) {
  const response = await request.post(endpoint(path), { form, timeout: 18000, maxRedirects: 0 });
  if (!response.ok()) throw new Error('스마트초이스 공개 조회 HTTP ' + response.status());
  const raw = await response.text();
  if (Buffer.byteLength(raw) > 2000000) throw new Error('스마트초이스 공개 자료 크기 초과');
  try { return JSON.parse(raw); } catch { throw new Error('스마트초이스 공개 응답 형식 변경'); }
}

export async function smartChoicePlans(request, carrier) {
  const plans = new Map();
  for (const network of ['5G', 'LTE']) {
    const form = { dan_Company: carrier, planSKTService: '', planKTService: '', planLGUService: '',
      searchType: 'danTelSearch', orderPrice: 'A', orderData: '' };
    form['plan' + carrier + 'Service'] = 'PHONE_' + network;
    const [data] = await publicJson(request, 'getTelPlanList', form);
    if (!Array.isArray(data?.listData) || !data.listData.length ||
      data.listData.length !== Number(data.listDataSize)) throw new Error('스마트초이스 요금제 목록 누락');
    for (const row of data.listData) {
      if (row.dan_Company !== carrier) throw new Error('스마트초이스 요금제 통신사 불일치');
      // GL is an integrated tariff. Record only the networks whose published selector returned it.
      if (row.dan_Service !== network && row.dan_Service !== 'GL') throw new Error('스마트초이스 요금제 통신망 불일치');
      const id = row.dan_Plan_Code, name = row.dan_Plan_Name?.trim(), fee = row.plan_price;
      if (!id || !name || !Number.isSafeInteger(fee) || fee < 0) throw new Error('스마트초이스 요금제명 또는 월정액 누락');
      const prior = plans.get(id);
      if (prior && (prior.name !== name || prior.fee !== fee)) throw new Error('스마트초이스 요금제 코드 중복');
      const plan = prior || { id, name, fee, networks: [], allowance: row.plan_Display_Data?.trim() || '', source: '스마트초이스' };
      if (!plan.networks.includes(network)) plan.networks.push(network);
      plans.set(id, plan);
    }
  }
  return plans;
}

export async function smartChoiceSupport(request, row, plan, cache) {
  if (!plan) throw new Error('연결된 공식 요금제가 공개 요금제 목록에 없습니다.');
  const target = officialRequest(row);
  if (!cache.has(target.body)) cache.set(target.body, await publicJson(request, 'getPriceCompare', Object.fromEntries(new URLSearchParams(target.body))));
  const data = cache.get(target.body);
  const info = data?.[0]?.priceCompareInfo;
  if (!info) throw new Error('스마트초이스에 해당 단말·요금제의 지원금 정보가 없습니다.');
  if (typeof info.dan_Plan_Name !== 'string' || !info.dan_Plan_Name.trim()) throw new Error('스마트초이스 단말의 요금제명 누락');
  if (info.dan_Plan_Name.trim() !== plan.name) throw new Error('스마트초이스 단말의 요금제명 불일치');
  const result = parseOfficial({ ...row, fee: plan.fee }, target, JSON.stringify(data), Date.now());
  return { ...result, price: Number(info.factoryPrice), plan: plan.name, fee: plan.fee };
}
