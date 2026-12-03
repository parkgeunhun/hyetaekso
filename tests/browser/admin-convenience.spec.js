import {test,expect} from '@playwright/test';

test.beforeEach(async({page,baseURL})=>{
  const signed=await page.request.post('/api/admin/login',{headers:{Origin:baseURL,'cf-connecting-ip':'198.51.100.79'},
    data:{username:'browser-admin',password:process.env.BROWSER_TEST_PASSWORD}});
  expect(signed.ok()).toBe(true);
});

test('staff can find menu names, categories and subsidy terminology from desktop or mobile',async({page})=>{
  await page.goto('/admin');
  const search=page.getByRole('searchbox',{name:'메뉴 검색'}),nav=page.getByRole('navigation',{name:'관리 메뉴'});
  await search.waitFor();
  await page.keyboard.press('Control+k');
  await expect(search).toBeFocused();
  await search.fill('공시지원금');
  await expect(nav.getByRole('link')).toHaveCount(2);
  await expect(nav.locator('[href="/admin/sync"]')).toBeVisible();
  await search.fill('통신 화면');
  await expect(nav.locator('[href="/admin/page-telecom"]')).toBeVisible();
  await search.fill('등록되지않은메뉴');
  await expect(nav.getByRole('status')).toHaveText('검색된 메뉴가 없습니다.');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(page.getByRole('link',{name:'거래처 정책 입력'})).toHaveCount(0);
  await search.fill('거래처정책');
  await expect(nav.getByRole('status')).toHaveText('검색된 메뉴가 없습니다.');
  await search.fill('추가 지원금');
  await search.press('Enter');
  await expect(page.getByRole('heading',{name:'가격 조건',exact:true})).toBeVisible();
  await page.setViewportSize({width:320,height:800});
  await page.keyboard.press('Control+k');
  await expect(search).toBeFocused();
  await search.fill('상담 접수 설정');
  await nav.getByRole('link').first().click();
  await expect(page.getByRole('heading',{name:'상담 접수 설정'})).toBeVisible();
  await expect(page.getByRole('button',{name:/관리 메뉴/})).toHaveAttribute('aria-expanded','false');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
});

test('dashboard links and product filters preserve the scope shown to staff',async({page,baseURL})=>{
  const created=[],headers={Origin:baseURL};
  const rows=[
    {suffix:'판매',status:'published',sample:0,closed:0},
    {suffix:'전시',status:'published',sample:1,closed:0},
    {suffix:'마감',status:'published',sample:0,closed:1},
    {suffix:'준비',status:'draft',sample:0,closed:0}
  ];
  try {
    for(const {suffix,...values} of rows) {
      const response=await page.request.post('/api/admin/products',{headers,data:{...values,name:'관리점검 '+suffix,manufacturer_id:'samsung'}});
      expect(response.ok()).toBe(true);created.push((await response.json()).id);
    }
    await page.goto('/admin');
    await page.getByRole('link',{name:'대기 상담 보기 ›'}).click();
    await expect(page.getByRole('combobox',{name:'상태',exact:true})).toHaveValue('접수완료');
    await page.goBack();
    const metric=page.getByRole('link',{name:/공개 휴대폰/});
    const total=await metric.locator('strong').innerText();
    await metric.click();
    const filters=page.getByRole('region',{name:'휴대폰 상품 필터'});
    const state=filters.getByRole('combobox',{name:'상품 상태'}),maker=filters.getByRole('combobox',{name:'제조사',exact:true});
    await expect(state).toHaveValue('published');
    await expect(filters.getByRole('status')).toContainText(total+'개 표시');
    await filters.getByRole('searchbox').pressSequentially('관리점검');
    await maker.selectOption('samsung');
    await expect(filters.getByRole('status')).toContainText('3개 표시');
    const records=page.locator('.admin-work tbody tr');
    await state.selectOption('selling');await expect(records).toHaveCount(1);await expect(records).toContainText('관리점검 판매');
    await page.reload();
    await expect(filters.getByRole('searchbox')).toHaveValue('관리점검');
    await expect(maker).toHaveValue('samsung');await expect(state).toHaveValue('selling');
    await expect(records.getByRole('link',{name:/고객 화면/})).toHaveAttribute('href','/phones/'+created[0]);
    await state.selectOption('sample');await expect(records).toContainText('관리점검 전시');
    await state.selectOption('closed');await expect(records).toContainText('관리점검 마감');
    await state.selectOption('draft');await expect(records).toContainText('관리점검 준비');
    await expect(records.getByRole('link',{name:/고객 화면/})).toHaveCount(0);
    await filters.getByRole('button',{name:'필터 초기화'}).click();
    await expect(page).toHaveURL(/\/admin\/products$/);
  } finally {for(const id of created)await page.request.delete('/api/admin/products/'+id,{headers});}
});

test('staff can find a price condition and enter a new dealer policy from history',async({page})=>{
  await page.goto('/admin/dealer-policies');
  const find=page.getByRole('searchbox',{name:'가격 조건 찾기'}),offer=page.getByRole('combobox',{name:'적용 조건'});
  const partner=page.getByRole('textbox',{name:'거래처',exact:true}),amount=page.getByRole('spinbutton',{name:'판매 정책 금액(원)'});
  const save=page.getByRole('button',{name:'정책 기록',exact:true}),memo=page.getByRole('textbox',{name:'메모',exact:true});
  await expect(offer.locator('option').nth(1)).toBeAttached();
  const label=await offer.locator('option').nth(1).innerText();
  const choice=await offer.locator('option').nth(1).getAttribute('value');
  await find.fill(label);await offer.selectOption(choice);
  await find.fill('일치하지않는가격조건');
  await expect(offer).toHaveValue('');await expect(save).toBeDisabled();
  await find.fill(label);await offer.selectOption(choice);
  await partner.fill('정책 편의 점검');await amount.fill('1300');await memo.fill('첫 기록 메모');
  const date=page.getByLabel('적용 시각(한국시간)',{exact:true});
  await date.fill('2025-01-11T12:00');await save.click();
  await expect(page.getByText('거래처 정책을 기록했습니다.',{exact:true})).toBeVisible();
  await expect(amount).toHaveValue('');await expect(save).toBeDisabled();
  const first=page.locator('.policy-history li').filter({hasText:'정책 편의 점검 · 1,300원'});
  await first.getByRole('button',{name:'이 조건으로 새 정책'}).click();
  await expect(amount).toBeFocused();await expect(amount).toHaveValue('');await expect(memo).toHaveValue('');
  await expect(partner).toHaveValue('정책 편의 점검');await expect(offer).toHaveValue(choice);await expect(date).not.toHaveValue('2025-01-11T12:00');
  await amount.fill('-400');await save.click();
  await expect(page.locator('.policy-history li').filter({hasText:'정책 편의 점검 · -400원'})).toBeVisible();
  await expect(first).toContainText('첫 기록 메모');
});
