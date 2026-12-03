import {test,expect} from '@playwright/test';

const launcher=page=>page.getByRole('button',{name:'상담하기',exact:true});
const consultation=page=>page.getByRole('dialog',{name:'상담 신청',exact:true});

async function checkCorner(page) {
  const button=launcher(page);
  await expect(button).toHaveCount(1);
  await expect(button).toHaveCSS('position','fixed');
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
  await expect(dialog.getByRole('combobox',{name:'상담 유형'})).toHaveValue('보험');
  await expect(page).toHaveURL(/\/insurance$/);
  await expect(button).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();

  await page.getByRole('banner').getByRole('link',{name:'휴대폰',exact:true}).click();
  await expect(page).toHaveURL(/\/phones$/);
  await button.click();
  await expect(dialog.getByRole('combobox',{name:'상담 유형'})).toHaveValue('휴대폰');
  await dialog.getByRole('button',{name:'닫기'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();
});

test.describe('mobile floating consultation',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:320,height:740}});
  test('opens the public form on account recovery, staff sign-in and the staff workspace',async({page})=>{
    const button=launcher(page),dialog=consultation(page);
    await page.goto('/admin');
    await expect(page.getByRole('heading',{name:'관리자 로그인'})).toBeVisible();
    await checkCorner(page);
    await button.tap();
    await expect(dialog.getByRole('button',{name:'상담 신청',exact:true})).toBeEnabled();
    await dialog.getByRole('button',{name:'닫기'}).tap();

    await page.getByRole('link',{name:'관리자 비밀번호 찾기'}).tap();
    await expect(page.getByRole('heading',{name:'관리자 비밀번호 찾기'})).toBeVisible();
    await button.tap();
    await expect(dialog.getByRole('combobox',{name:'상담 유형'})).toHaveValue('');
    await dialog.getByRole('button',{name:'닫기'}).tap();
    await page.goBack();

    await page.getByLabel('아이디',{exact:true}).fill('browser-admin');
    await page.getByLabel('비밀번호',{exact:true}).fill(process.env.BROWSER_TEST_PASSWORD);
    await page.getByRole('button',{name:'로그인',exact:true}).tap();
    await expect(page.locator('.admin-work')).toBeVisible();
    await checkCorner(page);
    await button.tap();
    await expect(dialog.getByRole('button',{name:'상담 신청',exact:true})).toBeEnabled();
    await dialog.getByRole('button',{name:'닫기'}).tap();
    await expect(page.locator('.admin-work')).toBeVisible();
  });
});
