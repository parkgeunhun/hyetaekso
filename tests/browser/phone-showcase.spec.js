import {test,expect} from './staff-session.js';

const a={id:'show-a',name:'갤럭시 S25',manufacturer:'삼성전자',image:'/media/missing-cover.png',
  colors:['네이비','민트'],color_images:['/media/phone-0.svg'],price:1155000,monthly_by_term:{24:74500,36:63000},
  capacities:[{name:'256GB',price:1155000},{name:'512GB',price:1355000}]};
const b={id:'show-b',name:'갤럭시 Z 폴드8',manufacturer:'삼성전자',image:'/media/phone-1.svg',
  price:2278100,monthly_from:97031};
const picks=[{id:a.id,slot:'limited',tagline:'지금 만나는 특별한 혜택'},{id:b.id,slot:'recommended'}];
const catalog=page=>page.route('**/api/products',r=>r.fulfill({json:{items:[a,b],links:[],categories:[]}}));

test('home recommendations match prices, recover photos, respond to width and hide empty slots',async({page})=>{
  let slots=picks;
  await catalog(page);
  await page.route('**/api/highlights',r=>r.fulfill({json:slots}));
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  const cards=page.locator('.phone-pick'),first=cards.first(),second=cards.last();
  await expect(cards).toHaveCount(2);
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator('.pick-image img')).toHaveAttribute('src','/media/phone-0.svg');
  await expect(first).toContainText('지금 만나는 특별한 혜택');
  await expect(first).toContainText('1,155,000원');
  await expect(first).toContainText('74,500원부터');
  await expect(first.locator('.pick-colors i')).toHaveCount(2);
  await expect(first.locator('.pick-storage')).toHaveText('256GB · 512GB');
  await expect(second.locator('.pick-copy p')).toHaveCount(0);
  await expect(first).toHaveAttribute('href','/phones/show-a?months=24');
  await expect(second).toHaveAttribute('href','/phones/show-b?months=36');
  await expect(second).toContainText('97,031원');
  const box=locator=>locator.boundingBox();
  // Read both cards in one frame while their section may still be animating.
  const [left,right]=await cards.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
  expect(left).toBe(right);
  expect((await box(first.locator('.pick-visual'))).x).toBeGreaterThan((await box(first.locator('.pick-copy'))).x);
  for(const width of [390,320]){
    await page.setViewportSize({width,height:844});
    expect((await box(second)).y).toBeGreaterThan((await box(first)).y);
    const copy=await box(first.locator('.pick-copy')),visual=await box(first.locator('.pick-visual'));
    expect(visual.x).toBeGreaterThanOrEqual(copy.x+copy.width);
    expect(visual.y+visual.height/2).toBeGreaterThan(copy.y);
    expect(visual.y+visual.height/2).toBeLessThan(copy.y+copy.height);
    expect((await box(page.locator('.phone-picks'))).height).toBeLessThan(700);
    expect(await page.locator('.phone-picks').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({width:1366,height:844});
  slots=[picks[0],{...picks[1],id:a.id}];
  await page.reload();
  await expect(cards).toHaveCount(1);
  expect((await box(first)).width).toBeCloseTo((await box(page.locator('.phone-picks'))).width,0);
  slots=[];
  await page.reload();
  await expect(page.locator('.rail-item').first()).toBeVisible();
  await expect(page.getByRole('heading',{name:'추천 휴대폰',exact:true})).toHaveCount(0);
});

test('staff preview changes without saving, blocks duplicates and flags unavailable phones',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  await catalog(page);
  const rows=[a,b,{id:'draft',name:'미공개',status:'draft'},{id:'sample',name:'예시',sample:1},{id:'test',name:'[테스트] 휴대폰'}];
  await page.route('**/api/admin/products',r=>r.fulfill({json:rows.map(row=>({status:'published',...row}))}));
  const writes=[];
  await page.route('**/api/admin/highlights',r=>{
    if(r.request().method()==='PUT')writes.push(r.request().postDataJSON());
    return r.fulfill({json:writes.at(-1)??{limited:'',recommended:''}});
  });
  await page.goto('/admin/highlights');
  const choose=slot=>page.locator('select[name="'+slot+'"]');
  const preview=page.locator('.highlight-preview');
  const save=page.getByRole('button',{name:'홈 추천 저장'});
  await expect(preview.locator('.highlight-empty')).toBeVisible();
  await choose('limited').selectOption(a.id);
  await expect(page.locator('.highlight-model')).toContainText('1,155,000원');
  await expect(page.locator('.highlight-thumb img')).toHaveAttribute('src','/media/phone-0.svg');
  const field=page.getByRole('textbox',{name:'한정 혜택 강조 문구'});
  await expect(field).toHaveAttribute('maxlength','40');
  await field.fill('추천 문구를 바로 확인하세요');
  await expect(preview.locator('.pick-grid.single')).toContainText('추천 문구를 바로 확인하세요');
  await choose('recommended').selectOption(a.id);
  await expect(page.getByRole('alert')).toContainText('두 슬롯에 같은 모델');
  await expect(save).toBeDisabled();
  for(const id of ['draft','test','sample']){
    await choose('recommended').selectOption(id);
    await expect(page.getByRole('alert')).toContainText('홈에 추천할 수 없습니다');
    await expect(save).toBeDisabled();
  }
  await choose('recommended').selectOption(b.id);
  await expect(preview.locator('.phone-pick')).toHaveCount(2);
  await expect(save).toBeEnabled();
  expect(writes).toHaveLength(0);
  await page.setViewportSize({width:390,height:844});
  expect((await preview.boundingBox()).y).toBeGreaterThan((await save.boundingBox()).y);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  await save.click();
  await expect(page.getByText('홈 추천을 저장했습니다.')).toBeVisible();
  expect(writes).toEqual([{limited:a.id,recommended:b.id,limited_text:'추천 문구를 바로 확인하세요',recommended_text:''}]);
});
