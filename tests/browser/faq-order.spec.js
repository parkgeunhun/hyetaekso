import { test, expect } from './staff-session.js';

test('FAQ order persists across edits, search, and both public lists', async ({
  page,
  staffCookies,
  baseURL
}) => {
  await page.context().addCookies(staffCookies);
  const headers = { origin: baseURL };
  const inserted = [];
  const first = '휴대폰 상담은 어떻게 신청하나요?';
  const second = '개통까지 얼마나 걸리나요?';
  const hidden = '신규 이벤트 안내';
  const last = '요금제 변경은 언제 가능한가요?';
  const table = page.getByRole('table', { name: '자주 묻는 질문 순서' });
  const row = (title) => table.getByRole('row').filter({ hasText: title });
  const numbers = table.locator('.faq-number');
  try {
    for (const title of [first, second, hidden, last]) {
      const result = await page.request.post('/api/admin/content', {
        headers,
        data: {
          title,
          kind: 'faq',
          category: '통신',
          body: '답변입니다.',
          status: title === hidden ? 'draft' : 'published'
        }
      });
      expect(result.status()).toBe(201);
      inserted.push((await result.json()).id);
    }
    await page.goto('/admin/board-faq');
    await expect(row(last)).toBeVisible();
    const count = await numbers.count();
    const ranks = Array.from({ length: count }, (_, index) => String(index + 1));
    await expect(numbers).toHaveText(ranks);
    await expect(row(hidden)).toContainText('비공개');
    await expect(row(last).getByRole('button', { name: /아래로 이동/ })).toBeDisabled();
    await row(last)
      .getByRole('button', { name: /위로 이동/ })
      .click();
    await expect(row(last).locator('.faq-number')).toHaveText(String(count - 1));
    const search = page.getByRole('searchbox', { name: '제목 검색' });
    await search.fill('요금제 변경은');
    await expect(numbers).toHaveText([String(count - 1)]);
    await row(last).locator('.faq-number').click();
    const input = row(last).getByRole('spinbutton');
    await input.fill('0');
    await input.press('Enter');
    await expect(input).toBeVisible();
    await input.fill('1');
    await input.press('Enter');
    await expect(numbers).toHaveText(['1']);
    await expect(row(last).getByRole('button', { name: /위로 이동/ })).toBeDisabled();
    await search.clear();
    await expect(numbers).toHaveText(ranks);
    await page.reload();
    await expect(table.locator('tbody tr').first()).toContainText(last);
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await row(last)
      .getByRole('button', { name: /아래로 이동/ })
      .click();
    await expect(row(last).locator('.faq-number')).toHaveText('2');
    await row(last)
      .getByRole('button', { name: /위로 이동/ })
      .click();
    await expect(row(last).locator('.faq-number')).toHaveText('1');
    await page.goto('/support');
    await expect(page.locator('.faq-list summary').first()).toContainText(last);
    await expect(page.locator('.faq-list')).not.toContainText(hidden);
    await page.getByRole('button', { name: '통신', exact: true }).click();
    await expect(page.locator('.faq-list summary').first()).toContainText(last);
    await page.goto('/board/faq');
    await expect(page.locator('.board-list a').first()).toContainText(last);
    await expect(page.locator('.board-list')).not.toContainText(hidden);
    expect(
      (await page.request.delete('/api/admin/content/' + inserted.at(-1), { headers })).ok()
    ).toBe(true);
    inserted.pop();
    await page.goto('/admin/board-faq');
    await expect(numbers).toHaveText(ranks.slice(0, -1));
    await expect(row(last)).toHaveCount(0);
    await page.request.delete('/api/admin/content/' + inserted.at(-1), { headers });
    await row(second)
      .getByRole('button', { name: /위로 이동/ })
      .click();
    await expect(page.getByRole('alert')).toContainText('질문 목록이 변경됐습니다');
    await expect(numbers).toHaveText(ranks.slice(0, -2));
    await expect(row(hidden)).toHaveCount(0);
    inserted.pop();
  } finally {
    for (const id of inserted) await page.request.delete('/api/admin/content/' + id, { headers });
  }
});
