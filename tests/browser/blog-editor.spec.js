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
    await expect(post.locator('.blog-toolbar')).toHaveCSS('flex-wrap', 'nowrap');
    expect((await post.locator('.blog-toolbar').boundingBox()).height).toBeLessThan(72);
    await button('작성 완료').click();
    await expect(dialog.getByRole('button', { name: '저장', exact: true })).toBeInViewport();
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

test('editor normalizes links, switches to plain text and inserts dropped and pasted images', async ({
  page,
  staffCookies,
  baseURL
}) => {
  await page.context().addCookies(staffCookies);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/board-faq');
  await page.getByRole('button', { name: '+ 새 항목', exact: true }).click();
  const editor = page.getByRole('region', { name: '본문 편집기' });
  const tool = (name) => editor.getByRole('button', { name, exact: true });
  const canvas = editor.locator('.blog-canvas');
  await canvas.fill('혜택소');
  await canvas.press('Control+a');
  await tool('링크 삽입').click();
  const input = editor.getByLabel('링크 주소');
  await input.fill('잘못된 주소');
  await expect(editor.getByRole('alert')).toBeVisible();
  await input.fill('hyetaekso.com');
  await tool('링크 적용').click();
  await expect(canvas.locator('a')).toHaveAttribute('href', 'https://hyetaekso.com');
  await tool('HTML').click();
  await tool('일반 텍스트').click();
  await expect(editor.locator('textarea')).toHaveValue('혜택소');
  await editor.locator('textarea').fill('이미지 입력');
  await tool('꾸미기').click();
  await expect(canvas.locator('a')).toHaveCount(0);
  await expect(tool('위 첨자')).toHaveCount(0);
  await tool('더보기').click();
  await expect(tool('위 첨자')).toBeVisible();
  await tool('접기').click();
  const uploads = [];
  try {
    for (const event of ['paste', 'drop']) {
      await canvas.press('Control+End');
      const response = page.waitForResponse(
        (r) => r.url().includes('/api/admin/media?') && r.request().method() === 'POST'
      );
      await canvas.evaluate((node, event) => {
        const bytes = Uint8Array.from(
          atob(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZsAAAAASUVORK5CYII='
          ),
          (c) => c.charCodeAt(0)
        );
        const data = new DataTransfer();
        data.items.add(new File([bytes], event + '.png', { type: 'image/png' }));
        const box = node.getBoundingClientRect();
        const options = {
          bubbles: true,
          cancelable: true,
          clientX: box.left + 20,
          clientY: box.top + 15
        };
        node.dispatchEvent(
          event === 'paste'
            ? new ClipboardEvent('paste', { ...options, clipboardData: data })
            : new DragEvent('drop', { ...options, dataTransfer: data })
        );
      }, event);
      const file = await (await response).json();
      uploads.push(file.url.split('/').at(-1));
      await expect(canvas.locator('img[src="' + file.url + '"]')).toHaveCount(1);
    }
  } finally {
    for (const id of uploads)
      await page.request.delete('/api/admin/media/' + id, { headers: { origin: baseURL } });
  }
});

test('board photos stay private with the pending post and appear after publication', async ({
  page,
  staffCookies,
  browser,
  baseURL
}) => {
  const staff = await browser.newContext({ baseURL });
  await staff.addCookies(staffCookies);
  const headers = { origin: baseURL };
  let id;
  const urls = [];
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/board/review');
    await page.getByLabel('제목', { exact: true }).fill('첨부 확인 후기');
    await page.getByLabel('내용', { exact: true }).fill('후기 본문 <안내>');
    const buffer = await page.locator('header.site-header').screenshot();
    await page
      .getByLabel(/사진 첨부/)
      .setInputFiles([1, 2, 3].map((n) => ({ name: n + '.png', mimeType: 'image/png', buffer })));
    await expect(page.locator('.board-photos img')).toHaveCount(3);
    await page.getByRole('button', { name: '등록', exact: true }).click();
    await expect(page.getByText('검토 후 공개됩니다.')).toBeVisible();
    const records = await (await staff.request.get('/api/admin/content?kind=review')).json();
    const draft = records.find((row) => row.title === '첨부 확인 후기');
    id = draft.id;
    expect(draft.status).toBe('draft');
    urls.push(...Array.from(draft.body.matchAll(/src="([^"]+)"/g), (m) => m[1]));
    expect(urls.length).toBe(3);
    expect((await page.request.get(urls[0])).status()).toBe(404);
    expect((await staff.request.get(urls[0])).status()).toBe(200);
    expect(
      (
        await staff.request.put('/api/admin/content/' + id, {
          headers,
          data: { ...draft, status: 'published' }
        })
      ).ok()
    ).toBe(true);
    await page.goto('/board/review/' + id);
    await expect(page.locator('article')).toContainText('후기 본문 <안내>');
    await expect
      .poll(() =>
        page
          .locator('article img')
          .evaluateAll((images) => images.filter((i) => i.naturalWidth > 0).length)
      )
      .toBe(3);
  } finally {
    if (id) await staff.request.delete('/api/admin/content/' + id, { headers });
    for (const url of urls)
      await staff.request.delete('/api/admin/media/' + url.split('/').at(-1), { headers });
    await staff.close();
  }
});
