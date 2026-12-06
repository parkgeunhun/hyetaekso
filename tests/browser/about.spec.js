import { test, expect } from './staff-session.js';
import { defaultHeroLayers } from '../../shared/banner-text.js';

test('소개 화면은 예전 기본 배너를 정돈하고 관리자가 편집한 내용은 보존한다', async ({ page }) => {
  const original = {
    kicker: '좋은 혜택이 모이는 곳',
    title: ['혜택소', '를 소개합니다'],
    description:
      '통신을 시작으로 생활에 필요한 서비스를 한곳에서 연결하는 라이프 혜택 플랫폼입니다.'
  };
  const layers = defaultHeroLayers(original);
  await page.route('**/api/site', async (route) => {
    const response = await route.fetch();
    const site = await response.json();
    site.appearance = {
      ...site.appearance,
      'about-hero': {
        headline: original.title[0],
        subtitle: original.title[1],
        kicker: original.kicker,
        description: original.description,
        image: '/media/service-showroom/about.webp',
        layers
      },
      'about-card-5': { title: '사무실 이전', description: '새 사무실의 설치 일정을 확인합니다.' }
    };
    site.settings.about_intro = '## 회사 이야기\n\n천안에서 만나요.';
    await route.fulfill({ response, json: site });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/about');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: '회사 이야기' })).toBeVisible();
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(/안녕하세요,\s*혜택소입니다\./);
  await expect(main.locator('.about-hero .hero-shade')).toHaveCSS(
    'background-image',
    /linear-gradient/
  );
  await expect(main.getByRole('link', { name: '상담 신청하기', exact: true })).toBeVisible();
  await expect(main.getByRole('heading', { name: '사무실 이전' })).toBeVisible();
  await expect(main.getByRole('link', { name: '휴대폰', exact: true })).toHaveAttribute(
    'href',
    '/phones'
  );
  await expect(main.getByRole('link', { name: '제휴·입점 문의' })).toHaveAttribute(
    'href',
    /service=/
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  layers[1].text = '직접 꾸민 배너';
  await page.reload();
  await expect(main.getByText('직접 꾸민 배너', { exact: true })).toBeVisible();
  await expect(main.getByRole('heading', { level: 1 })).toHaveCount(1);
});
