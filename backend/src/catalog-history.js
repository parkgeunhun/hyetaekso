import {lockMediaReferences} from './media-store.js';
import {ApiError,invalid,readJson,text} from './security.js';

const tables={
  manufacturers:['id','name'],carriers:['id','name'],categories:['id','name'],
  products:['id','manufacturer_id','name','description','image','status','sort_order','sample','closed'],
  product_photos:['product_id','sort_order','image'],
  product_categories:['product_id','category_id'],capacities:['id','product_id','name','price'],
  colors:['id','product_id','name','image'],color_photos:['color_id','sort_order','image'],
  plans:['id','carrier_id','name','fee','enabled','source_key'],
  offers:['id','capacity_id','plan_id','join_type','extra','source_key'],
  supports:['id','offer_id','mode','amount','source','updated_at','expires_at','signature']
};
export const versionedTable=table=>Object.hasOwn(tables,table);
export async function snapshot(db,title,actor) {
  const catalog={};
  const order={product_photos:'product_id,sort_order',product_categories:'product_id,category_id',color_photos:'color_id,sort_order'};
  for(const [table,fields] of Object.entries(tables)){
    catalog[table]=await db.all('SELECT '+fields.join(',')+' FROM '+table+' ORDER BY '+(order[table]??'id'));
  }
  const id=crypto.randomUUID();
  await db.run('INSERT INTO catalog_backups(id,title,actor,created_at,payload) VALUES(?,?,?,?,?)',[id,title,actor,Date.now(),JSON.stringify({version:1,catalog})]);
  return {id};
}
export async function catalogHistory(request,db,id,actor) {
  const method=request.method;
  if(!id&&method==='GET')return db.all('SELECT id,title,actor,created_at FROM catalog_backups ORDER BY created_at DESC,id LIMIT 150');
  if(!id&&method==='POST'){
    const input=await readJson(request,2000);
    return db.transaction(()=>snapshot(db,text(input?.title,'버전 이름',160),actor));
  }
  const [row]=await db.all('SELECT * FROM catalog_backups WHERE id=?',[id??'']);
  if(!row)throw new ApiError(404,'not_found','카탈로그 버전을 찾을 수 없습니다.');
  if(method==='GET')return new Response(row.payload,{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="catalog-'+row.id+'.json"','Cache-Control':'no-store'}});
  if(method==='POST'){
    const input=await readJson(request,1000);
    if(input?.confirm!==id)throw invalid('선택한 버전을 다시 확인해 주세요.');
    const backup=JSON.parse(row.payload);
    for(const key of ['color_photos','product_photos']){
      if(backup.catalog && !Object.hasOwn(backup.catalog,key))backup.catalog[key]=[];
    }
    if(backup.version!==1||!Object.keys(tables).every(k=>Array.isArray(backup.catalog[k])))throw invalid('지원하지 않는 백업 형식입니다.');
    return db.transaction(async()=>{
      const images=[...new Set([...backup.catalog.products,...backup.catalog.product_photos,...backup.catalog.colors,...backup.catalog.color_photos].map(row=>row.image).filter(Boolean))].sort();
      for(let start=0;start<images.length;start+=50)await lockMediaReferences(db,...images.slice(start,start+50));
      const prior=await snapshot(db,'복원 전 자동 저장',actor);
      for(const name of Object.keys(tables).reverse())await db.run('DELETE FROM '+name);
      for(const [name,fields] of Object.entries(tables)){
        const insert='INSERT INTO '+name+'('+fields.join(',')+') VALUES('+fields.map(()=>'?').join(',')+')';
        for(const item of backup.catalog[name])await db.run(insert,fields.map(key=>item[key]));
      }
      return {restored:id,previous:prior.id};
    });
  }
  throw new ApiError(405,'method','허용되지 않는 요청입니다.');
}
