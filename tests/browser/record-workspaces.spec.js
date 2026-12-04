import {test,expect} from './staff-session.js';

const mock=(page,path,json)=>page.route('**/api/'+path,route=>route.fulfill({json}));
const created_at=Date.UTC(2026,0,1,8,30);
const lead={id:'case1',name:'테스트',receipt:'HT-TEST-01',status:'상담중',service:'렌탈',created_at};
const member={id:'one',name:'테스트 회원',email:'one@example.com',phone:'01000000000',blocked:0};
const post={id:'q1',kind:'qna',title:'설치 일정 문의',category:'렌탈',body:'첫 줄 안내\n두 번째 줄',status:'draft',created_at};
const fits=async page=>expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);

test('mobile directory, application cards, unread messages and board excerpts',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mock(page,'service-models/rental',[1,2,3].map(id=>({id,manufacturer:'브랜드',category:'정수기',tags:['냉온'],model:'슬림 정수기 '+id})));
  await page.goto('/rental');
  const grid=page.locator('.model-directory-grid');
  await expect(grid.locator('a')).toHaveCount(3);
  expect(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
  await fits(page);
  await grid.locator('a').first().click();
  await expect(page.getByRole('dialog').getByLabel('문의 내용',{exact:true})).toHaveValue(/슬림 정수기 1/);
  await page.unroute('**/api/service-models/rental');
  await mock(page,'service-models/rental',[]);
  await page.goto('/rental');
  await page.locator('.model-directory-empty a').click();
  await expect(page.getByRole('dialog').getByRole('combobox',{name:'상담 유형',exact:true})).toHaveValue('렌탈');
  await mock(page,'consultations/lookup',{receipt:lead.receipt,service:lead.service,status:'상담완료',created_at});
  await page.goto('/lookup');
  await page.getByLabel('신청번호',{exact:true}).fill(lead.receipt);
  await page.getByLabel('신청 당시 휴대폰 번호').fill(member.phone);
  await page.getByRole('button',{name:'조회',exact:true}).click();
  await expect(page.locator('.lookup-card .tone-green')).toHaveText('상담완료');
  await expect(page.locator('.lookup-card')).toContainText('상담이 완료됐습니다.');
  await fits(page);
  await mock(page,'members/session',{member});
  await mock(page,'members/applications',[lead]);
  await mock(page,'members/messages',[{id:'m1',subject:'신청 안내',body:'확인',created_at}]);
  await page.goto('/account');
  await expect(page.locator('.request-cards a')).toHaveAttribute('href','/application/'+lead.receipt);
  await expect(page.locator('.request-cards .record-badge')).toHaveText(lead.status);
  await expect(page.getByText('새 메시지',{exact:true})).toBeVisible();
  await page.getByText('회원 정보 수정',{exact:true}).click();
  await page.getByText('이메일 변경',{exact:true}).click();
  await expect(page.locator('[name=account-settings][open]')).toHaveCount(1);
  await fits(page);
  await mock(page,'content/qna',[post]);await mock(page,'content/qna/q1',post);
  await page.goto('/board/qna');
  await expect(page.locator('.board-excerpt')).toHaveText('첫 줄 안내');
  await expect(page.locator('.board-feed time')).toBeVisible();
  await page.locator('.board-feed a').click();
  await expect(page.locator('.board-article time')).toBeVisible();
  await expect(page.locator('.board-article')).toContainText('두 번째 줄');
  await page.getByRole('link',{name:'목록 보기'}).click();
  await expect(page.locator('.board-feed .record-category')).toHaveText('렌탈');
  await fits(page);
});

test('staff filter models, switch service tabs, inspect members and cancel irreversible changes',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  await mock(page,'admin/service-models?kind=rental',['draft','published'].map((status,i)=>({id:'r'+i,manufacturer:'브랜드'+i,model:'정수기'+i,tags:['냉온'],status})));
  await page.goto('/admin/rental-models');
  await page.getByRole('combobox',{name:'제조사',exact:true}).selectOption('브랜드1');
  await page.getByRole('combobox',{name:'공개 상태',exact:true}).selectOption('published');
  await expect(page.locator('.workspace-table tbody tr')).toHaveCount(1);
  await page.getByRole('button',{name:'수정',exact:true}).click();
  await expect(page.getByRole('dialog').getByLabel('모델명')).toHaveValue('정수기1');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'새 항목',exact:true}).click();
  await expect(page.getByRole('dialog').getByRole('combobox',{name:'공개 상태',exact:true})).toHaveValue('draft');
  await page.goto('/admin/page-rental');
  await page.locator('.workspace-tabs select').selectOption('mobility');
  await page.locator('.workspace-tabs').getByText('추가 안내').click();
  await expect(page).toHaveURL('/admin/service-mobility');
  await mock(page,'admin/members?*',[member]);
  await mock(page,'admin/members/one',{member,notes:[],applications:[lead]});
  await page.goto('/admin/members');
  await page.getByRole('button',{name:'상세 보기'}).click();
  await expect(page.getByRole('dialog')).toContainText(lead.receipt);
  await mock(page,'admin/lead-trash',[lead]);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/admin/lead-trash');
  await expect(page.locator('.workspace-table')).toContainText(lead.service);
  await page.getByRole('button',{name:'영구 삭제'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'취소'}).click();
  await expect(page.locator('.workspace-table')).toContainText(lead.receipt);
  await fits(page);
  await mock(page,'admin/staff-notes',[{id:'n1',title:'기록',body:'상담 정리',author:'직원'},{id:'n2',title:'이전 메모',deleted_at:created_at}]);
  await page.goto('/admin/staff-notes');
  await page.getByLabel('메모 검색').fill('미일치');
  await expect(page.locator('.note-grid article')).toHaveCount(0);
  await page.getByRole('button',{name:'휴지통 1'}).click();
  await expect(page.locator('.note-grid article')).toContainText('이전 메모');
  await page.getByRole('button',{name:'새 메모 작성'}).click();
  await expect(page.getByRole('dialog').getByLabel('제목',{exact:true})).toBeVisible();
});

test('analytics use weighted rates and inbox opens the matching post',async({page,staffCookies})=>{
  await page.context().addCookies(staffCookies);
  await mock(page,'admin/product-analytics?*',{products:[
    {id:'p1',name:'A모델',views:90,configurations:45,applications:3},
    {id:'p2',name:'B모델',views:10,configurations:6,applications:5},
    {id:'p3',name:'C모델',views:0,configurations:0,applications:0}
  ]});
  await page.goto('/admin/product-analytics');
  await expect(page.locator('.analytics-kpis')).toContainText('전체 상담 전환율 8%');
  const rows=page.locator('.analytics-table tbody tr');
  await expect(rows.first()).toContainText('50%');
  await expect(rows.last().locator('td').last()).toHaveText('—');
  await page.getByRole('button',{name:'상담 접수',exact:true}).click();
  await expect(rows.first()).toContainText('B모델');
  await page.setViewportSize({width:390,height:844});await fits(page);
  await mock(page,'admin/inbox',{leads:[lead],totals:[{status:lead.status,total:1}],posts:[post],boards:[{kind:'qna',total:1}]});
  await mock(page,'admin/content?kind=qna',[post]);
  await page.goto('/admin/inbox');
  await expect(page.locator('.inbox-grid .workspace-row').first()).toHaveAttribute('href','/admin/leads?q='+lead.receipt);
  await fits(page);
  await page.getByRole('link',{name:/설치 일정 문의/}).click();
  await expect(page.getByRole('dialog').getByLabel('제목',{exact:true})).toHaveValue(post.title);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('account always offers safe next steps when the session is absent or unavailable',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  let release;
  const waiting=new Promise(resolve=>{release=resolve;});
  let response={status:503,json:{error:{message:'unavailable'}}};
  await page.route('**/api/members/session',async route=>{await waiting;await route.fulfill(response);});
  await page.goto('/account',{waitUntil:'domcontentloaded'});
  await expect(page.getByText('로그인 정보를 확인하고 있습니다.')).toBeVisible();
  release();
  const actions=page.getByRole('navigation',{name:'계정 및 상담 조회'});
  const check=async()=>{
    for(const [name,url] of [['회원 로그인','/login'],['회원가입','/register'],['비회원 상담 조회','/lookup']]){
      const link=actions.getByRole('link',{name,exact:true});
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href',url);
    }
    await fits(page);
  };
  await check();
  response={status:204};
  await page.getByRole('button',{name:'다시 시도'}).click();
  await page.waitForLoadState('networkidle');
  await check();
  for(const json of [{},{member:null},{member:{}}]){
    response={json};
    await page.reload();
    await check();
  }
  await actions.getByRole('link',{name:'비회원 상담 조회'}).click();
  await expect(page).toHaveURL('/lookup');
});
