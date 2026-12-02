import {ApiError,choice,readJson,text} from './security.js';
import {VEHICLES} from '../../shared/reference-models/mobilityCatalog.js';
import {APPLIANCES} from '../../shared/reference-models/rentalCatalog.js';

const fields='id,kind,manufacturer,model,category,tags,model_year,status';
const kinds=['mobility','rental'];
export async function listServiceModels(db,kind,admin=false) {
  choice(kind,kinds,'서비스');
  const rows=await db.all('SELECT '+fields+' FROM service_models WHERE kind=?'+(admin?'':" AND status='published'")+' ORDER BY manufacturer,model,model_year,id',[kind]);
  return rows.map(row=>({...row,tags:row.tags.split(',').filter(Boolean)}));
}

export async function editServiceModels(request,db,id) {
  const kind=choice(new URL(request.url).searchParams.get('kind'),kinds,'서비스');
  const method=request.method;
  if(method==='GET'&&!id)return listServiceModels(db,kind,true);
  if(method==='POST'&&id==='import'){
    const refs=kind==='mobility'?VEHICLES:APPLIANCES;
    return db.transaction(async()=>{
      let count=0;
      for(const ref of refs){
        const values=[kind,ref.manufacturer,ref.model,''];
        const [found]=await db.all('SELECT id FROM service_models WHERE kind=? AND manufacturer=? AND model=? AND model_year=?',values);
        if(found)continue;
        const category=ref.body||ref.category;
        await db.run('INSERT INTO service_models('+fields+') VALUES(?,?,?,?,?,?,?,?)',
          [crypto.randomUUID(),kind,ref.manufacturer,ref.model,category,(ref.tags??[]).join(','),'','draft']);
        count++;
      }
      return {count};
    });
  }
  if((method==='PUT'||method==='DELETE')&&id) {
    const [found]=await db.all('SELECT id FROM service_models WHERE id=? AND kind=?',[id,kind]);
    if(!found)throw new ApiError(404,'not_found','항목을 찾을 수 없습니다.');
    if(method==='DELETE'){await db.run('DELETE FROM service_models WHERE id=? AND kind=?',[id,kind]);return {id};}
  }else if(method!=='POST'||id)throw new ApiError(405,'method','요청 방식을 확인해 주세요.');
  const input=await readJson(request,4000);
  const manufacturer=text(input?.manufacturer,'제조사',80);
  const model=text(input?.model??'','모델명',100,kind==='rental');
  const category=text(input?.category??'','분류',100,false);
  const tags=text(input?.tags??'','태그',240,false).split(',').map(value=>value.trim()).filter(Boolean);
  const year=text(input?.model_year??'','연식',4,false);
  if(year&&!/^\d{4}$/.test(year))throw new ApiError(400,'invalid','연식은 네 자리 연도로 입력해 주세요.');
  const status=choice(input?.status,['draft','published'],'공개 상태');
  const values=[manufacturer,model,category,[...new Set(tags)].join(','),year,status];
  if(id)await db.run('UPDATE service_models SET manufacturer=?,model=?,category=?,tags=?,model_year=?,status=? WHERE id=? AND kind=?',[...values,id,kind]);
  else {id=crypto.randomUUID();await db.run('INSERT INTO service_models('+fields+') VALUES(?,?,?,?,?,?,?,?)',[id,kind,...values]);}
  return {id};
}
