import {test,expect} from './staff-session.js';

test('support posts are visible in their own locations only after staff publish them',async({page,staffCookies,baseURL})=>{
  await page.context().addCookies(staffCookies);
  const headers={origin:baseURL},ids=[];
  const boards=page.getByRole('navigation',{name:'고객센터 게시판'});
  const entries=[
    ['service-support','page','service:support','센터 추가 글','/support'],
    ['board-review','review','','이용 후기 글','/board/review'],
    ['board-qna','qna','','문의 게시글','/board/qna'],
    ['board-notice','notice','','공지 글','/board/notice']
  ];
  try {
    for(const [section,kind,category,title,path] of entries){
      const response=await page.request.post('/api/admin/content',{headers,data:{kind,category,title,body:'안내 본문',status:'draft'}});
      expect(response.status()).toBe(201);
      const {id}=await response.json();
      ids.push(id);
      await page.goto('/admin/'+section);
      await expect(page.getByRole('link',{name:/고객 화면 보기/})).toHaveAttribute('href',path);
      const row=page.getByRole('row').filter({hasText:title});
      await expect(row.getByText('비공개',{exact:true})).toBeVisible();
      await expect(row.getByRole('link')).toHaveCount(0);
      const preview=await (await page.request.get('/api/content?scope=support')).json();
      expect(preview.some(item=>item.id===id)).toBe(false);
      await row.getByRole('button',{name:'수정',exact:true}).click();
      const dialog=page.getByRole('dialog');
      await expect(dialog.getByText(/현재 비공개입니다/)).toBeVisible();
      await dialog.getByRole('combobox',{name:'공개 상태'}).selectOption('published');
      await dialog.getByRole('button',{name:'저장',exact:true}).click();
      await expect(row.getByText('공개',{exact:true})).toBeVisible();
      await expect(row.getByRole('link')).toHaveAttribute('href','/board/'+kind+'/'+id);
    }
    await page.goto('/support');
    await expect(page.getByRole('link',{name:'센터 추가 글'})).toHaveAttribute('href','/board/page/'+ids[0]);
    await expect(boards).not.toContainText('일반 안내 게시판');
    await expect(page.getByRole('link',{name:'공지사항 전체보기'})).toContainText('공지 글');
    await page.getByRole('link',{name:'공지사항 전체보기'}).click();
    await expect(page).toHaveURL('/board/notice');
    await expect(page.locator('.board-list')).toContainText('공지 글');
    await page.getByRole('link',{name:'고객센터로 돌아가기'}).click();
    for(const width of [1280,390,320]){
      await page.setViewportSize({width,height:850});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    }
    await page.getByRole('link',{name:'센터 추가 글'}).click();
    await expect(page).toHaveURL('/board/page/'+ids[0]);
    await expect(page.locator('main article.form-panel')).toContainText('안내 본문');
    await page.getByRole('link',{name:'고객센터 바로가기',exact:true}).click();
    for(const [title,path,post] of [['이용후기','review','이용 후기 글'],['질문답변','qna','문의 게시글'],['공지사항','notice','공지 글']]){
      await boards.getByRole('link',{name:title,exact:true}).click();
      await expect(page).toHaveURL('/board/'+path);
      await expect(page.locator('.board-list')).toContainText(post);
      await expect(page.locator('.board-article')).toHaveCount(0);
      await page.getByRole('link',{name:'고객센터로 돌아가기'}).click();
    }
    await page.goto('/board/page');
    await expect(page).toHaveURL('/support');
    await page.goto('/admin/board-notice');
    await expect(page.getByText('일반 안내 게시판',{exact:true})).toHaveCount(0);
  } finally {
    for(const id of ids)await page.request.delete('/api/admin/content/'+id,{headers});
  }
});

test('question entry opens on demand and the dashboard links to the pending list',async({page,staffCookies,baseURL})=>{
  const title='대기 확인 '+Date.now();
  await page.context().addCookies(staffCookies);
  const dashboard=async()=> (await (await page.request.get('/api/admin/dashboard')).json()).pendingQuestions;
  const initial=Number(await dashboard());
  let id;
  try {
    await page.setViewportSize({width:1280,height:900});
    await page.goto('/support');
    await page.getByRole('button',{name:'고객센터 하위 메뉴'}).click();
    await page.locator('#support-links').getByRole('link',{name:'질문답변'}).click();
    await expect(page).toHaveURL('/board/qna');
    await expect(page.getByLabel('제목',{exact:true})).toHaveCount(0);
    await page.setViewportSize({width:390,height:820});
    await page.getByRole('button',{name:'질문하기',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'질문하기'});
    await dialog.getByLabel('제목',{exact:true}).fill(title);
    await dialog.getByLabel('내용',{exact:true}).fill('가입 조건이 궁금합니다.');
    expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await dialog.getByRole('button',{name:'질문 등록'}).click();
    await expect(dialog.getByRole('status')).toHaveText('검토 후 공개됩니다.');
    const data=await (await page.request.get('/api/admin/content?kind=qna&status=draft')).json();
    id=data.find(row=>row.title===title).id;
    await dialog.getByRole('button',{name:'목록으로 돌아가기'}).click();
    await expect(page.locator('.board-list')).not.toContainText(title);
    await page.goto('/admin');
    const card=page.locator('.pending-questions');
    await expect(card.locator('strong')).toHaveText(String(initial+1));
    await card.click();
    await expect(page).toHaveURL('/admin/board-qna?status=draft');
    await expect(page.getByRole('row').filter({hasText:title})).toBeVisible();
    await page.getByRole('link',{name:'전체 질문',exact:true}).click();
    await expect(page).toHaveURL('/admin/board-qna');
  } finally {
    if(id)await page.request.delete('/api/admin/content/'+id,{headers:{origin:baseURL}});
  }
});
