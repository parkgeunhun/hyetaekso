import {test,expect} from './staff-session.js';

const joins=['기기변경','번호이동','신규가입'];
const device=page=>page.getByRole('combobox',{name:'기기·용량',exact:true});
const cell=(page,name,join=joins[0])=>page.getByRole('spinbutton',{name:name+' '+join+' 추가 지원금(원)',exact:true});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const paste=(input,text)=>input.evaluate((node,value)=>{
  const clipboardData=new DataTransfer();
  clipboardData.setData('text/plain',value);
  node.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
},text);

async function mockGrid(page,count=2){
  const plans=Array.from({length:count},(_,i)=>({id:'p'+i,carrier_id:'skt',carrier:'SKT',name:'요금제 '+i,fee:30000+i*1000,enabled:1})).reverse();
  plans.push({id:'ktplan',carrier_id:'kt',carrier:'KT',name:'KT 기본',fee:50000,enabled:1},
    {id:'inactive',carrier_id:'skt',carrier:'SKT',name:'미사용',fee:10000,enabled:0});
  const caps=['256GB','512GB'].map((name,i)=>({id:'cap'+i,product_name:'갤럭시 S25',name,price:1200000+i*200000}));
  const rows=caps.flatMap(c=>plans.filter(p=>p.enabled).flatMap(p=>joins.map(join=>({
    id:c.id+'-'+p.id+'-'+joins.indexOf(join),capacity_id:c.id,price:c.price,storage:c.name,product_name:c.product_name,
    plan:p.name,plan_id:p.id,carrier:p.carrier,carrier_id:p.carrier_id,fee:p.fee,enabled:1,
    join_type:join,extra:c.id==='cap0'?50000:75000,source_key:'feed-'+c.id
  }))));
  const patches=[];
  await page.route('**/api/admin/plans',r=>r.fulfill({json:plans}));
  await page.route('**/api/admin/capacities',r=>r.fulfill({json:caps}));
  await page.route('**/api/admin/offers',r=>{
    if(r.request().method()==='GET')return r.fulfill({json:rows});
    const {changes}=r.request().postDataJSON();
    patches.push(changes);
    for(const {id,after} of changes)Object.assign(rows.find(row=>row.id===id),after);
    return r.fulfill({json:{saved:changes.length}});
  });
  return patches;
}

test('matrix shares edits, supports keyboard input, paste, bulk tools, mapping and copy across devices',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  const patches=await mockGrid(page);
  await page.goto('/admin/offers');
  await expect(button(page,'표 보기 (추천)')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.offer-table tbody tr')).toHaveCount(2);
  await expect(page.locator('.offer-table tbody tr').first()).toContainText('요금제 0');
  const first=cell(page,'요금제 0'),next=cell(page,'요금제 0','번호이동');
  await first.fill('90000');
  await first.press('Tab');await expect(next).toBeFocused();
  await next.press('Enter');await expect(cell(page,'요금제 1','번호이동')).toBeFocused();
  await page.keyboard.press('ArrowUp');await expect(next).toBeFocused();
  await next.press('ArrowDown');await expect(cell(page,'요금제 1','번호이동')).toBeFocused();
  await paste(first,'100,000원\t200000\t300000\r\n150000\t250000\t350000\r\n');
  await expect(next).toHaveValue('200000');
  await expect(cell(page,'요금제 1','신규가입')).toHaveValue('350000');
  await expect(page.locator('.matrix-edited')).toHaveCount(6);
  await paste(first,'0\t2000000');
  await expect(page.getByRole('alert')).toContainText('출고가');
  await expect(first).toHaveValue('100000');
  await page.getByLabel('요금제 전체 선택').check();
  await page.getByLabel('대상 가입 유형').selectOption('기기변경');
  await page.getByLabel('일괄 입력 금액(원)').fill('300,000');
  await button(page,'금액 적용').click();await expect(first).toHaveValue('300000');
  await button(page,'+50,000').click();await expect(cell(page,'요금제 1')).toHaveValue('350000');
  await page.getByLabel('일괄 입력 금액(원)').fill('10000');
  await button(page,'빼기').click();await expect(first).toHaveValue('340000');
  await expect(next).toHaveValue('200000');
  await button(page,'매핑 일괄 수정').click();await page.getByLabel('새 공개 조회 매핑').fill('new-feed');
  await button(page,'전체 매핑 적용').click();
  await expect(page.getByText('미저장 6개',{exact:true})).toBeVisible();
  await device(page).selectOption('cap1');
  await button(page,'다른 기종·용량에서 복사').click();
  await page.getByLabel('복사 원본').selectOption('cap0');
  await button(page,'6칸 복사').click();
  await expect(first).toHaveValue('340000');
  await expect(page.locator('.matrix-mapping')).toContainText('feed-cap1');
  await page.getByRole('button',{name:/^KT /}).click();
  await cell(page,'KT 기본').fill('99000');
  await button(page,'기존 목록 보기').click();
  await page.getByRole('combobox',{name:'통신사 필터'}).selectOption('kt');
  await page.getByLabel('가격 조건 검색').fill('512GB 기기변경');
  await expect(page.getByLabel('추가 지원금(원)',{exact:true})).toHaveValue('99000');
  await button(page,'표 보기 (추천)').click();
  await expect(cell(page,'KT 기본')).toHaveValue('99000');
  await expect(page.getByText('미저장 13개',{exact:true})).toBeVisible();
  expect(patches).toHaveLength(0);
  await button(page,'변경사항 저장').click();
  await expect(page.getByText('13개 가격 조건을 저장했습니다.')).toBeVisible();
  expect(patches.map(p=>p.length)).toEqual([13]);
  expect(patches[0].filter(x=>x.after.source_key==='new-feed')).toHaveLength(6);
  expect(patches[0].find(x=>x.id==='cap0-p0-0').before.extra).toBe(50000);
  await cell(page,'KT 기본').fill('0');await button(page,'변경 취소').click();
  await expect(cell(page,'KT 기본')).toHaveValue('99000');
});

test('large matrices split saves and keep the first column fixed on mobile',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  const patches=await mockGrid(page,35);
  await page.goto('/admin/offers');
  await page.getByLabel('요금제 전체 선택').check();
  await button(page,'+50,000').click();
  await expect(page.getByText(/최대 100개씩/)).toBeVisible();
  await button(page,'변경사항 저장').click();
  await expect(page.getByText('105개 가격 조건을 저장했습니다.')).toBeVisible();
  expect(patches.map(p=>p.length)).toEqual([100,5]);
  await expect(page.locator('.matrix-edited')).toHaveCount(0);
  const wrap=page.locator('.offer-table-wrap'),frozen=wrap.locator('tbody th').first();
  for(const width of [820,390,320]){
    await page.setViewportSize({width,height:840});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await wrap.evaluate(el=>{el.scrollLeft=0;});
    const x=(await frozen.boundingBox()).x;
    const offset=await wrap.evaluate(el=>{el.scrollLeft=el.scrollWidth;return el.scrollLeft;});
    if(width<500)expect(offset).toBeGreaterThan(0);
    expect(Math.abs((await frozen.boundingBox()).x-x)).toBeLessThan(2);
  }
});

test('duplicate shortcuts open only the conflicting drafts even after a cross-carrier change',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  await mockGrid(page);
  await page.goto('/admin/offers');
  await button(page,'기존 목록 보기').click();
  const rows=page.locator('.offer-list .offer-row');
  const source=rows.first();
  await source.locator('select').nth(0).selectOption('cap1');
  await source.locator('select').nth(1).selectOption('ktplan');
  await button(page,'표 보기 (추천)').click();
  await device(page).selectOption('cap1');
  await page.locator('.matrix-carriers button').filter({hasText:/^KT/}).click();
  await page.getByRole('alert').getByRole('button',{name:/KT 기본 · 기기변경 .*목록에서 보기/}).click();
  await expect(rows).toHaveCount(2);
  await expect(page.locator('.offer-conflicts')).toContainText('512GB');
  for(const row of await rows.all()){
    await expect(row.locator('select').nth(0)).toHaveValue('cap1');
    await expect(row.locator('select').nth(1)).toHaveValue('ktplan');
    await expect(row.locator('select').nth(2)).toHaveValue('기기변경');
  }
  await expect(page.getByText('미저장 1개',{exact:true})).toBeVisible();
  await button(page,'중복 필터 해제').click();
  await expect(rows).toHaveCount(18);
  await button(page,'변경 취소').click();
  await button(page,'표 보기 (추천)').click();
  await expect(page.locator('.offer-table')).toBeVisible();
});

test('an empty combination opens a prefilled registration and can be deleted from the list',async({page,staffCookies,baseURL})=>{
  await page.context().addCookies(staffCookies);
  const headers={origin:baseURL},name='표 등록 확인 요금제';
  const plan=await page.request.post('/api/admin/plans',{headers,data:{carrier_id:'skt',name,fee:38000,enabled:1,source_key:''}});
  expect(plan.status()).toBe(201);
  const {id}=await plan.json();
  let offer;
  try{
    await page.goto('/admin/offers');
    await page.getByRole('searchbox',{name:'기종·용량 검색'}).fill('갤럭시 Z 폴드');
    await expect(device(page)).toHaveValue('demo-7-256');
    await button(page,name+' 신규가입 추가').click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.getByRole('combobox',{name:'용량',exact:true})).toHaveValue('demo-7-256');
    await expect(dialog.getByRole('combobox',{name:'요금제',exact:true})).toHaveValue(id);
    await expect(dialog.getByRole('combobox',{name:'가입 유형',exact:true})).toHaveValue('신규가입');
    await dialog.getByLabel('추가 지원금',{exact:true}).fill('30000');
    const created=page.waitForResponse(r=>r.url().endsWith('/api/admin/offers')&&r.request().method()==='POST');
    await dialog.getByRole('button',{name:'등록',exact:true}).click();
    offer=(await (await created).json()).id;
    const input=cell(page,name,'신규가입');
    await expect(input).toHaveValue('30000');
    await input.fill('70000');await button(page,'변경사항 저장').click();
    await expect(page.getByText('1개 가격 조건을 저장했습니다.')).toBeVisible();
    await button(page,'기존 목록 보기').click();await page.getByLabel('가격 조건 검색').fill(name);
    await expect(page.getByLabel('추가 지원금(원)',{exact:true})).toHaveValue('70000');
    await page.locator('.offer-row').getByRole('button',{name:'삭제',exact:true}).click();
    await button(page,'삭제 확인').click();
    await expect(page.getByText('가격 조건을 삭제했습니다.')).toBeVisible();offer=null;
    await button(page,'표 보기 (추천)').click();await expect(button(page,name+' 신규가입 추가')).toBeVisible();
  }finally{
    if(offer)await page.request.delete('/api/admin/offers/'+offer,{headers});
    await page.request.delete('/api/admin/plans/'+id,{headers});
  }
});
