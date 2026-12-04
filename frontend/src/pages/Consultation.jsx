import {ConsultationLink} from '../components/ConsultationLink.jsx';
import {RecordDate,StatusBadge,firstLine} from '../components/RecordUI.jsx';
import { useRef,useState } from 'react';
import { Link,useLocation,useSearchParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useSite } from '../layouts/SiteLayout.jsx';
import { serviceTypes } from './content.js';
import { Breadcrumb,Section } from '../components/common.jsx';
import { RichText, FormattedText } from '../components/RichText.jsx';
import { kakaoChannel } from '../components/SocialChannels.jsx';
import { won } from '../services/money.js';
import { consultationEmailNotice,contactTimes,serviceInquiry } from '../../../shared/consultation.js';

// Keep customer notes when the linked offer refreshes or the service changes.
function inquiryDraft(draft,template) {
  if(!draft)return template;
  const {text,original}=draft;
  if(original===template||!original)return text;
  if(text.includes(original))return text.replace(original,()=>template).replace(/^\n+/,'');
  const originalLines=new Set(original.split('\n'));
  const updates=new Map(template.split('\n').map(line=>[line.split(' : ')[0],line]));
  return text.split('\n').map(line=>originalLines.has(line)?updates.get(line.split(' : ')[0]):line)
    .filter(line=>line!==undefined).join('\n');
}

function Remaining({name,label}) {
  const [value,setValue]=useState('');
  return <div className="filters"><label>{label}<select aria-label={label} name={name} value={value} onChange={e=>setValue(e.target.value)}><option value="">선택 안 함</option><option value="no">없음</option><option value="yes">있음</option></select></label>{value==='yes'&&<label>{label} 금액 (선택)<input type="number" min="1" max="100000000" name={name+'Amount'}/></label>}</div>;
}
function ContactChoices({label,name,choices}) {
  return <fieldset className="contact-choices"><legend>{label}</legend>
    <div>{choices.map(([value,title],i)=><label key={value}>
      <input type="radio" name={name} value={value} defaultChecked={i===0}/>
      <span>{title}</span>
    </label>)}</div>
  </fieldset>;
}

// Preserve the API's ISO date format and let the server validate calendar dates.
function birthDate(value) {
  if(!value)return '';
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const date=value.slice(0,2)+'-'+value.slice(2,4)+'-'+value.slice(4);
  return ('20'+date>today?'19':'20')+date;
}
function RequestComplete({result,onRestart}) {
  const {settings}=useSite();
  const [copyMessage,setCopyMessage]=useState('');
  const receipt=useRef(null);
  async function copyReceipt() {
    try {
      await navigator.clipboard.writeText(result.receipt);
      setCopyMessage('접수번호를 복사했습니다.');
    } catch {
      const range=document.createRange();
      range.selectNodeContents(receipt.current);
      const selection=window.getSelection();
      selection.removeAllRanges();selection.addRange(range);
      setCopyMessage('선택된 접수번호를 직접 복사해 주세요.');
    }
  }
  return <div className="form-panel success" role="status"><FormattedText as="h2" text={result.message}/>
    <p>신청번호 <strong ref={receipt}>{result.receipt}</strong></p>
    <p>추가 문의가 있으시면 접수번호를 알려 주세요. 신청하신 내용을 이어서 안내해 드릴게요.</p>
    <div className="actions"><a className="btn primary" href={kakaoChannel} target="_blank" rel="noopener noreferrer">카카오톡으로 다시 문의</a>
      {settings.phone&&<a className="btn" href={'tel:'+settings.phone.replace(/[^+\d]/g,'')}>대표번호 {settings.phone}</a>}
    </div>
    <div className="actions"><button className="btn" type="button" onClick={copyReceipt}>접수번호 복사</button>
      <Link className="btn" to="/lookup" state={{receipt:result.receipt}}>신청 내역 조회</Link>
      <Link className="btn" to={'/application/'+encodeURIComponent(result.receipt)}>신청서·PDF 보기</Link>
      <Link className="btn" to="/phones">다른 휴대폰 둘러보기</Link>
      <button type="button" className="btn" onClick={onRestart}>새 상담 신청</button></div>
    {copyMessage&&<small>{copyMessage}</small>}
  </div>;
}

/**
 * @param {Partial<import('../../../shared/consultation.js').PhoneConsultation> & {
 *   initialService?: string, quoteUnavailable?: boolean, onClearQuote?: () => void,
 *   onBusyChange?: (busy: boolean) => void
 * }} props
 */
export function ConsultationForm({initialService,detail='',quoteInput,summary,quoteUnavailable=false,onQuoteChanged,onClearQuote,onBusyChange}) {
  const {settings}=useSite();
  const [selectedService,setService]=useState(serviceTypes.includes(initialService)?initialService:'고객문의');
  const [editedDetails,setDetails]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(null),[result,setResult]=useState(null);
  const service=quoteInput?'휴대폰':selectedService;
  const template=detail&&(quoteInput||service===initialService||(!initialService&&service==='고객문의'))
    ?detail:service&&service!=='휴대폰'&&service!=='고객문의'?serviceInquiry(service):'';
  const details=inquiryDraft(editedDetails,template);
  const key=useRef(null);
  const [conflict,setConflict]=useState(null);
  const stale=conflict!==null&&(quoteUnavailable||conflict===(quoteInput?.version??''));
  function restart() {
    key.current=null;setError(null);setResult(null);setConflict(null);setDetails(null);
    setService(serviceTypes.includes(initialService)?initialService:'고객문의');
  }
  async function submit(event) {
    event.preventDefault();
    if(!settings.intake||busy||stale||quoteUnavailable)return;
    setBusy(true);onBusyChange?.(true);setError(null);
    try {
      key.current??=crypto.randomUUID();
      const {contactMethod,contactTime,birth,...values}=Object.fromEntries(new FormData(event.currentTarget));
      values.details=('[희망 연락: '+contactMethod+' / '+contactTime+']\n'+values.details).trimEnd();
      if(birth)values.birth=birthDate(birth);
      setResult(await api('/consultations',{method:'POST',body:{...values,...quoteInput,service,requestKey:key.current,consent:values.consent==='on'}}));
    } catch(error) {
      if(error.code==='quote_changed')setConflict(quoteInput?.version??'');
      else setError(error);
    }
    finally {setBusy(false);onBusyChange?.(false);}
  }
  if(result)return <RequestComplete result={result} onRestart={restart}/>;
  return <form className="consultation-form" onSubmit={submit}>
    <p className="consultation-intro">상담만 받아도 무료이며, 가입을 강요하지 않아요. 평일 기준 평균 30분 내 안내해 드립니다.</p>
    {summary&&<section className="request-quote" aria-label="선택한 휴대폰 견적">
      <h3>{summary.model}</h3>
      {[summary.storage,summary.carrier,summary.plan].some(Boolean)&&<p>{[summary.storage,summary.carrier,summary.plan].filter(Boolean).join(' · ')}</p>}
      <p>월 예상 납부액 <b>{summary.configured?won(summary.monthly):'조건 선택 전'}</b></p>
      {summary.pending&&<small>공통지원금 확인 전 금액입니다.</small>}
      {onClearQuote&&<button type="button" className="btn" disabled={busy} onClick={()=>{
        key.current=null;setError(null);setConflict(null);setService('휴대폰');onClearQuote();
      }}>견적 조건 초기화</button>}
    </section>}
    <label>이름<input name="name" autoComplete="name" placeholder="홍길동" required minLength={quoteInput?2:undefined} maxLength={quoteInput?40:80}/></label>
    <label>연락처<input name="phone" type="tel" autoComplete="tel" placeholder="010-1234-5678" required maxLength={20}/></label>
    <ContactChoices name="contactMethod" label="희망 연락 방식" choices={[
      ['카카오톡·문자','카카오톡·문자로 먼저 받기 (추천)'],['전화','전화 상담 괜찮아요']]}/>
    <ContactChoices name="contactTime" label="희망 연락 시간대 (선택)" choices={contactTimes}/>
    <label>이메일 (선택)<input name="email" type="email" autoComplete="email" placeholder="hong@email.com" maxLength={254}/>
      <small>{consultationEmailNotice}</small></label>
    <label>상담 유형<select aria-label="상담 유형" required disabled={Boolean(quoteInput)} value={service} onChange={e=>setService(e.target.value)}>
      <option value="" disabled>선택해 주세요</option>{serviceTypes.map(type=><option key={type}>{type}</option>)}
    </select></label>
    <label>문의 내용<textarea name="details" aria-label="문의 내용" rows={Math.max(3,Math.min(18,details.split('\n').length+1))} maxLength={2976} placeholder="내용을 적어 주세요."
      value={details} onChange={e=>setDetails({text:e.target.value,original:template})}/></label>
    {quoteInput&&<div className="consultation-phone-fields">
      {!quoteInput.offerId&&<FormattedText className="message" text={settings.help_text}/>}
      <details className="quote-extras"><summary>더 정확한 견적을 원하시면 알려주세요 (선택)</summary>
      <label>생년월일<input name="birth" type="text" inputMode="numeric" placeholder="예: 920514" maxLength={6} pattern="[0-9]{6}" title="생년월일을 숫자 6자리로 입력해 주세요."/></label>
      <Remaining name="penalty" label="남은 위약금"/><Remaining name="balance" label="남은 할부금"/></details>
    </div>}
    <details className="consultation-consent"><summary>개인정보 수집 동의서 보기</summary>
      <RichText text={settings.consent} minHeading={3}/><RichText text={settings.privacy} minHeading={3}/>
      <a href="/privacy" target="_blank" rel="noreferrer">개인정보처리방침 새 창에서 열기</a>
    </details>
    <label className="checkbox"><input name="consent" type="checkbox" required/>{settings.consent_label||'개인정보 수집·이용에 동의합니다.'}</label>
    {error&&<p role="alert" className="message error">{error.message}</p>}
    {stale&&<p role="alert" className="message">최신 가격 정책이 반영되어 견적이 변경되었습니다. 금액을 다시 확인한 뒤 신청해 주세요.</p>}
    {quoteUnavailable&&<p role="status" className="message">선택한 가격 조건을 확인할 수 없습니다. 다시 조회하거나 상품에서 조건을 선택해 주세요.</p>}
    {(stale||quoteUnavailable)&&onQuoteChanged&&<button type="button" className="btn" onClick={onQuoteChanged}>상품 정보 다시 불러오기</button>}
    {conflict!==null&&!stale&&!quoteUnavailable&&<p role="status" className="message">최신 견적을 반영했습니다. 변경된 월 예상 납부액을 확인하고 신청해 주세요.</p>}
    {!settings.intake&&<p className="message" role="status">현재 온라인 상담 접수를 준비하고 있습니다.</p>}
    <button type="submit" className="btn primary consultation-submit" disabled={busy||!settings.intake||stale||quoteUnavailable}>{busy?'접수 중…':'무료 견적·혜택 안내받기'}</button>
  </form>;
}
export function Consultation() {
  const [query]=useSearchParams(),kind=query.get('service');
  return <><Breadcrumb title="상담 신청"/><Section title="상담 신청" className="narrow">
    <div className="form-panel consultation-page"><ConsultationForm key={query.toString()} initialService={kind} detail={(query.get('detail')||'').slice(0,2976)}/></div>
  </Section></>;
}
function LookupResult({row}){
  const summary=firstLine(row.summary||row.details);
  const guidance={
    '접수완료':'신청이 접수됐습니다. 담당자가 내용을 확인한 뒤 연락드릴게요.',
    '상담중':'담당자가 상담을 진행하고 있습니다. 궁금한 점은 아래에서 추가로 문의해 주세요.',
    '상담완료':'상담이 완료됐습니다. 더 필요한 내용이 있다면 언제든 다시 문의해 주세요.',
    '취소':'취소된 신청입니다. 상담이 필요하시면 새로 신청해 주세요.'
  };
  return <article className="lookup-card" role="status">
    <div className="record-heading"><h3>{row.service} 상담</h3><StatusBadge>{row.status}</StatusBadge></div>
    <p>{guidance[row.status]||'접수된 신청의 현재 진행 상태입니다. 자세한 내용은 고객센터에 문의해 주세요.'}</p>
    <dl className="record-facts">
      <div><dt>접수번호</dt><dd>{row.receipt}</dd></div>
      {row.created_at&&<div><dt>접수 시각</dt><dd><RecordDate value={row.created_at}/></dd></div>}
      {summary&&<div><dt>신청 요약</dt><dd>{summary}</dd></div>}
    </dl>
    <div className="actions"><ConsultationLink className="btn primary" service={row.service}>추가 문의하기</ConsultationLink>
      <Link to="/support" className="btn">고객센터 안내</Link></div>
  </article>;
}

export function Lookup() {
  const {state}=useLocation();
  const [result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e) {
    e.preventDefault();setBusy(true);setError('');setResult(null);
    try {setResult(await api('/consultations/lookup',{method:'POST',body:Object.fromEntries(new FormData(e.currentTarget))}));}catch(error){setError(error.message);}finally{setBusy(false);}
  }
  return <><Breadcrumb title="상담 신청 내역 조회"/><Section title="상담 신청 내역 조회" className="narrow lookup-page" description="상담을 신청할 때 받은 신청번호와 휴대폰 번호를 입력해 주세요."><form className="form-panel" onSubmit={submit} onChange={()=>{setResult(null);setError('');}}><label>신청번호<input name="receipt" placeholder="신청번호 입력" defaultValue={state?.receipt??''} required maxLength="64"/></label><label>신청 당시 휴대폰 번호<input name="phone" type="tel" autoComplete="tel" placeholder="010-1234-5678" required maxLength="20"/></label><button className="btn primary" disabled={busy}>조회</button>{error&&<p role="alert" className="error message">{error}</p>}</form>{result&&<LookupResult row={result}/>}</Section></>;
}
