import {FormEditor} from './DocumentEditor.jsx';
import {useState} from 'react';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';
import {Status} from '../components/common.jsx';

function useAction() {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function run(path,method,body,done) {
    setBusy(true);setMessage('');
    try{await api('/admin/'+path,{method,body});done();setMessage('반영했습니다.');return true;}
    catch(e){setMessage(e.message);return false;}finally{setBusy(false);}
  }
  return {busy,run,feedback:message&&<p role="status">{message}</p>};
}
function MemberDetail({id,refresh,close}) {
  const resource=useResource('/admin/members/'+id),row=resource.data;
  const {run,busy,feedback}=useAction();
  const reload=()=>{resource.retry();refresh();};
  return <section className="admin-panel"><button type="button" className="btn" onClick={close}>상세 닫기</button>
    <Status resource={resource}/>{feedback}{row&&<>
      <h2>{row.member.name}</h2><p>{row.member.email} · {row.member.phone}</p>
      <button type="button" className="btn" disabled={busy} onClick={()=>run('members/'+id,'PATCH',{blocked:!row.member.blocked},reload)}>{row.member.blocked?'회원 차단 해제':'회원 차단'}</button>
      <button type="button" className="btn danger" disabled={busy} onClick={()=>{if(window.confirm('이 회원의 계정과 메시지, 회원 메모를 삭제할까요?'))void run('members/'+id,'DELETE',undefined,()=>{refresh();close();});}}>회원 삭제</button>
      <h3>연결된 신청</h3><ul>{row.applications.map(item=><li key={item.id}>{item.service} · {item.receipt} · {item.status}</li>)}</ul>
      <h3>직원용 회원 메모</h3>{row.notes.map(note=><form className="form-panel" key={note.id} onSubmit={e=>{e.preventDefault();void run('member-notes/'+note.id,'PATCH',Object.fromEntries(new FormData(e.currentTarget)),reload);}}>
        <FormEditor label={note.author} name="body" defaultValue={note.body} required maxLength={3000}/><div><button className="btn" disabled={busy}>메모 수정</button> <button type="button" className="btn" disabled={busy} onClick={()=>run('member-notes/'+note.id,'DELETE',undefined,reload)}>메모 삭제</button></div></form>)}
      <form className="form-panel" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await run('member-notes/'+id,'POST',Object.fromEntries(new FormData(form)),reload))form.reset();}}>
        <FormEditor label="새 메모" name="body" maxLength={3000} required/><button className="btn" disabled={busy}>메모 추가</button></form>
      <form className="form-panel" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await run('member-messages/'+id,'POST',Object.fromEntries(new FormData(form)),reload))form.reset();}}>
        <h3>회원 메시지</h3><label>제목<input name="subject" maxLength={200} required/></label><FormEditor label="내용" name="body" maxLength={4000} required/><button className="btn" disabled={busy}>회원 메시지 보내기</button></form>
    </>}</section>;
}
export function Members() {
  const [query,setQuery]=useState(''),[id,setId]=useState('');
  const resource=useResource('/admin/members?q='+encodeURIComponent(query));
  return <><h1>회원 관리</h1><label>이름·이메일·전화번호 검색<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <Status resource={resource}/>{resource.data?.length===0&&<p>등록된 회원이 없습니다.</p>}
    <ul>{resource.data?.map(row=><li key={row.id}><button className="btn" onClick={()=>setId(row.id)}>{row.name} · {row.email}</button> {row.blocked?'차단됨':''}</li>)}</ul>
    {id&&<MemberDetail key={id} id={id} close={()=>setId('')} refresh={resource.retry}/>}</>;
}
export function LeadTrash() {
  const resource=useResource('/admin/lead-trash');const {run,busy,feedback}=useAction();
  return <><h1>상담 휴지통</h1>{feedback}<Status resource={resource}/>{resource.data?.length===0&&<p>휴지통이 비었습니다.</p>}
    <ul>{resource.data?.map(row=><li key={row.id}>{row.receipt} · {row.name} · {row.status}
      <button className="btn" disabled={busy} onClick={()=>run('lead-restore/'+row.id,'POST',undefined,resource.retry)}>복원</button>
      <button className="btn danger" disabled={busy} onClick={()=>{if(window.confirm('상담을 영구 삭제할까요?'))void run('lead-trash/'+row.id,'DELETE',undefined,resource.retry);}}>영구 삭제</button></li>)}</ul></>;
}
export function StaffNotes() {
  const resource=useResource('/admin/staff-notes'),{run,busy,feedback}=useAction();
  async function save(e,id){e.preventDefault();const form=e.currentTarget;if(await run('staff-notes'+(id?'/'+id:''),id?'PATCH':'POST',Object.fromEntries(new FormData(form)),resource.retry)&&!id)form.reset();}
  const editor=row=><><label>제목<input name="title" defaultValue={row?.title} maxLength={160} required/></label><FormEditor label="내용" name="body" defaultValue={row?.body} maxLength={8000}/></>;
  return <><h1>업무 메모</h1>{feedback}<form className="form-panel" onSubmit={e=>save(e)}>{editor()}<button className="btn" disabled={busy}>새 메모 저장</button></form><Status resource={resource}/>
    {resource.data?.map(row=><details key={row.id}><summary>{row.deleted_at?'[휴지통] ':''}{row.title} · {row.author}</summary>
      {row.deleted_at?<><button className="btn" disabled={busy} onClick={()=>run('staff-notes/'+row.id,'PATCH',{archived:false},resource.retry)}>복원</button><button className="btn danger" disabled={busy} onClick={()=>{if(window.confirm('메모를 영구 삭제할까요?'))void run('staff-notes/'+row.id,'DELETE',undefined,resource.retry);}}>영구 삭제</button></>:
        <form className="form-panel" onSubmit={e=>save(e,row.id)}>{editor(row)}<div><button className="btn" disabled={busy}>수정 저장</button> <button type="button" className="btn" disabled={busy} onClick={()=>run('staff-notes','POST',{title:row.title.slice(0,154)+' (복사)',body:row.body},resource.retry)}>복제</button> <button type="button" className="btn" disabled={busy} onClick={()=>run('staff-notes/'+row.id,'PATCH',{archived:true},resource.retry)}>휴지통으로</button></div></form>}
    </details>)}</>;
}
