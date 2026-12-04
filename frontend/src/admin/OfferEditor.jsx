import { useEffect,useMemo,useState } from 'react';
import { api } from '../services/api.js';
import { useResource } from '../hooks/data.js';
import { Modal,Status } from '../components/common.jsx';
import { offerEditLimit,offerTitle } from '../../../shared/offer-editor.js';
import { blankFields,EditorFields } from './Editors.jsx';
import { entities,recordTitle,won } from './fields.js';
import CopyCode from './CopyCode.jsx';
import OfferMatrix from './OfferMatrix.jsx';
import {amount,saveBatches,updateDrafts} from './offer-matrix.js';

const fields=entities.offers.fields;
const joins=fields.find(([key])=>key==='join_type')[2];
const pageSize=20;
const compareLabels=(left,right)=>left.label.localeCompare(right.label,'ko');

function OfferRow({row,draft,disabled,update,onDelete,capacities,plans}) {
  const values=draft??row;
  const title=offerTitle(row);
  const price=capacities.find(item=>item.id===values.capacity_id)?.price??row.price;
  const plan=plans.find(item=>item.id===values.plan_id)??row;
  return <article className={'offer-row'+(draft?' offer-row-changed':'')} aria-label={title}>
    <header className="offer-row-heading">
      <div><strong>{row.product_name} · {row.storage}</strong><p>{row.carrier} · {row.plan} · {row.join_type}</p></div>
      <div className="offer-row-tools">
        {draft&&<span className="offer-pending">수정됨</span>}
        <button className="btn" type="button" disabled={disabled} onClick={onDelete}>삭제</button>
        <CopyCode code={row.id} label={title}/>
      </div>
    </header>
    <fieldset className="offer-fields" disabled={disabled} aria-label={title+' 수정'}>
      <label>기기·용량<select required value={values.capacity_id} onChange={event=>update('capacity_id',event.target.value)}>
        {!capacities.some(item=>item.id===row.capacity_id)&&<option value={row.capacity_id}>{row.product_name} · {row.storage}</option>}
        {capacities.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
      </select><small>출고가 {won(price)}</small></label>
      <label>통신사·요금제<select required value={values.plan_id} onChange={event=>update('plan_id',event.target.value)}>
        {!plans.some(item=>item.id===row.plan_id)&&<option value={row.plan_id}>{row.carrier} · {row.plan}{row.enabled?'':' (미사용)'}</option>}
        {plans.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
      </select><small>월정액 {won(plan.fee)}</small></label>
      <label>가입 유형<select value={values.join_type} onChange={event=>update('join_type',event.target.value)}>
        {joins.map(join=><option key={join}>{join}</option>)}
      </select></label>
      <label>추가 지원금(원)<input type="number" required min="0" max={price} step="1" value={values.extra}
        onChange={event=>update('extra',event.target.value)}/></label>
      <label>공개 조회 매핑<input maxLength="160" value={values.source_key}
        onChange={event=>update('source_key',event.target.value)} placeholder="미연결"/></label>
    </fieldset>
  </article>;
}

export default function OfferEditor({refs,onChanged}) {
  const resource=useResource('/admin/offers',{keepData:true});
  const [drafts,setDrafts]=useState(()=>new Map());
  const [matrix,setMatrix]=useState(true);
  const [conflict,setConflict]=useState(null);
  function showConflict(filter) {
    setConflict(filter);
    setQuery('');
    setCarrier('');
    setPage(0);
    setMatrix(false);
  }
  const [scope,setScope]=useState({capacity:'',carrier:'',search:''});
  const [query,setQuery]=useState(''),[carrier,setCarrier]=useState(''),[page,setPage]=useState(0);
  const [create,setCreate]=useState(null),[remove,setRemove]=useState(null),[modalError,setModalError]=useState('');
  const [busy,setBusy]=useState(false),[result,setResult]=useState(null);
  const options=useMemo(()=>({
    capacities:(refs.capacities??[]).map(row=>({...row,label:recordTitle('capacities',row)})).sort(compareLabels),
    plans:(refs.plans??[]).filter(row=>row.enabled).map(row=>({...row,label:recordTitle('plans',row)+' ('+won(row.fee)+')'})).sort(compareLabels)
  }),[refs]);
  const rows=resource.data??[];
  const terms=query.trim().toLowerCase().split(/\s+/);
  // Keep both original records visible while a draft changes its plan, carrier or device.
  const visible=matrix?[]:conflict?rows.filter(row=>conflict.ids.includes(row.id)):rows.filter(row=>(!carrier||row.carrier_id===carrier)&&
    terms.every(term=>(offerTitle(row)+' '+row.source_key+' '+row.id).toLowerCase().includes(term)));
  const pageCount=Math.max(1,Math.ceil(visible.length/pageSize));
  const currentPage=Math.min(page,pageCount-1);
  const pending=drafts.size;

  const locked=busy||resource.loading;
  useEffect(()=>{
    if(!pending)return;
    const warn=event=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[pending]);

  function stage(edits,message) {
    setResult(message?{message}:null);
    setDrafts(prior=>updateDrafts(prior,edits));
  }
  function openCreate(values={}) {
    setModalError('');setCreate({...blankFields(fields),...values});
  }

  async function save() {
    if(!pending||locked)return;
    const changes=[...drafts.values()];
    const prices=new Map(options.capacities.map(cap=>[cap.id,cap.price]));
    const labels=new Map(rows.map(row=>[row.id,offerTitle(row)]));
    for(const {id,after} of changes){
      try{amount(after.extra,prices.get(after.capacity_id));}
      catch(error){setResult({error:true,message:labels.get(id)+' · '+error.message});return;}
    }
    setBusy(true);setResult(null);
    let saved=0;
    try {
      await saveBatches(changes,batch=>api('/admin/offers',{method:'PATCH',body:{changes:batch}}),batch=>{
        saved+=batch.length;
        setResult({message:pending+'개 중 '+saved+'개 저장 완료'});
      });
      setConflict(null);setResult({message:saved+'개 가격 조건을 저장했습니다.'});
    } catch(error) {
      setResult({error:true,message:(saved?saved+'개 저장 완료 · 나머지 '+(pending-saved)+'개 미저장. ':'')+error.message});
    } finally {
      if(saved){
        setDrafts(new Map(changes.slice(saved).map(change=>[change.id,change])));
        resource.retry();onChanged();
      }
      setBusy(false);
    }
  }

  async function saveNew(event) {
    event.preventDefault();setBusy(true);setModalError('');
    try {
      await api('/admin/offers',{method:'POST',body:create});
      setCreate(null);setResult({message:'새 가격 조건을 등록했습니다.'});
      resource.retry();onChanged();
    } catch(error) {setModalError(error.message);}
    finally {setBusy(false);}
  }

  async function deleteRow() {
    setBusy(true);setModalError('');
    try {
      await api('/admin/offers/'+encodeURIComponent(remove.id),{method:'DELETE'});
      setDrafts(prior=>{const next=new Map(prior);next.delete(remove.id);return next;});
      setRemove(null);setResult({message:'가격 조건을 삭제했습니다.'});
      resource.retry();onChanged();
    } catch(error) {setModalError(error.message);}
    finally {setBusy(false);}
  }

  return <>
    <div className="admin-head"><div><h1>가격 조건</h1><p>기기·용량과 통신사를 선택해 요금제별 추가 지원금을 편집하세요.</p></div>
      <button className="btn" type="button" disabled={locked} onClick={()=>openCreate()}>+ 새 가격 조건</button>
    </div>
    <div className="admin-panel offer-editor">
      <div className="offer-save-bar">
        <div className="offer-modes" role="group" aria-label="가격 조건 보기 방식">
          <button type="button" aria-pressed={matrix} onClick={()=>{setConflict(null);setMatrix(true);}}>표 보기 (추천)</button>
          <button type="button" aria-pressed={!matrix} onClick={()=>{setConflict(null);setMatrix(false);}}>기존 목록 보기</button>
        </div>
        <div className="actions">
          <span role="status" className={pending?'offer-pending':''}>미저장 {pending}개</span>
          <button className="btn" type="button" disabled={!pending||busy} onClick={()=>{setDrafts(new Map());setConflict(null);setResult(null);resource.retry();}}>변경 취소</button>
          <button className="btn primary" type="button" onClick={save} disabled={!pending||locked}>{busy?'처리 중…':'변경사항 저장'}</button>
        </div>
      </div>
      {pending>offerEditLimit&&<p className="message">전체 기기와 통신사의 변경 {pending}개를 최대 {offerEditLimit}개씩 나누어 저장합니다.</p>}
      {result&&<p role={result.error?'alert':'status'} className={'message '+(result.error?'error':'')}>{result.message}</p>}
      <Status resource={resource}/>
      {matrix?resource.data&&refs.plans&&<OfferMatrix rows={rows} drafts={drafts} options={options} refs={refs}
        scope={scope} setScope={setScope} stage={stage} disabled={locked} create={openCreate} onDuplicate={showConflict}/>:<>
      {conflict&&<div className="offer-conflicts message" role="status">
        <strong>중복 조건 · {conflict.label}</strong>
        <button type="button" className="btn" onClick={()=>showConflict(null)}>중복 필터 해제</button>
      </div>}
      <div className="filters">
        <label>가격 조건 검색<input type="search" value={query} placeholder="모델명, 통신사, 요금제, 가입 유형" onChange={event=>{setConflict(null);setQuery(event.target.value);setPage(0);}}/></label>
        <label>통신사 필터<select value={carrier} onChange={event=>{setConflict(null);setCarrier(event.target.value);setPage(0);}}>
          <option value="">전체 통신사</option>{refs.carriers?.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
      </div>
      <p className="offer-count">검색 결과 {visible.length}개</p>
      {resource.data&&!visible.length&&<p className="message">조건에 맞는 항목이 없습니다.</p>}
      <div className="offer-list">
        {visible.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(row=><OfferRow key={row.id} row={row} draft={drafts.get(row.id)?.after}
          disabled={locked} update={(key,value)=>stage([{row,patch:{[key]:value}}])}
          onDelete={()=>{setModalError('');setRemove(row);}} {...options}/>)}
      </div>
      {pageCount>1&&<nav className="actions offer-pages" aria-label="가격 조건 페이지">
        <button className="btn" type="button" disabled={!currentPage} onClick={()=>setPage(currentPage-1)}>이전</button>
        <span>{currentPage+1} / {pageCount}</span>
        <button className="btn" type="button" disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)}>다음</button>
      </nav>}
      </>}
    </div>
    {create&&<Modal title="새 가격 조건" onClose={()=>{if(!busy)setCreate(null);}}>
      <form className="form-stack" onSubmit={saveNew}>
        <p>등록하면 이 조건만 즉시 저장됩니다. 표에서 수정 중인 값은 유지됩니다.</p>
        <EditorFields fields={fields} form={create} setForm={setCreate} refs={{...refs,plans:options.plans}}/>
        {modalError&&<p className="message error" role="alert">{modalError}</p>}
        <button className="btn primary" disabled={busy}>등록</button>
      </form>
    </Modal>}
    {remove&&<Modal title="가격 조건 삭제" onClose={()=>{if(!busy)setRemove(null);}}>
      <p>{offerTitle(remove)}</p>
      <p>이 조건과 연결된 공통지원금 기록도 삭제됩니다.</p>
      {modalError&&<p className="message error" role="alert">{modalError}</p>}
      <button className="btn danger" disabled={busy} onClick={deleteRow}>삭제 확인</button>
    </Modal>}
  </>;
}
