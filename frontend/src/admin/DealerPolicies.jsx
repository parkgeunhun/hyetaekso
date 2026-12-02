import {useRef,useState} from 'react';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';
import {Status} from '../components/common.jsx';
import {offerTitle} from '../../../shared/offer-editor.js';
const localTime=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,16);
export default function DealerPolicies({offers=[]}) {
  const [query,setQuery]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const history=useResource('/admin/dealer-policies?q='+encodeURIComponent(query));
  const pending=useRef(null);
  async function save(event){
    event.preventDefault();const form=event.currentTarget,data=Object.fromEntries(new FormData(form));
    const values={...data,effectiveAt:Date.parse(data.effectiveAt+':00+09:00')};
    const signature=JSON.stringify(values);
    if(pending.current?.signature!==signature)pending.current={signature,id:crypto.randomUUID()};
    setBusy(true);setMessage('');
    try{await api('/admin/dealer-policies',{method:'POST',body:{...values,requestId:pending.current.id}});pending.current=null;history.retry();setMessage('거래처 정책을 기록했습니다.');}
    catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  return <><h1>거래처 정책</h1><p>거래처에서 전달한 판매 이익을 기록합니다. 이 금액은 관리자만 열람할 수 있습니다.</p>
    <form className="form-panel" onSubmit={save}>
      <label>거래처<input name="partner" maxLength={100} required/></label>
      <label>적용 조건<select name="offerId" defaultValue="" required><option value="" disabled>기기·요금제 선택</option>{offers.map(row=><option key={row.id} value={row.id}>{offerTitle(row)}</option>)}</select></label>
      <label>판매 정책 금액(원)<input type="number" name="amount" step="1" min="-999999999" max="999999999" required/></label>
      <label>적용 시각(한국시간)<input type="datetime-local" name="effectiveAt" required defaultValue={localTime()}/></label>
      <label>메모<input name="memo" maxLength={500}/></label><button className="btn primary" disabled={busy}>정책 기록</button>{message&&<p role="status">{message}</p>}
    </form><section className="admin-panel"><h2>정책 변경 이력</h2><label>거래처·가격 조건 검색<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label><Status resource={history}/>
      <ul>{history.data?.map(row=><li key={row.id}><strong>{row.partner} · {Number(row.amount).toLocaleString('ko-KR')}원</strong><p>{row.label} · {new Date(Number(row.effective_at)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} · {row.author}</p>{row.memo&&<p>{row.memo}</p>}</li>)}</ul>
    </section></>;
}
