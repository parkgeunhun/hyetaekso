import {publicPhoneSql} from './catalog.js';
import {ApiError,choice,invalid,rateLimit,readJson,text} from './security.js';
import {koreaDay} from './page-views.js';
import {replace} from './records.js';

const dayMs=86400000;
const dayKey=stamp=>new Date(stamp+9*3600000).toISOString().slice(0,10);
const slots=['limited','recommended'];
const activeLead='NOT EXISTS (SELECT 1 FROM lead_trash t WHERE t.lead_id=l.id)';

export async function phoneHighlights(request,db,admin=false) {
  async function readSelection(){
    const [saved]=await db.all("SELECT value FROM settings WHERE id='featured_phones'");
    return saved?JSON.parse(saved.value):{};
  }
  if(request.method==='PUT'&&admin){
    const body=await readJson(request,2000);
    if(!body||!slots.every(slot=>typeof body[slot]==='string'))throw invalid('두 추천 영역을 확인해 주세요.');
    const selected={};
    await db.transaction(async()=>{
      const previous=await readSelection();
      for(const slot of slots){
        const id=text(body[slot],'휴대폰',64,false);
        if(id){
          const [item]=await db.all(`SELECT p.id FROM products p JOIN manufacturers m ON m.id=p.manufacturer_id
            WHERE p.id=? AND ${publicPhoneSql} AND p.closed=0`,[id]);
          if(!item)throw invalid('상담 가능한 공개 상품을 선택해 주세요.');
        }
        selected[slot]=id;
        // Older clients only send IDs. Keep their copy if the model did not change.
        const key=slot+'_text';
        const value=Object.hasOwn(body,key)?body[key]:previous[slot]===id?previous[key]??'':'';
        if(typeof value!=='string'||/[\r\n]/.test(value))throw invalid('강조 문구는 한 줄로 입력해 주세요.');
        selected[key]=id?text(value,'강조 문구',40,false):'';
      }
      await replace(db,'settings','featured_phones',{value:JSON.stringify(selected)});
    });
    return selected;
  }
  if(request.method!=='GET')throw new ApiError(405,'method','허용되지 않는 요청입니다.');
  const ids=await readSelection();
  if(admin)return Object.fromEntries(slots.flatMap(slot=>[[slot,ids[slot]||''],[slot+'_text',ids[slot+'_text']||'']]));
  const products=await db.all(`SELECT p.id,p.name,p.image,m.name AS manufacturer FROM products p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.id IN (?,?) AND ${publicPhoneSql} AND p.closed=0`,slots.map(slot=>ids[slot]||''));
  return slots.flatMap(slot=>{
    const phone=products.find(row=>row.id===ids[slot]);
    if(!phone||(slot==='recommended'&&ids.limited===phone.id))return [];
    return [{slot,...phone,tagline:ids[slot+'_text']||''}];
  });
}

export async function popularPhones(db,now=Date.now()) {
  const {end}=koreaDay(now);
  return db.all(`SELECT p.id,p.name FROM product_activity_daily a JOIN products p ON p.id=a.product_id
    JOIN manufacturers m ON m.id=p.manufacturer_id
    WHERE ${publicPhoneSql} AND a.day BETWEEN ? AND ? AND p.closed=0
    GROUP BY p.id,p.name,p.sort_order HAVING SUM(a.views)>0
    ORDER BY SUM(a.views) DESC,p.sort_order,p.name,p.id LIMIT 3`,[dayKey(end-30*dayMs),dayKey(end-1)]);
}

export async function recordProductEvent(request,db,id) {
  const input=await readJson(request,500);
  const kind=choice(input?.kind,['view','configure'],'집계 유형');
  await rateLimit(db,request,'product-events',120,60000);
  const [item]=await db.all("SELECT id FROM products WHERE id=? AND status='published'",[text(id,'휴대폰',64)]);
  if(!item)throw new ApiError(404,'not_found','공개 상품을 찾을 수 없습니다.');
  const column=kind==='view'?'views':'configurations';
  const day=dayKey(Date.now()),args=[id,day];
  const increment=()=>db.run('UPDATE product_activity_daily SET '+column+'='+column+'+1 WHERE product_id=? AND day=?',args);
  const updated=await increment();
  if(!(updated.affectedRows??updated.changes)){
    try{await db.run('INSERT INTO product_activity_daily(product_id,day,'+column+') VALUES(?,?,1)',args);}
    catch(error){
      if(error.code!=='ER_DUP_ENTRY'&&![1555,2067].includes(error.errcode))throw error;
      await increment();
    }
  }
  return {ok:true};
}

export async function productAnalytics(request,db){
  const query=new URL(request.url).searchParams;
  const days=Number(choice(query.get('days')||'30',['1','7','30','90'],'기간'));
  const {end}=koreaDay(),start=end-days*dayMs;
  const from=dayKey(start),to=dayKey(end-1);
  const activity=await db.all('SELECT product_id,SUM(views) AS views,SUM(configurations) AS configurations FROM product_activity_daily WHERE day BETWEEN ? AND ? GROUP BY product_id',[from,to]);
  const applications=await db.all("SELECT JSON_EXTRACT(l.quote,'$.productId') AS product_id, COUNT(*) AS total FROM leads l WHERE l.created_at>=? AND l.created_at<? AND "+activeLead+" AND JSON_VALID(l.quote) GROUP BY JSON_EXTRACT(l.quote,'$.productId')",[start,end]);
  const catalog=await db.all('SELECT id,name FROM products ORDER BY name,id');
  const totals=new Map(catalog.map(row=>[row.id,{...row,views:0,configurations:0,applications:0}]));
  function ensure(id){
    if(!totals.has(id))totals.set(id,{id,name:'삭제된 휴대폰',views:0,configurations:0,applications:0});
    return totals.get(id);
  }
  for(const row of activity)Object.assign(ensure(row.product_id),{views:Number(row.views),configurations:Number(row.configurations)});
  for(const row of applications){
    if(typeof row.product_id!=='string'||!row.product_id)continue;
    const id=row.product_id.startsWith('"')?JSON.parse(row.product_id):row.product_id;
    ensure(id).applications=Number(row.total);
  }
  return {from,to,products:[...totals.values()]};
}

export async function operationInbox(db){
  const leads=await db.all('SELECT l.id,l.receipt,l.service,l.status,l.created_at FROM leads l WHERE '+activeLead+' ORDER BY l.created_at DESC,l.id LIMIT 30');
  const totals=await db.all('SELECT l.status,COUNT(*) AS total FROM leads l WHERE '+activeLead+' GROUP BY l.status');
  const posts=await db.all("SELECT id,kind,title,created_at FROM content WHERE status='draft' AND kind IN ('review','qna') ORDER BY created_at DESC,id LIMIT 40");
  const boards=await db.all("SELECT kind,COUNT(*) AS total FROM content WHERE status='draft' AND kind IN ('review','qna') GROUP BY kind");
  return {leads,totals,posts,boards};
}
