import { test, expect } from '@playwright/test';

test('렌탈은 기존 배너와 사진 카드를 표시하고 관리자가 지정한 내용도 유지한다', async ({
  page
}) => {
  const visual = {
    kicker: '생활의 편리함을 더하다',
    headline: '가전렌탈, 필요한 순간',
    subtitle: '최적의 선택',
    description: '원하는 가전제품의 월 렌탈료, 관리 방식과 계약 조건을 상담으로 비교하세요.',
    image: '/media/service-showroom/rental.webp'
  };
  await page.route('**/api/site', (route) =>
    route.fulfill({
      json: {
        settings: { motion: 'off' },
        banners: [],
        appearance: {
          'rental-hero': visual,
          'rental-card-1': {
            title: '직수 정수기',
            description: '필터 교체 주기',
            image: '/media/catalog-phone.svg'
          }
        }
      }
    })
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rental');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toContainText('가전렌탈, 필요한 순간');
  await expect(main.getByText('필터 교체 주기')).toBeVisible();
  await expect(main.locator('.rental-type .service-art')).toHaveCount(8);
  await expect(main.locator('.rental-type img')).toHaveAttribute('src', '/media/catalog-phone.svg');
  await expect(main.locator('.rental-type .card-icon')).toHaveCount(8);
  visual.headline = '직접 설정한 렌탈 제목';
  await page.reload();
  await expect(main.getByRole('heading', { level: 1 })).toContainText(visual.headline);
});

test('모든 서비스에서 사진 카드와 전화 문의 버튼을 표시한다', async ({ page }) => {
  await page.route('**/api/site', (route) =>
    route.fulfill({
      json: { settings: { motion: 'off', phone: '1644-2231' }, banners: [], appearance: {} }
    })
  );
  for (const [slug, count, title] of [
    ['telecom', 3, '인터넷·TV'],
    ['rental', 8, '가전렌탈, 필요한 순간'],
    ['moving', 2, '이사부터 정리, 청소까지'],
    ['space', 4, '일하는 공간, 사업의 시작'],
    ['business', 6, '사업에 필요한 모든 솔루션'],
    ['franchise', 4, '성공이 가까워지는 선택'],
    ['insurance', 5, '보험도 혜택소에서'],
    ['mobility', 4, '장기렌트·리스도']
  ]) {
    await page.goto('/' + slug);
    const main = page.getByRole('main');
    await expect(main.locator('.hero h1')).toContainText(title);
    await expect(main.locator('.card-grid .service-card .service-art')).toHaveCount(count);
    await expect(main.getByRole('link', { name: '전화 문의하기' })).toHaveAttribute(
      'href',
      'tel:16442231'
    );
  }
});

test('통신 상품 사진과 버튼은 관리자 설정을 유지하고 상품별 상담으로 연결된다', async ({
  page
}) => {
  await page.route('**/api/site', (route) =>
    route.fulfill({
      json: {
        settings: { motion: 'off' },
        banners: [],
        appearance: {
          'telecom-card-1': { image: '/media/catalog-phone.svg' },
          'telecom-card-2': { title: '기가 인터넷' },
          'telecom-card-3': { image: '/media/missing-tv.jpg' }
        }
      }
    })
  );
  await page.route('**/media/missing-tv.jpg', (route) => route.fulfill({ status: 404 }));
  await page.goto('/telecom');
  const grid = page.locator('.telecom-service-cards');
  const art = grid.locator('.service-art');
  await expect(art).toHaveCount(3);
  await expect(art.first().locator('img')).toHaveAttribute('src', '/media/catalog-phone.svg');
  await expect(art.nth(1)).toHaveCSS('background-position', '50% 0%');
  await expect(art.last()).toHaveCSS('background-image', /services\.png/);
  await expect(art.last()).toHaveCSS('background-position', '100% 0%');
  await expect(grid.getByRole('link', { name: '휴대폰 둘러보기' })).toHaveAttribute(
    'href',
    '/phones'
  );
  for (const [service, title, width] of [
    ['인터넷', '기가 인터넷', 1280],
    ['TV', 'TV', 390]
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await grid.getByRole('link', { name: service + ' 상담 신청' }).click();
    const dialog = page.getByRole('dialog', { name: '상담 신청', exact: true });
    await expect(dialog.getByLabel('상담 유형')).toHaveValue(service);
    await expect(dialog.getByLabel('문의 내용')).toHaveValue(new RegExp('관심 서비스.*' + title));
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  }
});

test('서비스 배너는 같은 높이의 전체 사진 위에 그라데이션과 제목을 표시한다', async ({ page }) => {
  const slugs = ['support', 'telecom', 'rental', 'moving', 'space'];
  const mobile = '/media/catalog-phone.svg';
  const appearance = Object.fromEntries(
    slugs.map((slug) => [
      slug + '-hero',
      { image: '/media/service-showroom/' + slug + '.webp', mobile }
    ])
  );
  await page.route('**/api/site', (route) =>
    route.fulfill({ json: { settings: { motion: 'off' }, banners: [], appearance } })
  );
  for (const slug of slugs) {
    await page.goto('/' + slug);
    const banner = page.locator('main .service-hero');
    const photo = banner.locator('img');
    for (const [width, height] of [
      [1366, 400],
      [390, 257]
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(photo).toBeVisible();
      await expect
        .poll(() => photo.evaluate((img) => img.naturalWidth && new URL(img.currentSrc).pathname))
        .toBe(width === 390 ? mobile : appearance[slug + '-hero'].image);
      await expect(banner.locator('.hero-shade')).toHaveCSS('background-image', /linear-gradient/);
      const box = await banner.boundingBox();
      const imageBox = await photo.boundingBox();
      expect(imageBox.width).toBe(box.width);
      expect(imageBox.height).toBe(box.height);
      expect(box.width).toBe(await page.evaluate(() => document.documentElement.clientWidth));
      expect(Math.abs(box.height - height)).toBeLessThanOrEqual(1);
    }
  }
});

test('홈 기본 배너와 상담 진행 순서, 약속 카드가 함께 표시된다', async ({ page }) => {
  await page.route('**/api/site', (route) =>
    route.fulfill({ json: { settings: { motion: 'off' }, banners: [], appearance: {} } })
  );
  await page.goto('/');
  const main = page.getByRole('main');
  await expect(main.locator('.hero-home h1')).toContainText('휴대폰 구매, 고민 끝!');
  await expect(main.locator('.hero-home a[href="/phones"]')).toBeVisible();
  await expect(main.locator('.consultation-steps h2')).toHaveText('상담은 이렇게 진행돼요');
  await expect(main.locator('.home-promises article')).toHaveCount(3);
});

test('등록된 FAQ가 없을 때는 질문 게시판을 안내한다', async ({ page }) => {
  await page.route('**/api/content/faq', (route) => route.fulfill({ json: [] }));
  await page.goto('/support');
  const empty = page.locator('.faq-empty');
  await expect(empty).toBeVisible();
  await expect(page.getByRole('searchbox', { name: '질문 검색' })).toHaveCount(0);
  await empty.getByRole('link').click();
  await expect(page).toHaveURL(/\/board\/qna$/);
  await expect(page.getByRole('button', { name: '질문하기' })).toBeVisible();
});
