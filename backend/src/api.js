import {isTestPost} from '../../shared/public-board.js';
import {isServiceArticle} from '../../shared/site-content.js';
import {listColors,withProductPhotos} from './color-photos.js';
import {isPublicPhone} from '../../shared/quote.js';
import {contactPreference} from '../../shared/consultation.js';
import {Buffer} from 'node:buffer';
import {isDocument,plainHtml,storedHtml} from '../../shared/rich-document.js';
import {phoneHighlights,popularPhones,recordProductEvent,productAnalytics,operationInbox} from './storefront-operations.js';
import {staffFeedback} from './staff-feedback.js';
import {listServiceModels,editServiceModels} from './service-models.js';
import {mailAdmin,recoveryApi} from './mail-workflow.js';
import { memberSession, memberApi, memberAdmin, guestSession, guestLifetime, applicationDocument } from './members.js';
import {catalogHistory,snapshot,versionedTable} from './catalog-history.js';
import {dealerPolicies} from './dealer-policies.js';
import { backOffice } from './back-office.js';
import { serveMedia } from './media-response.js';
import { databaseMedia, insertMedia, mediaKey, mediaLimit, mediaTypes } from './media-store.js';
import { deleteMedia, listMedia, mediaDetails, updateMedia, mediaTrash, reviseImage } from './media-library.js';
import { listBanners } from './banner-text.js';
import { createFaq, listFaq, moveFaq } from './faq-order.js';
import { ApiError, invalid, digest, token, matchesPassword, cookie, accountSession, requireOrigin, rateLimit, readJson, text, choice } from './security.js';
import { listProducts, product, quote } from './catalog.js';
import { isPublishedMedia } from './public-media.js';
import { definitions, saveRecord, settings, saveSettings } from './records.js';
import { listAdminOffers,listAdminSupports,saveOfferChanges } from './offer-editor.js';
import { appearance, saveAppearance, resetAppearance } from './appearance.js';
import { navigation, saveNavigation } from './navigation.js';
import { registerPhone } from './phone-registration.js';
import { createManualLead, deleteLeads, lookupLead, submitLead, updateLead } from './leads.js';
import { supportSyncStatus, syncSupports, syncHistory } from './sync.js';
import {supportCatalog,previewSupport,importSupport} from './support-setup.js';
import { koreaDay, recentPageViews, recordPageView } from './page-views.js';
import { publicCompanyInfo, publicSiteSettings } from '../../shared/company-documents.js';

export const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const notFound=()=>new ApiError(404,'not_found','페이지나 데이터를 찾을 수 없습니다.');
const kinds=['notice','faq','review','qna','rental','page'];
const sessionSeconds=8*3600;
const body=async(request,limit)=>{
  const input=await readJson(request,limit);
  if(!input||typeof input!=='object'||Array.isArray(input)) throw invalid('입력값을 확인해 주세요.');
  return input;
};
async function dashboard(db) {
  const now=Date.now(),today=koreaDay(now);
  const active='NOT EXISTS (SELECT 1 FROM lead_trash t WHERE t.lead_id=leads.id)';
  const leads=await db.all('SELECT status,COUNT(*) AS count FROM leads WHERE '+active+' GROUP BY status');
  const [products]=await db.all("SELECT COUNT(*) AS count FROM products WHERE status='published'");
  const [overdue]=await db.all("SELECT COUNT(*) AS count FROM leads WHERE status='접수완료' AND created_at<? AND "+active,[now-86400000]);
  const [newLeads]=await db.all('SELECT COUNT(*) AS count FROM leads WHERE created_at>=? AND created_at<? AND '+active,[today.start,today.end]);
  const [sync]=await db.all('SELECT status,message,created_at FROM sync_runs ORDER BY created_at DESC LIMIT 1');
  const [questions]=await db.all("SELECT COUNT(*) AS total FROM content WHERE kind='qna' AND status='draft'");
  return {leads,pendingQuestions:questions.total,products:products.count,overdue:overdue.count,sync,newLeadsToday:newLeads.count,pageViews:await recentPageViews(db,now)};
}
async function mediaPayload(request) {
  const contentType=request.headers.get('content-type');
  const extension=Object.keys(mediaTypes).find(key=>mediaTypes[key]===contentType);
  if(!extension||!request.body) throw invalid('JPG·PNG·WebP·GIF 또는 MP4·WebM 파일을 선택해 주세요.');
  const limit=mediaLimit(contentType);
  const reader=request.body.getReader(),parts=[];
  let size=0;
  for(;;) {
    const {value,done}=await reader.read();if(done)break;
    size+=value.length;
    if(size>limit) {await reader.cancel();throw new ApiError(413,'too_large','파일 크기 제한을 넘었습니다.');}
    parts.push(value);
  }
  const bytes=Buffer.concat(parts);
  const signature={
    jpg:bytes[0]===255&&bytes[1]===216&&bytes[2]===255,
    png:bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a',
    gif:/^GIF8[79]a/.test(bytes.subarray(0,6).toString()),
    webp:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP',
    mp4:bytes.subarray(4,8).toString()==='ftyp',webm:bytes.subarray(0,4).toString('hex')==='1a45dfa3'
  };
  if(!signature[extension]) throw invalid('파일의 실제 형식을 확인해 주세요.');
  return {bytes,contentType,extension};
}
async function media(request,store,params) {
  const {bytes,contentType,extension}=await mediaPayload(request);
  const key=crypto.randomUUID()+'.'+extension;
  const library=params.has('name')||params.has('category') ? mediaDetails(params.get('name')??key,params.get('category')??'other') : undefined;
  await store.put(key,bytes,{httpMetadata:{contentType},library});
  return json({url:'/api/media/'+key},201);
}
export async function handleApi(request,env,db,dependencies={}) {
  const {origin,pathname,searchParams,protocol}=new URL(request.url),method=request.method;
  const [,prefix,area,action,id,extra]=pathname.split('/');
  try {
    if(prefix!=='api'||extra)throw notFound();
    if(method!=='GET'&&method!=='HEAD')requireOrigin(request,env);
    if(area==='recovery'&&!id&&['admin-reset','member-reset','confirm'].includes(action))return json(await recoveryApi(request,db,env,action));
    if(area==='members'&&action==='email'&&!id)return json(await recoveryApi(request,db,env,'member-email',await memberSession(request,db)));
    if(area==='members') {
      const response=await memberApi(request,env,db,action,id);
      return response instanceof Response?response:json(response);
    }
    if(area==='public-info'&&!action&&method==='GET')return json(publicCompanyInfo(await settings(db)));
    if(area==='page-views'&&!action&&method==='POST') {
      await recordPageView(db);
      return new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
    }
    const mediaRead=area==='media'&&!id&&['GET','HEAD'].includes(method)&&mediaKey.test(action??'');
    if(mediaRead) {
      if(!await isPublishedMedia(db,action,origin)&&!await accountSession(request,db))throw notFound();
      const response=await serveMedia(databaseMedia(db,env.MEDIA),action,request);
      if(!response)throw notFound();
      response.headers.set('Cache-Control','private, no-store');
      return response;
    }
    if(area==='site'&&method==='GET') return json({settings:publicSiteSettings(await settings(db)),appearance:await appearance(db),navigation:await navigation(db),banners:await listBanners(db,true)});
    if(area==='popular-phones'&&!action&&method==='GET')return json(await popularPhones(db));
    if(area==='highlights'&&!action&&method==='GET')return json(await phoneHighlights(request,db));
    if(area==='product-events'&&action&&!id&&method==='POST')return json(await recordProductEvent(request,db,action));
    if(area==='service-models'&&!id&&action&&method==='GET')return json(await listServiceModels(db,action));
    if(area==='products'&&method==='GET') {
      if(action) {
        const item=await product(db,action,true);
        if(!isPublicPhone(item)&&!await accountSession(request,db))throw notFound();
        return json(item);
      }
      const items=await listProducts(db);
      const categories=(await db.all('SELECT * FROM categories ORDER BY name')).filter(isPublicPhone);
      const ids=new Set(items.map(item=>item.id)),allowed=new Set(categories.map(item=>item.id));
      const links=(await db.all("SELECT pc.* FROM product_categories pc JOIN products p ON p.id=pc.product_id WHERE p.status='published'"))
        .filter(link=>ids.has(link.product_id)&&allowed.has(link.category_id));
      return json({items,categories,links});
    }
    if(area==='content'&&method==='GET') {
      if(!action&&searchParams.get('scope')==='support') {
        const posts=await db.all(`SELECT kind,id,title,body FROM (
          SELECT kind,id,title,body,ROW_NUMBER() OVER (PARTITION BY kind ORDER BY created_at DESC,id) AS position_no
          FROM content WHERE status='published' AND kind IN ('notice','review','qna')
        ) AS recent WHERE position_no<=200 ORDER BY position_no`);
        const latest=new Map();
        for(const row of posts){
          const {kind,id,title}=row;
          if(!latest.has(kind)&&!isTestPost(row))latest.set(kind,{kind,id,title});
        }
        return json([...latest.values()]);
      }
      const kind=choice(action,kinds,'게시판');
      if(id) {
        const [item]=await db.all("SELECT * FROM content WHERE id=? AND kind=? AND status='published'",[text(id,'게시물',64),kind]);
        if(!item||isTestPost(item)||(kind==='page'&&!isServiceArticle(item.category)))throw notFound();
        return json(item);
      }
      if(kind==='page') {
        const category=searchParams.get('category');
        if(!isServiceArticle(category)||category.length>60)throw notFound();
        return json(await db.all("SELECT * FROM content WHERE kind='page' AND category=? AND status='published' ORDER BY created_at DESC,id LIMIT 200",[category]));
      }
      const rows=kind==='faq'?await listFaq(db,true):
        await db.all("SELECT * FROM content WHERE kind=? AND status='published' ORDER BY created_at DESC,id LIMIT 200",[kind]);
      return json(rows.filter(row=>!isTestPost(row)));
    }
    if(area==='content'&&method==='POST'&&['qna','review'].includes(action)) {
      await rateLimit(db,request,'board',6,3600000);
      const input=await body(request,4400000);
      const message=text(input.body,'본문',50000);
      if(isDocument(message))throw invalid('일반 텍스트로 작성해 주세요.');
      const pictures=input.images??[];
      if(!Array.isArray(pictures)||pictures.length>3)throw invalid('사진은 최대 3장까지 첨부해 주세요.');
      const photos=pictures.map(value=>{
        if(typeof value!=='string'||value.length>1398104||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw invalid('사진 형식을 확인해 주세요.');
        const bytes=Buffer.from(value,'base64');
        if(bytes.length>1048576||bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)throw invalid('1MB 이하의 JPEG 사진을 선택해 주세요.');
        return {key:crypto.randomUUID()+'.jpg',bytes};
      });
      await db.transaction(async()=>{
        let html=photos.length?plainHtml(message):'';
        for(const {key,bytes} of photos) {
          await insertMedia(db,key,bytes,{httpMetadata:{contentType:'image/jpeg'},library:{label:'고객 게시판 첨부 사진',category:'other'}});
          html+='<img src="/api/media/'+key+'" alt="첨부 사진">';
        }
        await saveRecord(db,'content',{kind:action,title:input.title,body:photos.length?storedHtml(html):message,status:'draft'});
      });
      return json({message:'검토 후 공개됩니다.'},201);
    }
    if(area==='quote'&&method==='POST') return json(await quote(db,await body(request)));
    if(area==='applications'&&action&&!id&&method==='GET')return json(await applicationDocument(request,db,action));
    if(area==='consultations'&&method==='POST'){
      const input=await body(request);
      if(action==='lookup')return json(await lookupLead(db,request,input));
      if(action)throw notFound();
      const guest=guestSession(request)??token();
      const result=await submitLead(db,request,input,digest(guest));
      const secure=protocol==='https:'||!env.LOCAL_DEV;
      return json(result,201,{'Set-Cookie':'hyetaekso_guest='+guest+'; Path=/api; HttpOnly; SameSite=Strict; Max-Age='+guestLifetime+(secure?'; Secure':'')});
    }
    if(area!=='admin') throw notFound();
    if(action==='login'&&method==='POST') {
      await rateLimit(db,request,'login',8,900000);
      const input=await body(request,4000);
      const username=text(input.username,'아이디',80),password=text(input.password,'비밀번호',200);
      const [account]=await db.all('SELECT id,username,password_hash FROM accounts WHERE username=?',[username]);
      if(!await matchesPassword(password,account?.password_hash)) throw new ApiError(401,'invalid_credentials','아이디와 비밀번호를 확인해 주세요.');
      const previous=await accountSession(request,db);
      if(previous) await db.run('DELETE FROM sessions WHERE id=?',[previous.id]);
      const session=token();
      await db.run('INSERT INTO sessions(id,account_id,expires_at) VALUES(?,?,?)',[digest(session),account.id,Date.now()+sessionSeconds*1000]);
      return json({username:account.username},200,{'Set-Cookie':cookie(session,sessionSeconds,env)});
    }
    const session=await accountSession(request,db);
    if(!session) throw new ApiError(401,'login_required','관리자 로그인이 필요합니다.');
    if(action==='staff-email'&&!id)return json(await recoveryApi(request,db,env,'staff-email',session));
    if(['mail-settings','staff-password','mail-send','mail-history'].includes(action))return json(await mailAdmin(request,env,db,action,id,session.username));
    if(action==='faq-order'&&!id&&method==='PATCH')return json(await moveFaq(db,await body(request)));
    if(action==='service-models')return json(await editServiceModels(request,db,id));
    if(action==='catalog-history') {
      const response=await catalogHistory(request,db,id,session.username);
      return response instanceof Response?response:json(response);
    }
    if(action==='dealer-policies'&&!id)return json(await dealerPolicies(request,db,session.username));
    if(['members','member-notes','member-messages'].includes(action)) return json(await memberAdmin(request,db,action,id,session.username));
    if(['lead-trash','lead-restore','lead-csv','staff-notes'].includes(action)) {
      const response=await backOffice(request,db,action,id,session.username);
      return response instanceof Response?response:json(response);
    }
    if(action==='logout'&&method==='POST') {
      await db.run('DELETE FROM sessions WHERE id=?',[session.id]);
      return json({ok:true},200,{'Set-Cookie':cookie('',0,env)});
    }
    if(action==='session'&&method==='GET')return json({username:session.username});
    if(action==='highlights'&&!id)return json(await phoneHighlights(request,db,true));
    if(action==='inbox'&&!id&&method==='GET')return json(await operationInbox(db));
    if(action==='feedback')return json(await staffFeedback(request,db,id,session.username),method==='POST'?201:200);
    if(action==='product-analytics'&&!id&&method==='GET')return json(await productAnalytics(request,db));
    if(action==='dashboard'&&method==='GET')return json(await dashboard(db));
    if(action==='media-trash'&&method==='GET'&&!id)return json(await mediaTrash(db));
    if(action==='media-trash'&&method==='POST'&&['archive','restore','purge'].includes(id))return json(await deleteMedia(db,(await body(request)).ids,id));
    if(action==='media-crop'&&id&&method==='POST')return json(await reviseImage(db,id,await mediaPayload(request)));
    if(action==='media-revert'&&id&&method==='POST')return json(await reviseImage(db,id,null));
    if(action==='media') {
      if(method==='GET'&&!id)return json(await listMedia(db,searchParams));
      if(method==='POST'&&!id)return await media(request,databaseMedia(db),searchParams);
      if(method==='PATCH'&&id)return json(await updateMedia(db,id,await body(request)));
      if(method==='DELETE')return json(await deleteMedia(db,id?[id]:(await body(request)).ids));
    }
    if(action==='appearance') {
      if(method==='GET'&&!id) return json(await appearance(db));
      if(method==='PUT'&&id) {
        const input=await body(request);
        return json(await db.transaction(()=>saveAppearance(db,id,input)));
      }
      if(method==='DELETE'&&id) return json(await resetAppearance(db,id));
      throw notFound();
    }
    if(action==='phone-registration'&&method==='POST'&&!id) return json(await registerPhone(db,await body(request),session.username),201);
    if(action==='navigation'&&!id) {
      if(method==='GET')return json(await navigation(db));
      if(method==='PUT') {
        const {items}=await body(request);
        return json(await db.transaction(()=>saveNavigation(db,items)));
      }
    }
    if(action==='settings') {
      if(method==='GET')return json(await settings(db));
      if(method==='PUT')return json(await db.transaction(async()=>saveSettings(db,await body(request))));
    }
    if(action==='sync') {
      if(method==='GET'&&id==='status')return json(await supportSyncStatus(db,env));
      if(method==='GET'&&id==='catalog')return json(await supportCatalog(db,Object.fromEntries(searchParams),dependencies.fetch));
      if(method==='POST'&&id==='preview')return json(await previewSupport(db,await body(request),dependencies.fetch));
      if(method==='POST'&&id==='connect')return json(await importSupport(db,await body(request),dependencies.fetch,session.username),201);
      if(method==='GET'&&!id)return json(await syncHistory(db));
      if(method==='POST'&&!id)return json(await syncSupports(db,env,dependencies.fetch));
    }
    if(action==='leads') {
      if(method==='POST'&&!id)return json(await createManualLead(db,await body(request,20000),session.username),201);
      if(method==='DELETE'&&!id)return json(await deleteLeads(db,(await body(request,10000)).ids));
      if(method==='GET'&&id) {
        const [row]=await db.all('SELECT * FROM leads WHERE id=?',[id]);if(!row)throw notFound();return json(row);
      }
      if(method==='GET') {
        const state=searchParams.get('status'), service=searchParams.get('service'), query=searchParams.get('q')?.slice(0,100)??'';
        const page=Math.max(0,Math.min(100000,Number.parseInt(searchParams.get('page')??'0',10)||0));
        const clauses=['NOT EXISTS (SELECT 1 FROM lead_trash t WHERE t.lead_id=leads.id)'],args=[];
        if(state){clauses.push('status=?');args.push(state);}
        if(service){clauses.push('service=?');args.push(text(service,'상담 유형',60));}
        if(searchParams.get('today')==='1') {
          const {start,end}=koreaDay();
          clauses.push('created_at>=? AND created_at<?');args.push(start,end);
        }
        if(searchParams.get('overdue')==='1') {clauses.push('created_at<?');args.push(Date.now()-86400000);}
        if(query){clauses.push('(receipt LIKE ? OR name LIKE ? OR phone LIKE ?)');args.push(...Array(3).fill('%'+query+'%'));}
        const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
        // mysql2 sends JS numbers as DOUBLE in prepared statements; MySQL 8.4
        // rejects that type for OFFSET. This literal is a clamped integer.
        const rows=await db.all('SELECT id,receipt,service,name,phone,status,created_at,SUBSTR(details,1,40) AS contact_header FROM leads'+where+' ORDER BY created_at DESC LIMIT 51 OFFSET '+String(page*50),args);
        const items=rows.slice(0,50).map(({contact_header,...lead})=>({...lead,contact:contactPreference(contact_header)}));
        return json({items,more:rows.length>50});
      }
      if(method==='PATCH'&&id)return json(await updateLead(db,id,await body(request)));
      if(method==='DELETE'&&id){await db.run('DELETE FROM leads WHERE id=?',[id]);return json({ok:true});}
    }
    if(action==='excel'&&id) {
      const {exportWorkbook,importWorkbook}=await import('./workbook.js');
      if(method==='GET'&&id==='products'&&searchParams.get('format')==='csv')return new Response(await exportWorkbook(db,id,'csv'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="hyetaekso-products.csv"','Cache-Control':'no-store'}});
      if(method==='GET')return new Response(await exportWorkbook(db,id),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="hyetaekso-'+id+'.xlsx"','Cache-Control':'no-store'}});
      if(method==='POST')return json(await importWorkbook(db,id,await body(request,5600000),session.username));
    }
    if(!Object.hasOwn(definitions,action))throw notFound();
    if(action==='offers'&&!id) {
      if(method==='GET')return json(await listAdminOffers(db));
      if(method==='PATCH')return json(await saveOfferChanges(db,(await body(request)).changes,session.username));
    }
    if(method==='GET') {
      if(action==='banners') return json(await listBanners(db));
      if(action==='content'&&searchParams.has('kind')) {
        const kind=choice(searchParams.get('kind'),kinds,'게시판');
        if(kind==='page') {
          const category=searchParams.get('category');
          if(!isServiceArticle(category)||category.length>60)throw notFound();
          return json(await db.all('SELECT * FROM content WHERE kind=? AND category=? ORDER BY created_at DESC,id LIMIT 2000',[kind,category]));
        }
        if(kind==='qna'&&searchParams.get('status')==='draft') {
          return json(await db.all("SELECT * FROM content WHERE kind='qna' AND status='draft' ORDER BY created_at DESC,id LIMIT 2000"));
        }
        if(kind==='faq')return json(await listFaq(db,false));
        return json(await db.all('SELECT * FROM content WHERE kind=? ORDER BY created_at DESC,id LIMIT 2000',[kind]));
      }
      if(action==='content')return json(await db.all("SELECT * FROM content WHERE kind<>'page' OR LOWER(category) LIKE 'service:%' ORDER BY created_at DESC,id LIMIT 2000"));
      if(action==='products') {
        const rows=await db.all('SELECT p.*, m.name AS manufacturer FROM products p JOIN manufacturers m ON m.id=p.manufacturer_id ORDER BY p.sort_order,p.name LIMIT 2000');
        const links=await db.all('SELECT * FROM product_categories');
        return json((await withProductPhotos(db,rows)).map(row=>({...row,categories:links.filter(link=>link.product_id===row.id).map(link=>link.category_id)})));
      }
      if(action==='colors')return json(await listColors(db));
      if(action==='capacities') {
        return json(await db.all('SELECT c.*, p.name AS product_name FROM capacities c LEFT JOIN products p ON p.id=c.product_id ORDER BY p.name, c.name, c.id LIMIT 2000'));
      }
      if(action==='plans') return json(await db.all('SELECT p.*,c.name AS carrier,d.networks,d.allowance FROM plans p JOIN carriers c ON c.id=p.carrier_id LEFT JOIN carrier_plan_details d ON d.id=p.id ORDER BY c.name,p.name,p.fee,p.id LIMIT 2000'));
      if(action==='supports') return json(await listAdminSupports(db));
      return json(await db.all('SELECT * FROM '+action+' ORDER BY id LIMIT 2000'));
    }
    if(method==='POST'||(method==='PUT'&&id)) {
      const input=await body(request);
      return json(await db.transaction(async()=>{
        if(versionedTable(action)) await snapshot(db,action+' 변경 전',session.username);
        if(action==='content'&&!id&&input.kind==='faq')return createFaq(db,input);
        return saveRecord(db,action,input,id);
      }),method==='POST'?201:200);
    }
    if(method==='DELETE'&&id) {
      if(action==='supports') {
        const [record]=await db.all('SELECT mode FROM supports WHERE id=?',[id]);
        if(record?.mode==='feed') throw new ApiError(409,'automatic_support','자동 갱신 지원금은 직접 변경할 수 없습니다.');
      }
      await db.transaction(async()=>{if(versionedTable(action))await snapshot(db,action+' 삭제 전',session.username);await db.run('DELETE FROM '+action+' WHERE id=?',[id]);});
      return json({ok:true});
    }
    throw notFound();
  } catch(error) {
    if(error instanceof ApiError)return json({error:{code:error.code,message:error.message}},error.status);
    if(/constraint|duplicate|foreign key/i.test(error.message??'')) return json({error:{code:'conflict',message:'중복되거나 연결된 데이터가 있어 저장할 수 없습니다.'}},409);
    console.error('API failure',error.name,error.code??'');
    return json({error:{code:'server_error',message:'처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.'}},500);
  }
}
