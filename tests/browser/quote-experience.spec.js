import {test,expect} from '@playwright/test';

const receipt='HT-A20261201120000-1234567890ABCDEF';
const phone={id:'ux-phone',name:'견적 확인 모델',colors:[],sample:0,closed:0};
const offer={id:'ux-offer',carrier:'SKT',join_type:'기기변경',storage:'256GB',plan_id:'standard',plan:'기본 요금제',
  price:1200000,fee:69000,extra:120000,support:240000,support_known:true,version:'initial'};

test('a capacity link preselects storage and keeps a valid quote across colours, plans and carriers',async({page})=>{
  const colors=[{name:'라벤더',image:'/media/phone-0.svg'},{name:'크림',image:'/media/phone-1.svg'}];
  const offers=['SKT','KT'].flatMap(carrier=>['256GB','512GB','1TB'].flatMap((storage,i)=>
    [109000,45000].map(fee=>({...offer,id:carrier+storage+fee,carrier,storage,price:offer.price+i*240000,
      plan_id:carrier+fee,plan:fee===45000?'라이트':'프리미엄',fee}))));
  await page.route('**/api/products/old-capacity',route=>route.fulfill({json:{...phone,linkedFrom:'old-capacity',preferredStorage:'512GB',colors,offers}}));
  await page.route('**/api/product-events/**',route=>route.fulfill({status:204}));
  await page.goto('/phones/old-capacity?months=24');
  const panel=page.getByRole('region',{name:'구매 조건 선택'});
  const button=name=>panel.getByRole('button',{name,exact:true});
  await expect(button('512GB')).toHaveAttribute('aria-pressed','true');
  await button('크림').click();
  await expect(page.locator('.phone-media img')).toHaveAttribute('src',colors[1].image);
  const plan=panel.getByRole('combobox',{name:'요금제',exact:true});
  await plan.selectOption('SKT109000');
  await button('KT').click();
  await expect(plan).toHaveValue('KT109000');
  await button('1TB').click();
  await expect(plan).toHaveValue('KT109000');
  await expect(page.locator('.quote-dock')).toContainText('1TB');
  await page.locator('.quote-dock a').click();
  const details=page.getByRole('textbox',{name:'문의 내용',exact:true});
  for(const text of ['크림','KT','1TB','프리미엄'])expect(await details.inputValue()).toContain(text);
});

test('phone photos share desktop space with options and zoom without resetting the quote',async({page})=>{
  const colors=[{name:'블랙',image:'/media/phone-0.svg'},{name:'실버',image:'/media/phone-1.svg'}];
  await page.route('**/api/products/ux-phone',route=>route.fulfill({json:{...phone,colors,offers:[offer]}}));
  await page.route('**/api/product-events/ux-phone',route=>route.fulfill({status:204}));
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/phones/ux-phone');
  const media=page.locator('.phone-media'),panel=page.getByRole('region',{name:'구매 조건 선택'});
  await expect(media).toBeVisible();
  const photo=media.locator('img'),trigger=media.getByRole('button',{name:/실버 사진 확대$/});
  await expect(photo).toHaveAttribute('src',colors[0].image);
  const left=await media.boundingBox(),right=await panel.boundingBox();
  expect(left.width/right.width).toBeGreaterThan(0.94);
  expect(left.width/right.width).toBeLessThan(1.15);
  expect((await photo.boundingBox()).height).toBeGreaterThan(480);
  for(const name of ['실버','SKT','기기변경','256GB'])await panel.getByRole('button',{name,exact:true}).click();
  await panel.getByRole('combobox',{name:'요금제',exact:true}).selectOption('standard');
  await expect(panel.locator('.quote-total strong')).toHaveText('96,750원');
  await trigger.click();
  const dialog=page.getByRole('dialog',{name:/실버/});
  await expect(dialog.getByRole('img')).toHaveAttribute('src',colors[1].image);
  await dialog.getByRole('button',{name:'사진 두 배 확대'}).click();
  await expect(dialog.getByRole('button',{name:'사진 전체 보기'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  for(const width of [1280,1024,768,390,320]) {
    await page.setViewportSize({width,height:800});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await expect(panel.locator('.quote-total strong')).toHaveText('96,750원');
  }
  await trigger.click();
  const enlarged=dialog.getByRole('button',{name:'사진 전체 보기'});
  await expect(enlarged).toBeVisible();
  expect((await enlarged.boundingBox()).width).toBeGreaterThan(320);
  await enlarged.click();
  await expect(dialog.getByRole('button',{name:'사진 두 배 확대'})).toBeInViewport({ratio:1});
  await dialog.getByRole('button',{name:'닫기'}).click();
  await expect(page.locator('.quote-dock')).toContainText('96,750원');
});

test('a sticky quote refreshes in the consultation without losing the draft, and a new request gets a new receipt key',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedReceipt=text;}}}));
  let revised=false;
  const sent=[];
  await page.route('**/api/products/ux-phone',route=>route.fulfill({json:{...phone,offers:[revised?{...offer,extra:144000,version:'updated'}:offer]}}));
  await page.route('**/api/product-events/ux-phone',route=>route.fulfill({status:204}));
  await page.route('**/api/consultations',route=>{
    sent.push(route.request().postDataJSON());
    if(!revised){revised=true;return route.fulfill({status:409,json:{error:{code:'quote_changed',message:'가격 조건 변경'}}});}
    return route.fulfill({status:201,json:{receipt,message:'상담 접수 완료'}});
  });
  await page.setViewportSize({width:1280,height:850});
  await page.goto('/phones/ux-phone');
  const dock=page.getByRole('complementary',{name:'견적 요약'});
  await expect(page.locator('.phone-media img')).toHaveAttribute('src','/media/catalog-phone.svg');
  await expect(page.getByRole('button',{name:/사진 확대/})).toBeVisible();
  await expect(dock).toHaveCSS('position','sticky');
  await expect(dock).toContainText('96,750원');
  await page.getByRole('button',{name:'공통지원금',exact:true}).click();
  for(const name of ['SKT','기기변경','256GB'])await page.getByRole('button',{name,exact:true}).click();
  await page.getByRole('combobox',{name:'요금제',exact:true}).selectOption('standard');
  await expect(dock).toContainText('104,000원');
  await page.setViewportSize({width:390,height:844});
  await expect(dock).toHaveCSS('position','fixed');
  await expect(dock).toBeInViewport({ratio:1});
  const open=()=>dock.getByRole('link').click();
  await open();
  const dialog=page.getByRole('dialog',{name:'상담 신청'}),summary=dialog.getByRole('region',{name:'선택한 휴대폰 견적'});
  for(const text of ['견적 확인 모델','SKT','256GB','기본 요금제','104,000원'])await expect(summary).toContainText(text);
  const details=dialog.getByRole('textbox',{name:'문의 내용',exact:true});
  await expect(details).toHaveValue(/출고가 : 1,200,000원\n공통지원금 : 240,000원\n추가 지원금 : 120,000원\n기기 할인 합계 : 360,000원\n단말기 원금 : 840,000원/);
  await details.fill(await details.inputValue()+'\n오후에 연락 주세요.');
  async function fillForm(){
    await dialog.getByLabel('이름',{exact:true}).fill('테스트 직원');
    await dialog.getByLabel('연락처',{exact:true}).fill('01000000000');
    await dialog.getByText('전화 상담 괜찮아요',{exact:true}).click();
    await dialog.getByRole('checkbox').check();
  }
  const submit=dialog.getByRole('button',{name:'무료 견적·혜택 안내받기',exact:true});
  await fillForm();await submit.click();
  await expect(dialog.getByRole('alert')).toContainText('가격 정책');
  await expect(submit).toBeDisabled();
  await dialog.getByRole('button',{name:'상품 정보 다시 불러오기'}).click();
  await expect(summary).toContainText('103,000원');
  await expect(details).toHaveValue(/추가 지원금 : 144,000원\n기기 할인 합계 : 384,000원.*월 예상 납부액 : 103,000원.*\n오후에 연락 주세요\.$/s);
  await expect(dialog.getByLabel('이름',{exact:true})).toHaveValue('테스트 직원');
  await submit.click();
  await dialog.getByRole('button',{name:'접수번호 복사'}).click();
  expect(await page.evaluate(()=>window.copiedReceipt)).toBe(receipt);
  await expect(dialog.getByRole('link',{name:'다른 휴대폰 둘러보기'})).toHaveAttribute('href','/phones');
  await dialog.getByRole('button',{name:'새 상담 신청'}).click();
  await expect(dialog.getByLabel('이름',{exact:true})).toHaveValue('');
  await fillForm();await submit.click();
  expect(sent.map(q=>q.version)).toEqual(['initial','updated','updated']);
  expect(sent[1].requestKey).toBe(sent[0].requestKey);
  expect(sent[2].requestKey).not.toBe(sent[1].requestKey);
  expect(sent[1].details).toContain('오후에 연락 주세요.');
  expect(sent[1].details.startsWith('[희망 연락: 전화 / 언제든]')).toBe(true);
  expect(sent[2].details).not.toContain('오후에 연락 주세요.');
  await dialog.getByRole('link',{name:'신청 내역 조회'}).click();
  await expect(page.getByLabel('신청번호',{exact:true})).toHaveValue(receipt);
  await page.getByRole('button',{name:'상담하기',exact:true}).click();
  await page.getByRole('button',{name:'전화 상담 신청',exact:true}).click();
  await expect(dialog.getByRole('region',{name:'선택한 휴대폰 견적'})).toHaveCount(0);
  await expect(dialog.getByRole('textbox',{name:'문의 내용',exact:true})).toHaveValue('');
});

test('service cards, vehicle models and rental articles prefill separate inquiry lines',async({page})=>{
  const dialog=page.getByRole('dialog',{name:'상담 신청',exact:true});
  const details=dialog.getByRole('textbox',{name:'문의 내용',exact:true});
  await page.goto('/rental');
  await page.locator('article.service-card').filter({hasText:'정수기'}).first().getByRole('link',{name:/상담 신청/}).click();
  await expect(details).toHaveValue('상담 유형 : 렌탈\n상품명 : 정수기');
  await details.fill(await details.inputValue()+'\n설치 문의');
  await dialog.getByLabel('상담 유형',{exact:true}).selectOption('인터넷');
  await expect(details).toHaveValue('상담 유형 : 통신\n관심 서비스 : 인터넷\n설치 문의');
  await page.route('**/api/service-models/mobility',route=>route.fulfill({json:[
    {id:'car',manufacturer:'현대',category:'SUV',tags:[],model:'테스트 차량',model_year:'2026'}
  ]}));
  await page.goto('/mobility');
  const card=page.locator('.model-enquiry').filter({hasText:'테스트 차량'});
  await expect(card).toContainText('현대');
  await expect(card).toContainText('2026년형');
  await expect(card).toContainText('이 모델 무료 상담');
  await page.getByRole('searchbox',{name:'차량·연식 검색'}).fill('없는차량');
  await expect(card).toHaveCount(0);
  await page.locator('.model-results button').click();
  await card.click();
  await expect(details).toHaveValue('상담 유형 : 모빌리티\n분류 : SUV\n제조사 : 현대\n모델 : 테스트 차량\n연식 : 2026');
  await page.route('**/api/content/rental/test-item',route=>route.fulfill({json:{title:'냉온 정수기',body:'제품 안내'}}));
  await page.goto('/board/rental/test-item');
  await expect(page.getByRole('heading',{name:'냉온 정수기'})).toBeVisible();
  await page.locator('.consultation-launcher').click();
  await page.getByRole('button',{name:'전화 상담 신청',exact:true}).click();
  await expect(details).toHaveValue('상담 유형 : 렌탈\n상품명 : 냉온 정수기');
  await page.goto('/insurance');
  await page.locator('article.service-card').first().getByRole('button',{name:/자세히 보기/}).click();
  await page.getByRole('link',{name:'이 보험 상담하기'}).click();
  await expect(details).toHaveValue('상담 유형 : 보험\n관심 서비스 : 실손의료보험');
});

test('a delayed second phone cannot inherit the previous consultation quote',async({page})=>{
  const second={...phone,id:'second-phone',name:'다음 모델',offers:[offer]};
  const gate=Promise.withResolvers();
  await page.route('**/api/products/ux-phone',route=>route.fulfill({json:{...phone,offers:[offer]}}));
  await page.route('**/api/products/second-phone',async route=>{
    await gate.promise;
    await route.fulfill({json:second});
  });
  await page.route('**/api/product-events/*',route=>route.fulfill({status:204}));
  await page.goto('/phones/ux-phone');
  for(const name of ['SKT','기기변경','256GB'])await page.getByRole('button',{name,exact:true}).click();
  await page.getByRole('combobox',{name:'요금제',exact:true}).selectOption('standard');
  const launcher=page.getByRole('banner').getByRole('link',{name:'상담 신청',exact:true});
  const dialog=page.getByRole('dialog',{name:'상담 신청'});
  const summary=dialog.getByRole('region',{name:'선택한 휴대폰 견적'});
  await launcher.click();
  await expect(summary).toContainText('96,750원');
  await dialog.getByRole('button',{name:'닫기'}).click();
  try {
    const requested=page.waitForRequest('**/api/products/second-phone');
    // Keep the router and dialog provider mounted during a direct model change.
    await page.evaluate(()=>{
      history.pushState({},'','/phones/second-phone');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await requested;
    await launcher.click();
    await expect(dialog.getByLabel('문의 내용',{exact:true})).toHaveValue('');
    await expect(summary).toHaveCount(0);
    await expect(dialog).not.toContainText(phone.name);
  } finally {
    gate.resolve();
  }
  await expect(page.locator('.dock-model')).toContainText(second.name);
  await expect(summary).toHaveCount(0);
  await dialog.getByRole('button',{name:'닫기'}).click();
  await launcher.click();
  await expect(summary).toContainText(second.name);
  await expect(summary).not.toContainText(phone.name);
});

test('clearing a linked quote keeps the contact draft and removes the purchase conditions',async({page})=>{
  const colors=[{name:'블랙',image:'/media/phone-0.svg',images:['/media/phone-0.svg','/media/phone-1.svg']},
    {name:'실버',image:'/media/phone-2.svg',images:['/media/phone-2.svg','/media/phone-3.svg']}];
  await page.route('**/api/products/ux-phone',r=>r.fulfill({json:{...phone,colors,offers:[offer]}}));
  await page.route('**/api/product-events/ux-phone',r=>r.fulfill({status:204}));
  await page.goto('/phones/ux-phone');
  for(const name of ['SKT','기기변경','256GB'])await page.getByRole('button',{name,exact:true}).click();
  await page.getByRole('combobox',{name:'요금제',exact:true}).selectOption('standard');
  const photo=page.locator('.phone-media > .phone-photo img');
  await page.getByRole('button',{name:'실버',exact:true}).click();
  await page.getByRole('button',{name:'실버 2번 사진'}).click();
  await expect(photo).toHaveAttribute('src','/media/phone-3.svg');
  const dock=page.getByRole('complementary',{name:'견적 요약'});
  await dock.getByRole('link').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('이름',{exact:true}).fill('테스트 고객');
  await dialog.getByLabel('문의 내용').fill('저녁에 연락 부탁드립니다.');
  await dialog.getByRole('button',{name:'견적 조건 초기화'}).click();
  await expect(dialog.getByRole('region',{name:'선택한 휴대폰 견적'})).toHaveCount(0);
  await expect(dialog.getByLabel('이름',{exact:true})).toHaveValue('테스트 고객');
  await expect(dialog.getByLabel('문의 내용')).toHaveValue('저녁에 연락 부탁드립니다.');
  await expect(dialog.getByLabel('상담 유형')).toHaveValue('휴대폰');
  await dialog.getByRole('button',{name:'닫기'}).click();
  await expect(dock).toContainText('조건 선택 전');
  await expect(photo).toHaveAttribute('src','/media/phone-0.svg');
});

test('catalog chips clear individually and empty search offers ranked models',async({page})=>{
  await page.route('**/api/products',route=>route.fulfill({json:{items:[
    {id:'p1',name:'모델 하나',manufacturer_id:'a',manufacturer:'테스트',price:'N/A'},
    {id:'p2',name:'모델 둘',manufacturer_id:'b',manufacturer:'다른 제조사',price:0}
  ],links:[],categories:[]}}));
  await page.route('**/api/popular-phones',route=>route.fulfill({json:[{id:'p2',name:'모델 둘'}]}));
  await page.goto('/phones?manufacturer=a&sort=name&name=missing');
  const chips=page.getByRole('list',{name:'적용한 검색 조건'});
  await expect(chips.getByRole('button')).toHaveCount(3);
  await expect(page.getByText('최근 30일간 많이 본 모델')).toBeVisible();
  await expect(page.locator('.catalog-empty a')).toHaveAttribute('href','/phones/p2?months=24');
  await chips.getByRole('button',{name:'검색어 missing 해제'}).click();
  await expect(chips.getByRole('button')).toHaveCount(2);
  await expect(page.locator('.catalog-card')).toContainText('상담 문의');
  await page.getByRole('button',{name:'검색 조건 초기화'}).click();
  await expect(page.locator('.catalog-card').nth(1)).toContainText('0원부터');
  await expect(page.getByRole('main')).not.toContainText('NaN원');
});

test('light default, navigation backdrop and the page shell persist correctly across categories',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'});await page.setViewportSize({width:390,height:770});
  await page.goto('/rental');
  const root=page.locator('html');
  await expect(root).toHaveAttribute('data-site-theme','light');
  const nav=page.getByRole('navigation',{name:'주 메뉴'}),toggle=nav.getByRole('button',{name:/전체 메뉴/});
  await toggle.click();await expect(root).toHaveCSS('overflow-y','hidden');
  await expect(page.locator('.category-backdrop')).toBeVisible();await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();await expect(root).not.toHaveCSS('overflow-y','hidden');
  await toggle.click();await page.locator('.category-backdrop').click({position:{x:15,y:520}});
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await page.evaluate(()=>{window.oldMain=document.querySelector('main');window.oldNav=document.querySelector('.category-nav');});
  await toggle.click();await nav.getByRole('link',{name:'보험',exact:true}).click();
  await expect(page).toHaveURL('/insurance');await expect(root).not.toHaveCSS('overflow-y','hidden');
  expect(await page.evaluate(()=>window.oldMain===document.querySelector('main')&&window.oldNav===document.querySelector('.category-nav'))).toBe(true);
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await page.getByRole('button',{name:'다크 모드'}).click();await page.reload();
  await expect(root).toHaveAttribute('data-site-theme','dark');
});

test('the home carousel and phone rail expose their position and controls only where needed',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:390,height:844});
  const banners=[1,2,3].map(id=>({id,kind:'image',image:'/media/phone-0.svg',title:'배너 '+id,intro:true}));
  await page.route('**/api/site',route=>route.fulfill({json:{settings:{motion:'subtle',banner_autoplay:1,banner_interval:60},appearance:{},banners}}));
  const items=Array.from({length:12},(_,i)=>({id:'phone-'+i,name:'모델 '+i,manufacturer_id:'m',manufacturer:'제조사'}));
  await page.route('**/api/products',route=>route.fulfill({json:{items,categories:[],links:[]}}));
  await page.goto('/');
  const banner=page.getByRole('region',{name:'홈 배너'});
  await expect(banner).not.toHaveClass(/will-reveal/);
  await banner.getByRole('button',{name:'자동 넘김 정지'}).click();
  await expect(banner.getByRole('button',{name:'자동 넘김 재생'})).toBeVisible();
  await banner.getByRole('button',{name:'3번째 배너 보기'}).click();
  await expect(banner.getByRole('button',{name:'3번째 배너 보기'})).toHaveAttribute('aria-current','true');
  await banner.getByRole('button',{name:'다음 배너'}).click();
  await expect(banner.getByRole('button',{name:'1번째 배너 보기'})).toHaveAttribute('aria-current','true');
  const rail=page.getByRole('region',{name:'휴대폰 모델 목록'});
  await page.getByRole('button',{name:'다음 상품'}).click();
  await expect.poll(()=>rail.evaluate(node=>node.scrollLeft)).toBeGreaterThan(0);
  await expect(page.getByRole('button',{name:'이전 상품'})).toBeEnabled();
});

test('public navigation and footer stay visible while the lazy catalog loads',async({page})=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route(/\/assets\/Phones-[^/]+\.js$/,async route=>{await gate;await route.continue();});
  try {
    await page.goto('/phones',{waitUntil:'domcontentloaded'});
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await expect(page.getByRole('main').getByRole('status',{name:'화면 불러오는 중'})).toBeVisible();
  } finally {release();}
  await expect(page.getByRole('heading',{name:'휴대폰 전체 모델'})).toBeVisible();
});

test('going back from a phone restores the filtered catalog scroll position',async({page})=>{
  await page.setViewportSize({width:900,height:700});
  const items=Array.from({length:48},(_,index)=>({id:'item-'+index,name:'단말기 '+index,manufacturer:'제조사',sample:0,price:1000}));
  let listRequests=0,releaseList;
  const nextList=new Promise(resolve=>{releaseList=resolve;});
  await page.route('**/api/products',async route=>{
    if(++listRequests>1)await nextList;
    await route.fulfill({json:{items,categories:[],links:[]}});
  });
  await page.route('**/api/products/item-*',route=>route.fulfill({json:{...items[30],colors:[],offers:[]}}));
  await page.route('**/api/product-events/*',route=>route.fulfill({status:204}));
  await page.goto('/phones?name='+encodeURIComponent('단말기'));
  const card=page.locator('.catalog-card').nth(30);
  await card.scrollIntoViewIfNeeded();
  const previous=await page.evaluate(()=>window.scrollY);expect(previous).toBeGreaterThan(200);
  await card.click();await expect(page.getByRole('heading',{name:'구매 조건 선택'})).toBeVisible();
  try{
    await page.goBack();await expect(page.locator('.page-skeleton')).toBeVisible();
  }finally{releaseList();}
  await expect(card).toBeVisible();
  await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-previous)).toBeLessThan(60);
  await expect(page.getByRole('searchbox',{name:'모델 검색'})).toHaveValue('단말기');
});

test('home actions are in view and the selected catalog term opens at the advertised minimum',async({page})=>{
  const product={...phone,name:'폴드 견적',image:'/media/failed-photo.png',colors:[{name:'블랙',image:'/media/failed-color.png'},{name:'화이트',image:'/media/catalog-fold.svg'}]};
  await page.route('**/api/products',r=>r.fulfill({json:{items:[{...phone,name:product.name,price:1200000,monthly_by_term:{24:96750,36:81750}}],links:[],categories:[]}}));
  await page.route('**/api/products/ux-phone',r=>r.fulfill({json:{...product,offers:[{...offer,fee:95000,plan_id:'big',id:'premium',plan:'고가'},offer]}}));
  await page.route('**/api/product-events/*',r=>r.fulfill({status:204}));
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:844});
    await page.goto('/');
    const actions=page.locator('.hero-actions');
    await expect(actions.getByRole('link')).toHaveCount(2);
    await expect(actions.getByText(/가입을 강요/)).toBeInViewport({ratio:1});
    await actions.getByRole('link',{name:'부담 없이 1분 상담 신청'}).click();
    await expect(page.getByRole('dialog').getByText('카카오톡·문자로 먼저 받기 (추천)')).toBeVisible();
    await page.keyboard.press('Escape');
    await actions.getByRole('link',{name:'내 조건으로 월 요금 계산하기'}).click();
    const term=width===390?36:24;
    if(term===36)await page.getByRole('button',{name:'36개월 기준'}).click();
    const card=page.locator('.catalog-card');
    const amount=term===36?'81,750원':'96,750원';
    await expect(page.getByRole('button',{name:term+'개월 기준'})).toHaveAttribute('aria-pressed','true');
    await expect(card).toHaveAttribute('href','/phones/ux-phone?months='+term);
    await expect(card.locator('.model-monthly strong')).toHaveText(amount+'부터');
    await card.click();
    await expect(page.locator('.quote-total strong')).toHaveText(amount);
    await expect(page.getByRole('button',{name:term+'개월',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.purchase-plan option')).toHaveText(['요금제 선택','기본 요금제 · 69,000원','고가 · 95,000원']);
    await expect(page.locator('.phone-media img')).toHaveAttribute('src','/media/catalog-fold.svg');
    await page.getByRole('button',{name:/사진 확대/}).click();
    await expect(page.getByRole('dialog').getByRole('img')).toHaveAttribute('src','/media/catalog-fold.svg');
  }
});
