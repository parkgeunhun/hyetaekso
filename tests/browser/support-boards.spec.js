import {test,expect} from './staff-session.js';

test('support posts are visible in their own locations only after staff publish them',async({page,staffCookies,baseURL})=>{
  await page.context().addCookies(staffCookies);
  const headers={origin:baseURL},ids=[];
  const boards=page.getByRole('navigation',{name:'고객센터 게시판'});
  const entries=[
    ['service-support','page','service:support','센터 추가 글','/support'],
    ['board-review','review','','이용 후기 글','/board/review'],
    ['board-qna','qna','','문의 게시글','/board/qna'],
    ['board-page','page','일반','일반 게시글','/board/page']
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
    for(const [,kind,category,title] of entries){
      const area=category==='service:support'?page.locator('main section').filter({hasText:'고객센터 추가 안내'}):boards;
      await expect(area.getByRole('link',{name:title})).toHaveAttribute('href',new RegExp('^/board/'+kind+'/'));
    }
    await expect(boards).not.toContainText('센터 추가 글');
    for(const width of [1280,390,320]){
      await page.setViewportSize({width,height:850});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    }
    await page.getByRole('link',{name:'센터 추가 글'}).click();
    await expect(page).toHaveURL('/board/page/'+ids[0]);
    await expect(page.locator('main article.form-panel')).toContainText('안내 본문');
    await page.getByRole('link',{name:'고객센터 바로가기',exact:true}).click();
    for(const [title,heading] of [['이용후기','후기 남기기'],['질문답변','질문 남기기'],['일반 안내 게시판','일반 안내 게시판']]){
      await boards.getByRole('link',{name:title,exact:true}).click();
      await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
      if(title==='일반 안내 게시판'){
        await expect(page.locator('.board-list')).toContainText('일반 게시글');
        await expect(page.locator('.board-list')).not.toContainText('센터 추가 글');
      }
      await page.getByRole('link',{name:'고객센터로 돌아가기'}).click();
    }
  } finally {
    for(const id of ids)await page.request.delete('/api/admin/content/'+id,{headers});
  }
});
