import {useRef,useState} from 'react';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';
import {Status} from '../components/common.jsx';
import {offerTitle} from '../../../shared/offer-editor.js';

const localTime=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,16);
const newEntry=(partner='',offerId='')=>({partner,offerId,amount:'',effectiveAt:localTime(),memo:''});

function matchesOffer(row,query) {
  const label=(offerTitle(row)+' '+row.id).toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(word=>label.includes(word));
}

export default function DealerPolicies({offers=[]}) {
  const [draft,setDraft]=useState(()=>newEntry()),[offerSearch,setOfferSearch]=useState('');
  const [query,setQuery]=useState(''),[busy,setBusy]=useState(false),[result,setResult]=useState(null);
  const history=useResource('/admin/dealer-policies?q='+encodeURIComponent(query));
  const pending=useRef(null),amountInput=useRef(null);
  const matching=offers.filter(row=>matchesOffer(row,offerSearch));
  const offerIds=new Set(offers.map(row=>row.id));

  function update(key,value) {
    setResult(null);
    setDraft(current=>({...current,[key]:value}));
  }
  function findOffer(value) {
    setOfferSearch(value);
    if(draft.offerId&&!offers.some(row=>row.id===draft.offerId&&matchesOffer(row,value)))update('offerId','');
  }
  function reuse(row) {
    if(busy||!offerIds.has(row.offer_id))return;
    setOfferSearch('');setResult(null);
    setDraft(newEntry(row.partner,row.offer_id));
    amountInput.current?.focus();
  }
  async function save(event) {
    event.preventDefault();
    if(busy)return;
    const values={...draft,effectiveAt:Date.parse(draft.effectiveAt+':00+09:00')};
    const signature=JSON.stringify(values);
    if(pending.current?.signature!==signature)pending.current={signature,id:crypto.randomUUID()};
    setBusy(true);setResult(null);
    try {
      await api('/admin/dealer-policies',{method:'POST',body:{...values,requestId:pending.current.id}});
      pending.current=null;history.retry();
      setDraft(newEntry(draft.partner,draft.offerId));
      setResult({message:'거래처 정책을 기록했습니다.'});
    } catch(error) {setResult({message:error.message,error:true});}
    finally {setBusy(false);}
  }
  return <><h1>거래처 정책</h1><p>거래처에서 전달한 판매 이익을 기록합니다. 이 금액은 관리자만 열람할 수 있습니다.</p>
    <form className="form-panel" onSubmit={save}>
      <fieldset className="editor-fieldset" disabled={busy}><legend>새 정책</legend>
        <label>거래처<input name="partner" maxLength={100} required value={draft.partner} onChange={e=>update('partner',e.target.value)}/></label>
        <label>가격 조건 찾기<input type="search" placeholder="모델명, 통신사, 요금제" value={offerSearch} onChange={e=>findOffer(e.target.value)}/></label>
        <label>적용 조건<select name="offerId" aria-label="적용 조건" value={draft.offerId} onChange={e=>update('offerId',e.target.value)} required>
          <option value="" disabled>기기·요금제 선택</option>{matching.map(row=><option key={row.id} value={row.id}>{offerTitle(row)}</option>)}
        </select></label>
        {offerSearch&&<small role="status">{matching.length?'일치하는 가격 조건 '+matching.length+'개':'일치하는 가격 조건이 없습니다.'}</small>}
        <label>판매 정책 금액(원)<input ref={amountInput} type="number" name="amount" step="1" min="-999999999" max="999999999" required value={draft.amount} onChange={e=>update('amount',e.target.value)}/></label>
        <label>적용 시각(한국시간)<input type="datetime-local" name="effectiveAt" required value={draft.effectiveAt} onChange={e=>update('effectiveAt',e.target.value)}/></label>
        <label>메모<input name="memo" maxLength={500} value={draft.memo} onChange={e=>update('memo',e.target.value)}/></label>
        <button className="btn primary" disabled={!draft.offerId||draft.amount===''}>{busy?'기록 중…':'정책 기록'}</button>
      </fieldset>
      {result&&<p role={result.error?'alert':'status'}>{result.message}</p>}
    </form>
    <section className="admin-panel"><h2>정책 변경 이력</h2>
      <label>거래처·가격 조건 검색<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <Status resource={history}/>
      {history.data&&!history.data.length&&<p>{query?'일치하는 정책 기록이 없습니다.':'아직 기록된 정책이 없습니다.'}</p>}
      <ul className="policy-history">{history.data?.map(row=><li key={row.id}>
        <strong>{row.partner} · {Number(row.amount).toLocaleString('ko-KR')}원</strong>
        <p>{row.label} · {new Date(Number(row.effective_at)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} · {row.author}</p>{row.memo&&<p>{row.memo}</p>}
        <button type="button" className="btn" disabled={busy||!offerIds.has(row.offer_id)} onClick={()=>reuse(row)}>이 조건으로 새 정책</button>
      </li>)}</ul>
    </section></>;
}
