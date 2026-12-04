import './account-entry.css';
import {ArrowRight,UserRound,Mail,KeyRound,LogIn,UserRoundPlus,ClipboardList} from 'lucide-react';
import {RecordDate,StatusBadge} from '../components/RecordUI.jsx';
import {FormattedText} from '../components/RichText.jsx';
import {plainText} from '../../../shared/rich-document.js';
import {useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';
import {downloadReceipt} from '../services/receipt.js';
import {Section,Status} from '../components/common.jsx';

export function MemberAuth({register=false}) {
  const navigate=useNavigate();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(event) {
    event.preventDefault();
    const data=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);setError('');
    try {
      await api('/members/'+(register?'register':'login'),{method:'POST',body:{...data,consent:data.consent==='on'}});
      navigate('/account',{replace:true});
    } catch(e){setError(e.message);} finally {setBusy(false);}
  }
  return <Section title={register?'회원가입':'회원 로그인'} className="narrow">
    <form className="form-panel" onSubmit={submit}>
      <label>이메일<input type="email" name="email" maxLength={254} autoComplete="username" required/></label>
      <label>비밀번호<input type="password" name="password" minLength={register?10:1} maxLength={128} autoComplete={register?'new-password':'current-password'} required/></label>
      {register&&<>
        <label>이름<input name="name" maxLength={80} autoComplete="name" required/></label>
        <label>휴대폰 번호<input type="tel" name="phone" maxLength={20} autoComplete="tel" required/></label>
        <label className="checkbox"><input type="checkbox" name="consent" required/><span><Link to="/privacy" target="_blank">개인정보처리방침</Link>을 확인하고 회원 정보 수집에 동의합니다.</span></label>
      </>}
      {error&&<p role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{register?'회원가입':'로그인'}</button>
      <Link to={register?'/login':'/register'}>{register?'기존 계정으로 로그인':'회원가입'}</Link>
      <Link to="/lookup">비회원 상담 조회</Link>{!register&&<Link to="/forgot-password">비밀번호 찾기</Link>}
    </form>
  </Section>;
}
export function ReceiptDocument({row}) {
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function download(){setError('');setBusy(true);try{await downloadReceipt(row);}catch(e){setError(e.message);}finally{setBusy(false);}}
  let quote={};try{quote=JSON.parse(row.quote||'{}');}catch{}
  return <article className="receipt-document">
    <h2>혜택소 상담 신청서</h2><div className="record-heading"><span>신청번호 {row.receipt}</span><StatusBadge>{row.status}</StatusBadge></div>
    <dl>{[['접수 시각',new Date(Number(row.created_at)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})],
      ['상담 유형',row.service],['신청인',row.name],['연락처',row.phone],['이메일',row.email],['신청 내용',plainText(row.details)],['접수 당시 견적',quote.summary||quote.product]]
      .filter(([,value])=>value).map(([label,value])=><div key={label}><dt>{label}</dt><dd style={{whiteSpace:'pre-wrap'}}>{value}</dd></div>)}</dl>
    <button type="button" className="btn" disabled={busy} onClick={download}>신청서 PDF 내려받기</button>
    {error&&<p role="alert">{error}</p>}
  </article>;
}
export function ApplicationPage() {
  const {receipt}=useParams();
  const resource=useResource('/applications/'+encodeURIComponent(receipt));
  return <Section title="신청 상세" className="narrow"><Status resource={resource}/>{resource.data&&<ReceiptDocument row={resource.data}/>}
    {resource.error?.status===401&&<Link to="/login">회원 로그인</Link>} <div className="actions"><Link className="btn" to="/lookup">상담 조회</Link><Link className="btn" to="/account">내 계정</Link></div></Section>;
}
const accountActions=[
  ['/login','회원 로그인','내 신청 내역과 받은 메시지를 확인하세요.',LogIn],
  ['/register','회원가입','회원으로 가입하고 상담 내역을 한곳에서 관리하세요.',UserRoundPlus],
  ['/lookup','비회원 상담 조회','신청번호와 연락처로 진행 상황을 확인하세요.',ClipboardList]
];

function AccountEntry() {
  return <nav className="account-entry" aria-label="계정 및 상담 조회">
    {accountActions.map(([path,label,description,Icon])=><Link to={path} key={path} aria-label={label}>
      <span className="account-entry-icon"><Icon size={22} aria-hidden="true"/></span>
      <span><strong>{label}</strong><small>{description}</small></span>
      <ArrowRight size={18} aria-hidden="true"/>
    </Link>)}
  </nav>;
}

export function MemberAccount() {
  const session=useResource('/members/session');
  const profile=session.data?.member;
  const member=!session.error&&profile?.email?profile:null;
  const apps=useResource(member?'/members/applications':null),messages=useResource(member?'/members/messages':null);
  const [feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false);
  async function act(path,method,body,success) {
    setBusy(true);setFeedback('');
    try{await api('/members/'+path,{method,body});setFeedback(success);session.retry();messages.retry();return true;}
    catch(e){setFeedback(e.message);return false;}finally{setBusy(false);}
  }
  return <Section title="내 계정" className="narrow account-page" reveal={false}>
    {session.loading&&<p role="status" className="message">로그인 정보를 확인하고 있습니다.</p>}
    {session.error&&<div role="alert" className="message error">로그인 정보를 확인하지 못했습니다. <button className="btn" type="button" onClick={session.retry}>다시 시도</button></div>}
    {feedback&&<p role="status">{feedback}</p>}
    {!session.loading&&!member&&<AccountEntry/>}
    {member&&<>
      <div className="account-profile"><div><strong>{member.name} 님</strong><span>{member.email}</span></div><button className="btn" disabled={busy} onClick={()=>act('logout','POST',undefined,'로그아웃했습니다.')}>로그아웃</button></div>
      <section><h2>내 신청 내역</h2><Status resource={apps}/>{apps.data?.length===0&&<p>계정으로 접수한 상담이 없습니다.</p>}
        <div className="request-cards">{apps.data?.map(row=><Link key={row.receipt} to={'/application/'+encodeURIComponent(row.receipt)}>
          <div><div className="record-heading"><strong>{row.service}</strong><StatusBadge>{row.status}</StatusBadge></div>
          <span>신청번호 {row.receipt}</span><RecordDate value={row.created_at}/></div>
          <b>신청서 보기 <ArrowRight size={16} aria-hidden="true"/></b>
        </Link>)}</div></section>
      <section className="account-group"><h2>받은 메시지</h2><Status resource={messages}/>{messages.data?.length===0&&<p>받은 메시지가 없습니다.</p>}
        {messages.data?.map(msg=><details key={msg.id} onToggle={event=>{if(event.currentTarget.open&&!msg.read_at)void api('/members/messages/'+msg.id,{method:'PATCH'}).then(()=>messages.retry()).catch(e=>setFeedback(e.message));}}>
          <summary>{msg.subject} {!msg.read_at&&<StatusBadge>새 메시지</StatusBadge>}</summary><RecordDate value={msg.created_at}/><FormattedText text={msg.body}/></details>)}</section>
      <section className="account-group"><h2>계정 설정</h2><details name="account-settings"><summary><UserRound size={18} aria-hidden="true"/>회원 정보 수정</summary><form className="form-panel" onSubmit={e=>{e.preventDefault();void act('profile','PATCH',Object.fromEntries(new FormData(e.currentTarget)),'회원 정보를 저장했습니다.');}}>
        <label>이름<input name="name" defaultValue={member.name} required maxLength={80}/></label><label>휴대폰 번호<input name="phone" type="tel" defaultValue={member.phone} required/></label><button className="btn" disabled={busy}>정보 저장</button></form></details>
      <details name="account-settings"><summary><Mail size={18} aria-hidden="true"/>이메일 변경</summary><form className="form-panel" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await act('email','POST',Object.fromEntries(new FormData(form)),'새 주소에서 확인 메일을 열어 주세요.'))form.reset();}}>
        <label>새 이메일<input name="email" type="email" required/></label><label>현재 비밀번호<input name="password" type="password" autoComplete="current-password" required/></label><button className="btn" disabled={busy}>이메일 확인</button></form></details>
      <details name="account-settings"><summary><KeyRound size={18} aria-hidden="true"/>비밀번호 변경</summary><form className="form-panel" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await act('password','POST',Object.fromEntries(new FormData(form)),'비밀번호를 변경했습니다.'))form.reset();}}>
        <label>현재 비밀번호<input name="currentPassword" type="password" autoComplete="current-password" required/></label><label>새 비밀번호<input name="newPassword" type="password" minLength={10} maxLength={128} autoComplete="new-password" required/></label>
        <button className="btn" disabled={busy}>비밀번호 변경</button></form></details></section>
    </>}</Section>;
}
