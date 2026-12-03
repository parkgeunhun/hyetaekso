import {test,expect} from '@playwright/test';

async function openCalculator(page) {
  const offer={carrier:'SKT',join_type:'기기변경',storage:'256GB',fee:69000,price:1200000,extra:120000};
  const offers=[
    {...offer,id:'known',plan_id:'known',plan:'기본 요금제',support:240000,support_known:true},
    {...offer,id:'pending',plan_id:'pending',plan:'확인 중 요금제',support:0,support_known:false},
    {...offer,id:'zero',plan_id:'zero',plan:'지원금 없는 요금제',extra:0,support:0,support_known:true},
    {...offer,id:'light',plan_id:'light',plan:'라이트',price:2278100,fee:45000,extra:0,support:0,support_known:true}
  ];
  await page.route('**/api/products/help-example',route=>route.fulfill({json:{
    id:'help-example',name:'도움말 확인 모델',sample:1,closed:0,colors:[],offers
  }}));
  await page.route('**/api/product-events/help-example',route=>route.fulfill({status:204}));
  await page.goto('/phones/help-example');
  return page.getByRole('region',{name:'구매 조건 선택'});
}

test('quote help opens on hover and keyboard focus without selecting a purchase condition',async({page})=>{
  const configure=[];
  page.on('request',request=>{
    if(request.url().endsWith('/api/product-events/help-example')&&request.postDataJSON()?.kind==='configure')configure.push(true);
  });
  const panel=await openCalculator(page);
  const button=panel.getByRole('button',{name:'요금제 도움말',exact:true});
  const select=panel.getByRole('combobox',{name:'요금제',exact:true});
  const tip=page.getByRole('tooltip');
  await button.hover();
  await expect(tip).toContainText('기기 할부금');
  await expect(button).toHaveAccessibleDescription(/통신 요금/);
  await tip.hover();
  await expect(tip).toBeVisible();
  await panel.getByRole('heading').hover();
  await expect(tip).toHaveCount(0);
  await button.hover();
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
  await select.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(button).toBeFocused();
  await expect(tip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await expect(tip).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(tip).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(select).toBeFocused();
  await expect(tip).toHaveCount(0);
  await expect(select).toHaveValue('pending');
  await expect(panel.locator('.quote-total')).toHaveCount(1);
  expect(configure).toHaveLength(0);
});

test('quote help explains the selected discount, unknown support and live monthly breakdown',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  const panel=await openCalculator(page);
  for(const name of ['SKT','기기변경','256GB'])await panel.getByRole('button',{name,exact:true}).click();
  const select=panel.getByRole('combobox',{name:'요금제',exact:true});
  await select.selectOption('known');
  await panel.getByRole('button',{name:'공통지원금',exact:true}).click();
  const total=panel.locator('.quote-total strong'),tip=page.getByRole('tooltip');
  const help=label=>panel.getByRole('button',{name:label+' 도움말',exact:true});
  const extraHelp=help('추가 지원금'),extraAmount=panel.locator('.quote-extra > b');
  const rows=panel.locator('.quote-box .quote-line');
  await expect(rows.locator('button')).toHaveCount(8);
  await expect(rows.locator('b,strong')).toHaveText([
    '1,200,000원','240,000원','0원','120,000원','840,000원','35,000원','69,000원','104,000원'
  ]);
  for(const [index,label] of ['출고가','공통지원금','선택약정 월 할인','추가 지원금','단말기 원금','월 기기 할부금','월 요금제 금액','월 예상 납부액'].entries()) {
    await expect(rows.nth(index).getByRole('button')).toHaveAccessibleName(label+' 도움말');
  }
  await expect(extraAmount).toHaveText('120,000원');
  await expect(panel.locator('.price-advantage')).toHaveText('월 7,250원 유리');
  await expect(extraAmount).toHaveCSS('animation-name','quote-extra-shine');
  await expect(extraAmount).toHaveCSS('animation-iteration-count','infinite');
  await extraHelp.hover();
  await expect(tip).toHaveText('혜택소 단독 추가 지원금');
  await expect(extraHelp).toHaveAccessibleDescription('혜택소 단독 추가 지원금');
  await expect(extraHelp.locator('span')).toHaveCSS('animation-name','quote-help-halo');
  await expect(extraHelp.locator('span')).toHaveCSS('animation-iteration-count','infinite');
  await expect(total).toHaveText('104,000원');
  await help('월 예상 납부액').hover();
  await expect(tip).toContainText('월 통신요금 69,000원과 월 기기 할부금 35,000원');
  await expect(tip).toContainText('할부 이자');
  await help('단말기 원금').hover();
  await expect(tip).toHaveCount(1);
  await expect(tip).toContainText('할부로 나눠 낼 금액');
  await panel.getByRole('group',{name:'할인 방식',exact:true}).getByRole('button',{name:'선택약정 25%',exact:true}).click();
  await expect(total).toHaveText('96,750원');
  await help('공통지원금').hover();
  await expect(tip).toContainText('0원');
  await help('선택약정 월 할인').hover();
  await expect(tip).toContainText('17,250원');
  await panel.getByRole('group',{name:'할부 개월',exact:true}).getByRole('button',{name:'36개월',exact:true}).click();
  await help('월 예상 납부액').hover();
  await expect(tip).toContainText('월 통신요금 51,750원과 월 기기 할부금 30,000원');
  await expect(total).toHaveText('81,750원');
  await select.selectOption('light');
  await expect(rows.locator('b,strong')).toHaveText([
    '2,278,100원','0원','11,250원','0원','2,278,100원','63,281원','33,750원','97,031원'
  ]);
  await help('월 기기 할부금').hover();
  await expect(tip).toContainText('36개월');
  await help('월 요금제 금액').hover();
  await expect(tip).toContainText('월정액 45,000원에서 선택약정 할인 11,250원');
  await panel.getByRole('button',{name:'공통지원금',exact:true}).click();
  await select.selectOption('pending');
  await expect(panel.locator('.price-advantage')).toHaveCount(0);
  const supportRow=panel.locator('.quote-line').filter({has:page.getByRole('button',{name:'공통지원금 도움말',exact:true})});
  await expect(supportRow.locator('b')).toHaveText('확인 중');
  await help('공통지원금').hover();
  await expect(tip).toContainText('공통지원금을 빼기 전');
  await help('월 예상 납부액').hover();
  await expect(tip).toContainText('공통지원금 확인 전 금액');
  await select.selectOption('zero');
  await expect(extraAmount).toHaveText('0원');
  await expect(supportRow.locator('b')).toHaveText('0원');
  await help('공통지원금').hover();
  await expect(tip).toContainText('기기 할인액');
  await expect(tip).not.toContainText('아직 확인되지');
  await select.hover();
  await expect(tip).toHaveCount(0);
});

test.describe('touch quote help',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:320,height:740}});
  test('quote help toggles on tap, stays inside the mobile viewport and works in dark mode',async({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    const panel=await openCalculator(page),tip=page.getByRole('tooltip');
    const plan=panel.getByRole('button',{name:'요금제 도움말',exact:true});
    const months=panel.getByRole('button',{name:'할부 개월 도움말',exact:true});
    await page.getByRole('button',{name:'전체 메뉴 열기'}).tap();
    await page.getByRole('button',{name:'다크 모드',exact:true}).tap();
    await page.getByRole('button',{name:'전체 메뉴 닫기'}).tap();
    for(const width of [320,390]) {
      await page.setViewportSize({width,height:740});
      await plan.tap();
      await expect(tip).toContainText('통신 요금');
      await expect(plan).toHaveAttribute('aria-expanded','true');
      await months.tap();
      await expect(tip).toHaveCount(1);
      await expect(tip).toContainText('할부 기간');
      await expect(plan).toHaveAttribute('aria-expanded','false');
      await expect(tip.locator('.quote-help-copy')).toHaveCSS('background-color','rgb(24, 35, 50)');
      const box=await tip.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
      expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(740);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
      await months.tap();
      await expect(tip).toHaveCount(0);
      await plan.tap();
      await panel.getByRole('heading').tap();
      await expect(tip).toHaveCount(0);
    }
    await page.setViewportSize({width:320,height:740});
    for(const name of ['SKT','기기변경','256GB'])await panel.getByRole('button',{name,exact:true}).tap();
    await panel.getByRole('combobox',{name:'요금제',exact:true}).selectOption('known');
    await panel.getByRole('button',{name:'공통지원금',exact:true}).tap();
    const extraHelp=panel.getByRole('button',{name:'추가 지원금 도움말',exact:true});
    await extraHelp.tap();
    await expect(tip).toHaveText('혜택소 단독 추가 지원금');
    await expect(tip).toBeInViewport({ratio:1});
    await expect(extraHelp.locator('span')).toHaveCSS('animation-name','none');
    await expect(panel.locator('.quote-extra > b')).toHaveCSS('animation-name','none');
    const amount=panel.locator('.quote-total strong');
    await expect(amount).toHaveText('104,000원');
    await expect(panel.locator('.quote-installment b')).toHaveText('35,000원');
    await expect(panel.locator('.quote-installment + .quote-line b')).toHaveText('69,000원');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
    const amountLines=await amount.evaluate(el=>{
      const range=document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    });
    expect(amountLines).toBe(1);
    await panel.getByRole('button',{name:'월 예상 납부액 도움말',exact:true}).tap();
    await expect(tip).toContainText('월 기기 할부금 35,000원');
    await expect(tip).toBeInViewport({ratio:1});
    const totalBounds=await amount.boundingBox(),helpBounds=await tip.boundingBox();
    expect(helpBounds.y>=totalBounds.y+totalBounds.height||helpBounds.y+helpBounds.height<=totalBounds.y).toBe(true);
  });
});
