import {ApiError,invalid,readJson,text} from './security.js';
const missing=()=>new ApiError(404,'not_found','항목을 찾을 수 없습니다.');
function csvCell(value) {
  let cell=String(value??'');
  if(/^[\s]*[=+@-]/.test(cell)) cell="'"+cell;
  return '"'+cell.replaceAll('"','""')+'"';
}
export async function backOffice(request,db,action,id,actor) {
  const method=request.method,now=Date.now();
  if(action==='lead-csv'&&method==='GET'&&!id) {
    const rows=await db.all('SELECT receipt,name,phone,email,service,status,created_at FROM leads WHERE NOT EXISTS(SELECT 1 FROM lead_trash t WHERE t.lead_id=leads.id) ORDER BY created_at DESC');
    const lines=[['신청번호','고객명','전화번호','이메일','상담 유형','상태','접수 시각(KST)'],...rows.map(r=>[r.receipt,r.name,r.phone,r.email,r.service,r.status,new Date(Number(r.created_at)+32400000).toISOString().slice(0,19).replace('T',' ')])];
    return new Response('\uFEFF'+lines.map(r=>r.map(csvCell).join(',')).join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="consultations.csv"','Cache-Control':'private, no-store'}});
  }
  if(action==='lead-trash'&&!id&&method==='GET')return db.all('SELECT l.id,l.receipt,l.name,l.service,l.status,t.archived_by,t.archived_at FROM lead_trash t JOIN leads l ON l.id=t.lead_id ORDER BY t.archived_at DESC LIMIT 500');
  if((action==='lead-trash'||action==='lead-restore')&&id){
    if(method==='POST'&&action==='lead-restore'){await db.run('DELETE FROM lead_trash WHERE lead_id=?',[id]);return {ok:true};}
    if(method==='POST'&&action==='lead-trash') {
      await db.transaction(async()=>{
        await db.run('UPDATE leads SET status=status WHERE id=?',[id]);
        if(!(await db.all('SELECT id FROM leads WHERE id=?',[id])).length)throw missing();
        if(!(await db.all('SELECT lead_id FROM lead_trash WHERE lead_id=?',[id])).length)await db.run('INSERT INTO lead_trash(lead_id,archived_by,archived_at) VALUES(?,?,?)',[id,actor,now]);
      });return {ok:true};
    }
    if(method==='DELETE'&&action==='lead-trash'){
      const r=await db.run('DELETE FROM leads WHERE id=? AND EXISTS(SELECT 1 FROM lead_trash t WHERE t.lead_id=leads.id)',[id]);
      if(!(r.affectedRows??r.changes))throw missing();return {ok:true};
    }
  }
  if(action==='staff-notes') {
    if(!id&&method==='GET')return db.all('SELECT * FROM staff_notes ORDER BY updated_at DESC LIMIT 500');
    if(!id&&method==='POST'){
      const input=await readJson(request,35000);const key=crypto.randomUUID();
      await db.run('INSERT INTO staff_notes(id,title,body,author,updated_at) VALUES(?,?,?,?,?)',[key,text(input?.title,'제목',160),text(input?.body??'','본문',8000,false),actor,now]);return {id:key};
    }
    if(id){
      const [row]=await db.all('SELECT * FROM staff_notes WHERE id=?',[id]);if(!row)throw missing();
      if(method==='PATCH'){
        const input=await readJson(request,35000);
        if(typeof input?.archived==='boolean')await db.run('UPDATE staff_notes SET deleted_at=?,updated_at=? WHERE id=?',[input.archived?now:null,now,id]);
        else {if(row.deleted_at)throw invalid('휴지통에서 복원한 후 수정해 주세요.');
          await db.run('UPDATE staff_notes SET title=?,body=?,updated_at=?,author=? WHERE id=?',[text(input?.title,'제목',160),text(input?.body??'','본문',8000,false),now,actor,id]);}
        return {ok:true};
      }
      if(method==='DELETE'&&row.deleted_at){await db.run('DELETE FROM staff_notes WHERE id=? AND deleted_at IS NOT NULL',[id]);return {ok:true};}
    }
  }
  throw missing();
}
