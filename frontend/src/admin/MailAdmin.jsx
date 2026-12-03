import ConfirmAction from './ConfirmAction.jsx';
import {FormEditor} from './DocumentEditor.jsx';
import {FormattedText} from '../components/RichText.jsx';
import {useRef,useState} from 'react';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';
import {Status} from '../components/common.jsx';

export function LeadMail({id,recipient}) {
  const [msg,setMsg]=useState(''),[busy,setBusy]=useState(false);const retry=useRef(null);
  async function submit(e){e.preventDefault();const form=e.currentTarget,fields=Object.fromEntries(new FormData(form)),signature=JSON.stringify(fields);
    if(retry.current?.signature!==signature)retry.current={signature,id:crypto.randomUUID()};
    setBusy(true);try{await api('/admin/mail-send/'+id,{method:'POST',body:{...fields,requestId:retry.current.id}});setMsg('발송했습니다.');form.reset();retry.current=null;}
    catch(e){setMsg(e.message);}finally{setBusy(false);}}
  return <details><summary>고객에게 이메일 보내기</summary><form className="form-panel" onSubmit={submit}><p>받는 주소 {recipient}</p>
    <label>메일 제목<input name="subject" maxLength={200} required/></label><FormEditor label="메일 본문" name="body" required maxLength={8000}/>
    <button className="btn" disabled={busy}>이메일 발송</button>{msg&&<p role="status">{msg}</p>}</form></details>;
}
export function MailAdmin() {
  const config=useResource('/admin/mail-settings'),history=useResource('/admin/mail-history');
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function run(path,method,body){setBusy(true);setMessage('');try{await api('/admin/'+path,{method,body});config.retry();history.retry();setMessage('반영했습니다.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  return <><h1>이메일 설정 및 발송 기록</h1><Status resource={config}/>{config.data&&<form className="form-panel" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void run('mail-settings','PUT',Object.fromEntries(new FormData(form)));form.elements.password.value='';}}>
    <h2>SMTP 발신 설정</h2>{!config.data.canSend&&<p>현재 실행 환경에 발송 서비스 연결이 필요합니다.</p>}
    <label>서버<input name="host" defaultValue={config.data.host} required/></label><label>포트<select name="port" defaultValue={config.data.port}><option>587</option><option>465</option></select></label>
    <label>사용자<input name="user" defaultValue={config.data.user} autoComplete="off"/></label><label>SMTP 비밀번호<input name="password" type="password" autoComplete="new-password" placeholder={config.data.hasPassword?'저장된 비밀번호 유지':''}/></label>
    <label>발신 이메일<input name="from" type="email" defaultValue={config.data.from} required/></label><button className="btn" disabled={busy}>발신 설정 저장</button></form>}
    <button type="button" className="btn" disabled={busy} onClick={()=>run('mail-settings/test','POST',{})}>복구 이메일로 테스트 발송</button>
    {message&&<p role="status">{message}</p>}<h2>발송 기록</h2><Status resource={history}/>
    {history.data?.map(row=><details key={row.id}><summary>{row.deleted_at?'[휴지통] ':''}{row.subject} · {row.recipient} · {({sent:'발송 완료',sending:'확인 중',failed:'실패'})[row.state]}</summary>
      <FormattedText text={row.body}/><p>{row.actor} · {new Date(Number(row.created_at)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</p>
      <button className="btn" disabled={busy} onClick={()=>run('mail-history/'+row.id,'PATCH',{archived:!row.deleted_at})}>{row.deleted_at?'복원':'휴지통으로'}</button>
      {row.deleted_at&&<ConfirmAction title="발송 기록 삭제" disabled={busy} message="발송 기록을 영구 삭제할까요? 삭제 후에는 복구할 수 없습니다." onConfirm={()=>run('mail-history/'+row.id,'DELETE')}>영구 삭제</ConfirmAction>}</details>)}</>;
}
export function StaffAccount() {
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e,path){e.preventDefault();const form=e.currentTarget;setBusy(true);
    try{const r=await api('/admin/'+path,{method:'POST',body:Object.fromEntries(new FormData(form))});form.reset();setMessage(r.message||'변경했습니다.');if(path==='staff-password'&&!r.confirmEmail)window.location.assign('/admin');}
    catch(e){setMessage(e.message);}finally{setBusy(false);}}
  return <><h1>관리자 계정</h1><form className="form-panel" onSubmit={e=>submit(e,'staff-email')}><h2>복구 이메일 확인</h2>
    <label>복구 이메일<input name="email" type="email" required/></label><label>현재 비밀번호<input name="password" type="password" autoComplete="current-password" required/></label><button className="btn" disabled={busy}>확인 메일 보내기</button></form>
    <form className="form-panel" onSubmit={e=>submit(e,'staff-password')}><h2>비밀번호 변경</h2><label>현재 비밀번호<input name="currentPassword" type="password" autoComplete="current-password" required/></label><label>새 비밀번호<input name="newPassword" type="password" minLength={10} maxLength={128} autoComplete="new-password" required/></label><button className="btn" disabled={busy}>변경 후 다시 로그인</button></form>
    {message&&<p role="status">{message}</p>}</>;
}
