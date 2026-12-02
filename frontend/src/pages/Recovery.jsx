import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {api} from '../services/api.js';
import {Section} from '../components/common.jsx';

export function Recovery({staff=false,confirm=false}) {
  const [params]=useState(()=>new URLSearchParams(typeof window==='undefined'?'':window.location.hash.slice(1)));
  const [done,setDone]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const reset=!confirm||['admin-reset','member-reset'].includes(params.get('purpose'));
  useEffect(()=>{if(confirm&&location.hash)window.history.replaceState(null,'',window.location.pathname);},[confirm]);
  async function submit(e){e.preventDefault();setBusy(true);
    try{const body=Object.fromEntries(new FormData(e.currentTarget));if(confirm)body.token=params.get('token');
      const res=await api('/recovery/'+(confirm?'confirm':staff?'admin-reset':'member-reset'),{method:'POST',body});setDone(true);setMessage(res.message);}
    catch(e){setMessage(e.message);}finally{setBusy(false);}}
  return <Section title={confirm?'계정 변경 확인':staff?'관리자 비밀번호 찾기':'회원 비밀번호 찾기'} className="narrow"><form className="form-panel" onSubmit={submit}>
    {!done&&<>{confirm?(reset&&<label>새 비밀번호<input type="password" autoComplete="new-password" name="password" minLength={10} maxLength={128} required/></label>):
      <label>{staff?'관리자 아이디':'가입 이메일'}<input type={staff?'text':'email'} name={staff?'username':'email'} required/></label>}
      <button className="btn primary" disabled={busy}>{confirm?'변경 확인':'확인 메일 요청'}</button></>}
    {message&&<p role="status">{message}</p>}<Link to={staff||params.get('purpose')==='admin-reset'?'/admin':'/login'}>로그인으로</Link>
  </form></Section>;
}
