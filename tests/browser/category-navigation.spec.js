import {test, expect} from '@playwright/test';
import {defaultNavigation, navigationGroups} from '../../shared/navigation.js';

test('each service is reachable and the phone catalog is one tap away on desktop and mobile', async ({page}) => {
  const groups = navigationGroups();
  expect(groups.flatMap(group => group.items.map(item => item.slug)).sort()).toEqual(defaultNavigation.map(item => item.slug).sort());
  await page.setViewportSize({width: 1280, height: 900});
  await page.goto('/insurance');
  const nav = page.getByRole('navigation', {name: '주 메뉴'});
  const phones = nav.getByRole('link', {name: '휴대폰', exact: true});
  await expect(nav.getByRole('link').first()).toHaveAttribute('href', '/phones');
  for (const group of groups) {
    const trigger = nav.getByRole('button', {name: group.label});
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    for (const item of group.items) await expect(nav.getByRole('link', {name: item.label, exact: true})).toHaveAttribute('href', '/' + item.slug);
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link', {name: group.items[0].label, exact: true})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  }
  const toggle = nav.getByRole('button', {name: /전체 메뉴/});
  const header = page.getByRole('banner');
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({width, height: 720});
    const controls = [header.getByRole('link', {name:'혜택소 홈'}), phones, toggle, header.getByRole('button', {name:'다크 모드'}), header.getByRole('link', {name:'상담 신청'})];
    const bounds = await Promise.all(controls.map(control => control.boundingBox()));
    for (let i = 1; i < bounds.length; i++) {
      expect(bounds[i].x, width + 'px header controls overlap').toBeGreaterThanOrEqual(bounds[i - 1].x + bounds[i - 1].width - 1);
    }
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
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

test('home prioritizes phones and links to the manufacturer filter for available products', async ({page}) => {
  const items = [
    {id:'ready', name:'판매 모델', manufacturer_id:'maker-a', manufacturer:'판매 제조사'},
    {id:'demo', name:'전시 모델', manufacturer_id:'maker-b', manufacturer:'예시 제조사', sample:1},
    {id:'closed', name:'마감 모델', manufacturer_id:'maker-c', manufacturer:'마감 제조사', closed:1}
  ];
  await page.route('**/api/products', route => route.fulfill({json:{items, links:[], categories:[]}}));
  await page.goto('/');
  const main = page.getByRole('main');
  const catalog = main.getByRole('region', {name: '휴대폰', exact: true});
  await expect(catalog.getByRole('link', {name: '휴대폰 전체보기'})).toHaveAttribute('href', '/phones');
  const directory = main.getByRole('heading', {name: '서비스 안내', exact: true});
  expect(await catalog.evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('.service-directory')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(directory).toHaveCount(1);
  const brands = catalog.getByRole('navigation', {name: '제조사별 휴대폰'});
  await expect(brands.getByRole('link')).toHaveText(['판매 제조사']);
  await brands.getByRole('link').click();
  await expect(page.getByRole('combobox', {name:'제조사', exact:true})).toHaveValue('maker-a');
  await expect(page.locator('a.catalog-card')).toHaveCount(1);
  await expect(page.locator('a.catalog-card')).toContainText('판매 모델');
  await page.unroute('**/api/products');
  await page.route('**/api/products', route => route.fulfill({status:503, json:{error:{message:'점검 중'}}}));
  await page.goto('/');
  await expect(catalog.getByRole('link', {name:'휴대폰 전체보기'})).toBeVisible();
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
  await expect(admin.getByText('휴대폰 관리', {exact:true})).toBeVisible();
  await expect(admin.getByText('요금제·지원금', {exact:true})).toBeVisible();
  await page.getByLabel('렌탈 메뉴 이름').fill('가전 렌탈');
  await page.getByRole('button', {name:'렌탈 위로'}).click();
  await expect(page.getByRole('button', {name:'렌탈 위로'})).toBeDisabled();
  for (const label of ['이사·홈','모빌리티','보험']) {
    await page.getByRole('row').filter({has:page.getByLabel(label+' 메뉴 이름')}).getByRole('checkbox').uncheck();
  }
  await page.getByRole('button', {name:'메뉴 저장'}).click();
  await expect(page.getByText('메뉴를 저장했습니다.')).toBeVisible();
  await page.goto('/');
  const nav = page.getByRole('navigation', {name:'주 메뉴'});
  await expect(nav.getByRole('button', {name:'자동차·보험'})).toHaveCount(0);
  await nav.getByRole('button', {name:'통신·생활'}).click();
  await expect(nav.getByRole('link')).toHaveText(['휴대폰','가전 렌탈','통신']);
  await expect(page.locator('.service-directory a').first()).toContainText('가전 렌탈');
  await page.goto('/sitemap');
  const main = page.getByRole('main');
  await expect(main.getByRole('link').first()).toHaveAttribute('href','/phones');
  await expect(main.locator('.service-directory a').first()).toContainText('가전 렌탈');
  await expect(main.getByRole('link', {name:/이사·홈|모빌리티|보험/})).toHaveCount(0);
});
