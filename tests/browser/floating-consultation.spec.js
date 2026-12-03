import {test,expect} from '@playwright/test';

const launcher=page=>page.getByRole('button',{name:'상담하기',exact:true});
const consultation=page=>page.getByRole('dialog',{name:'상담 신청',exact:true});
const choice=page=>page.getByRole('group',{name:'상담 방법 선택'});
const call=page=>choice(page).getByRole('button',{name:'전화 상담 신청',exact:true});
const kakaoUrl='https://pf.kakao.com/_cxkxjNX';
const instagramUrl='https://www.instagram.com/hyetaekso?exln=bXhhYndlMnlnd3ll&utm_source=qr';

async function checkCorner(page) {
  const button=launcher(page);
  await expect(button).toHaveCount(1);
  await expect(page.locator('.consultation-switch')).toHaveCSS('position','fixed');
  await expect(button).toHaveCSS('border-radius','50%');
  const box=await button.boundingBox(),viewport=page.viewportSize();
  expect(box.width).toBe(box.height);
  expect(box.width).toBeGreaterThanOrEqual(44);
  const right=viewport.width-box.x-box.width,bottom=viewport.height-box.y-box.height;
  for(const distance of [right,bottom]){
    expect(distance).toBeGreaterThanOrEqual(8);
    expect(distance).toBeLessThanOrEqual(44);
  }
  return box;
}

test('floating consultation stays in the corner and opens with the current service',async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/insurance');
  const button=launcher(page),dialog=consultation(page);
  const initial=await checkCorner(page);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
  expect(await checkCorner(page)).toEqual(initial);

  await button.focus();
  await page.keyboard.press('Enter');
  await expect(call(page)).toBeFocused();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('combobox',{name:'상담 유형'})).toHaveValue('보험');
  await expect(page).toHaveURL(/\/insurance$/);
  await expect(button).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();

  await page.getByRole('banner').getByRole('link',{name:'휴대폰',exact:true}).click();
  await expect(page).toHaveURL(/\/phones$/);
  await button.click();
  await call(page).click();
  await expect(dialog.getByRole('combobox',{name:'상담 유형'})).toHaveValue('휴대폰');
  await dialog.getByRole('button',{name:'닫기'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();
});

test('footer links and floating Kakao option open the supplied profiles without submitting a call request',async({page,context})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/');
  const channels=page.getByRole('navigation',{name:'혜택소 소셜 채널'});
  const kakao=channels.getByRole('link',{name:'카카오톡 채널 추가'});
  const instagram=channels.getByRole('link',{name:'혜택소 인스타그램'});
  await expect(page.locator('.site-footer .footer-grid > div').first().locator('.footer-social')).toBeVisible();
  for(const [link,url] of [[kakao,kakaoUrl],[instagram,instagramUrl]]){
    await expect(link).toHaveAttribute('href',url);
    await expect(link).toHaveAttribute('target','_blank');
    await expect(link).toHaveAttribute('rel',/noopener/);
  }
  await context.route('https://pf.kakao.com/**',route=>route.fulfill({contentType:'text/html',body:'<title>channel</title>'}));
  await channels.scrollIntoViewIfNeeded();
  await launcher(page).click();
  await expect(consultation(page)).toHaveCount(0);
  const chat=choice(page).getByRole('link',{name:'카카오톡 상담 신청',exact:true});
  await expect(chat).toHaveAttribute('href',kakaoUrl);
  await expect(choice(page)).toHaveCSS('opacity','1');
  await page.keyboard.press('Escape');
  await expect(launcher(page)).toBeFocused();
  await expect(choice(page)).toHaveCount(0);
  await launcher(page).click();
  await page.locator('.footer-sign').click();
  await expect(choice(page)).toHaveCount(0);
  await launcher(page).click();
  const [popup]=await Promise.all([page.waitForEvent('popup'),chat.click()]);
  await expect(popup).toHaveURL(kakaoUrl);
  await popup.close();
  await expect(consultation(page)).toHaveCount(0);
  await expect(choice(page)).toHaveCount(0);
  await expect(launcher(page)).toHaveAttribute('aria-expanded','false');
});

test.describe('mobile floating consultation',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:320,height:740}});
  test('both contact options fit narrow screens and leave the current page intact',async({page})=>{
    await page.goto('/phones');
    await launcher(page).tap();
    await expect(call(page)).toBeVisible();
    const menu=choice(page), box=await menu.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(320);
    expect(box.y).toBeGreaterThan(0);
    await expect(menu.getByRole('link',{name:'카카오톡 상담 신청'})).toHaveAttribute('href',kakaoUrl);
    await expect(menu).toHaveCSS('opacity','1');
    await page.locator('.consultation-launcher').tap();
    await expect(menu).toHaveCount(0);
    await expect(page).toHaveURL(/\/phones$/);
  });
  test('opens the public form on account recovery, staff sign-in and the staff workspace',async({page})=>{
    const button=launcher(page),dialog=consultation(page);
    await page.goto('/admin');
    await expect(page.getByRole('heading',{name:'관리자 로그인'})).toBeVisible();
    await checkCorner(page);
    await button.tap();
    await call(page).tap();
    await expect(dialog.getByRole('button',{name:'무료 견적·혜택 안내받기',exact:true})).toBeEnabled();
    await dialog.getByRole('button',{name:'닫기'}).tap();

    await page.getByRole('link',{name:'관리자 비밀번호 찾기'}).tap();
    await expect(page.getByRole('heading',{name:'관리자 비밀번호 찾기'})).toBeVisible();
    await button.tap();
    await call(page).tap();
    await expect(dialog.getByRole('combobox',{name:'상담 유형'})).toHaveValue('고객문의');
    await dialog.getByRole('button',{name:'닫기'}).tap();
    await page.goBack();

    await page.getByLabel('아이디',{exact:true}).fill('browser-admin');
    await page.getByLabel('비밀번호',{exact:true}).fill(process.env.BROWSER_TEST_PASSWORD);
    await page.getByRole('button',{name:'로그인',exact:true}).tap();
    await expect(page.locator('.admin-work')).toBeVisible();
    await checkCorner(page);
    await button.tap();
    await call(page).tap();
    await expect(dialog.getByRole('button',{name:'무료 견적·혜택 안내받기',exact:true})).toBeEnabled();
    await dialog.getByRole('button',{name:'닫기'}).tap();
    await expect(page.locator('.admin-work')).toBeVisible();
  });
});
