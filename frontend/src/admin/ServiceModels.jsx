import {useState} from 'react';
import {useResource} from '../hooks/data.js';
import {api} from '../services/api.js';
import {StatusBadge} from '../components/RecordUI.jsx';
import {Modal,Status} from '../components/common.jsx';

export default function ServiceModels({kind}) {
  const query='?kind='+kind,path='/admin/service-models';
  const resource=useResource(path+query);
  const [editing,setEditing]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[find,setFind]=useState('');
  const [manufacturer,setManufacturer]=useState(''),[status,setStatus]=useState('');
  const rows=resource.data??[];
  const brands=[...new Set(rows.map(r=>r.manufacturer))].sort((a,b)=>a.localeCompare(b,'ko'));
  const filtered=rows.filter(row=>(!manufacturer||manufacturer===row.manufacturer)&&(!status||status===row.status)&&
    [row.manufacturer,row.model,row.model_year,row.category,...row.tags].join(' ').toLowerCase().includes(find.trim().toLowerCase()));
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
  function edit(row){setMessage('');setEditing(row);}
  return <><div className="admin-head"><h1>{title}</h1><div className="actions">
    <button type="button" className="btn primary" disabled={busy} onClick={()=>edit({status:'draft'})}>새 항목</button>
    <button type="button" className="btn" disabled={busy} onClick={()=>change('/import','POST',{},({count})=>count+'개 모델을 초안으로 가져왔습니다.')}>기존 모델을 초안으로 가져오기</button>
  </div></div>
  {editing&&<Modal className="workspace-dialog" title={(kind==='mobility'?'차량':'렌탈 모델')+(editing.id?' 수정':' 등록')} onClose={()=>{if(!busy)edit(null);}}>
    <form className="form-panel" onSubmit={submit}>
    <label>제조사<input name="manufacturer" required maxLength={80} defaultValue={editing.manufacturer}/></label>
    <label>모델명<input name="model" required={kind==='rental'} maxLength={100} defaultValue={editing.model}/></label>
    <label>분류<input name="category" maxLength={100} defaultValue={editing.category}/></label>
    <label>태그 (쉼표로 구분)<input name="tags" maxLength={240} defaultValue={editing.tags?.join(', ')}/></label>
    {kind==='mobility'&&<label>연식<input name="model_year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={editing.model_year}/></label>}
    <label>공개 상태<select name="status" defaultValue={editing.status}><option value="draft">초안</option><option value="published">공개</option></select></label>
    {message&&<p role="alert" className="message error">{message}</p>}
    <div className="actions"><button className="btn primary" disabled={busy}>저장</button><button type="button" disabled={busy} className="btn" onClick={()=>edit(null)}>취소</button></div>
  </form></Modal>}
  <section className="admin-panel"><div className="workspace-filters">
    <label>모델 검색<input type="search" value={find} onChange={e=>setFind(e.target.value)}/></label>
    <label>제조사<select value={manufacturer} onChange={e=>setManufacturer(e.target.value)}><option value="">전체</option>{brands.map(brand=><option key={brand}>{brand}</option>)}</select></label>
    <label>공개 상태<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">전체</option><option value="published">공개</option><option value="draft">초안</option></select></label>
    <button className="btn" onClick={()=>{setFind('');setStatus('');setManufacturer('');}}>필터 초기화</button>
  </div>
  {!editing&&message&&<p role="status">{message}</p>}<Status resource={resource}/>
  {resource.data&&<><p className="workspace-count" role="status">전체 {rows.length}개 중 {filtered.length}개</p>
    {filtered.length?<div className="table-scroll"><table className="workspace-table">
      <thead><tr>{['제조사','모델명','분류','태그','공개 상태','관리'].map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead>
      <tbody>{filtered.map(row=><tr key={row.id}>
        <td>{row.manufacturer}</td><th scope="row">{row.model||'전체 모델'} {row.model_year&&<small>{row.model_year}년형</small>}</th>
        <td>{row.category||'—'}</td><td><div className="workspace-tags">{row.tags.length?[...new Set(row.tags)].map(tag=><span key={tag}>{tag}</span>):'—'}</div></td>
        <td><StatusBadge>{row.status==='published'?'공개':'초안'}</StatusBadge></td>
        <td><button type="button" className="btn" disabled={busy} onClick={()=>edit(row)}>수정</button></td>
      </tr>)}</tbody>
    </table></div>:<p>조건에 맞는 모델이 없습니다.</p>}</>}
  </section></>;
}
