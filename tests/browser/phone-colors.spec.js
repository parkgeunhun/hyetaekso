import {test,expect} from './staff-session.js';

const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const hint='색상별 사진을 따로 올리지 않으면 휴대폰 대표 사진이 자동으로 표시됩니다.';

test('staff manage colours for one phone without submitting its draft or losing the old route',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  await page.goto('/admin/products');
  await expect(page.locator('#admin-sidebar a[href="/admin/colors"]')).toHaveCount(0);
  const edit=async name=>button(page.getByRole('row').filter({has:page.getByRole('cell',{name,exact:true})}),'수정').click();
  await edit('갤럭시 S26');
  const dialog=page.getByRole('dialog',{name:'휴대폰 상품 수정'});
  const colors=dialog.getByRole('region',{name:'이 휴대폰의 색상·사진'});
  await expect(colors.getByRole('article')).toHaveCount(1);
  await dialog.getByLabel('모델명',{exact:true}).fill('저장하지 않은 이름');
  await button(colors,'블랙').click();
  const row=name=>colors.getByRole('article',{name,exact:true});
  await expect(row('블랙')).toContainText('대표 사진 사용');
  await expect(button(colors,'블랙')).toBeDisabled();
  await button(row('블랙'),'수정').click();
  const input=colors.getByLabel('색상명',{exact:true});
  await input.fill('기본색');
  await button(colors,'색상 저장').click();
  await expect(colors.getByRole('alert')).toContainText('이미 등록');
  await input.fill('미드나잇');
  await expect(colors.getByText(hint)).toBeVisible();
  await button(colors,'색상 이미지 보관함에서 선택').click();
  await button(page,'기본 휴대폰 이미지 2 선택').click();
  await button(colors,'색상 저장').click();
  await expect(row('미드나잇').getByRole('img')).toHaveAttribute('src','/media/phone-1.svg');
  await expect(dialog.getByLabel('모델명',{exact:true})).toHaveValue('저장하지 않은 이름');
  await button(dialog,'닫기').click();
  await edit('갤럭시 S26+');
  await expect(colors.getByRole('article')).toHaveCount(1);
  await expect(row('미드나잇')).toHaveCount(0);
  await button(dialog,'닫기').click();
  await edit('갤럭시 S26');
  await expect(row('미드나잇')).toBeVisible();
  await page.setViewportSize({width:320,height:700});
  await button(colors,'색상 추가').click();
  await input.fill('스타라이트');
  expect(await dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await input.press('Enter');
  await expect(row('스타라이트')).toContainText('대표 사진 사용');
  for(const name of ['스타라이트','미드나잇']){
    await button(row(name),'삭제').click();
    const confirm=page.getByRole('dialog',{name:'색상 삭제'});
    await expect(confirm).toContainText(name);
    await button(confirm,'취소').click();
    await expect(row(name)).toBeVisible();
    await button(row(name),'삭제').click();
    await button(confirm,'삭제').click();
    await expect(row(name)).toHaveCount(0);
  }
  await page.goto('/admin/colors');
  await expect(page.getByRole('article',{name:'갤럭시 S26 · 기본색',exact:true})).toBeVisible();
  await page.goto('/admin/phone-registration');
  await button(page,'실버').click();
  await expect(page.getByLabel('색상',{exact:true})).toHaveValue('실버');
  await expect(page.getByText(hint)).toBeVisible();
});

const phone={id:'colors-test',name:'갤럭시 Z 폴드',offers:[],closed:0,sample:0};
async function detail(page,item){
  await page.route('**/api/products/colors-test',r=>r.fulfill({json:{...phone,...item}}));
  await page.route('**/api/product-events/**',r=>r.fulfill({status:204}));
  await page.goto('/phones/colors-test');
}
async function checkZoom(page,src){
  await page.locator('.phone-media > .phone-photo').click();
  const modal=page.getByRole('dialog');
  await expect(modal.getByRole('img')).toHaveAttribute('src',src);
  await expect.poll(()=>modal.getByRole('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
}

test('swatches, photo labels and zoom follow the selected colour and the loaded fallback',async({page})=>{
  const main='/media/phone-0.svg',blue='/media/phone-1.svg';
  const colors=[{name:'티타늄 블랙'},{name:'블루',image:blue},{name:'미드나잇',image:'/media/no-such-color.png'},
    {name:'스타라이트',image:'  '},{name:'내추럴 티타늄'},{name:'특별 한정판'}];
  await page.setViewportSize({width:390,height:844});
  await detail(page,{image:main,colors});
  const photo=page.locator('.phone-media > .phone-photo img'),badge=page.locator('.photo-color-badge');
  for(const {name} of colors){
    const choice=button(page,name);
    const dot=choice.locator('.phone-swatch');
    await expect(dot).toBeVisible();
    if(name!=='특별 한정판')expect(await dot.evaluate(node=>getComputedStyle(node).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed','true');
    const src=name==='블루'?blue:main;
    await expect(photo).toHaveAttribute('src',src);
    await expect(badge).toHaveText(src===blue?'블루':name+' 선택 · 대표 사진');
    await checkZoom(page,src);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test('other valid colour precedes the model placeholder and a late image cannot undo a newer selection',async({page})=>{
  let release;
  const delayed=new Promise(resolve=>{release=resolve;});
  await page.route('**/media/delayed.svg',async route=>{
    await delayed;
    await route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'});
  });
  const valid='/media/phone-2.svg';
  await detail(page,{image:'/media/missing-main.png',colors:[
    {name:'실버',image:'/media/missing-silver.png'},{name:'블루',image:valid},{name:'그린',image:'/media/delayed.svg'}]});
  const photo=page.locator('.phone-media > .phone-photo img'),badge=page.locator('.photo-color-badge');
  await expect(photo).toHaveAttribute('src',valid);
  await expect(badge).toHaveText('실버 선택 · 블루 사진');
  const request=page.waitForRequest('**/media/delayed.svg');
  await button(page,'그린').click();
  await request;
  await expect(photo).toHaveAttribute('src',valid);
  await button(page,'블루').click();
  const loaded=page.waitForResponse('**/media/delayed.svg');
  release();
  await loaded;
  await expect(badge).toHaveText('블루');
  await checkZoom(page,valid);
  await detail(page,{colors:[{name:'그린',image:'/media/missing-green.png'}]});
  await expect(badge).toHaveText('그린 선택 · 예시 사진');
  await checkZoom(page,'/media/catalog-fold.svg');
});
