import {test,expect} from '@playwright/test';

test('a member can sign up and staff can record a private dealer policy',async({page,browser,baseURL})=>{
  await page.goto('/register');
  await page.getByLabel('이메일',{exact:true}).fill('member-'+Date.now()+'@example.test');
  await page.getByLabel('비밀번호',{exact:true}).fill('local-member-'+Date.now());
  await page.getByLabel('이름',{exact:true}).fill('시험 회원');
  await page.getByLabel('휴대폰 번호',{exact:true}).fill('01000001234');
  await page.locator('input[name="consent"]').check();
  await page.getByRole('button',{name:'회원가입',exact:true}).click();
  await expect(page.getByRole('heading',{name:'내 신청 내역'})).toBeVisible();
  expect((await page.request.get('/api/admin/dealer-policies')).status()).toBe(401);
  const staff=await browser.newContext({baseURL});
  try{
    const signed=await staff.request.post('/api/admin/login',{headers:{origin:baseURL,'cf-connecting-ip':'198.51.100.61'},data:{username:'browser-admin',password:process.env.BROWSER_TEST_PASSWORD}});
    expect(signed.status()).toBe(200);
    const panel=await staff.newPage();await panel.goto('/admin/dealer-policies');
    await panel.getByLabel('거래처',{exact:true}).fill('시험 거래처');
    const offer=panel.getByLabel('적용 조건');await expect(offer.locator('option').nth(1)).toBeAttached();
    await offer.selectOption({index:1});await panel.getByLabel('판매 정책 금액(원)').fill('777');
    await panel.getByRole('button',{name:'정책 기록',exact:true}).click();
    await expect(panel.getByText('거래처 정책을 기록했습니다.',{exact:true})).toBeVisible();
    await expect(panel.getByText('시험 거래처 · 777원',{exact:true})).toBeVisible();
    const headers={origin:baseURL};
    const phoneResponse=await staff.request.post('/api/admin/products',{headers,data:{name:'시험 추천 모델',manufacturer_id:'samsung',status:'published',sample:0,closed:0}});
    expect(phoneResponse.status()).toBe(201);
    const product=await phoneResponse.json();
    try{
      await panel.goto('/admin/highlights');
      const limited=panel.getByRole('combobox',{name:'한정 혜택',exact:true});
      await expect(limited).toBeVisible();
      await limited.selectOption(product.id);
      const tagline=panel.getByRole('textbox',{name:'한정 혜택 강조 문구'});
      await tagline.fill('혜택을 확인해 보세요');
      await expect(panel.locator('.highlight-preview .phone-pick')).toContainText('혜택을 확인해 보세요');
      await expect(panel.locator('.highlight-preview .phone-pick')).toContainText('맞춤 견적 확인');
      await panel.getByRole('button',{name:'홈 추천 저장'}).click();
      await expect(panel.getByText('홈 추천을 저장했습니다.')).toBeVisible();
      await panel.reload();
      await expect(limited).toHaveValue(product.id);
      await expect(tagline).toHaveValue('혜택을 확인해 보세요');
      await page.goto('/');
      await expect(page.getByRole('heading',{name:'시험 추천 모델',exact:true})).toBeVisible();
      await expect(page.locator('.pick-grid.single .phone-pick')).toContainText('혜택을 확인해 보세요');
      await panel.goto('/admin/product-analytics');
      await expect(panel.getByRole('columnheader',{name:'조건 선택',exact:true})).toBeVisible();
      await expect(panel.getByRole('rowheader',{name:'시험 추천 모델',exact:true})).toBeVisible();
      await panel.goto('/admin/inbox');
      await expect(panel.getByRole('heading',{name:'게시판 승인 대기'})).toBeVisible();
    }finally{
      await staff.request.put('/api/admin/highlights',{headers,data:{limited:'',recommended:''}});
      await staff.request.delete('/api/admin/products/'+product.id,{headers});
    }
  }finally{await staff.close();}
});
