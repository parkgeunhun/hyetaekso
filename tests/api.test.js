import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { sqlite,applySchema } from '../scripts/local-db.mjs';
import { connectMysql } from '../backend/src/db.js';
import { handleApi } from '../backend/src/api.js';
import { databaseMedia } from '../backend/src/media-store.js';
import { passwordHash } from '../backend/src/security.js';
import { saveRecord,saveSettings } from '../backend/src/records.js';
import { koreaDay, recentPageViews, recordPageView } from '../backend/src/page-views.js';
import { newLeadReceipt } from '../backend/src/leads.js';
import { serviceReceiptCodes, serviceTypes } from '../shared/consultation.js';
import { visitorScenario } from './public-access-scenario.js';
import { supportSetupScenario } from './support-setup-scenario.js';

const origin='http://127.0.0.1:5173',env={APP_ORIGIN:origin,LOCAL_DEV:true};
async function scenario(db) {
  let session='';
  const request=async(path,method='GET',body,customOrigin=origin)=>{
    const response=await handleApi(new Request(origin+'/api'+path,{method,headers:{origin:customOrigin,cookie:session,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env,db);
    const type=response.headers.get('content-type');
    return {status:response.status,response,data:type?.includes('application/json')?await response.json():await response.arrayBuffer()};
  };
  assert.equal((await request('/admin/products')).status,401);
  assert.equal((await request('/admin/faq-order','PATCH',{})).status,401);
  assert.equal((await request('/admin/media')).status,401);
  assert.equal((await request('/admin/dashboard')).status,401);
  assert.equal((await request('/page-views','POST',undefined,'https://wrong.test')).status,403);
  assert.equal((await request('/page-views','POST')).status,204);
  assert.equal((await request('/admin/leads','POST',{})).status,401);
  assert.equal((await request('/admin/leads','DELETE',{ids:[crypto.randomUUID()]})).status,401);
  const user='test-'+crypto.randomUUID().slice(0,8),password=crypto.randomUUID();
  await db.run('INSERT INTO accounts(id,username,password_hash) VALUES(?,?,?)',[crypto.randomUUID(),user,await passwordHash(password)]);
  assert.equal((await request('/admin/login','POST',{username:user,password},'https://wrong.test')).status,403);
  assert.equal((await request('/admin/login','POST',{username:user,password:'wrong'})).status,401);
  await db.run('INSERT INTO accounts(id,username,password_hash) VALUES(?,?,?)',[crypto.randomUUID(),'malformed-hash','invalid']);
  assert.equal((await request('/admin/login','POST',{username:'malformed-hash',password})).status,401);
  const login=await request('/admin/login','POST',{username:user,password});
  assert.equal(login.status,200);
  const cookie=login.response.headers.get('set-cookie');
  assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);session=cookie.split(';')[0];
  assert.equal((await request('/admin/session')).data.username,user);
  const manualLead={requestKey:crypto.randomUUID(),service:'렌탈',name:'수동 검증 고객',phone:'010-0000-0000',details:'전화 상담',status:'상담중'};
  assert.equal((await request('/admin/leads','POST',{...manualLead,phone:'123'})).status,400);
  const manualCreated=await request('/admin/leads','POST',manualLead);
  assert.equal(manualCreated.status,201);
  assert.match(manualCreated.data.receipt,/^HT-B\d{14}-[0-9A-F]{16}$/);
  assert.deepEqual((await request('/admin/leads','POST',manualLead)).data,manualCreated.data);
  assert.equal((await request('/admin/leads','POST',{...manualLead,details:'다른 내용'})).status,409);
  const createdDetail=(await request('/admin/leads/'+manualCreated.data.id)).data;
  assert.equal(createdDetail.status,'상담중');
  assert.equal(createdDetail.phone,'01000000000');
  assert.deepEqual(JSON.parse(createdDetail.consent),{source:'manual',registeredBy:user,registeredAt:Number(createdDetail.created_at)});
  const secondLead=await request('/admin/leads','POST',{...manualLead,requestKey:crypto.randomUUID(),service:'휴대폰'});
  assert.equal(secondLead.status,201);
  const {start}=koreaDay();
  await db.run('UPDATE leads SET created_at=? WHERE id=?',[start-1,secondLead.data.id]);
  const todayDashboard=await request('/admin/dashboard');
  assert.equal(todayDashboard.status,200);
  assert.equal(Number(todayDashboard.data.newLeadsToday),1);
  assert.equal(todayDashboard.data.pageViews.length,30);
  assert.equal(todayDashboard.data.pageViews.at(-1).views,1);
  assert.deepEqual((await request('/admin/leads?today=1')).data.items.map(item=>item.id),[manualCreated.data.id]);
  const leadIds=[manualCreated.data.id,secondLead.data.id];
  assert.equal((await request('/admin/leads','DELETE',{ids:[]})).status,400);
  assert.equal((await request('/admin/leads','DELETE',{ids:leadIds},'https://wrong.test')).status,403);
  assert.deepEqual((await request('/admin/leads','DELETE',{ids:[...leadIds,leadIds[0]]})).data,{deleted:2});
  for(const id of leadIds)assert.equal((await request('/admin/leads/'+id)).status,404);
  assert.deepEqual((await request('/admin/leads','DELETE',{ids:leadIds})).data,{deleted:0});
  const mediaUpload=await handleApi(new Request(origin+'/api/admin/media?name=catalog.jpg&category=car',{
    method:'POST',headers:{origin,cookie:session,'content-type':'image/jpeg'},body:new Uint8Array([255,216,255,217])
  }),env,db);
  assert.equal(mediaUpload.status,201);
  const {url:mediaUrl}=await mediaUpload.json();
  const {items:carMedia}= (await request('/admin/media?category=car&q=catalog')).data;
  assert.equal(carMedia[0].url,mediaUrl);
  assert.equal((await request('/admin/media/'+carMedia[0].id,'PATCH',{label:'배너용 사진',category:'banner'})).status,200);
  assert.deepEqual((await request('/admin/media?category=car')).data.items,[]);
  assert.equal((await request('/admin/media?category=banner&q='+encodeURIComponent('배너용 사진'))).data.items[0].url,mediaUrl);
  const manufacturer=(await request('/admin/manufacturers','POST',{name:'검증 제조사'})).data;
  const carrier=(await request('/admin/carriers','POST',{name:'검증 통신사'})).data;
  const product=(await request('/admin/products','POST',{manufacturer_id:manufacturer.id,name:'검증 휴대폰',status:'published'})).data;
  const updated=await request('/admin/products/'+product.id,'PUT',{...product,name:'검증 휴대폰 수정'});
  assert.equal(updated.status,200);
  assert.equal((await request('/admin/products')).data[0].manufacturer,'검증 제조사');
  assert.equal((await request('/products')).data.items[0].name,'검증 휴대폰 수정');
  const cap=await saveRecord(db,'capacities',{product_id:product.id,name:'256 GB',price:1000001});
  const capacities=await request('/admin/capacities');
  assert.equal(capacities.status,200);
  assert.deepEqual(capacities.data,[{...cap,product_name:'검증 휴대폰 수정'}]);
  const plan=await saveRecord(db,'plans',{carrier_id:carrier.id,name:'검증 요금제',fee:69001,enabled:1});
  assert.equal((await request('/admin/plans')).data[0].carrier,'검증 통신사');
  const offer=await saveRecord(db,'offers',{capacity_id:cap.id,plan_id:plan.id,join_type:'번호이동',extra:180000});
  const manual=await saveRecord(db,'supports',{offer_id:offer.id,source:'검증',amount:310000,expires_at:Date.now()+86400000});
  const [namedSupport]=(await request('/admin/supports')).data;
  assert.deepEqual([namedSupport.product_name,namedSupport.storage,namedSupport.carrier,namedSupport.plan,namedSupport.join_type],
    ['검증 휴대폰 수정','256GB','검증 통신사','검증 요금제','번호이동']);
  const feedId=crypto.randomUUID();
  await db.run('INSERT INTO supports(id,offer_id,mode,amount,source,updated_at,expires_at,signature) VALUES(?,?,?,?,?,?,?,?)',
    [feedId,offer.id,'feed',100000,'자동 갱신',manual.updated_at,manual.expires_at,manual.signature]);
  assert.equal((await request('/admin/supports/'+feedId,'PUT',manual)).status,409);
  assert.equal((await request('/admin/supports/'+feedId,'DELETE')).status,409);
  assert.equal((await db.all('SELECT mode FROM supports WHERE id=?',[feedId]))[0]?.mode,'feed');
  assert.equal((await request('/admin/settings','PUT',{intake:1,privacy:'',consent:''})).status,400);
  assert.equal((await request('/admin/settings','PUT',{company:'혜택소 검증',hours:'평일 10:00~18:00',intake:1,privacy:'시험 안내',consent:'시험 동의'})).status,200);
  const banner=await request('/admin/banners','POST',{title:'검증 배너',image:'/media/showroom.png',kind:'image',fit:'cover',enabled:1});
  assert.equal(banner.status,201);
  const site=(await request('/site')).data;
  assert.equal(site.settings.hours,'평일 10:00~18:00');
  const publicInfo=(await request('/public-info')).data;
  assert.equal(publicInfo.company,'혜택소 검증');
  assert.equal(publicInfo.privacy,'시험 안내');
  assert.equal(publicInfo.registration,'303-87-03455');
  assert.equal(publicInfo.intake,1);
  assert.equal(Object.hasOwn(publicInfo,'retention_days'),false);
  assert.equal(site.banners[0].image,'/media/showroom.png');
  const {data: navigation}=await request('/admin/navigation');
  const [first,...remaining]=navigation;
  const menuItems=[...remaining,{...first,label:'새 메뉴 이름',visible:false}];
  assert.equal((await request('/admin/navigation','PUT',{items:[...remaining,remaining[0]]})).status,400);
  assert.equal((await request('/admin/navigation','PUT',{items:menuItems})).status,200);
  assert.deepEqual((await request('/site')).data.navigation,menuItems);
  assert.equal((await request('/admin/appearance/rental-card-1','PUT',{title:'렌탈 카드 편집',description:'렌탈 안내'})).status,200);
  assert.equal((await request('/site')).data.appearance['rental-card-1'].title,'렌탈 카드 편집');
  const faq=await request('/admin/content','POST',{kind:'faq',title:'검증 FAQ',body:'답변',status:'published'});
  assert.equal((await request('/admin/content?kind=faq')).data[0].id,faq.data.id);
  const newQuestion=async(title,status='published')=>(await request('/admin/content','POST',{kind:'faq',title,body:'답변',status})).data.id;
  const firstFaq=faq.data.id,hiddenFaq=await newQuestion('준비 중','draft'),lastFaq=await newQuestion('마지막 질문');
  const faqIds=async path=>(await request(path)).data.map(item=>item.id);
  const adminFaq='/admin/content?kind=faq',publicFaq='/content/faq',orderPath='/admin/faq-order';
  const initialOrder=[firstFaq,hiddenFaq,lastFaq];
  assert.deepEqual(await faqIds(adminFaq),initialOrder);
  assert.deepEqual(await faqIds(publicFaq),[firstFaq,lastFaq]);
  const move={id:lastFaq,previous:initialOrder,to:1};
  assert.equal((await request(orderPath,'PATCH',{...move,to:0})).status,400);
  assert.equal((await request(orderPath,'PATCH',{...move,id:'other'})).status,400);
  assert.equal((await request(orderPath,'PATCH',{...move,previous:[lastFaq,lastFaq,lastFaq]})).status,409);
  assert.deepEqual((await request(orderPath,'PATCH',move)).data.ids,[lastFaq,firstFaq,hiddenFaq]);
  assert.equal((await request(orderPath,'PATCH',move)).status,409);
  assert.deepEqual(await faqIds(publicFaq),[lastFaq,firstFaq]);
  await request('/admin/content/'+firstFaq,'PUT',{kind:'faq',title:'제목 수정',body:'다시 작성',status:'published'});
  assert.deepEqual(await faqIds(adminFaq),[lastFaq,firstFaq,hiddenFaq]);
  await request('/admin/content/'+lastFaq,'DELETE');
  assert.deepEqual(await faqIds(adminFaq),[firstFaq,hiddenFaq]);
  assert.deepEqual(await faqIds(publicFaq),[firstFaq]);
  assert.deepEqual((await request('/admin/content?kind=notice')).data,[]);
  const article=await request('/admin/content','POST',{kind:'page',category:'service:rental',title:'렌탈 추가 안내',body:'설치 조건',status:'published'});
  const general=await request('/admin/content','POST',{kind:'page',category:'일반',title:'일반 안내',body:'공지 내용',status:'published'});
  assert.equal(general.status,400);
  assert.equal((await request('/admin/content?kind=page&scope=general')).status,404);
  assert.equal((await request('/content/page?category=service:rental')).data[0].id,article.data.id);
  assert.deepEqual((await request('/content/page?category=service:moving')).data,[]);
  assert.equal((await request('/content/page/'+article.data.id)).data.body,'설치 조건');
  const guide=await request('/admin/content','POST',{kind:'page',category:'service:support',title:'고객센터 전용 안내',body:'접수 방법',status:'published'});
  const draft=await request('/admin/content','POST',{kind:'page',category:'일반',title:'미게시 안내',body:'비공개 내용',status:'draft'});
  assert.equal(draft.status,400);
  assert.equal((await request('/content/page?scope=general')).status,404);
  assert.equal((await request('/content/page')).status,404);
  assert.deepEqual((await request('/content/page?category=service:support')).data.map(row=>row.id),[guide.data.id]);
  const previews=(await request('/content?scope=support')).data;
  assert.deepEqual(previews.filter(row=>row.kind==='page'),[]);
  const waiting=async()=>Number((await request('/admin/dashboard')).data.pendingQuestions);
  const baseline=await waiting();
  const pending=await request('/admin/content','POST',{kind:'qna',title:'대기 질문 확인',body:'질문',status:'draft'});
  assert.equal(await waiting(),baseline+1);
  const pendingList=async()=> (await request('/admin/content?kind=qna&status=draft')).data;
  assert.ok((await pendingList()).some(row=>row.id===pending.data.id));
  assert.equal((await request('/admin/content/'+pending.data.id,'PUT',{...pending.data,status:'published'})).status,200);
  assert.equal(await waiting(),baseline);
  assert.ok(!(await pendingList()).some(row=>row.id===pending.data.id));
  await request('/admin/content/'+pending.data.id,'DELETE');
  assert.equal((await request('/admin/appearance/unknown','PUT',{image:'/media/showroom.png'})).status,404);
  assert.equal((await request('/admin/appearance/home-hero','PUT',{image:'/media/movie.mp4'})).status,400);
  const appearance=await request('/admin/appearance/home-hero','PUT',{image:'/media/showroom.png',mobile:'/media/services.png',headline:'관리자 편집 배너',primary:'이전 버튼',step0:'이전 단계',feature0:'이전 특징'});
  assert.equal(appearance.status,200);
  const publicAppearance=(await request('/site')).data.appearance['home-hero'];
  assert.equal(publicAppearance.headline,'관리자 편집 배너');
  assert.equal(publicAppearance.mobile,'/media/services.png');
  for(const key of ['primary','step0','feature0'])assert.equal(Object.hasOwn(publicAppearance,key),false);
  const layer={id:'custom-heading',text:'첫 문구\\r\\n둘째 줄',x:15,y:24,size:46,color:'#2457a8',bold:true,heading:true};
  assert.equal((await request('/admin/appearance/home-hero','PUT',{layers:[{...layer,x:101}]})).status,400);
  assert.equal((await request('/admin/appearance/home-hero','PUT',{layers:[{...layer,color:'red'}]})).status,400);
  const heroWithLayout=await request('/admin/appearance/home-hero','PUT',{...publicAppearance,layers:[layer]});
  assert.equal(heroWithLayout.status,200);
  const normalized={...layer,text:'첫 문구\n둘째 줄'};
  assert.deepEqual((await request('/site')).data.appearance['home-hero'].layers,[normalized]);
  const badge={id:'support-icon',type:'icon',icon:'headset',x:72,y:26,size:56,color:'#17202c',background:'#ffffff',shape:'circle'};
  for(const invalidIcon of [{icon:'unknown'},{shape:'triangle'},{background:'red'},{size:0}]) {
    assert.equal((await request('/admin/appearance/home-hero','PUT',{layers:[{...badge,...invalidIcon}]})).status,400);
  }
  assert.equal((await request('/admin/appearance/home-hero','PUT',{...publicAppearance,layers:[{...layer,align:'center'},badge]})).status,200);
  assert.deepEqual((await request('/site')).data.appearance['home-hero'].layers,[{...normalized,align:'center'},badge]);
  const oldBanner={...site.banners[0],intro:1};
  assert.equal((await request('/admin/banners/'+oldBanner.id,'PUT',{...oldBanner,layers:[layer,badge]})).status,200);
  assert.deepEqual((await request('/site')).data.banners[0].layers,[normalized,badge]);
  assert.equal((await request('/admin/banners/'+oldBanner.id,'PUT',oldBanner)).status,200);
  assert.deepEqual((await request('/admin/banners')).data[0].layers,[normalized,badge]);
  assert.equal((await request('/admin/banners/'+oldBanner.id,'PUT',{...oldBanner,layers:null})).status,200);
  assert.equal((await request('/site')).data.banners[0].layers,undefined);
  assert.equal((await request('/admin/appearance/home-hero','DELETE')).status,200);
  assert.equal((await request('/site')).data.appearance['home-hero'],undefined);
  const secondMedia=await handleApi(new Request(origin+'/api/admin/media',{
    method:'POST',headers:{origin,cookie:session,'content-type':'image/jpeg'},body:new Uint8Array([255,216,255,217])
  }),env,db);
  assert.equal(secondMedia.status,201);
  const {url:unusedMediaUrl}=await secondMedia.json();
  const ids=[mediaUrl,unusedMediaUrl].map(url=>url.split('/').at(-1));
  const usedUrl='https://preview.test'+mediaUrl+'?v=1';
  assert.equal((await request('/admin/appearance/home-hero','PUT',{mobile:usedUrl})).status,200);
  const blocked=await request('/admin/media','DELETE',{ids});
  assert.equal(blocked.status,409);
  assert.equal(blocked.data.error.code,'media_in_use');
  assert.match(blocked.data.error.message,/홈 화면/);
  assert.equal((await request(unusedMediaUrl.slice(4))).status,200);
  assert.equal((await request('/admin/appearance/home-hero','DELETE')).status,200);
  assert.equal((await request('/admin/media','DELETE',{ids})).data.deleted,2);
  assert.equal((await request(mediaUrl.slice(4))).status,404);
  assert.equal((await request('/admin/media/'+ids[0],'DELETE')).data.deleted,0);
  assert.equal((await request('/admin/appearance/home-hero','PUT',{mobile:mediaUrl})).data.error.code,'media_deleted');
  const current=(await request('/products/'+product.id)).data.offers[0];
  await db.run('INSERT INTO settings(id,value) VALUES(?,?)',['phone-link:legacy-test',cap.id]);
  const linked=(await request('/products/legacy-test')).data;
  assert.equal(linked.id,product.id);
  assert.equal(linked.linkedFrom,'legacy-test');
  assert.equal(linked.preferredStorage,current.storage);
  assert.equal(linked.offers[0].version,current.version);
  const selection={productId:product.id,offerId:offer.id,version:current.version,mode:'support',months:24};
  assert.equal((await request('/quote','POST',selection)).data.monthly,90252);
  assert.equal((await request('/quote','POST',{...selection,mode:'contract',months:30})).data.monthly,79085);
  assert.equal((await request('/quote','POST',{...selection,version:'stale'})).status,409);
  assert.equal((await request('/quote','POST',{...selection,months:12})).status,400);
  assert.equal((await request('/quote','POST',{...selection,months:[24]})).status,400);
  assert.equal((await request('/quote','POST',{offerId:offer.id})).status,400);
  const lead={...selection,name:'시험 고객',phone:'01000000000',email:'test@example.com',details:'검증 휴대폰 수정, 검증 통신사 번호이동, 공통지원금',
    birth:'1990-01-01',consent:true,service:'휴대폰',requestKey:crypto.randomUUID(),penalty:'no',balance:'no'};
  assert.equal((await request('/consultations','POST',{...lead,consent:false})).status,400);
  assert.equal((await request('/consultations','POST',{...lead,email:'잘못된 이메일'})).status,400);
  const created=await request('/consultations','POST',lead);
  assert.equal(created.status,201);
  assert.match(created.data.receipt,/^HT-A\d{14}-[0-9A-F]{16}$/);
  assert.equal((await request('/consultations','POST',lead)).data.receipt,created.data.receipt);
  const list=(await request('/admin/leads')).data.items;
  assert.equal(list.length,1);
  assert.equal(list[0].contact,null);
  for(const key of ['details','contact_header','quote','consent'])assert.equal(Object.hasOwn(list[0],key),false);
  const detail=(await request('/admin/leads/'+list[0].id)).data;
  assert.equal(detail.email,lead.email);
  assert.equal(detail.details,lead.details);
  assert.equal(JSON.parse(detail.quote).monthly,90252);
  assert.match(JSON.parse(detail.quote).summary,/월 예상 납부액: 90,252원/);
  assert.equal(JSON.parse(detail.consent).text,'시험 동의');
  assert.equal(JSON.parse(detail.consent).label,'개인정보 수집·이용에 동의합니다.');
  const change={status:'상담중',notes:'처리 중'};
  assert.equal((await request('/admin/leads/'+crypto.randomUUID(),'PATCH',change)).status,404);
  assert.equal((await request('/admin/leads/'+list[0].id,'PATCH',change)).status,200);
  assert.equal((await request('/consultations/lookup','POST',{receipt:created.data.receipt,phone:lead.phone})).data.status,'상담중');
  assert.equal((await request('/consultations/lookup','POST',{receipt:created.data.receipt,phone:'01000000001'})).status,404);
  const legacyReceipt='HT-0123456789ABCDEF';
  await db.run('UPDATE leads SET receipt=? WHERE id=?',[legacyReceipt,list[0].id]);
  assert.equal((await request('/consultations/lookup','POST',{receipt:legacyReceipt.toLowerCase(),phone:lead.phone})).data.receipt,legacyReceipt);
  const file=await request('/admin/excel/manufacturers');
  assert.equal(file.status,200);
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(Buffer.from(file.data));
  workbook.getWorksheet('manufacturers').getCell('B2').value='일괄 변경 제조사';
  const input={file:Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64')};
  const preview=await request('/admin/excel/manufacturers','POST',input);
  assert.equal(preview.status,200);
  assert.equal((await request('/admin/manufacturers')).data[0].name,'검증 제조사');
  assert.equal((await request('/admin/excel/manufacturers','POST',{...input,apply:true,fingerprint:'bad'})).status,400);
  assert.equal((await request('/admin/excel/manufacturers','POST',{...input,apply:'false',fingerprint:preview.data.fingerprint})).status,400);
  assert.equal((await request('/admin/manufacturers')).data[0].name,'검증 제조사');
  assert.equal((await request('/admin/excel/manufacturers','POST',{...input,apply:true,fingerprint:preview.data.fingerprint})).data.applied,true);
  assert.equal((await request('/admin/manufacturers')).data[0].name,'일괄 변경 제조사');
  assert.equal((await request('/admin/products/'+product.id,'DELETE')).status,200);
  assert.equal((await request('/products/'+product.id)).status,404);
  const category=await saveRecord(db,'categories',{name:'일괄 등록 검증'});
  const registration={
    requestKey:crypto.randomUUID(),
    product:{manufacturer_id:manufacturer.id,name:'일괄 등록 휴대폰',status:'published',categories:[category.id],
      images:['/media/phone-3.svg','/media/phone-0.svg','/media/phone-1.svg']},
    capacities:[{key:'256',name:'256 GB',price:1200000}],
    colors:[{name:'검증 색상',image:'/media/phone-0.svg',images:['/media/phone-0.svg','/media/phone-1.svg','/media/phone-2.svg']}],
    offers:[{capacityKey:'256',plan_id:plan.id,join_type:'기기변경',extra:150000}]
  };
  const invalidRegistration={...registration,offers:[{...registration.offers[0],capacityKey:'missing'}]};
  assert.equal((await request('/admin/phone-registration','POST',invalidRegistration)).status,400);
  assert.equal((await request('/products/'+registration.requestKey)).status,404);
  const registered=await request('/admin/phone-registration','POST',registration);
  assert.equal(registered.status,201);
  assert.equal((await request('/admin/phone-registration','POST',registration)).status,409);
  const savedPhone=(await request('/products/'+registered.data.id)).data;
  assert.equal(savedPhone.offers[0].storage,'256GB');
  assert.equal(savedPhone.offers[0].price,1200000);
  assert.equal(savedPhone.colors[0].name,'검증 색상');
  const adminColors=await request('/admin/colors');
  assert.equal(adminColors.status,200);
  assert.equal(adminColors.data.length,1);
  const [adminColor]=adminColors.data;
  assert.equal(adminColor.product_id,registered.data.id);
  assert.equal(adminColor.product_name,'일괄 등록 휴대폰');
  assert.equal(adminColor.name,savedPhone.colors[0].name);
  assert.equal(adminColor.image,savedPhone.colors[0].image);
  const gallery=registration.colors[0].images;
  assert.deepEqual(adminColor.images,gallery);
  assert.deepEqual(savedPhone.colors[0].images,gallery);
  const colorPath='/admin/colors/'+adminColor.id;
  const updatePhotos=images=>request(colorPath,'PUT',{...adminColor,images});
  const getPhotos=async()=> (await request('/products/'+registered.data.id)).data.colors[0];
  const reordered=[gallery[2],gallery[0]];
  assert.equal((await updatePhotos(reordered)).data.image,gallery[2]);
  const legacy={product_id:adminColor.product_id,name:adminColor.name,image:gallery[2]};
  assert.equal((await request(colorPath,'PUT',legacy)).status,200);
  for(const bad of [[gallery[0],gallery[0]],[''],[gallery[0],'/video.mp4'],gallery[0],Array.from({length:4},(_,i)=>'/'+i+'.png')]){
    assert.equal((await updatePhotos(bad)).status,400);
  }
  assert.deepEqual((await getPhotos()).images,reordered);
  assert.equal((await updatePhotos([])).status,200);
  assert.deepEqual(await getPhotos(),{name:adminColor.name,image:'',images:[]});
  assert.equal((await updatePhotos(gallery)).status,200);
  const savedAdminPhone=(await request('/admin/products')).data.find(item=>item.id===registered.data.id);
  assert.deepEqual(savedAdminPhone.categories,[category.id]);
  assert.deepEqual(savedAdminPhone.images,registration.product.images);
  assert.deepEqual(savedPhone.images,registration.product.images);
  assert.equal(savedPhone.image,registration.product.images[0]);
  const changeCovers=images=>request('/admin/products/'+registered.data.id,'PUT',{...savedAdminPhone,images});
  for(const bad of [[...gallery,'/extra.png'],[gallery[0],gallery[0]],[''],['/video.mp4']]){
    assert.equal((await changeCovers(bad)).status,400);
  }
  assert.equal((await changeCovers(reordered)).status,200);
  const updatedPhone=(await request('/products/'+registered.data.id)).data;
  assert.equal(updatedPhone.image,reordered[0]);
  assert.deepEqual(updatedPhone.images,reordered);
  assert.deepEqual(updatedPhone.colors[0].images,gallery);
  assert.equal((await changeCovers([])).data.image,'');
  assert.deepEqual((await request('/products/'+registered.data.id)).data.images,[]);
  const listOffers=async()=> (await request('/admin/offers')).data.filter(item=>item.product_id===registered.data.id);
  const [firstCondition]=await listOffers();
  assert.equal(firstCondition.product_name,'일괄 등록 휴대폰');
  assert.equal(firstCondition.carrier,'검증 통신사');
  const secondCondition=(await request('/admin/offers','POST',{...firstCondition,join_type:'신규가입'})).data;
  const changes=[
    {id:firstCondition.id,before:firstCondition,after:{...firstCondition,extra:120000,source_key:'검증-단말'}},
    {id:secondCondition.id,before:secondCondition,after:{...secondCondition,join_type:'번호이동',extra:100000}}
  ];
  const bulk=changes=>request('/admin/offers','PATCH',{changes});
  assert.equal((await bulk([changes[0],{...changes[1],after:{...changes[1].after,extra:1300000}}])).status,400);
  assert.equal((await listOffers()).find(row=>row.id===firstCondition.id).extra,150000);
  assert.equal((await bulk([changes[0],{...changes[1],after:{...changes[1].after,join_type:'기기변경'}}])).data.error.code,'offer_duplicate');
  assert.equal((await listOffers()).find(row=>row.id===firstCondition.id).extra,150000);
  assert.deepEqual((await bulk(changes)).data,{saved:2});
  assert.deepEqual((await bulk(changes)).data,{saved:2});
  assert.equal((await bulk([{...changes[0],after:{...changes[0].after,extra:110000}}])).data.error.code,'offer_changed');
  const changedConditions=await listOffers();
  assert.equal(changedConditions.find(row=>row.id===firstCondition.id).source_key,'검증-단말');
  assert.equal(changedConditions.find(row=>row.id===secondCondition.id).join_type,'번호이동');
  assert.equal((await request('/admin/plans/'+plan.id,'PUT',{...plan,enabled:0})).status,200);
  assert.deepEqual((await request('/products/'+registered.data.id)).data.offers,[]);
  assert.equal((await request('/quote','POST',{productId:registered.data.id,offerId:savedPhone.offers[0].id,mode:'support',months:24})).status,400);
  assert.ok((await request('/admin/offers')).data.some(item=>item.id===savedPhone.offers[0].id));
  await request('/admin/logout','POST');
  assert.equal((await request('/admin/leads')).status,401);
}
test('SQLite API workflow and workbook',async()=>{const db=await sqlite(':memory:');try{await scenario(db);}finally{db.close();}});
test('consultation receipts include a unique service code and Korean local timestamp',()=>{
  const time=Date.parse('2026-11-10T15:00:00Z');
  assert.equal(new Set(Object.values(serviceReceiptCodes)).size,serviceTypes.length);
  for(const service of serviceTypes){
    assert.match(newLeadReceipt(service,time),new RegExp('^HT-'+serviceReceiptCodes[service]+'20261111000000-[0-9A-F]{16}$'));
  }
  assert.match(newLeadReceipt('휴대폰',time-1),/^HT-A20261110235959-/);
  assert.notEqual(newLeadReceipt('렌탈',time),newLeadReceipt('렌탈',time));
});
test('page views roll over at midnight in Korea and distinguish untracked days',async()=>{
  const db=await sqlite(':memory:');
  const midnight=Date.parse('2026-11-11T15:00:00Z');
  try {
    await Promise.all(Array.from({length:5},()=>recordPageView(db,midnight-1)));
    await recordPageView(db,midnight);
    const points=await recentPageViews(db,midnight+86400000);
    assert.equal(points.length,30);
    assert.deepEqual(points.slice(-4),[
      {day:'2026-11-10',views:null},{day:'2026-11-11',views:5},
      {day:'2026-11-12',views:1},{day:'2026-11-13',views:0}
    ]);
  } finally {db.close();}
});
test('catalog minimum uses live 24- and 36-month totals across storage, carriers and discount types',async()=>{
  const db=await sqlite(':memory:');
  try {
    const maker=await saveRecord(db,'manufacturers',{name:'최저가 검증'});
    const phone=await saveRecord(db,'products',{manufacturer_id:maker.id,name:'검증 모델',status:'published'});
    const small=await saveRecord(db,'capacities',{product_id:phone.id,name:'128GB',price:1080001});
    const large=await saveRecord(db,'capacities',{product_id:phone.id,name:'256GB',price:1440000});
    const monthly=async(months=36)=>{
      const response=await handleApi(new Request(origin+'/api/products'),env,db);
      assert.equal(response.status,200);
      const item=(await response.json()).items.find(item=>item.id===phone.id);
      assert.equal(item.monthly_by_term[36],item.monthly_from);
      return item.monthly_by_term[months];
    };
    assert.equal(await monthly(),null);
    const first=await saveRecord(db,'carriers',{name:'통신사 A'});
    const second=await saveRecord(db,'carriers',{name:'통신사 B'});
    const basic=await saveRecord(db,'plans',{carrier_id:first.id,name:'기본',fee:40001,enabled:1});
    const premium=await saveRecord(db,'plans',{carrier_id:second.id,name:'추가 혜택',fee:50000,enabled:1});
    await saveRecord(db,'offers',{capacity_id:small.id,plan_id:basic.id,join_type:'기기변경',extra:36000});
    assert.equal(await monthly(24),73502);
    assert.equal(await monthly(),59002); // 30,001 plan + 29,001 installment
    const deal=await saveRecord(db,'offers',{capacity_id:large.id,plan_id:premium.id,join_type:'번호이동',extra:180000});
    const support=await saveRecord(db,'supports',{offer_id:deal.id,source:'검증',amount:1080000,expires_at:Date.now()+600000});
    assert.equal(await monthly(24),57500);
    assert.equal(await monthly(),55000); // A higher fee can still give the lowest total.
    await db.run('UPDATE supports SET expires_at=? WHERE id=?',[Date.now()-1,support.id]);
    assert.equal(await monthly(),59002);
    await db.run('UPDATE plans SET enabled=0 WHERE id=?',[basic.id]);
    assert.equal(await monthly(),72500);
    await db.run('UPDATE plans SET enabled=0 WHERE id=?',[premium.id]);
    assert.equal(await monthly(),null);
  } finally {db.close();}
});
test('legacy preview configuration does not hide published products from visitors',async()=>{
  const db=await sqlite(':memory:');
  const previewOrigin='https://preview.example';
  const request=(path,method='GET')=>handleApi(new Request(previewOrigin+path,{method}),{APP_ORIGIN:previewOrigin,PRIVATE_PREVIEW:true},db);
  try {
    const manufacturer=await saveRecord(db,'manufacturers',{name:'검증 제조사'});
    const bytes=Buffer.from([255,216,255,217]);
    const publicKey=crypto.randomUUID()+'.jpg',privateKey=crypto.randomUUID()+'.jpg';
    for(const key of [publicKey,privateKey]){
      await databaseMedia(db).put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});
    }
    const cover='/api/media/'+publicKey,privateCover='/api/media/'+privateKey;
    const product=await saveRecord(db,'products',{manufacturer_id:manufacturer.id,name:'공개 모델',status:'published',image:previewOrigin+cover+'?v=1'});
    await saveRecord(db,'products',{manufacturer_id:manufacturer.id,name:'비공개 모델',status:'draft',image:privateCover});
    await saveRecord(db,'capacities',{product_id:product.id,name:'512GB',price:1450000});
    await saveRecord(db,'capacities',{product_id:product.id,name:'256GB',price:1200000});
    const color=await saveRecord(db,'colors',{product_id:product.id,name:'블랙',image:cover});
    const response=await request('/api/products');
    assert.equal(response.status,200);
    const {items}=await response.json();
    assert.deepEqual(items.map(item=>item.id),[product.id]);
    assert.equal(items[0].price,1200000);
    assert.deepEqual(items[0].colors,['블랙']);
    assert.deepEqual(items[0].color_images,[cover]);
    assert.deepEqual(items[0].capacities,[{name:'256GB',price:1200000},{name:'512GB',price:1450000}]);
    const image=await request(cover+'?v=1');
    assert.equal(image.status,200);
    assert.equal(image.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),bytes);
    assert.equal((await request(cover,'HEAD')).status,200);
    assert.equal((await request(privateCover)).status,404);
    await saveRecord(db,'products',{...product,images:[cover,privateCover]},product.id);
    assert.equal((await request(privateCover)).status,200);
    await saveRecord(db,'products',{...product,images:[cover]},product.id);
    assert.equal((await request(privateCover)).status,404);
    await saveRecord(db,'colors',{...color,images:[cover,privateCover]},color.id);
    assert.equal((await request(privateCover)).status,200);
    await db.run('DELETE FROM colors WHERE id=?',[color.id]);
    assert.deepEqual(await db.all('SELECT * FROM color_photos WHERE color_id=?',[color.id]),[]);
    assert.equal((await request(privateCover)).status,404);
    assert.equal((await request('/api/products/'+product.id)).status,200);
    assert.equal((await request('/api/site')).status,200);
    assert.equal((await request('/api/admin/leads')).status,401);
    const company=await request('/api/public-info');
    assert.equal(company.status,200);
    const info=await company.json();
    assert.equal(info.company,'주식회사 혜택소');
    assert.match(info.privacy,/김석민/);
    assert.match(info.terms,/이용약관/);
    assert.equal(info.consent_label,'개인정보 수집·이용에 동의합니다.');
    assert.equal(info.intake,0);
    const guestPost=(path,body)=>handleApi(new Request(previewOrigin+path,{
      method:'POST',headers:{origin:previewOrigin,'content-type':'application/json'},body:JSON.stringify(body)
    }),{APP_ORIGIN:previewOrigin,PRIVATE_PREVIEW:true,LOCAL_DEV:true},db);
    const inquiry={service:'휴대폰',name:'일반 문의',phone:'01000000000',requestKey:crypto.randomUUID(),consent:true};
    assert.equal((await guestPost('/api/consultations',inquiry)).status,503);
    await saveSettings(db,{intake:1});
    const submitted=await guestPost('/api/consultations',inquiry);
    assert.equal(submitted.status,201);
    assert.match(submitted.headers.get('set-cookie'),/; Secure(?:;|$)/);
    const {receipt}=await submitted.json();
    const lookup=await guestPost('/api/consultations/lookup',{receipt,phone:inquiry.phone});
    assert.equal(lookup.status,200);
    assert.equal((await lookup.json()).service,'휴대폰');
    await saveRecord(db,'products',{...product,status:'draft'},product.id);
    assert.equal((await request(cover)).status,404);
  } finally {db.close();}
});
test('guests can browse, calculate and request consultation while unpublished data stays private',async()=>{
  const db=await sqlite(':memory:');
  try{await visitorScenario(db);}finally{db.close();}
});

test('MySQL-compatible database API and guest shopping workflow',{skip:!process.env.MYSQL_TEST_URL},async()=>{
  const db=await connectMysql(process.env.MYSQL_TEST_URL);
  try {await applySchema(db);await scenario(db);await visitorScenario(db);await supportSetupScenario(db);}finally{await db.close();}
});

test('guest products, categories, popular phones and highlights all omit test data',async()=>{
  const db=await sqlite(':memory:');
  const get=async path=>handleApi(new Request(origin+'/api/'+path),env,db);
  try{
    const maker=await saveRecord(db,'manufacturers',{name:'제조사'});
    const hidden=await saveRecord(db,'manufacturers',{name:'[테스트] 제조사'});
    const category=await saveRecord(db,'categories',{name:'[테스트] 신상품'});
    const create=(name,manufacturer_id=maker.id,sample=0)=>saveRecord(db,'products',{name,manufacturer_id,status:'published',sample,categories:[category.id]});
    const shown=await create('공개 모델');
    const test=await create('[테스트] 모델');
    const examples=[test,await create('실습용',hidden.id),await create('전시 모델',maker.id,1)];
    const catalog=await (await get('products')).json();
    assert.deepEqual(catalog.items.map(row=>row.id),[shown.id]);
    assert.deepEqual(catalog.categories,[]);
    assert.deepEqual(catalog.links,[]);
    await db.run('INSERT INTO settings(id,value) VALUES(?,?)',['featured_phones',JSON.stringify({limited:test.id,recommended:shown.id})]);
    const day=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    for(const item of [shown,...examples])await db.run('INSERT INTO product_activity_daily(product_id,day,views,configurations) VALUES(?,?,1,0)',[item.id,day]);
    for(const item of examples)assert.equal((await get('products/'+item.id)).status,404);
    for(const path of ['highlights','popular-phones'])assert.deepEqual((await (await get(path)).json()).map(row=>row.id),[shown.id]);
  }finally{db.close();}
});
