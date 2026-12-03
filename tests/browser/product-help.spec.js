import {test,expect} from './staff-session.js';

const fields=[
  ['공개 상태',/비공개로 저장하면 관리자만/],
  ['표시 순서',/10은 20보다 먼저/],
  ['전시 예시',/견적 체험용.*상담 접수와 지원금 자동 갱신/],
  ['상담 마감',/공개 상품은 목록에 남지만.*상담 접수와 지원금 자동 갱신/]
];

async function openEditor(page,staffCookies) {
  await page.context().addCookies(staffCookies);
  await page.goto('/admin/products');
  await page.getByRole('button',{name:'수정',exact:true}).first().click();
  const dialog=page.getByRole('dialog',{name:'휴대폰 상품 수정'});
  await expect(dialog).toBeVisible();
  return dialog;
}

test('phone settings explain the saved behavior without changing the edit form',async({page,staffCookies})=>{
  const dialog=await openEditor(page,staffCookies);
  const status=dialog.getByRole('combobox',{name:'공개 상태',exact:true});
  await status.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('tooltip')).toHaveText(fields[0][1]);
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('tooltip')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  for(const [label,description] of fields) {
    const button=dialog.getByRole('button',{name:label+' 도움말'});
    await button.hover();
    await expect(button).toHaveAccessibleDescription(description);
    await expect(dialog.getByRole('tooltip')).toHaveText(description);
    const anchor=await button.boundingBox(),tip=await dialog.getByRole('tooltip').boundingBox();
    expect(tip.x).toBeGreaterThanOrEqual(anchor.x+anchor.width);
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.goto('/admin/phone-registration');
  await expect(page.getByRole('button',{name:/^(공개 상태|표시 순서|전시 예시|상담 마감) 도움말$/})).toHaveCount(4);
  await page.getByRole('button',{name:'표시 순서 도움말'}).click();
  await expect(page.getByRole('tooltip')).toHaveText(fields[1][1]);
});

test.describe('mobile phone editor',()=>{
  test.use({viewport:{width:360,height:640},hasTouch:true,isMobile:true});
  test('tapping help keeps it inside the dialog and leaves both checkboxes unchanged',async({page,staffCookies})=>{
    const dialog=await openEditor(page,staffCookies);
    const flags=dialog.getByRole('checkbox',{name:/^(전시 예시|상담 마감)$/});
    const values=()=>flags.evaluateAll(inputs=>inputs.map(input=>input.checked));
    await expect(flags).toHaveCount(2);
    const before=await values();
    for(const [label,description] of fields) {
      const button=dialog.getByRole('button',{name:label+' 도움말'});
      await button.tap();
      const tip=dialog.getByRole('tooltip');
      await expect(tip).toHaveText(description);
      await expect(tip).toBeInViewport({ratio:1});
      const bounds=await dialog.boundingBox(),box=await tip.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(bounds.x);
      expect(box.x+box.width).toBeLessThanOrEqual(bounds.x+bounds.width);
      await button.tap();
      await expect(tip).toHaveCount(0);
      expect(await values()).toEqual(before);
    }
  });
});
