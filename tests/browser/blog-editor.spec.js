import { test, expect } from './staff-session.js';
test('blog editor keeps fonts, tables, images and safe source across editing, preview and publication', async ({
  page,
  staffCookies,
  baseURL
}) => {
  await page.context().addCookies(staffCookies);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const title = '편집기 점검 · 가입 안내',
    dialog = page.getByRole('dialog', { name: '자주 묻는 질문 등록' }),
    post = page.getByRole('region', { name: '본문 편집기', exact: true });
  const button = (name) => post.getByRole('button', { name, exact: true });
  const content = post.getByRole('textbox', { name: '본문', exact: true });
  let id, uploadId;
  try {
    await page.goto('/admin/board-faq');
    await page.getByRole('button', { name: '+ 새 항목', exact: true }).click();
    await dialog.getByLabel('제목', { exact: true }).fill(title);
    await content.fill('나에게 맞는 요금제');
    await content.press('Control+a');
    await post.getByLabel('글꼴', { exact: true }).selectOption('Nanum Myeongjo');
    await post.getByLabel('글자 크기', { exact: true }).selectOption('24px');
    await button('굵게').click();
    await button('가운데 정렬').click();
    await expect(content.locator('strong')).toContainText('나에게 맞는 요금제');
    await expect(content.locator('span').first()).toHaveCSS('font-size', '24px');
    await expect(content.locator('p').first()).toHaveCSS('text-align', 'center');
    await content.press('End');
    await content.press('Enter');
    await button('표 삽입').click();
    await button('행 추가').click();
    await expect(content.locator('tr')).toHaveCount(4);
    await button('실행 취소').click();
    await expect(content.locator('tr')).toHaveCount(3);
    await button('다시 실행').click();
    await expect(content.locator('tr')).toHaveCount(4);
    await button('HTML').click();
    const source = post.getByRole('textbox', { name: '본문 HTML' });
    const html = await source.inputValue();
    expect(html).toContain('Nanum Myeongjo');
    expect(html).toContain('24px');
    await source.fill(
      html +
        '<p><a href="/phones">휴대폰 보기</a></p><img src="/media/phone-0.svg" alt="휴대폰 설명"><aside>추가 안내</aside>'
    );
    await expect(post.getByRole('status')).toContainText('제외');
    await button('미리보기').click();
    await expect(post.locator('.blog-preview tr')).toHaveCount(4);
    await expect(post.getByRole('img', { name: '휴대폰 설명' })).toBeVisible();
    await button('꾸미기').click();
    await expect(content.locator('tr')).toHaveCount(4);
    await expect(content.locator('img')).toHaveCount(1);
    await content.scrollIntoViewIfNeeded();
    await page.screenshot({ path: '.local/blog-editor.png' });
    await page.setViewportSize({ width: 375, height: 812 });
    await button('크게').click();
    await expect(button('축소')).toBeVisible();
    expect(await post.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
    await page.screenshot({ path: '.local/blog-mobile.png' });
    await button('축소').click();
    await content.press('Control+End');
    await button('이미지 보관함').click();
    const upload = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/admin/media' && r.request().method() === 'POST'
    );
    await page.getByLabel('이미지 업로드 후 본문에 넣기').setInputFiles({
      name: 'editor-inline.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZsAAAAASUVORK5CYII=',
        'base64'
      )
    });
    const { url } = await (await upload).json();
    uploadId = url.split('/').at(-1);
    await expect(content.locator('img')).toHaveCount(2);
    await dialog
      .getByRole('combobox', { name: '공개 상태', exact: true })
      .selectOption('published');
    const created = page.waitForResponse(
      (r) => r.url().endsWith('/api/admin/content') && r.request().method() === 'POST'
    );
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    const res = await created;
    expect(res.status()).toBe(201);
    id = (await res.json()).id;
    await page
      .getByRole('row')
      .filter({ hasText: title })
      .getByRole('button', { name: '수정', exact: true })
      .click();
    await expect(content.locator('tr')).toHaveCount(4);
    await expect(content.locator('strong')).toContainText('나에게 맞는 요금제');
    const media = await (await page.request.get('/api/admin/media?q=editor-inline')).json();
    expect(media.items.find((row) => row.url === url)?.inUse).toBe(true);
    await page.goto('/board/faq/' + id);
    const publicBody = page.locator('article .formatted-body');
    await expect(publicBody.getByRole('link', { name: '휴대폰 보기' })).toHaveAttribute(
      'href',
      '/phones'
    );
    await expect(publicBody.locator('tr')).toHaveCount(4);
    await expect(publicBody.locator('img')).toHaveCount(2);
    await expect(publicBody.locator('span').first()).toHaveCSS('font-family', /Nanum Myeongjo/);
    await expect(publicBody).toContainText('추가 안내');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  } finally {
    if (id)
      expect(
        (
          await page.request.delete('/api/admin/content/' + id, { headers: { origin: baseURL } })
        ).ok()
      ).toBe(true);
    if (uploadId)
      await page.request.delete('/api/admin/media/' + uploadId, { headers: { origin: baseURL } });
  }
});

test('notes and existing documents open directly in the visual editor', async ({
  page,
  staffCookies
}) => {
  await page.context().addCookies(staffCookies);
  await page.goto('/admin/feedback');
  const form = page.getByRole('form', { name: '제보 추가' });
  await form.getByLabel('내용', { exact: true }).fill('중요한 메모');
  await expect(form.getByRole('button', { name: '꾸미기' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const note = form.getByRole('textbox', { name: '내용', exact: true });
  await note.press('Control+a');
  await form.getByLabel('글꼴', { exact: true }).selectOption('Jua');
  await expect(note.locator('span')).toHaveCSS('font-family', /Jua/);
  await form.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(form.locator('.blog-preview')).toHaveText('중요한 메모');
  await page.goto('/admin/terms');
  const terms = page.getByRole('region', { name: '이용약관 편집기', exact: true });
  await expect(terms.getByRole('button', { name: '꾸미기' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(terms.locator('.blog-canvas h2').first()).toBeVisible();
  await terms.getByRole('button', { name: 'HTML', exact: true }).click();
  await expect(terms.locator('.blog-source')).toHaveValue(/<h2>/);
});
