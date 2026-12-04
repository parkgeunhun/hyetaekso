import {test, expect} from '@playwright/test';
import {defaultNavigation} from '../../shared/navigation.js';

test('each service is reachable and the phone catalog is one tap away on desktop and mobile', async ({page}) => {
  await page.goto('/insurance');
  const nav = page.getByRole('navigation', {name: '주 메뉴'});
  const phones = nav.getByRole('link', {name: '휴대폰', exact: true});
  for (const width of [1280, 1181, 1061, 1024, 901]) {
    await page.setViewportSize({width, height: 900});
    await expect(nav.getByRole('link')).toHaveText(['휴대폰','인터넷·TV','가전 렌탈','고객센터','사업자 서비스','가맹안내']);
    for(const slug of ['business','franchise']) {
      const link=nav.locator('.partner-links a[href="/'+slug+'"]');
      await expect(link).toBeInViewport({ratio:1});
      expect(await link.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    }
    const last=await nav.locator('.partner-links').boundingBox();
    const contact=await page.locator('.header-contact').boundingBox();
    expect(last.x+last.width,width+'px partner links must not overlap contact controls').toBeLessThanOrEqual(contact.x);
    const life=nav.getByRole('button',{name:'생활 서비스'});
    await life.click();
    for(const slug of ['moving','space','mobility','insurance']) await expect(nav.locator('.desktop-links a[href="/'+slug+'"]')).toBeInViewport();
    await expect(nav.getByRole('link',{name:'보험',exact:true})).toHaveAttribute('aria-current','page');
    await page.keyboard.press('Escape');
    await expect(life).toBeFocused();
    await expect(life).toHaveAttribute('aria-expanded','false');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  const toggle = nav.getByRole('button', {name: /전체 메뉴/});
  const header = page.getByRole('banner');
  const theme=header.getByRole('button',{name:'다크 모드'});
  for (const width of [900, 390, 360, 320]) {
    await page.setViewportSize({width, height: 720});
    const controls = [header.getByRole('link', {name:'혜택소 홈'}), phones, header.getByRole('link', {name:'상담 신청'}), theme, toggle];
    expect((await header.boundingBox()).height).toBeLessThanOrEqual(60);
    await expect(theme).toBeInViewport({ratio:1});
    const bounds = await Promise.all(controls.map(control => control.boundingBox()));
    for (let i = 1; i < bounds.length; i++) {
      expect(bounds[i].x, width + 'px header controls overlap').toBeGreaterThanOrEqual(bounds[i - 1].x + bounds[i - 1].width - 1);
    }
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(theme).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(nav.getByRole('link',{name:defaultNavigation[0].label,exact:true})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await phones.click();
  await expect(page.getByRole('heading', {name: '휴대폰 전체 모델'})).toBeVisible();
  await expect(phones).toHaveAttribute('aria-current', 'page');
  const phone = page.locator('a.catalog-card').first();
  await phone.click();
  await expect(phones).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('region', {name: '구매 조건 선택'})).toBeVisible();
  await toggle.click();
  await expect(nav.getByRole('link', {name: '보험', exact: true})).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await nav.getByRole('link', {name: '보험', exact: true}).click();
  await expect(page).toHaveURL(/\/insurance$/);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('partner shortcuts respect the visible services and labels configured by staff',async({page})=>{
  const navigation=defaultNavigation.map(item=>item.slug==='business'?{...item,label:'기업 상담'}:
    item.slug==='franchise'?{...item,visible:false}:item);
  await page.route('**/api/site',route=>route.fulfill({json:{settings:{},navigation,banners:[],appearance:{}}}));
  await page.setViewportSize({width:1024,height:768});
  await page.goto('/insurance');
  const nav=page.getByRole('navigation',{name:'주 메뉴'});
  await nav.getByRole('link',{name:'기업 상담'}).click();
  await expect(page).toHaveURL(/\/business$/);
  await expect(nav.locator('a[href="/franchise"]')).toHaveCount(0);
});

test('home prioritizes phones and links to the manufacturer filter for available products', async ({page}) => {
  const items = [
    {id:'ready', name:'판매 모델', manufacturer_id:'maker-a', manufacturer:'판매 제조사'},
    {id:'demo', name:'전시 모델', manufacturer_id:'maker-b', manufacturer:'예시 제조사', sample:1},
    {id:'closed', name:'마감 폴드 모델', image:'/media/unavailable-test-image.png', manufacturer_id:'maker-c', manufacturer:'마감 제조사', closed:1}
  ];
  await page.route('**/api/products', route => route.fulfill({json:{items, links:[], categories:[]}}));
  await page.goto('/');
  const main = page.getByRole('main');
  const catalog = main.getByRole('region', {name: '휴대폰', exact: true});
  await expect(catalog.getByRole('link', {name: '휴대폰 전체보기'})).toHaveAttribute('href', '/phones');
  const rail = catalog.locator('.product-rail');
  await expect(rail.locator('img')).toHaveCount(2);
  await expect(rail.locator('img').first()).toHaveAttribute('src','/media/catalog-phone.svg');
  await expect(rail.locator('img').last()).toHaveAttribute('src','/media/catalog-fold.svg');
  await expect(rail.getByText('예시 이미지')).toHaveCount(2);
  const directory = main.getByRole('heading', {name: '서비스 안내', exact: true});
  expect(await catalog.evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('.service-directory')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(directory).toHaveCount(1);
  const brands = catalog.getByRole('navigation', {name: '제조사별 휴대폰'});
  await expect(brands.getByRole('link')).toHaveText(['판매 제조사']);
  await brands.getByRole('link').click();
  await expect(page.getByRole('checkbox', {name:'판매 제조사', exact:true})).toBeChecked();
  await expect(page.locator('a.catalog-card')).toHaveCount(1);
  await expect(page.locator('a.catalog-card')).toContainText('판매 모델');
  await page.unroute('**/api/products');
  await page.route('**/api/products', route => route.fulfill({status:503, json:{error:{message:'점검 중'}}}));
  await page.goto('/');
  await expect(catalog.getByRole('link', {name:'휴대폰 전체보기'})).toBeVisible();
});

test('home service miniatures load for every category and respond to pointer, keyboard and reduced motion', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1280,height:900});
  await page.route('**/api/site', route => route.fulfill({json:{
    settings:{motion:'subtle'}, banners:[], appearance:{}, navigation:defaultNavigation
  }}));
  await page.goto('/');
  const gallery=page.locator('.service-gallery');
  const links=gallery.getByRole('link');
  const photos=links.locator('img.service-photo');
  await gallery.scrollIntoViewIfNeeded();
  await expect(photos).toHaveCount(defaultNavigation.length);
  expect(await photos.evaluateAll(images=>images.map(image=>image.getAttribute('src'))))
    .toEqual(defaultNavigation.map(({slug})=>'/media/service-miniatures/'+slug+'.webp'));
  await expect.poll(()=>photos.evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth===192&&image.naturalHeight===192))).toBe(true);
  await expect(links.locator('strong svg')).toHaveCount(0);

  const first=links.first(), second=links.nth(1);
  const touch={pointerType:'touch',isPrimary:true};
  await first.dispatchEvent('pointerdown',touch);
  await expect(first.locator('.service-photo')).not.toHaveCSS('transform','none');
  await first.dispatchEvent('pointercancel',touch);
  await expect(first.locator('.service-photo')).toHaveCSS('transform','none');
  await first.hover();
  await expect(first.locator('.service-photo')).not.toHaveCSS('transform','none');
  await first.focus();
  await page.keyboard.press('Tab');
  await expect(second).toBeFocused();
  await expect(second.locator('.service-photo')).not.toHaveCSS('transform','none');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(second.locator('.service-photo')).toHaveCSS('transform','none');
  const columns=()=>gallery.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(await columns()).toBe(5);
  await expect(first.locator('small')).toBeVisible();
  for(const width of [390,320]){
    await page.setViewportSize({width,height:740});
    expect(await columns()).toBe(4);
    await expect(first.locator('small')).toBeHidden();
    expect(await links.evaluateAll(nodes=>nodes.every(node=>node.clientWidth>=44&&node.scrollWidth<=node.clientWidth))).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
  await second.press('Enter');
  await expect(page).toHaveURL('/telecom');
});

test('the menu editor keeps saved names, order and visibility in the header, home and sitemap', async ({page}) => {
  let items = defaultNavigation.map(item => ({...item}));
  await page.route('**/api/admin/navigation', async route => {
    if (route.request().method() === 'PUT') items = route.request().postDataJSON().items;
    await route.fulfill({json:items});
  });
  await page.route('**/api/site', route => route.fulfill({json:{settings:{motion:'off'}, banners:[], appearance:{}, navigation:items}}));
  await page.setViewportSize({width: 1280, height: 900});
  await page.goto('/admin/navigation');
  await page.getByLabel('아이디').fill('browser-admin');
  await page.getByLabel('비밀번호').fill(process.env.BROWSER_TEST_PASSWORD);
  await page.getByRole('button', {name:'로그인', exact:true}).click();
  const admin = page.getByRole('navigation', {name:'관리 메뉴'});
  await expect(admin.locator(':scope > details > summary')).toHaveText(['휴대폰 관리','페이지·게시판 관리','고객·직원','환경 설정']);
  await expect(admin.locator('details details')).toHaveCount(0);
  await expect(admin.locator(':scope > a')).toHaveText(['대시보드','상담 접수','통합 받은함']);
  const phoneMenu=admin.locator(':scope > details').filter({has:page.getByText('휴대폰 관리',{exact:true})});
  await admin.getByText('휴대폰 관리',{exact:true}).click();
  for(const [label,section] of [['상품 목록','products'],['요금제','plans'],['공시지원금·갱신','supports'],['가격 조건(매트릭스)','offers']]){
    await expect(phoneMenu.getByRole('link',{name:label,exact:true})).toHaveAttribute('href','/admin/'+section);
    await expect(phoneMenu.getByRole('link',{name:label,exact:true})).toBeVisible();
  }
  await expect(admin.locator('a[href="/admin/dealer-policies"]')).toHaveCount(0);
  await page.getByLabel('렌탈 메뉴 이름').fill('가전 렌탈');
  await page.getByRole('button', {name:'렌탈 위로'}).click();
  await page.getByRole('button', {name:'렌탈 위로'}).click();
  await expect(page.getByRole('button', {name:'렌탈 위로'})).toBeDisabled();
  for (const label of ['이사·홈','모빌리티','보험']) {
    await page.getByRole('row').filter({has:page.getByLabel(label+' 메뉴 이름')}).getByRole('checkbox').uncheck();
  }
  await page.getByRole('button', {name:'메뉴 저장'}).click();
  await expect(page.getByText('메뉴를 저장했습니다.')).toBeVisible();
  await page.goto('/admin/plans');
  await expect(admin.getByRole('link',{name:'요금제',exact:true})).toHaveAttribute('aria-current','page');
  await page.goto('/admin/rental-models');
  await expect(admin.getByRole('link',{name:'렌탈·차량 목록',exact:true})).toHaveAttribute('aria-current','page');
  await expect(page.locator('.workspace-tabs a')).toHaveText(['렌탈 모델 목록','차량 목록','렌탈 상품']);
  await page.goto('/');
  const nav = page.getByRole('navigation', {name:'주 메뉴'});
  await expect(nav.getByRole('link')).toHaveText(['휴대폰','가전 렌탈','인터넷·TV','고객센터','사업자 서비스','가맹안내']);
  await nav.getByRole('button',{name:'생활 서비스'}).click();
  await expect(nav.locator('#life-links a')).toHaveText(['공간']);
  const rental=page.locator('.service-gallery a').first();
  await expect(rental).toContainText('가전 렌탈');
  await expect(rental.locator('img')).toHaveAttribute('src','/media/service-miniatures/rental.webp');
  await expect(page.locator('.service-gallery a[href="/insurance"]')).toHaveCount(0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await rental.hover();
  await expect(rental.locator('.service-photo')).toHaveCSS('transform','none');
  await page.goto('/sitemap');
  const main = page.getByRole('main');
  await expect(main.getByRole('link').first()).toHaveAttribute('href','/phones');
  await expect(main.locator('.service-directory a').first()).toContainText('가전 렌탈');
  await expect(main.locator('.service-gallery')).toHaveCount(0);
  await expect(main.getByRole('link', {name:/이사·홈|모빌리티|보험/})).toHaveCount(0);
});
