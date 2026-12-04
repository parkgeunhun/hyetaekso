import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sqlite,seedDemo} from '../scripts/local-db.mjs';
import {handleApi} from '../backend/src/api.js';
import {passwordHash} from '../backend/src/security.js';

test('staff policy, catalog revisions, service publications and mail confirmation stay isolated',async()=>{
  const db=await sqlite(':memory:');
  const origin='https://example.test';
  const sent=[];
  const env={APP_ORIGIN:origin,SEND_MAIL:async(_settings,message)=>sent.push(message)};
  async function call(path,method='GET',body,session='') {
    return handleApi(new Request(origin+'/api/'+path,{method,headers:{origin,cookie:session,'content-type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body)}),env,db);
  }
  const cookie=res=>res.headers.get('set-cookie')?.split(';')[0];
  try {
    await seedDemo(db);
    await db.run('INSERT INTO accounts(id,username,password_hash) VALUES(?,?,?)',['staff','staff',await passwordHash('test-staff-pass')]);
    const admin=cookie(await call('admin/login','POST',{username:'staff',password:'test-staff-pass'}));
    assert.ok(admin);
    const member=cookie(await call('members/register','POST',{email:'owner@example.test',password:'test-member-pass',name:'테스트 회원',phone:'01000000000',consent:true}));
    assert.ok(member);
    const guestForm={service:'렌탈',name:'시험 방문자',phone:'01000002222',details:'시험 문의',consent:true,requestKey:crypto.randomUUID()};
    const guestResponse=await call('consultations','POST',guestForm);
    assert.equal(guestResponse.status,201);
    const guestCookie=cookie(guestResponse),{receipt}=await guestResponse.json();
    const guestPath='applications/'+receipt;
    assert.equal((await call(guestPath,'GET',undefined,guestCookie)).status,200);
    assert.equal((await call(guestPath)).status,404);
    assert.equal((await call(guestPath,'GET',undefined,member)).status,404);
    const retry=await call('consultations','POST',guestForm);
    assert.equal((await call(guestPath,'GET',undefined,cookie(retry))).status,404);
    assert.equal((await call('products/demo-0')).status,404);
    assert.deepEqual((await (await call('products')).json()).items,[]);
    const preview=await (await call('products/demo-0','GET',undefined,admin)).json();
    const policy={partner:'테스트 거래처',offerId:preview.offers[0].id,amount:12345,memo:'직원 원장',effectiveAt:Date.now(),requestId:crypto.randomUUID()};
    for(const session of ['',member])assert.equal((await call('admin/dealer-policies','POST',policy,session)).status,401);
    assert.equal((await call('admin/dealer-policies','POST',policy,admin)).status,200);
    assert.equal((await call('admin/dealer-policies','POST',policy,admin)).status,200);
    assert.equal((await call('admin/dealer-policies','POST',{...policy,amount:2222},admin)).status,409);
    assert.equal((await (await call('admin/dealer-policies','GET',undefined,admin)).json()).length,1);
    assert.deepEqual(await (await call('products/demo-0','GET',undefined,admin)).json(),preview);

    await db.run('INSERT INTO color_photos(color_id,sort_order,image) VALUES(?,?,?)',['demo-1-color',1,'/media/phone-0.svg']);
    await db.run("INSERT INTO product_photos(product_id,sort_order,image) VALUES('demo-1',1,'/media/phone-2.svg')");
    const backup=await (await call('admin/catalog-history','POST',{title:'수정 전'},admin)).json();
    assert.ok(backup.id);
    await db.run('DELETE FROM color_photos');
    await db.run('DELETE FROM product_photos');
    await db.run('UPDATE products SET name=? WHERE id=?',['QA 이름 변경','demo-0']);
    assert.equal((await call('admin/catalog-history/'+backup.id,'POST',{confirm:'wrong'},admin)).status,400);
    const restore=await call('admin/catalog-history/'+backup.id,'POST',{confirm:backup.id},admin);
    assert.equal(restore.status,200);
    assert.ok((await restore.json()).previous);
    assert.deepEqual((await db.all('SELECT image FROM product_photos')).map(row=>row.image),['/media/phone-2.svg']);
    const restoredColors=await (await call('admin/colors','GET',undefined,admin)).json();
    assert.deepEqual(restoredColors.find(row=>row.id==='demo-1-color').images,['/media/phone-1.svg','/media/phone-0.svg']);
    assert.deepEqual(await (await call('products/demo-0','GET',undefined,admin)).json(),preview);
    assert.equal((await (await call('members/session','GET',undefined,member)).json()).member.email,'owner@example.test');
    assert.equal((await (await call('admin/dealer-policies','GET',undefined,admin)).json())[0].amount,12345);

    const exported=await call('admin/excel/products?format=csv','GET',undefined,admin);
    assert.match(exported.headers.get('content-type'),/^text\/csv/);
    const file=await exported.text();
    const csv={file,format:'csv',apply:false};
    const checked=await (await call('admin/excel/products','POST',csv,admin)).json();
    assert.equal(checked.rows,8);
    assert.equal((await call('admin/excel/products','POST',{...csv,apply:true,fingerprint:checked.fingerprint},admin)).status,200);

    const bytes=Buffer.from('89504e470d0a1a0a0203','hex');
    const upload=await handleApi(new Request(origin+'/api/admin/media?name=test.png&category=phone',{method:'POST',headers:{origin,cookie:admin,'content-type':'image/png'},body:bytes}),env,db);
    const {url}=await upload.json(),mediaId=url.split('/').at(-1);
    const change=await handleApi(new Request(origin+'/api/admin/media-crop/'+mediaId,{method:'POST',headers:{origin,cookie:admin,'content-type':'image/png'},body:Buffer.concat([bytes,Buffer.from([17])])}),env,db);
    assert.equal(change.status,200);
    assert.equal((await call('admin/media-revert/'+mediaId,'POST',{},admin)).status,200);
    const restoredBytes=await (await call('media/'+mediaId,'GET',undefined,admin)).arrayBuffer();
    assert.deepEqual(Buffer.from(restoredBytes),bytes);
    assert.equal((await call('admin/media-trash/archive','POST',{ids:[mediaId]},admin)).status,200);
    assert.equal((await call('admin/appearance/home-hero','PUT',{mobile:url},admin)).status,409);
    assert.equal((await call('admin/media-trash/restore','POST',{ids:[mediaId]},admin)).status,200);
    assert.equal((await (await call('admin/media-trash','GET',undefined,admin)).json()).length,0);

    assert.deepEqual(await (await call('service-models/rental')).json(),[]);
    const imported=await (await call('admin/service-models/import?kind=rental','POST',{},admin)).json();
    assert.ok(imported.count>0);
    assert.equal((await (await call('admin/service-models/import?kind=rental','POST',{},admin)).json()).count,0);
    assert.deepEqual(await (await call('service-models/rental')).json(),[]);
    const [draft]=await (await call('admin/service-models?kind=rental','GET',undefined,admin)).json();
    assert.equal((await call('admin/service-models/'+draft.id+'?kind=rental','PUT',{...draft,tags:'',status:'published'},admin)).status,200);
    assert.deepEqual((await (await call('service-models/rental')).json()).map(r=>r.id),[draft.id]);

    assert.equal((await call('recovery/member-reset','POST',{email:'missing@example.test'})).status,200);
    assert.equal(sent.length,0);
    assert.equal((await call('recovery/member-reset','POST',{email:'owner@example.test'})).status,200);
    assert.equal(sent.length,1);
    assert.equal(sent[0].to,'owner@example.test');
    const link=new URL(sent[0].body.split('\n').at(-1));
    const token=new URLSearchParams(link.hash.slice(1)).get('token');
    const confirmation={token,password:'updated-test-password'};
    assert.equal((await call('recovery/confirm','POST',confirmation)).status,200);
    assert.equal((await call('recovery/confirm','POST',confirmation)).status,400);
    assert.equal((await (await call('members/session','GET',undefined,member)).json()).member,null);
    assert.equal((await call('members/login','POST',{email:'owner@example.test',password:'updated-test-password'})).status,200);
    assert.equal((await call('admin/product-analytics')).status,401);
    assert.equal((await call('admin/inbox')).status,401);
    assert.equal((await call('admin/highlights','PUT',{limited:'demo-0',recommended:''},admin)).status,400);
    await db.run('UPDATE products SET sample=0 WHERE id=?',['demo-0']);
    assert.equal((await call('admin/highlights','PUT',{limited:'demo-0',recommended:''},admin)).status,200);
    assert.deepEqual((await (await call('highlights')).json()).map(p=>p.id),['demo-0']);
    const highlights={limited:'demo-0',recommended:''};
    const saveHighlights=fields=>call('admin/highlights','PUT',fields,admin);
    const tagline='한눈에 비교하는 요금제';
    assert.equal((await saveHighlights({...highlights,limited_text:'  '+tagline+'  '})).status,200);
    assert.equal((await saveHighlights(highlights)).status,200);
    for(const invalidText of ['가'.repeat(41),'두\n줄',123]){
      assert.equal((await saveHighlights({...highlights,limited_text:invalidText})).status,400);
    }
    assert.equal((await (await call('admin/highlights','GET',undefined,admin)).json()).limited_text,tagline);
    const [highlight]=await (await call('highlights')).json();
    assert.equal(highlight.tagline,tagline);
    assert.ok(highlight.manufacturer);
    await saveHighlights({...highlights,recommended:'demo-0'});
    assert.deepEqual((await (await call('highlights')).json()).map(p=>p.slot),['limited']);
    await saveHighlights({limited:'',recommended:''});
    assert.deepEqual(await (await call('highlights')).json(),[]);
    assert.equal((await saveHighlights(highlights)).status,200);
    assert.equal((await (await call('highlights')).json())[0].tagline,'');
    for(const kind of ['view','configure'])assert.equal((await call('product-events/demo-0','POST',{kind})).status,200);
    assert.deepEqual(await (await call('popular-phones')).json(),[{id:'demo-0',name:preview.name}]);
    await db.run('UPDATE leads SET quote=? WHERE receipt=?',[JSON.stringify({productId:'demo-0'}),receipt]);
    const report=await (await call('admin/product-analytics?days=7','GET',undefined,admin)).json();
    const count=report.products.find(row=>row.id==='demo-0');
    assert.deepEqual([count.views,count.configurations,count.applications],[1,1,1]);
    const inbox=await (await call('admin/inbox','GET',undefined,admin)).json();
    assert.ok(inbox.leads.some(row=>row.receipt===receipt));
    await db.run("UPDATE products SET status='draft' WHERE id='demo-0'");
    assert.deepEqual(await (await call('highlights')).json(),[]);
    assert.deepEqual(await (await call('popular-phones')).json(),[]);
  } finally {await db.close();}
});
