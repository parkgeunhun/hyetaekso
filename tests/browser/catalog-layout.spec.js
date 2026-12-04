import { test, expect } from '@playwright/test';

const products = [
  {
    id: 'a',
    name: '갤럭시 A',
    manufacturer_id: 's',
    manufacturer: '삼성전자',
    price: 499999,
    monthly_from: 57417,
    monthly_by_term: { 24: 62300, 36: 57417 },
    colors: ['블랙', '실버'],
    capacities: [
      { name: '128GB', price: 499999 },
      { name: '256GB', price: 690000 }
    ]
  },
  {
    id: 'b',
    name: '아이폰 B',
    manufacturer_id: 'a',
    manufacturer: '애플',
    price: 500000,
    colors: ['블루'],
    capacities: [{ name: '256GB', price: 500000 }],
    image: '/media/phone-0.svg'
  },
  {
    id: 'c',
    name: '갤럭시 C',
    manufacturer_id: 's',
    manufacturer: '삼성전자',
    price: 1000000,
    sample: 0
  },
  {
    id: 'test',
    name: '[테스트] 가상 모델',
    manufacturer: '테스트 제조사',
    manufacturer_id: 'hidden'
  },
  { id: 'example', name: '예시 모델', sample: 1 },
  { id: 'maker', name: '노출 금지', manufacturer: '[테스트] 제조사', manufacturer_id: 'hidden' },
  { id: 'd', name: '기타 D', manufacturer_id: 'x', manufacturer: '기타', price: null, closed: 1 }
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', (r) =>
    r.fulfill({
      json: {
        items: products,
        categories: [
          { id: 'new', name: '신상품' },
          { id: 'hidden', name: '[테스트] 분류' }
        ],
        links: [{ product_id: 'b', category_id: 'new' }]
      }
    })
  );
});

test('left filters combine manufacturers, price ranges and categories and survive reload', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.goto('/phones');
  const cards = page.locator('.catalog-card'),
    filters = page.getByRole('complementary', { name: '휴대폰 필터' });
  await expect(cards).toHaveCount(4);
  const left = await filters.boundingBox(),
    first = await cards.first().boundingBox();
  expect(left.x + left.width).toBeLessThan(first.x);
  expect((await cards.nth(2).boundingBox()).y).toBe(first.y);
  expect((await cards.nth(3).boundingBox()).y).toBeGreaterThan(first.y);
  await expect(cards.first()).toContainText('128GB · 256GB');
  await expect(cards.first()).toContainText('예시 이미지');
  const monthly = cards.first().locator('.model-monthly');
  await expect(monthly).toContainText('월 최저');
  await expect(filters).not.toContainText('[테스트]');
  await expect(monthly.locator('strong')).toHaveText('62,300원부터');
  await expect(cards.first()).toHaveAttribute('href', '/phones/a?months=24');
  await page.getByRole('button', { name: '36개월 기준' }).click();
  await expect(cards.first()).toHaveAttribute('href', '/phones/a?months=36');
  await expect(monthly.locator('strong')).toHaveText('57,417원부터');
  await expect(monthly).toContainText('36개월 할부 · 이자 제외');
  await expect(monthly).toContainText('통신사별 상이');
  await page.getByRole('button', { name: '24개월 기준' }).click();
  await expect(cards.last().locator('.model-monthly strong')).toHaveText('상담 문의');
  const choose = async (label) => {
    const option = filters.getByLabel(label, { exact: true });
    await option.click();
    await expect(option).toBeChecked();
  };
  await choose('삼성전자');
  await choose('애플');
  await expect(cards).toHaveCount(3);
  await choose('50만~100만원');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('아이폰 B');
  await choose('50만원 미만');
  await expect(cards).toHaveCount(2);
  await choose('신상품');
  await page.reload();
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: '카테고리 신상품 해제' }).click();
  await expect(cards).toHaveCount(2);
  await page.getByRole('button', { name: '필터 접기' }).click();
  await expect(filters).toBeHidden();
  await page.getByRole('button', { name: '검색 조건 초기화' }).click();
  await expect(cards).toHaveCount(4);
  await expect(page).toHaveURL(/\/phones$/);
  await page.getByRole('combobox', { name: '정렬' }).selectOption('highest');
  await expect(cards.first()).toContainText('갤럭시 C');
  await expect(cards.last()).toContainText('상담 문의');
  await page.getByRole('button', { name: '정렬 출고가 높은 순 해제' }).click();
  await expect(page.getByRole('combobox', { name: '정렬' })).toHaveValue('display');
  await expect(page.getByRole('button', { name: '필터 펼치기' })).toHaveAttribute(
    'aria-expanded',
    'false'
  );
});

test('saved phones stay in this browser and comparison shows actual model options', async ({
  page
}) => {
  await page.goto('/phones');
  await page.getByRole('button', { name: '아이폰 B 찜하기' }).click();
  await page.reload();
  const saved = page.getByRole('checkbox', { name: '찜한 모델만 보기' });
  await saved.click();
  await expect(saved).toBeChecked();
  await expect(page.locator('.catalog-card')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '아이폰 B 찜하기' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await saved.click();
  await expect(saved).not.toBeChecked();
  await expect(page.locator('.catalog-card')).toHaveCount(4);
  const check = (name) => page.getByRole('checkbox', { name: name + ' 비교하기' });
  await check('갤럭시 A').check();
  const compare = page.getByRole('button', { name: '비교하기', exact: true });
  await expect(compare).toBeDisabled();
  await check('아이폰 B').check();
  await check('갤럭시 C').check();
  await expect(check('기타 D')).toBeDisabled();
  await compare.click();
  const dialog = page.getByRole('dialog', { name: '휴대폰 비교' });
  await expect(dialog).toContainText('256GB · 690,000원');
  await expect(dialog).toContainText('블랙 · 실버');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '선택 해제' }).click();
  await expect(check('기타 D')).toBeEnabled();
});

test.describe('mobile catalog', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 780 } });
  test('the left drawer shows the count, applies the filter and returns focus', async ({
    page
  }) => {
    await page.goto('/phones');
    const toggle = page.locator('.model-mobile-toggle');
    await toggle.tap();
    const drawer = page.getByRole('dialog', { name: '휴대폰 필터' });
    await expect(drawer).toBeVisible();
    await drawer.getByLabel('삼성전자', { exact: true }).tap();
    await drawer.getByRole('button', { name: '2개 모델 보기' }).tap();
    await expect(drawer).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(page.locator('.catalog-card')).toHaveCount(2);
    await toggle.tap();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    for (const width of [320, 390, 768, 900, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
});

test('catalog fits transparent margins without stretching or cutting off the phone', async ({
  page
}) => {
  await page.route('**/media/phone-0.svg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect x="130" y="90" width="100" height="200" fill="navy"/></svg>'
    })
  );
  await page.goto('/phones');
  const card = page.locator('.catalog-card').filter({ hasText: '아이폰 B' });
  const image = card.locator('.model-picture > img');
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((img) => img.style.width)).not.toBe('');
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const frame = await card.locator('.model-picture').boundingBox();
    const photo = await image.boundingBox();
    expect(photo.width).toBeCloseTo(photo.height, 0);
    const height = photo.height * 0.5;
    expect(height).toBeGreaterThan(frame.height * 0.85);
    expect(height).toBeLessThanOrEqual(frame.height);
    expect(Math.abs(photo.x + photo.width * 0.45 - (frame.x + frame.width / 2))).toBeLessThan(4);
    expect(Math.abs(photo.y + photo.height * 0.475 - (frame.y + frame.height / 2))).toBeLessThan(4);
    const compare = await page.getByRole('checkbox', { name: '아이폰 B 비교하기' }).boundingBox();
    const detail = await card.locator('.model-detail-link').boundingBox();
    expect(compare.x + compare.width).toBeLessThan(detail.x);
  }
});
