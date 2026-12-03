import {Link} from 'react-router-dom';
import {plainText} from '../../../shared/rich-document.js';
import {RecordDate,StatusBadge} from '../components/RecordUI.jsx';
import ConfirmAction from './ConfirmAction.jsx';
import {FormEditor} from './DocumentEditor.jsx';
import {useState} from 'react';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';
import {Modal,Status} from '../components/common.jsx';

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
  return <Modal className="workspace-dialog" title="회원 상세" onClose={()=>{if(!busy)close();}}>
    <Status resource={resource}/>{feedback}{row&&<>
      <h2>{row.member.name}</h2><p>{row.member.email} · {row.member.phone}</p>
      <button type="button" className="btn" disabled={busy} onClick={()=>run('members/'+id,'PATCH',{blocked:!row.member.blocked},reload)}>{row.member.blocked?'회원 차단 해제':'회원 차단'}</button>
      <ConfirmAction title="회원 삭제" disabled={busy} message={row.member.name+' 님의 계정과 메시지, 회원 메모를 모두 삭제할까요? 삭제 후에는 복구할 수 없습니다.'}
        onConfirm={()=>run('members/'+id,'DELETE',undefined,()=>{refresh();close();})}>회원 삭제</ConfirmAction>
      <h3>연결된 신청</h3>{!row.applications.length&&<p>연결된 신청이 없습니다.</p>}
      {row.applications.map(item=><Link className="workspace-row" key={item.id} to={'/admin/leads?q='+encodeURIComponent(item.receipt)}>
        <span>{item.service} · {item.receipt}</span><StatusBadge>{item.status}</StatusBadge></Link>)}
      <h3>직원용 회원 메모</h3>{row.notes.map(note=><form className="form-panel" key={note.id} onSubmit={e=>{e.preventDefault();void run('member-notes/'+note.id,'PATCH',Object.fromEntries(new FormData(e.currentTarget)),reload);}}>
        <FormEditor label={note.author} name="body" defaultValue={note.body} required maxLength={3000}/><div><button className="btn" disabled={busy}>메모 수정</button> <ConfirmAction title="회원 메모 삭제" disabled={busy} message="이 회원 메모를 삭제할까요? 복구할 수 없습니다." onConfirm={()=>run('member-notes/'+note.id,'DELETE',undefined,reload)}>메모 삭제</ConfirmAction></div></form>)}
      <form className="form-panel" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await run('member-notes/'+id,'POST',Object.fromEntries(new FormData(form)),reload))form.reset();}}>
        <FormEditor label="새 메모" name="body" maxLength={3000} required/><button className="btn" disabled={busy}>메모 추가</button></form>
      <form className="form-panel" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await run('member-messages/'+id,'POST',Object.fromEntries(new FormData(form)),reload))form.reset();}}>
        <h3>회원 메시지</h3><label>제목<input name="subject" maxLength={200} required/></label><FormEditor label="내용" name="body" maxLength={4000} required/><button className="btn" disabled={busy}>회원 메시지 보내기</button></form>
    </>}</Modal>;
}
export function Members() {
  const [query,setQuery]=useState(''),[id,setId]=useState('');
  const resource=useResource('/admin/members?q='+encodeURIComponent(query));
  return <><h1>회원 관리</h1><section className="admin-panel">
    <label>이름·이메일·전화번호 검색<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <Status resource={resource}/>
    {resource.data?.length===0&&<p>{query?'검색된 회원이 없습니다.':'등록된 회원이 없습니다.'}</p>}
    {!!resource.data?.length&&<div className="table-scroll"><table className="workspace-table">
      <thead><tr>{['이름','이메일','연락처','상태','관리'].map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead>
      <tbody>{resource.data.map(row=><tr key={row.id}>
        <th scope="row">{row.name}</th><td>{row.email}</td><td>{row.phone||'—'}</td>
        <td><StatusBadge>{row.blocked?'차단됨':'정상'}</StatusBadge></td>
        <td><button className="btn" onClick={()=>setId(row.id)}>상세 보기</button></td>
      </tr>)}</tbody>
    </table></div>}
    </section>{id&&<MemberDetail key={id} id={id} close={()=>setId('')} refresh={resource.retry}/>}</>;
}

export function LeadTrash() {
  const resource=useResource('/admin/lead-trash'),rows=resource.data;
  const {run,busy,feedback}=useAction();
  return <><div className="admin-head"><h1>상담 휴지통</h1>
    {rows&&<span className="workspace-count">보관 {rows.length}건{rows.length===500&&' 이상 · 최근 500건 표시'}</span>}</div>
    <section className="admin-panel">{feedback}<Status resource={resource}/>
    {rows?.length===0&&<p>휴지통이 비었습니다.</p>}
    {!!rows?.length&&<div className="table-scroll"><table className="workspace-table">
      <thead><tr>{['접수번호','신청인','서비스','상태','보관 시각','관리'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead>
      <tbody>{rows.map(row=><tr key={row.id}><th scope="row">{row.receipt}</th><td>{row.name}</td><td>{row.service||'—'}</td>
        <td><StatusBadge>{row.status}</StatusBadge></td><td><RecordDate value={row.archived_at}/></td>
        <td><div className="actions"><button className="btn" disabled={busy} onClick={()=>run('lead-restore/'+row.id,'POST',undefined,resource.retry)}>복원</button>
        <ConfirmAction title="상담 영구 삭제" disabled={busy} message={row.receipt+' 상담을 영구 삭제할까요? 삭제 후에는 복구할 수 없습니다.'}
          onConfirm={()=>run('lead-trash/'+row.id,'DELETE',undefined,resource.retry)}>영구 삭제</ConfirmAction></div></td>
      </tr>)}</tbody></table></div>}</section></>;
}

function NoteEditor({row,close,onSaved}) {
  const {run,busy,feedback}=useAction();
  async function save(e){
    e.preventDefault();
    const body=Object.fromEntries(new FormData(e.currentTarget));
    await run('staff-notes'+(row.id?'/'+row.id:''),row.id?'PATCH':'POST',body,onSaved);
  }
  return <Modal title={row.id?'업무 메모 수정':'새 메모 작성'} className="workspace-dialog" onClose={()=>{if(!busy)close();}}>
    <form className="form-panel" onSubmit={save}>
      <label>제목<input name="title" defaultValue={row.title} maxLength={160} required/></label>
      <FormEditor label="내용" name="body" defaultValue={row.body} maxLength={8000}/>
      {feedback}<div className="actions"><button className="btn primary" disabled={busy}>{row.id?'수정 저장':'새 메모 저장'}</button>
      <button type="button" className="btn" disabled={busy} onClick={close}>취소</button></div>
    </form>
  </Modal>;
}

export function StaffNotes() {
  const resource=useResource('/admin/staff-notes'),{run,busy,feedback}=useAction();
  const [editing,setEditing]=useState(null),[trash,setTrash]=useState(false),[query,setQuery]=useState('');
  const rows=resource.data??[],archived=rows.filter(row=>row.deleted_at).length;
  const visible=rows.filter(row=>!!row.deleted_at===trash&&
    [row.title,row.author,plainText(row.body||'')].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <><div className="admin-head"><h1>업무 메모</h1>
    <button className="btn primary" disabled={busy} onClick={()=>setEditing({})}>새 메모 작성</button></div>
    <section className="admin-panel">
      <div className="actions">{[false,true].map(isTrash=><button key={String(isTrash)}
        className={'btn'+(trash===isTrash?' primary':'')} aria-pressed={trash===isTrash}
        onClick={()=>{setTrash(isTrash);setQuery('');}}>{isTrash?'휴지통 '+archived:'메모 '+(rows.length-archived)}</button>)}</div>
      <label>메모 검색<input type="search" value={query} placeholder="제목, 내용 또는 작성자" onChange={e=>setQuery(e.target.value)}/></label>
    </section>
    <Status resource={resource}/>{feedback}
    {resource.data&&!visible.length&&<p>{query?'검색 결과가 없습니다.':trash?'휴지통이 비었습니다.':'등록된 메모가 없습니다.'}</p>}
    <div className="note-grid">{visible.map(row=><article className="admin-panel" key={row.id}>
      <h2>{row.title}</h2><small>{row.author} · <RecordDate value={row.updated_at||row.created_at}/></small>
      <p>{plainText(row.body||'')||'내용 없음'}</p>
      <div className="actions">{trash?<><button className="btn" disabled={busy} onClick={()=>run('staff-notes/'+row.id,'PATCH',{archived:false},resource.retry)}>복원</button>
        <ConfirmAction title="메모 영구 삭제" disabled={busy} message={'‘'+row.title+'’ 메모를 영구 삭제할까요? 삭제 후에는 복구할 수 없습니다.'}
          onConfirm={()=>run('staff-notes/'+row.id,'DELETE',undefined,resource.retry)}>영구 삭제</ConfirmAction></>:
        <><button className="btn" disabled={busy} onClick={()=>setEditing(row)}>수정</button>
        <button className="btn" disabled={busy} onClick={()=>run('staff-notes','POST',{title:row.title.slice(0,154)+' (복사)',body:row.body},resource.retry)}>복제</button>
        <button className="btn" disabled={busy} onClick={()=>run('staff-notes/'+row.id,'PATCH',{archived:true},resource.retry)}>휴지통으로</button></>}
      </div>
    </article>)}</div>
    {editing&&<NoteEditor row={editing} close={()=>setEditing(null)} onSaved={()=>{setEditing(null);setTrash(false);setQuery('');resource.retry();}}/>}
  </>;
}
