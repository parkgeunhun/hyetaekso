import {test,expect} from './staff-session.js';

test('Korean IME replaces composing jamo without duplicating phone search text',async({page})=>{
  const cdp=await page.context().newCDPSession(page);
  const search=page.getByRole('searchbox',{name:'모델 검색'});
  const query=()=>new URL(page.url()).searchParams.get('name')||'';
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:844});
    await page.goto('/phones?months=36&sort=name');
    await search.click();
    let committed='';
    // Unlike fill(), Chromium's IME protocol exercises the live composition range.
    for(const steps of [['ㄱ','가','갤'],['ㄹ','러','럭'],['ㅅ','시']]){
      for(const text of steps){
        await cdp.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
        await expect(search).toHaveValue(committed+text);
        expect(query()).toBe(committed);
      }
      const text=steps.at(-1);
      await cdp.send('Input.insertText',{text});
      committed+=text;
      await expect.poll(query).toBe(committed);
    }
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('갤럭시');
    await expect(page.locator('.catalog-card').first()).toContainText('갤럭시');
    await search.press('Backspace');
    await expect.poll(query).toBe('갤럭');
    await page.keyboard.insertText('시 S26 Ultra');
    await expect.poll(query).toBe('갤럭시 S26 Ultra');
    await expect(page.locator('.catalog-card')).toHaveCount(1);
    await page.getByRole('button',{name:'검색어 갤럭시 S26 Ultra 해제'}).click();
    await expect(search).toHaveValue('');
    expect(query()).toBe('');
    expect(new URL(page.url()).searchParams.get('months')).toBe('36');
    await expect(page.getByRole('combobox',{name:'정렬',exact:true})).toHaveValue('name');
  }
  await cdp.detach();
});

test('phone filters survive a detail visit and can be cleared',async({page})=>{
  await page.goto('/phones');
  await page.getByRole('searchbox',{name:'모델 검색'}).fill('S26 Ultra');
  await page.getByRole('combobox',{name:'정렬',exact:true}).selectOption('name');
  const phones=page.locator('.catalog-card');
  await expect(phones).toHaveCount(1);
  await phones.first().click();
  await expect(page.getByRole('heading',{name:'구매 조건 선택',exact:true})).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('searchbox',{name:'모델 검색'})).toHaveValue('S26 Ultra');
  await expect(page.getByRole('combobox',{name:'정렬',exact:true})).toHaveValue('name');
  await expect(phones).toHaveCount(1);
  await page.reload();
  await expect(phones).toHaveCount(1);
  await page.getByRole('searchbox',{name:'모델 검색'}).fill('없는모델');
  await expect(phones).toHaveCount(0);
  await expect(page.getByText('조건에 맞는 모델이 없습니다.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'검색 조건 초기화',exact:true}).click();
  await expect(page.getByRole('searchbox',{name:'모델 검색'})).toHaveValue('');
  await expect(page.getByRole('combobox',{name:'정렬',exact:true})).toHaveValue('display');
  await expect(page.getByRole('button',{name:'검색 조건 초기화',exact:true})).toBeDisabled();
  expect(await phones.count()).toBeGreaterThan(1);
});

test('FAQ search matches answers and combines with service categories',async({page})=>{
  await page.goto('/support');
  const query=page.getByRole('searchbox',{name:'질문 검색',exact:true});
  await query.fill('예상 금액');
  const questions=page.locator('.faq-list details');
  await expect(questions).toHaveCount(1);
  await questions.locator('summary').click();
  await expect(questions.locator('p')).toContainText('예상 금액');
  await page.getByRole('button',{name:'보험',exact:true}).click();
  await expect(questions).toHaveCount(0);
  await expect(page.getByText('검색 결과가 없습니다. 다른 검색어나 분류를 선택해 주세요.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'검색 조건 초기화',exact:true}).click();
  await expect(query).toHaveValue('');
  await expect(questions).toHaveCount(1);
  await expect(page.getByRole('navigation',{name:'고객센터 게시판'})).toBeVisible();
});

test('a consultation dialog keeps the background still and restores scrolling on close',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/rental');
  await page.evaluate(()=>window.scrollTo(0,500));
  await page.getByRole('banner').getByRole('link',{name:'상담 신청',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'상담 신청',exact:true});
  await expect(dialog).toBeVisible();
  const before=await page.evaluate(()=>window.scrollY);
  await expect(page.locator('html')).toHaveCSS('overflow-y','hidden');
  await page.mouse.move(2,400);
  await page.mouse.wheel(0,500);
  expect(await page.evaluate(()=>window.scrollY)).toBe(before);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveCSS('overflow-y','hidden');
  await page.mouse.wheel(0,300);
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(before);
});

test('banner edits support grouped undo, keyboard placement and drafts across navigation',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  await page.goto('/admin/page-rental');
  const editor=page.getByRole('region',{name:'배너 편집기',exact:true});
  await expect(editor).toBeVisible();
  const saved=await (await page.request.get('/api/admin/appearance')).json();
  const slot=await page.getByRole('combobox',{name:'편집할 위치',exact:true}).inputValue();
  const undo=editor.getByRole('button',{name:'되돌리기',exact:true});
  const redo=editor.getByRole('button',{name:'다시 실행',exact:true});
  await expect(undo).toBeDisabled();
  await editor.getByRole('combobox',{name:'편집할 요소',exact:true}).selectOption('headline');
  const text=editor.getByRole('textbox',{name:/문구 내용/});
  const original=await text.textContent();
  await text.fill('임시 보관 배너');
  await text.pressSequentially(' 수정');
  await undo.click();
  await expect(text).toHaveText(original);
  await redo.click();
  await expect(text).toHaveText('임시 보관 배너 수정');

  const preview=editor.getByRole('button',{name:'미리보기 문구 임시 보관 배너 수정',exact:true});
  await expect(preview).toBeVisible();
  const options=editor.getByRole('button',{name:'문구 세부 옵션',exact:true});
  await expect(editor.getByText('문구 전체 설정',{exact:true})).toHaveCount(0);
  await options.click();
  await preview.focus();
  const x=editor.getByLabel('X 좌표 (%)',{exact:true});
  const initialX=Number(await x.inputValue());
  await page.keyboard.press('ArrowRight');
  await expect(x).toHaveValue(String(initialX+1));
  await page.keyboard.press('Shift+ArrowRight');
  await expect(x).toHaveValue(String(initialX+6));
  await undo.click();
  await expect(x).toHaveValue(String(initialX+1));

  await preview.scrollIntoViewIfNeeded();
  const bounds=await preview.boundingBox();
  await page.mouse.move(bounds.x+10,bounds.y+10);
  await page.mouse.down();
  await page.mouse.move(bounds.x+65,bounds.y+25,{steps:5});
  await page.mouse.up();
  expect(Number(await x.inputValue())).toBeGreaterThan(initialX+1);
  await undo.click();
  await expect(x).toHaveValue(String(initialX+1));
  await options.click();
  await expect(x).toHaveCount(0);
  await expect(page.getByText(/미저장 변경 내용은 이 탭에 임시 보관됩니다/)).toBeVisible();

  const positions=page.getByRole('combobox',{name:'편집할 위치',exact:true});
  const other=await positions.locator('option').nth(1).getAttribute('value');
  await positions.selectOption(other);
  await expect(editor).toHaveCount(0);
  await positions.selectOption(slot);
  await editor.getByRole('combobox',{name:'편집할 요소',exact:true}).selectOption('headline');
  await expect(text).toHaveText('임시 보관 배너 수정');
  await page.goto('/admin');
  await page.goto('/admin/page-rental');
  await editor.getByRole('combobox',{name:'편집할 요소',exact:true}).selectOption('headline');
  await expect(text).toHaveText('임시 보관 배너 수정');
  await expect(page.getByText(/이 탭에 임시 보관한 편집 내용을 복원했습니다/)).toBeVisible();
  expect((await (await page.request.get('/api/admin/appearance')).json())[slot]).toEqual(saved[slot]);

  await page.getByRole('button',{name:'미저장 변경 취소',exact:true}).click();
  await editor.getByRole('combobox',{name:'편집할 요소',exact:true}).selectOption('headline');
  await expect(text).toHaveText(original);
  await expect(undo).toBeDisabled();
  await page.getByRole('button',{name:'기본값 복원',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'취소',exact:true}).click();
  expect((await (await page.request.get('/api/admin/appearance')).json())[slot]).toEqual(saved[slot]);

  await text.fill('저장되는 배너');
  const composer=editor.getByRole('region',{name:'문구 내용 편집기'});
  const mode=name=>composer.getByRole('button',{name,exact:true});
  await expect(mode('꾸미기')).toHaveAttribute('aria-pressed','true');
  await text.press('Control+a');
  await mode('더보기').click();
  await mode('햇살 강조').click();
  await composer.getByLabel('글꼴',{exact:true}).selectOption('Gaegu');
  await composer.getByLabel('자간',{exact:true}).selectOption('1px');
  await mode('HTML').click();
  await expect(composer.getByLabel('문구 내용 HTML')).toHaveValue(/letter-spacing: 1px/);
  await mode('미리보기').click();
  await expect(composer.locator('.blog-preview span[style]')).toHaveCSS('font-family',/Gaegu/);
  await mode('꾸미기').click();
  const panel=editor.locator('.banner-editor-controls');
  for (const width of [1366,390]) {
    await page.setViewportSize({width,height:960});
    await expect(editor.locator('.hero-text-plane')).toBeVisible();
    await expect(editor.locator('.banner-text-properties')).toHaveCount(0);
    expect((await text.boundingBox()).height).toBeGreaterThanOrEqual(160);
    expect((await text.boundingBox()).width).toBeGreaterThanOrEqual((await composer.boundingBox()).width-4);
    expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({width:1366,height:960});
  await page.getByRole('button',{name:'화면 설정 저장',exact:true}).click();
  await expect(page.getByText('공개 화면에 반영했습니다.',{exact:true})).toBeVisible();
  expect(await page.evaluate(key=>sessionStorage.getItem(key),'hyetaekso-appearance-draft:v1:'+slot)).toBeNull();
  await page.reload();
  await editor.getByRole('combobox',{name:'편집할 요소',exact:true}).selectOption('headline');
  await expect(text).toHaveText('저장되는 배너');
  await expect(text.locator('span')).toHaveCSS('letter-spacing','1px');
  await expect(text.locator('span')).toHaveCSS('font-family',/Gaegu/);
  await expect(editor.locator('.banner-text-item span[style]').filter({hasText:'저장되는 배너'})).toHaveCSS('background-color','rgb(255, 227, 153)');
  await page.getByRole('button',{name:'기본값 복원',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'기본값으로 복원',exact:true}).click();
  await expect(page.getByText('기본 이미지와 문구를 복원했습니다.',{exact:true})).toBeVisible();
});
