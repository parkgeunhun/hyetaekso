import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Status} from '../components/common.jsx';
import {useResource} from '../hooks/data.js';
import {api} from '../services/api.js';
import {StatusBadge,RecordDate} from '../components/RecordUI.jsx';
import {Smartphone,ChevronRight} from 'lucide-react';
import {hasPrice, isPublicPhone, won} from '../../../shared/quote.js';
import PhoneShowcase,{HighlightBadge,PhoneImage,highlightSlots,visibleHighlights} from '../components/PhoneShowcase.jsx';

const duplicateWarning='두 슬롯에 같은 모델이 선택되어 있습니다. 서로 다른 모델을 추천해 보세요.';

function visibility(product) {
  if(!product)return '삭제되었거나 찾을 수 없는';
  if(product.status!=='published')return '비공개';
  if(!isPublicPhone(product))return Number(product.sample)?'전시 예시':'테스트 상품';
  if(Number(product.closed))return '상담 마감';
  return '';
}

export function Highlights({products,capacities}) {
  const settings=useResource('/admin/highlights');
  const catalog=useResource('/products');
  const [draft,setDraft]=useState(null);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const form=draft??settings.data;
  const ready=form&&Array.isArray(products)&&catalog.data;
  const items=catalog.data?.items??[];
  const selected=highlightSlots.map(([slot])=>{
    const id=form?.[slot];
    const product=products?.find(row=>row.id===id);
    const published=items.find(row=>row.id===id);
    const prices=(capacities??[]).filter(row=>row.product_id===id&&hasPrice(row.price)).map(row=>Number(row.price));
    return {slot,id,tagline:form?.[slot+'_text']??'',product,
      price:published?.price??(prices.length?Math.min(...prices):null),
      published,warning:id&&(visibility(product)||(!published?'공개 목록에서 확인되지 않는':''))};
  });
  const duplicate=!!form?.limited&&form.limited===form.recommended;
  const invalid=selected.some(row=>row.warning);
  const preview=visibleHighlights(selected.filter(row=>row.id&&!row.warning),items);
  const available=(products??[]).filter(product=>!visibility(product));
  const hidden=(products??[]).filter(product=>visibility(product));
  function update(change){
    setDraft({...form,...change});
    setError('');
    setMessage('');
  }
  async function save(event){
    event.preventDefault();
    if(!ready||duplicate||invalid||busy)return;
    setBusy(true);setError('');setMessage('');
    try {
      const saved=await api('/admin/highlights',{method:'PUT',body:form});
      if(selected.some(row=>row.tagline.trim()!==(saved[row.slot+'_text']??''))){
        setError('모델은 저장됐지만 강조 문구가 반영되지 않았습니다. 서버 업데이트 후 다시 저장해 주세요.');
        return;
      }
      setDraft(saved);
      setMessage('홈 추천을 저장했습니다.');
    } catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <>
    <div className="admin-head"><div><h1>홈 추천 휴대폰</h1>
      <p>홈에 보여 줄 모델을 최대 2개까지 선택하세요. 가격은 등록된 판매 조건에 따라 표시됩니다.</p></div>
      <Link className="btn" to="/" target="_blank" rel="noopener noreferrer">홈 화면 보기 ↗</Link>
    </div>
    <Status resource={settings}/><Status resource={catalog}/>
    {ready&&<div className="highlight-workbench">
      <form className="highlight-form" onSubmit={save}>
        {highlightSlots.map(([slot,label,fallback],index)=>{
          const {id,product,published,price,tagline,warning}=selected[index];
          const key=slot+'_text';
          return <fieldset key={slot} className="highlight-slot" disabled={busy}>
            <legend><HighlightBadge slot={slot}/></legend>
            <label>휴대폰 모델
              <select name={slot} aria-label={label} value={id||''}
                onChange={e=>update({[slot]:e.target.value,[key]:''})}>
                <option value="">표시 안 함</option>
                {id&&!product&&<option value={id}>찾을 수 없는 상품</option>}
                {available.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                {hidden.length>0&&<optgroup label="홈에 표시할 수 없는 상품">
                  {hidden.map(p=><option key={p.id} value={p.id}>{p.name} · {visibility(p)}</option>)}
                </optgroup>}
              </select>
            </label>
            {product&&<div className="highlight-model">
              <PhoneImage phone={published??product} key={product.id} className="highlight-thumb"/>
              <div><strong>{product.name}</strong><span>출고가 {hasPrice(price)?won(price):'미등록'}</span></div>
              <span className={warning?'unavailable':''}>{product.status==='published'?'공개':'비공개'}</span>
            </div>}
            {warning&&<p className="highlight-warning" role="alert">{warning} 상품은 홈에 추천할 수 없습니다. 다른 모델을 선택하거나 표시를 꺼 주세요.</p>}
            <label><span>한 줄 강조 문구 (선택) <small>{tagline.length}/40</small></span>
              <input name={key} aria-label={label+' 강조 문구'} disabled={!id} value={tagline}
                maxLength={40} placeholder={fallback} onChange={e=>update({[key]:e.target.value})}/>
            </label>
          </fieldset>;
        })}
        {duplicate&&<p role="alert" className="highlight-warning">{duplicateWarning}</p>}
        {error&&<p role="alert" className="message error">{error}</p>}
        {message&&<p role="status">{message}</p>}
        <button className="btn primary" disabled={busy||duplicate||invalid}>{busy?'저장 중…':'홈 추천 저장'}</button>
      </form>
      <section className="highlight-preview" aria-label="홈 화면 실시간 미리보기">
        <h2>홈 화면 실시간 미리보기</h2>
        <p>{preview.length===2?'넓은 화면에서는 두 모델이 나란히 표시됩니다.':preview.length?'한 모델을 선택하면 카드가 전체 너비로 표시됩니다.':'두 곳 모두 비워 두면 홈에서 추천 영역이 숨겨집니다.'}</p>
        {preview.length?<PhoneShowcase phones={preview} preview/>:
          <div className="highlight-empty"><Smartphone size={38} aria-hidden="true"/><strong>추천할 휴대폰을 선택해 주세요.</strong>
            <span>모델과 강조 문구를 바꾸면 여기에 바로 표시됩니다.</span></div>}
      </section>
    </div>}
  </>;
}

const rate=(count,views)=>views>0?(100*count/views).toLocaleString('ko-KR',{maximumFractionDigits:1})+'%':'—';
const count=value=>value.toLocaleString('ko-KR');
const metrics=[['views','상세 조회','회'],['configurations','조건 선택 시작','회'],['applications','상담 접수','건']];

export function ProductAnalytics() {
  const [days,setDays]=useState('30'),[id,setId]=useState('');
  const [sort,setSort]=useState({key:'views',desc:true});
  const data=useResource('/admin/product-analytics?days='+days);
  const rows=(data.data?.products??[]).filter(p=>!id||String(p.id)===id)
    .sort((a,b)=>(a[sort.key]-b[sort.key])*(sort.desc?-1:1)||a.name.localeCompare(b.name,'ko'));
  const totals=Object.fromEntries(metrics.map(([key])=>[key,rows.reduce((sum,row)=>sum+row[key],0)]));
  const max=rows.reduce((high,row)=>Math.max(high,row[sort.key]),1);
  return <><h1>상품별 상담 통계</h1><section className="admin-panel">
    <div className="filters">
      <label>조회 기간<select value={days} onChange={e=>{setDays(e.target.value);setId('');}}>{[['1','오늘'],['7','최근 7일'],['30','최근 30일'],['90','최근 90일']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label>상품<select value={id} onChange={e=>setId(e.target.value)}><option value="">전체</option>{data.data?.products.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    </div>
    <Status resource={data}/>{data.data&&<>
      <p className="workspace-count">{data.data.from} ~ {data.data.to} · 한국시간</p>
      <div className="analytics-kpis">{metrics.map(([key,label,unit])=><article key={key}>
        <span>{label}</span><strong>{count(totals[key])}<small>{unit}</small></strong>
        <small>{key==='views'?'선택 기간 합계':(key==='applications'?'전체 상담 전환율 ':'조건 선택률 ')+rate(totals[key],totals.views)}</small>
      </article>)}</div>
      <p className="workspace-count">상세 조회와 조건 선택은 집계를 시작한 날부터 반영합니다. 비율은 상세 조회 수 기준이며, 조회가 없으면 —로 표시합니다.</p>
      <div className="table-scroll"><table className="workspace-table analytics-table">
        <caption>막대는 {metrics.find(([key])=>key===sort.key)[1]} 최다 상품 대비 비율입니다.</caption>
        <thead><tr><th scope="col">상품</th>
          {metrics.map(([key,label])=><th key={key} scope="col" aria-sort={sort.key!==key?'none':sort.desc?'descending':'ascending'}>
            <button type="button" onClick={()=>setSort({key,desc:key!==sort.key||!sort.desc})}>
              {key==='configurations'?'조건 선택':label} <span aria-hidden="true">{sort.key===key?sort.desc?'↓':'↑':'↕'}</span>
            </button></th>)}
          <th scope="col">조건 선택률</th><th scope="col">상담 전환율</th></tr></thead>
        <tbody>{rows.map(p=><tr key={p.id}><th scope="row">{p.name}<span className="analytics-bar" aria-hidden="true">
          <span style={{width:100*p[sort.key]/max+'%'}}/></span></th>
          {metrics.map(([key])=><td key={key}>{count(p[key])}</td>)}
          <td>{rate(p.configurations,p.views)}</td><td><strong>{rate(p.applications,p.views)}</strong></td></tr>)}
          {!rows.length&&<tr><td colSpan={6}>표시할 상품이 없습니다.</td></tr>}
        </tbody></table></div>
    </>}</section></>;
}

const boardName=kind=>kind==='review'?'이용후기':'질문답변';
function InboxPanel({posts=false,rows,totals}){
  const title=posts?'게시판 승인 대기':'상담 접수';
  return <section className="admin-panel inbox-panel">
    <h2>{title}</h2>
    <div className="workspace-tags">
      {totals.map(t=><Link key={t.kind||t.status} to={posts?'/admin/board-'+t.kind:'/admin/leads?status='+encodeURIComponent(t.status)}>
        {posts?boardName(t.kind):t.status} <b>{count(Number(t.total))}건</b></Link>)}
      {!totals.length&&<span>{posts?'승인 대기':'접수'} 0건</span>}
    </div>
    {rows.length>0?<p className="workspace-count">최근 {rows.length}건</p>:<p>{posts?'승인 대기 중인 게시물이 없습니다.':'접수된 상담이 없습니다.'}</p>}
    {rows.map(row=><Link className="workspace-row" key={row.id} to={posts?
      '/admin/board-'+row.kind+'?post='+encodeURIComponent(row.id):'/admin/leads?q='+encodeURIComponent(row.receipt)}>
      <div><strong>{posts?row.title:row.receipt}</strong><small>{posts?boardName(row.kind):row.service} · <RecordDate value={row.created_at}/></small></div>
      <StatusBadge>{posts?'승인 대기':row.status}</StatusBadge><ChevronRight size={17} aria-hidden="true"/>
    </Link>)}
  </section>;
}

export function Inbox() {
  const data=useResource('/admin/inbox'),rows=data.data;
  return <><h1>통합 받은함</h1><Status resource={data}/>{rows&&<div className="admin-panels inbox-grid">
    <InboxPanel rows={rows.leads} totals={rows.totals}/>
    <InboxPanel posts rows={rows.posts} totals={rows.boards}/>
  </div>}</>;
}
