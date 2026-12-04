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
  await button(colors,'여러 장 선택').click();
  await expect(button(page,'기본 휴대폰 이미지 2 선택')).toBeDisabled();
  await button(page,'기본 휴대폰 이미지 3 선택').click();
  await button(page,'기본 휴대폰 이미지 1 선택').click();
  await button(page,'선택한 사진 추가').click();
  await button(colors,'3번 사진 앞으로').click();
  await button(colors,'3번 사진 빼기').click();
  await button(colors,'색상 저장').click();
  await expect(row('미드나잇').getByRole('img')).toHaveAttribute('src','/media/phone-1.svg');
  await expect(dialog.getByLabel('모델명',{exact:true})).toHaveValue('저장하지 않은 이름');
  await button(dialog,'닫기').click();
  await edit('갤럭시 S26+');
  await expect(colors.getByRole('article')).toHaveCount(1);
  await expect(row('미드나잇')).toHaveCount(0);
  await button(dialog,'닫기').click();
  await edit('갤럭시 S26');
  await expect(row('미드나잇')).toContainText('색상 사진 2장');
  await button(row('미드나잇'),'수정').click();
  await expect(colors.getByAltText('색상 이미지 2 미리보기')).toHaveAttribute('src','/media/phone-0.svg');
  await button(colors,'2번 사진 앞으로').click();
  await button(colors,'색상 저장').click();
  await expect(row('미드나잇').getByRole('img')).toHaveAttribute('src','/media/phone-0.svg');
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

test('saving a new phone keeps its modal open for immediate color editing',async({page,staffCookies,baseURL})=>{
  await page.context().addCookies(staffCookies);
  await page.goto('/admin/products');
  await button(page,'기종만 빠른 등록').click();
  const dialog=page.getByRole('dialog',{name:'휴대폰 상품 등록'});
  await expect(dialog).toContainText('기종을 먼저 저장하면 이 화면 아래에서 바로 색상과 사진을 등록할 수 있어요.');
  await dialog.getByRole('combobox',{name:'제조사',exact:true}).selectOption('samsung');
  await dialog.getByLabel('모델명',{exact:true}).fill('빠른 등록 확인 모델');
  const covers=dialog.getByRole('group',{name:'대표 이미지',exact:true});
  await button(covers,'여러 장 선택').click();
  for(const n of [1,2,3])await button(page,'기본 휴대폰 이미지 '+n+' 선택').click();
  await expect(button(page,'기본 휴대폰 이미지 4 선택')).toBeDisabled();
  await button(page,'선택한 사진 추가').click();
  await button(covers,'2번 사진 앞으로').click();
  await expect(button(covers,'대표 이미지 보관함에서 선택')).toBeDisabled();
  const response=page.waitForResponse(r=>r.url().endsWith('/api/admin/products')&&r.request().method()==='POST');
  await button(dialog,'저장').click();
  const saved=await response;
  expect(saved.status()).toBe(201);
  const {id}=await saved.json();
  try {
    const edit=page.getByRole('dialog',{name:'휴대폰 상품 수정'});
    const colors=edit.getByRole('region',{name:'이 휴대폰의 색상·사진'});
    await expect(colors).toBeInViewport();
    await button(colors,'블랙').click();
    await expect(colors.getByRole('article',{name:'블랙'})).toBeVisible();
    await button(edit,'닫기').click();
    const products=await (await page.request.get('/api/admin/products')).json();
    expect(products.find(p=>p.id===id).images).toEqual(['/media/phone-1.svg','/media/phone-0.svg','/media/phone-2.svg']);
    const records=await (await page.request.get('/api/admin/colors')).json();
    expect(records.some(row=>row.product_id===id&&row.name==='블랙')).toBe(true);
  } finally {
    await page.request.delete('/api/admin/products/'+id,{headers:{origin:baseURL}});
  }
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

test('a color gallery switches photos, skips broken images, and resets after changing colors',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const main='/media/phone-0.svg',first='/media/phone-1.svg',second='/media/phone-2.svg';
  await detail(page,{image:main,colors:[
    {name:'블랙',image:first,images:[first,'/media/missing-angle.png',second]},
    {name:'블루',image:'/media/missing-blue.png',images:['/media/missing-blue.png',main,second]},
    {name:'그린',image:''}
  ]});
  const photo=page.locator('.phone-media > .phone-photo img');
  const strip=page.getByRole('group',{name:'블랙 사진 목록'});
  await expect(strip.getByRole('button')).toHaveCount(2);
  await expect(photo).toHaveAttribute('src',first);
  await button(strip,'블랙 2번 사진').click();
  await expect(photo).toHaveAttribute('src',second);
  await page.locator('.phone-media > .phone-photo').click();
  const modal=page.getByRole('dialog');
  await expect(modal.getByRole('img')).toHaveAttribute('src',second);
  await button(modal,'다음 사진').click();
  await expect(modal.getByRole('img')).toHaveAttribute('src',first);
  await page.keyboard.press('ArrowLeft');
  await expect(modal.getByRole('img')).toHaveAttribute('src',second);
  await page.keyboard.press('Escape');
  await button(page,'블루').click();
  await expect(photo).toHaveAttribute('src',main);
  await expect(page.locator('.photo-color-badge')).toHaveText('블루');
  await button(page,'그린').click();
  await expect(page.locator('.phone-gallery-strip')).toHaveCount(0);
  await button(page,'블랙').click();
  await expect(photo).toHaveAttribute('src',first);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test('three covers and three color photos are independently browsable',async({page})=>{
  await page.setViewportSize({width:390,height:820});
  const images=[0,1,2].map(i=>'/media/phone-'+i+'.svg');
  const variant=['/media/phone-3.svg',images[1]+'?example=1',images[2]];
  await detail(page,{image:images[0],images,colors:[{name:'민트',image:variant[0],images:variant},{name:'실버'}]});
  const photo=page.locator('.phone-media > .phone-photo img');
  await button(page,'대표 3번 사진').click();
  await expect(photo).toHaveAttribute('src',images[2]);
  await checkZoom(page,images[2]);
  await button(page,'민트 사진').click();
  await expect(photo).toHaveAttribute('src',variant[0]);
  await button(page,'민트 2번 사진 (대체)').click();
  await expect(page.locator('.photo-color-badge')).toContainText('대체 이미지');
  await button(page,'실버').click();
  await expect(photo).toHaveAttribute('src',images[0]);
  await button(page,'민트').click();
  await expect(photo).toHaveAttribute('src',variant[0]);
  await button(page,'대표 사진').click();
  await expect(photo).toHaveAttribute('src',images[0]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});
