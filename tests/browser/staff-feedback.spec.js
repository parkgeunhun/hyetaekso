import {expect, test} from '@playwright/test';

test('staff can navigate to feedback, file a request and track its resolution', async ({page, baseURL}) => {
  const reportTitle = '상담 목록에 조회 기간 표시';
  await page.goto('/admin/feedback');
  await expect(page.getByRole('heading', {name: '관리자 로그인'})).toBeVisible();
  const login = await page.request.post('/api/admin/login', {
    headers: {origin: baseURL, 'cf-connecting-ip': '198.51.100.73'},
    data: {username: 'browser-admin', password: process.env.BROWSER_TEST_PASSWORD}
  });
  expect(login.status()).toBe(200);
  await page.goto('/admin');
  await page.getByText('고객 및 직원 업무', {exact: true}).click();
  await page.getByRole('link', {name: '버그·요청사항 제보', exact: true}).click();
  await expect(page.getByRole('heading', {name: '버그·요청사항 제보'})).toBeVisible();
  await page.getByRole('link', {name: '제보 작성'}).click();
  await page.getByRole('combobox', {name: '제보 유형'}).selectOption('request');
  await page.getByLabel('제목', {exact: true}).fill(reportTitle);
  await page.getByLabel('내용', {exact: true}).fill('상담 목록에서 선택한 날짜를 확인하고 싶습니다.');
  await page.getByRole('button', {name: '제보 등록'}).click();
  await expect(page.getByRole('heading', {name: reportTitle})).toBeVisible();
  await page.getByRole('combobox', {name: '처리 상태 변경'}).selectOption('done');
  await page.getByLabel('처리 메모', {exact: true}).fill('날짜 표시를 반영했습니다.');
  await page.getByRole('button', {name: '처리 내용 저장'}).click();
  await expect(page.getByText('날짜 표시를 반영했습니다.', {exact: true})).toBeVisible();
  const detailUrl = page.url();
  await page.reload();
  await expect(page.getByText('상태 변경 · 완료', {exact: true})).toBeVisible();
  await page.setViewportSize({width: 390, height: 844});
  await page.getByRole('link', {name: '제보 목록으로'}).click();
  await page.getByRole('combobox', {name: '유형 필터'}).selectOption('bug');
  await expect(page.getByText('조건에 맞는 제보가 없습니다.')).toBeVisible();
  await page.getByRole('combobox', {name: '유형 필터'}).selectOption('request');
  await page.getByRole('combobox', {name: '상태 필터'}).selectOption('done');
  const item = page.getByRole('link', {name: reportTitle, exact: true});
  await expect(item).toBeVisible();
  await item.click();
  await expect(page.getByRole('heading', {name: reportTitle})).toBeVisible();
  expect(new URL(page.url()).searchParams.get('report')).toBe(new URL(detailUrl).searchParams.get('report'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
