import { test, expect } from '@playwright/test';

test('서비스 안내는 기존 기본 문구만 갱신하고 지정한 사진과 설명은 유지한다', async ({ page }) => {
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
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('가전 렌탈');
  await expect(main.getByText('필터 교체 주기')).toBeVisible();
  await expect(main.locator('.service-choices .service-art')).toHaveCount(1);
  await expect(main.locator('.service-choices img')).toHaveAttribute(
    'src',
    '/media/catalog-phone.svg'
  );
  await expect(main.locator('.rental-type .card-icon')).toHaveCount(8);
  visual.headline = '직접 설정한 렌탈 제목';
  await page.reload();
  await expect(main.getByRole('heading', { level: 1 })).toContainText(visual.headline);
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
