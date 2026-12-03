import {expect, test} from './staff-session.js';

test('staff add a report inline and complete it with a comment visible on the board', async ({page, staffCookies}) => {
  const title = '상담 목록에 조회 기간 표시';
  const content = '상담 목록에서 선택한 날짜를 확인하고 싶습니다.';
  const comment = '날짜 표시를 반영했습니다.';
  await page.goto('/admin/feedback');
  await expect(page.getByRole('heading', {name: '관리자 로그인'})).toBeVisible();
  await page.context().addCookies(staffCookies);
  await page.goto('/admin');
  await page.getByText('직원 업무', {exact: true}).click();
  await page.getByRole('link', {name: '버그·요청사항 제보', exact: true}).click();
  const form = page.getByRole('form', {name: '제보 추가'});
  const group = name => page.getByRole('region', {name, exact: true});
  const item = name => group(name).getByRole('link', {name: title, exact: true});
  await expect(page.getByRole('link', {name: '제보 작성'})).toHaveCount(0);
  expect(await form.evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('.feedback-groups')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(form.getByRole('textbox')).toHaveCount(2);
  await form.getByLabel('제목').fill(title);
  await form.getByLabel('내용').fill(content);
  await form.getByRole('button', {name: '추가', exact: true}).click();
  await expect(item('제보')).toBeVisible();
  await expect(group('제보').getByText(content, {exact: true})).toBeVisible();
  await expect(form.getByLabel('제목')).toHaveValue('');
  await expect(page).toHaveURL(/\/admin\/feedback$/);

  await item('제보').click();
  const detailUrl = page.url();
  const dialog = page.getByRole('dialog', {name: title});
  await dialog.getByLabel('처리 상태 변경').selectOption('in_progress');
  await dialog.getByRole('button', {name: '상태 변경', exact: true}).click();
  await expect(item('제보')).toHaveCount(0);
  await expect(item('처리중')).toBeVisible();
  await item('처리중').click();
  await dialog.getByLabel('처리 상태 변경').selectOption('done');
  const note = dialog.getByLabel('완료 코멘트');
  await expect(note).toHaveAttribute('required', '');
  await note.fill('   ');
  await dialog.getByRole('button', {name: '처리완료로 변경'}).click();
  await expect(dialog.getByRole('alert')).toContainText('완료 코멘트');
  await note.fill(comment);
  await dialog.getByRole('button', {name: '처리완료로 변경'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(item('처리중')).toHaveCount(0);
  await expect(item('처리완료')).toBeVisible();
  await expect(group('처리완료').getByText(comment, {exact: true})).toBeVisible();
  await page.reload();
  await expect(group('처리완료').getByText(comment, {exact: true})).toBeVisible();

  await page.setViewportSize({width: 390, height: 844});
  await page.getByLabel('유형 필터').selectOption('bug');
  await expect(item('처리완료')).toHaveCount(0);
  await page.getByLabel('유형 필터').selectOption('general');
  await expect(item('처리완료')).toBeVisible();
  await page.goto(detailUrl);
  await expect(dialog.getByRole('region', {name: '처리 이력'}).getByText('상태 변경 · 처리완료')).toBeVisible();
  await expect(dialog.getByText(comment, {exact: true})).toBeVisible();
  await dialog.getByRole('button', {name: '닫기'}).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('status lists keep independent pages and the inline draft during navigation', async ({page, staffCookies}) => {
  await page.context().addCookies(staffCookies);
  await page.route('**/api/admin/feedback?*', async route => {
    const params = new URL(route.request().url()).searchParams;
    const status = params.get('status'), number = Number(params.get('page'));
    await route.fulfill({json: {page: number, hasMore: number === 1, items: [{
      id: status + '-' + number, title: status + ' ' + number, kind: 'request', details: '요청 내용',
      status, author: '담당자', created_at: 1700000000000
    }]}});
  });
  await page.goto('/admin/feedback?write=1&status=done&page=2');
  const title = page.getByRole('form', {name: '제보 추가'}).getByLabel('제목');
  await title.fill('작성 중인 제목');
  const open = page.getByRole('region', {name: '제보', exact: true});
  const done = page.getByRole('region', {name: '처리완료', exact: true});
  await expect(done.getByRole('link', {name: 'done 2'})).toBeVisible();
  await open.getByRole('link', {name: '다음 페이지'}).click();
  await expect(open.getByRole('link', {name: 'open 2'})).toBeVisible();
  await expect(done.getByRole('link', {name: 'done 2'})).toBeVisible();
  await expect(title).toHaveValue('작성 중인 제목');
  await open.getByRole('link', {name: '이전 페이지'}).click();
  await expect(open.getByRole('link', {name: 'open 1'})).toBeVisible();
});
