import {useState} from 'react';
import {useResource} from '../hooks/data.js';
import {api} from '../services/api.js';
import {Status} from '../components/common.jsx';

export default function ServiceModels({kind}) {
  const query='?kind='+kind,path='/admin/service-models';
  const resource=useResource(path+query);
  const [editing,setEditing]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[find,setFind]=useState('');
  const title=kind==='mobility'?'차량 목록':'렌탈 모델 목록';
  async function change(endpoint,method,body,info) {
    setBusy(true);setMessage('');
    try {
      const result=await api(path+endpoint+query,{method,body});
      setEditing(null);resource.retry();setMessage(typeof info==='function'?info(result):info);
    }catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  function submit(e){
    e.preventDefault();
    change(editing.id?'/'+editing.id:'',editing.id?'PUT':'POST',Object.fromEntries(new FormData(e.currentTarget)),'저장했습니다.');
  }
  return <><h1>{title}</h1><div className="actions">
    <button type="button" className="btn primary" disabled={busy} onClick={()=>setEditing({status:'draft'})}>새 항목</button>
    <button type="button" className="btn" disabled={busy} onClick={()=>change('/import','POST',{},({count})=>count+'개 모델을 초안으로 가져왔습니다.')}>기존 모델을 초안으로 가져오기</button>
  </div>{editing&&<form className="form-panel" key={editing.id||'new'} onSubmit={submit}>
    <label>제조사<input name="manufacturer" required maxLength={80} defaultValue={editing.manufacturer}/></label>
    <label>모델명<input name="model" required={kind==='rental'} maxLength={100} defaultValue={editing.model}/></label>
    <label>분류<input name="category" maxLength={100} defaultValue={editing.category}/></label>
    <label>태그 (쉼표로 구분)<input name="tags" maxLength={240} defaultValue={editing.tags?.join(', ')}/></label>
    {kind==='mobility'&&<label>연식<input name="model_year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={editing.model_year}/></label>}
    <label>공개 상태<select name="status" defaultValue={editing.status}><option value="draft">초안</option><option value="published">공개</option></select></label>
    <div className="actions"><button className="btn primary" disabled={busy}>저장</button><button type="button" className="btn" onClick={()=>setEditing(null)}>닫기</button></div>
  </form>}{message&&<p role="status">{message}</p>}<Status resource={resource}/>
  <label>모델 검색<input type="search" value={find} onChange={e=>setFind(e.target.value)}/></label>
  <ul>{resource.data?.filter(row=>(row.manufacturer+' '+row.model).toLowerCase().includes(find.trim().toLowerCase())).map(row=><li key={row.id}>
    <button type="button" className="btn" onClick={()=>setEditing(row)}>{row.manufacturer} {row.model} {row.model_year} · {row.status==='published'?'공개':'초안'}</button>
  </li>)}</ul></>;
}
