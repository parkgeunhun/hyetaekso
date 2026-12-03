import ConfirmAction from './ConfirmAction.jsx';
import {useState} from 'react';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';
import {Status} from '../components/common.jsx';
export default function CatalogHistory({onChanged}) {
  const list=useResource('/admin/catalog-history');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function save(path,body) {
    setBusy(true);setMessage('');
    try{await api('/admin/catalog-history'+path,{method:'POST',body});list.retry();onChanged();setMessage('반영했습니다.');}
    catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  return <><h1>휴대폰 카탈로그 버전</h1><form className="form-panel" onSubmit={e=>{e.preventDefault();void save('',Object.fromEntries(new FormData(e.currentTarget)));}}>
    <label>버전 이름<input name="title" maxLength={160} required/></label><button className="btn" disabled={busy}>현재 버전 저장</button>
  </form>{message&&<p role="status">{message}</p>}<Status resource={list}/>
    <ul>{list.data?.map(row=><li key={row.id}><strong>{row.title}</strong> · {row.actor} · {new Date(Number(row.created_at)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}
      <div className="actions"><a className="btn" href={'/api/admin/catalog-history/'+row.id} download>JSON 내려받기</a>
      <ConfirmAction title="카탈로그 버전 복원" className="btn" disabled={busy} message={'현재 상품·요금제·지원금 전체를 ‘'+row.title+'’ 버전으로 복원할까요? 현재 버전도 먼저 저장됩니다.'} onConfirm={()=>save('/'+row.id,{confirm:row.id})}>이 버전 복원</ConfirmAction></div></li>)}</ul></>;
}
