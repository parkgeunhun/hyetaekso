import PhotoPicker from './ColorPhotos.jsx';
import {ConfirmDialog} from './ConfirmAction.jsx';
import { useEffect,useId,useRef,useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useResource } from '../hooks/data.js';
import { Modal,Status } from '../components/common.jsx';
import QuoteHelp,{QuoteHelpScope} from '../components/QuoteHelp.jsx';
import { entities,phoneModel,recordTitle,settingsFields,optionLabels,won } from './fields.js';
import { boardTitles,faqCategories,faqCategory } from '../pages/content.js';
import FaqTitle from '../components/FaqTitle.jsx';
import FaqTable from './FaqTable.jsx';
import { MediaField } from './ImageLibrary.jsx';
import ProductColors from './ProductColors.jsx';
import BannerTextEditor from './BannerTextEditor.jsx';
import DocumentEditor from './DocumentEditor.jsx';
import CopyCode,{ CopyCodeHeader } from './CopyCode.jsx';
import PlanFilters,{planDefaults,readPlanFilters,filterPlans} from './PlanFilters.jsx';
import ProductFilters,{productDefaults,readProductFilters,filterProducts,productSalesState} from './ProductFilters.jsx';
import {useListFilters} from './useListFilters.js';

function ReferenceField({label,entity,value,update,refs}) {
  const records=refs[entity]||[];
  return <label>{label}<select value={value??''} onChange={e=>update(e.target.value)} required><option value="">선택</option>
    {records.map(row=><option key={row.id} value={row.id}>{recordTitle(entity,row)}{entity==='plans'?' ('+won(row.fee)+')':''}</option>)}
  </select></label>;
}
const retentionHint=<>
  개인정보 보호법과 개인정보 처리방침에 맞게 보관 일수를 설정해 주세요.
  보유 기간이 끝나거나 상담 목적을 달성해 불필요해진 개인정보는 지체 없이 파기해야 합니다.
  다른 법령에 따라 보존해야 하는 정보는 분리하여 보관·관리하세요.{' '}
  <a href="https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029335641" target="_blank" rel="noreferrer">개인정보 보호법 제21조</a>
</>;

export function EditorFields({fields,form,setForm,refs={},mediaCategory='other',hints={},faqOptions}) {
  const prefix=useId();
  const controls=fields.map(([key,label,type,help])=>{
    const value=form[key],update=value=>setForm(prior=>({...prior,[key]:value}));
    const id=help?prefix+'-'+key:undefined;
    const button=help&&<QuoteHelp label={label}>{help}</QuoteHelp>;
    const labeled=control=>help?<div className="editor-help-field" key={key}>
      <div className="editor-help-label"><label htmlFor={id}>{label}</label>{button}</div>
      {control}
    </div>:<label key={key}>{label}{control}</label>;
    if(type==='colorPhotos'||type==='productPhotos')return <PhotoPicker key={key} row={form} setRow={setForm} product={type==='productPhotos'}/>;
    if(type==='check') {
      const checkbox=<label key={key} className="checkbox"><input type="checkbox" checked={Boolean(value)} onChange={e=>update(+e.target.checked)}/>{label}</label>;
      return help?<div key={key} className="editor-help-label">{checkbox}{button}</div>:checkbox;
    }
    if(key==='category'&&faqOptions)return labeled(
      <select value={faqCategory(value)} onChange={e=>update(e.target.value)}>
        {faqOptions.map(name=><option key={name} value={name}>{name}</option>)}
      </select>
    );
    if(type==='area'||type==='document')return <DocumentEditor key={key} label={label} value={value??''} update={update}
      maxLength={key==='description'?(fields.some(([k])=>k==='manufacturer_id')?10000:1000):50000}
      markdown={type==='document'} category={mediaCategory} required={key==='body'}/>;
    if(['media','picture','video'].includes(type))return <MediaField key={key} label={label} value={value} update={update} type={type} category={mediaCategory}/>;
    if(type==='multiple')return <fieldset key={key}><legend>{label}</legend>{refs.categories?.map(category=><label className="checkbox" key={category.id}><input type="checkbox" checked={(value||[]).includes(category.id)} onChange={e=>update(e.target.checked?[...(value||[]),category.id]:(value||[]).filter(id=>id!==category.id))}/>{category.name}</label>)}</fieldset>;
    if(Array.isArray(type))return labeled(<select id={id} value={value??type[0]} onChange={e=>update(e.target.value)}>{type.map(option=><option key={option} value={option}>{optionLabels[option]||option}</option>)}</select>);
    if(type in entities)return <ReferenceField key={key} label={label} entity={type} value={value} update={update} refs={refs}/>;
    if(type==='date') {
      const local=value?new Date(Number(value)-new Date(Number(value)).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
      return <label key={key}>{label}<input type="datetime-local" required value={local} onChange={e=>update(e.target.value?new Date(e.target.value).getTime():0)}/></label>;
    }
    const hint=hints[key],hintId=hint?'setting-hint-'+key:undefined;
    const input=labeled(<input id={id} type={type==='number'?'number':'text'} value={value??''} min={type==='number'?0:undefined} aria-describedby={hintId} onChange={e=>update(e.target.value)}/>);
    return hint?<div key={key}>{input}<small id={hintId}>{hint}</small></div>:input;
  });
  return fields.some(field=>field[3])?<QuoteHelpScope>{controls}</QuoteHelpScope>:controls;
}
export function blankFields(fields) {return Object.fromEntries(fields.map(([key,,type])=>[key,Array.isArray(type)?type[0]:type==='check'||type==='number'?0:type==='multiple'?[]:'']));}

function recordFields(entity, fields, form) {
  if(entity!=='banners')return fields;
  return fields.flatMap(field=>{
    const [key,label]=field;
    if(key==='image')return [[key,form.kind==='video'?'배너 영상':label,form.kind==='video'?'video':'picture']];
    if(form.kind==='video'&&['alt','link'].includes(key))return [];
    return [field];
  });
}
const recordColumns={
  products:[['모델명',item=>item.name],['제조사',item=>item.manufacturer],['공개 상태',item=>optionLabels[item.status]??item.status],['판매 상태',productSalesState]],
  capacities:[['휴대폰 모델',phoneModel],['용량',item=>item.name],['출고가',item=>won(item.price)]],
  plans:[['통신사',item=>item.carrier],['요금제',item=>item.name],['월정액',item=>won(item.fee)],['통신망',item=>item.networks||'—'],['기본 데이터',item=>item.allowance||'—'],['사용 상태',item=><span className={'plan-state '+(Number(item.enabled)?'enabled':'disabled')}>{Number(item.enabled)?'사용 중':'사용 안 함'}</span>]],
  supports:[['휴대폰·요금제 조건',item=>recordTitle('supports',item)],['지원금',item=>won(item.amount)],['출처',item=>item.source]]
};

function contentLocation(kind,category) {
  if(category==='service:support')return {path:'/support',location:'고객센터 → 고객센터 추가 안내'};
  if(category||kind==='rental')return null;
  if(kind==='faq')return {path:'/support',location:'고객센터 → 자주 묻는 질문'};
  return {path:'/board/'+kind,location:'고객센터 → '+boardTitles[kind]};
}

function ColorCard({item,onEdit,onDelete}) {
  const [failedImage,setFailedImage]=useState('');
  const title=recordTitle('colors',item);
  return <article className="phone-color-card" aria-label={title}>
    <div className="phone-color-info">
      <div className="phone-color-preview">
        {item.image&&failedImage!==item.image?
          <img src={item.image} alt={title+' 사진'} loading="lazy" referrerPolicy="no-referrer"
            onError={()=>setFailedImage(item.image)}/>:
          <span>{item.image?'사진 불러오기 실패':'사진 없음'}</span>}
      </div>
      <div className="phone-color-label"><strong>{phoneModel(item)}</strong><span>{item.name}</span></div>
    </div>
    <div className="media-card-actions">
      <button className="btn" type="button" onClick={onEdit}>수정</button>
      <button className="btn" type="button" onClick={onDelete}>삭제</button>
      <CopyCode code={item.id} label={title}/>
    </div>
  </article>;
}

export function Records({entity,refs,onChanged,kind,category,title:customTitle}) {
  const definition=entities[entity];
  const [params,setParams]=useSearchParams();
  const pendingOnly=kind==='qna'&&params.get('status')==='draft';
  const queryString=kind?'?'+new URLSearchParams({kind,...(category?{category}:{}),...(pendingOnly?{status:'draft'}:{})}):'';
  const resource=useResource('/admin/'+entity+queryString);
  const title=customTitle??(kind?boardTitles[kind]:definition.title);
  const fields=definition.fields.filter(([key])=>!(kind&&key==='kind')&&!(category&&key==='category'))
    .map(field=>category==='service:mobility'&&field[0]==='title'?['title','차량명 또는 안내 제목']:field);
  const mediaCategory=entity==='banners'?'banner':['products','colors'].includes(entity)?'phone':category==='service:mobility'?'car':'other';
  const [form,setForm]=useState(null),[query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[remove,setRemove]=useState(null);
  const isPlan=entity==='plans',isProduct=entity==='products';
  const post=entity==='content'?params.get('post'):null;
  useEffect(()=>{
    if(!post||!resource.data)return;
    const target=resource.data.find(row=>String(row.id)===post);
    if(target)setForm(target);
    else setError('이 게시물을 찾을 수 없습니다. 목록을 확인해 주세요.');
    const next=new URLSearchParams(params);next.delete('post');
    setParams(next,{replace:true});
  },[post,resource.data,params,setParams]);
  const [discard,setDiscard]=useState(false);
  const [colorDraft,setColorDraft]=useState(null);
  const newColors=useRef(null);
  const [registered,setRegistered]=useState(false);
  useEffect(()=>{
    if(registered&&newColors.current){
      newColors.current.focus({preventScroll:true});
      newColors.current.scrollIntoView({block:'start'});
    }
  },[registered]);
  function closeEditor(){
    if(busy)return;
    if(colorDraft){setDiscard(true);return;}
    dismissEditor();
  }
  function dismissEditor(){
    setDiscard(false);
    setColorDraft(null);
    setRegistered(false);
    setForm(null);
  }
  const faqBoard=entity==='content'&&kind==='faq';
  const editingFaq=entity==='content'&&(kind??form?.kind)==='faq';
  const [filters,updateFilters]=useListFilters(isProduct?readProductFilters:readPlanFilters,isProduct?productDefaults:planDefaults);
  const isCapacity=entity==='capacities';
  const isColor=entity==='colors';
  const destination=entity==='content'&&kind?contentLocation(kind,category):null;
  const primaryLabel=fields.find(([key])=>key==='name'||key==='title')?.[1]??'항목';
  const columns=recordColumns[entity]??[
    [primaryLabel,item=>recordTitle(entity,item)],
    ...(destination&&!faqBoard?[['공개 상태',item=>optionLabels[item.status]??item.status]]:[])
  ];
  const showFaqTitle=(item,label)=>entity==='content'&&item.kind==='faq'&&label===primaryLabel;
  const searchLabel=isColor?'모델명·색상 검색':destination?primaryLabel+' 검색':columns.map(([label])=>label).join('·')+' 검색';
  const itemTitle=item=>isCapacity?recordTitle(entity,item)+' · '+won(item.price):recordTitle(entity,item);
  const search=query.trim().toLowerCase();
  const rows=resource.data??[];
  const records=isPlan?filterPlans(rows,filters):isProduct?filterProducts(rows,filters):rows.filter(item=>{
    const values=[...Object.values(item),itemTitle(item).replaceAll(' · ',' '),columns.map(([,read])=>read(item)).join(' ')];
    return values.some(value=>String(value).toLowerCase().includes(search));
  });
  function editItem(item) {
    setError('');
    setForm(entity==='banners'&&item.kind!=='video'?{...item,image:item.image||item.mobile}:item);
  }
  function confirmDelete(item) {
    setError('');
    setRemove(item);
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);setError('');
    try {
      const body={...form,...(entity==='banners'?{mobile:''}:{}),...(kind?{kind}:{}),...(category?{category}:{})};
      if(editingFaq)body.category=faqCategory(form.category);
      const saved=await api('/admin/'+entity+(form.id?'/'+form.id:''),{method:form.id?'PUT':'POST',body});
      if(isProduct&&!form.id){
        setForm({...body,id:saved.id});
        setRegistered(true);
      }else dismissEditor();
      resource.retry();onChanged();
    }
    catch(error){setError(error.message);}finally{setBusy(false);}
  }
  async function deleteItem() {
    setBusy(true);setError('');
    try {await api('/admin/'+entity+'/'+remove.id,{method:'DELETE'});setRemove(null);resource.retry();onChanged();}
    catch(error){setError(error.message);}finally{setBusy(false);}
  }
  return <><div className="admin-head"><div><h1>{title}</h1>
    {destination?<><p>표시 위치 · {destination.location}</p>
      <p>{faqBoard?'고객센터에는 공개된 질문만 1번부터 순서대로 표시됩니다. 새 질문은 맨 아래에 추가됩니다.':
        ['review','qna'].includes(kind)?'고객이 쓴 글은 비공개로 접수됩니다. 내용을 확인한 뒤 수정에서 공개로 변경해 주세요.':
        '공개로 저장한 글만 고객에게 보입니다.'}</p></>:<p>등록된 항목을 검색하고 변경할 수 있습니다.</p>}
    </div><div className="actions">
      {destination&&<Link className="btn" to={destination.path} target="_blank" rel="noopener noreferrer">고객 화면 보기 ↗</Link>}
      {entity==='products'?<>
        <button type="button" className="btn" onClick={()=>editItem(blankFields(fields))}>기종만 빠른 등록</button>
        <Link className="btn primary" to="/admin/phone-registration">휴대폰 등록</Link>
      </>:<button className="btn primary" disabled={faqBoard&&busy} onClick={()=>{setError('');setForm(blankFields(fields));}}>+ 새 항목</button>}
    </div></div>
    <div className="admin-panel">
      {kind==='qna'&&<nav className="admin-qna-filter" aria-label="질문 공개 상태">
        <Link to="/admin/board-qna" aria-current={!pendingOnly?'page':undefined}>전체 질문</Link>
        <Link to="/admin/board-qna?status=draft" aria-current={pendingOnly?'page':undefined}>질문답변 대기</Link>
      </nav>}
      {isPlan?<PlanFilters filters={filters} update={updateFilters} carriers={refs?.carriers} rows={resource.data??[]} count={records.length} loaded={Boolean(resource.data)}/>:
        isProduct?<ProductFilters filters={filters} update={updateFilters} rows={rows} count={records.length} loaded={Boolean(resource.data)}/>:<label>{searchLabel}<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
      <Status resource={resource}/>
      {faqBoard?<FaqTable rows={rows} records={records} busy={busy} setBusy={setBusy} onEdit={editItem} onDelete={confirmDelete} reload={resource.retry}/>:
        isColor?<section className="phone-color-grid" aria-label="휴대폰 색상 목록">
        {records.map(item=><ColorCard key={item.id} item={item} onEdit={()=>editItem(item)} onDelete={()=>confirmDelete(item)}/>)}
      </section>:<div className="table-scroll">
        <table className={isPlan?'plans-table':undefined}>
          <thead><tr>
            {columns.map(([label])=><th key={label} scope="col">{label}</th>)}<th scope="col">관리</th><CopyCodeHeader/>
          </tr></thead>
          <tbody>{records.map(item=><tr key={item.id}>
            {columns.map(([label,read])=><td key={label}>{entity==='content'&&label==='공개 상태'?
              <span className={'plan-state '+(item.status==='published'?'enabled':'disabled')}>{read(item)}</span>:
              showFaqTitle(item,label)?<FaqTitle item={item}/>:read(item)}</td>)}
            <td>{item.mode==='feed'?<span>자동 갱신</span>:<>
              {isProduct&&item.status==='published'&&<><Link className="btn" to={'/phones/'+encodeURIComponent(item.id)} target="_blank" rel="noopener noreferrer" aria-label={item.name+' 고객 화면 (새 창)'}>고객 화면</Link>{' '}</>}
              {destination&&item.status==='published'&&<><Link className="btn" to={'/board/'+item.kind+'/'+encodeURIComponent(item.id)} target="_blank" rel="noopener noreferrer" aria-label={item.title+' 고객 화면 (새 창)'}>고객 화면</Link>{' '}</>}
              <button className="btn" onClick={()=>editItem(item)}>수정</button>{' '}
              <button className="btn" onClick={()=>confirmDelete(item)}>삭제</button>
            </>}</td>
            <td className="code-copy-cell"><CopyCode code={item.id} label={itemTitle(item)}/></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {resource.data&&!records.length&&<p className="message">{isProduct&&resource.data.length?'조건에 맞는 휴대폰이 없습니다. 필터를 변경하거나 초기화해 주세요.':isPlan&&resource.data.length?'조건에 맞는 요금제가 없습니다. 필터를 변경하거나 초기화해 주세요.':pendingOnly&&!search?'공개 대기 중인 질문이 없습니다.':'항목이 없습니다.'}</p>}
    </div>
    {form&&<Modal title={title+(form.id?' 수정':' 등록')} className={entity==='banners'?'banner-editor-dialog':''} onClose={closeEditor}><form className="form-stack" onSubmit={save}>
      <fieldset className="editor-fieldset" disabled={busy||!!colorDraft}>
      <EditorFields fields={recordFields(entity,fields,form)} form={form} setForm={setForm} refs={refs} mediaCategory={mediaCategory}
        faqOptions={editingFaq?faqCategories(rows.filter(item=>item.kind==='faq')):undefined}/>
      {destination&&form.status==='draft'&&<p className="message">현재 비공개입니다. 고객 화면에 표시하려면 공개 상태를 ‘공개’로 선택하고 저장해 주세요.</p>}
      {entity==='banners'&&Boolean(form.intro)&&<BannerTextEditor form={form} onChange={layers=>setForm(current=>({...current,layers}))}/>}
      {isProduct&&!form.id&&<p className="message">기종을 먼저 저장하면 이 화면 아래에서 바로 색상과 사진을 등록할 수 있어요.</p>}
      {error&&<p role="alert" className="message error">{error}</p>}<button className="btn primary" disabled={busy}>{busy?'저장 중…':'저장'}</button></fieldset></form>
      {registered&&<p className="message" role="status" tabIndex={-1} ref={newColors}>기종을 저장했습니다. 아래에서 색상과 사진을 추가하세요.</p>}
      {isProduct&&form.id&&<ProductColors key={form.id} productId={form.id} draft={colorDraft} setDraft={setColorDraft} busy={busy} setBusy={setBusy}/>}
    </Modal>}
    {discard&&<ConfirmDialog title="색상 변경 취소" message="작성 중인 색상 변경을 취소하고 닫을까요?"
      confirmLabel="변경 취소 후 닫기" onCancel={()=>setDiscard(false)} onConfirm={dismissEditor}/>}
    {remove&&<Modal title="항목 삭제" onClose={()=>{if(!busy)setRemove(null);}}><p>{itemTitle(remove)} 항목을 삭제합니다.</p>{error&&<p role="alert" className="message error">{error}</p>}<button className="btn danger" onClick={deleteItem} disabled={busy}>삭제</button></Modal>}
  </>;
}
export function SiteSettings({only,title,subsection,onChanged}) {
  const resource=useResource('/admin/settings'),[form,setForm]=useState(null),[result,setResult]=useState(null),[busy,setBusy]=useState(false);
  const fields=settingsFields.filter(([key])=>only.includes(key));
  const Heading=subsection?'h2':'h1';
  useEffect(()=>{if(resource.data)setForm(resource.data);},[resource.data]);
  async function save(event) {
    event.preventDefault();setBusy(true);setResult(null);
    try {
      const body=Object.fromEntries(fields.map(([key])=>[key,form[key]]));
      setForm(await api('/admin/settings',{method:'PUT',body}));
      setResult({message:'설정을 저장했습니다.'});
      onChanged?.();
    }
    catch(error){setResult({message:error.message,error:true});}finally{setBusy(false);}
  }
  return <><Heading>{title}</Heading><Status resource={resource}/>{form&&<form className="admin-panel form-stack settings-grid" onSubmit={save}><EditorFields fields={fields} form={form} setForm={setForm} hints={{retention_days:retentionHint}}/>{result&&<p role={result.error?'alert':'status'} className={'message '+(result.error?'error':'')}>{result.message}</p>}<button className="btn primary" disabled={busy}>설정 저장</button></form>}</>;
}
function toBase64(file) {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('파일을 읽지 못했습니다.'));reader.readAsDataURL(file);});
}
export function Excel() {
  const [entity,setEntity]=useState('products'),[file,setFile]=useState(null),[preview,setPreview]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function run(apply) {
    setBusy(true);setMessage('');
    try {
      if(file.size>4*1024*1024)throw new Error('최대 4MB의 파일을 선택하세요.');
      const csv=entity==='products'&&/\.csv$/i.test(file.name);
      const result=await api('/admin/excel/'+entity,{method:'POST',body:{file:csv?await file.text():await toBase64(file),format:csv?'csv':'xlsx',apply,fingerprint:preview?.fingerprint}});
      setPreview(apply?null:result);setMessage(result.rows+'개 행 '+(apply?'저장 완료':'검증 완료. 적용하면 저장됩니다.'));
    } catch(error){setMessage(error.message);setPreview(null);}finally{setBusy(false);}
  }
  return <><h1>엑셀 가져오기·내보내기</h1><section className="admin-panel form-stack"><p>양식을 다운로드한 뒤 필요한 행을 편집하세요. 관리 코드가 있는 행은 해당 항목을 업데이트합니다.</p>
    <label>엑셀 종류<select value={entity} disabled={busy} onChange={e=>{setEntity(e.target.value);setPreview(null);}}>{Object.entries(entities).map(([key,value])=><option key={key} value={key}>{value.title}</option>)}</select></label>
    <a className="btn" href={'/api/admin/excel/'+entity}>XLSX 다운로드</a>{entity==='products'&&<a className="btn" href="/api/admin/excel/products?format=csv">상품 CSV 다운로드</a>}
    <label>가져올 파일<input type="file" accept={entity==='products'?'.xlsx,.csv':'.xlsx'} disabled={busy} onChange={e=>{setFile(e.target.files[0]||null);setPreview(null);}}/></label>
    <div className="actions"><button className="btn" disabled={!file||busy} onClick={()=>run(false)}>변경 미리보기</button>{preview&&<button className="btn primary" disabled={busy} onClick={()=>run(true)}>검증한 변경 적용</button>}</div>{message&&<p role="status">{message}</p>}
  </section></>;
}
