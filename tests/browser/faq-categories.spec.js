import {test,expect} from './staff-session.js';

test('FAQ categories follow the question from the editor to the support tabs and board',async({page,staffCookies,baseURL})=>{
  await page.context().addCookies(staffCookies);
  const title='렌탈 신청 후 설치 일정은 어떻게 확인하나요?';
  const dialog=page.getByRole('dialog');
  const select=dialog.getByRole('combobox',{name:'분류',exact:true});
  const row=page.getByRole('row').filter({hasText:title});
  let id;
  try {
    await page.goto('/admin/board-faq');
    await page.getByRole('button',{name:'+ 새 항목',exact:true}).click();
    const categories=['통신','렌탈','이사·홈','공간','모빌리티','보험','사업자 서비스','가맹안내','기타'];
    await expect(select.locator('option')).toHaveText(categories);
    await select.selectOption('렌탈');
    await dialog.getByLabel('제목',{exact:true}).fill(title);
    await dialog.getByLabel('본문',{exact:true}).fill('담당자가 전화로 일정을 안내합니다.');
    await dialog.getByRole('combobox',{name:'공개 상태',exact:true}).selectOption('published');
    const created=page.waitForResponse(r=>r.url().endsWith('/api/admin/content')&&r.request().method()==='POST');
    await dialog.getByRole('button',{name:'저장',exact:true}).click();
    const response=await created;
    expect(response.status()).toBe(201);
    id=(await response.json()).id;
    await expect(row.locator('.faq-category')).toHaveText('렌탈');
    await row.getByRole('button',{name:'수정',exact:true}).click();
    await expect(select).toHaveValue('렌탈');
    await select.selectOption('이사·홈');
    await dialog.getByRole('button',{name:'저장',exact:true}).click();
    await expect(row.locator('.faq-category')).toHaveText('이사·홈');

    await page.setViewportSize({width:360,height:800});
    await page.goto('/support');
    const question=page.locator('.faq-list details').filter({hasText:title});
    await expect(question.locator('summary .faq-category')).toHaveText('이사·홈');
    await expect(page.locator('.tabs button')).toHaveText(['전체',...categories]);
    await page.getByRole('button',{name:'렌탈',exact:true}).click();
    await expect(question).toHaveCount(0);
    await page.getByRole('button',{name:'이사·홈',exact:true}).click();
    await question.locator('.faq-category').click();
    await expect(question.locator('p')).toContainText('담당자');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
    await page.goto('/board/faq');
    const link=page.getByRole('link').filter({hasText:title});
    await expect(link.locator('.faq-category')).toHaveText('이사·홈');
    await link.click();
    await expect(page.locator('.section-head h2 .faq-category')).toHaveText('이사·홈');
  } finally {
    if(id)expect((await page.request.delete('/api/admin/content/'+id,{headers:{origin:baseURL}})).ok()).toBe(true);
  }
});

test('legacy FAQ categories stay selectable and empty categories appear under 기타',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  const questions=[
    {id:'legacy',kind:'faq',category:'배송·설치',title:'배송일 안내',body:'사전 연락',status:'published'},
    {id:'empty',kind:'faq',category:'',title:'일반 안내',body:'기본 답변',status:'published'}
  ];
  await page.route('**/api/admin/content?kind=faq',route=>route.fulfill({json:questions}));
  await page.route('**/api/content/faq',route=>route.fulfill({json:questions}));
  await page.goto('/admin/board-faq');
  await page.getByRole('row').filter({hasText:'배송일 안내'}).getByRole('button',{name:'수정'}).click();
  await expect(page.getByRole('combobox',{name:'분류',exact:true})).toHaveValue('배송·설치');
  await page.goto('/support');
  for(const category of ['기타','배송·설치']) {
    await page.getByRole('button',{name:category,exact:true}).click();
    await expect(page.locator('.faq-list .faq-category')).toHaveText([category]);
  }
});
