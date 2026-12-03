import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Status} from '../components/common.jsx';
import {useResource} from '../hooks/data.js';
import {api} from '../services/api.js';
import {Smartphone} from 'lucide-react';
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

export function ProductAnalytics() {
  const [days,setDays]=useState('30'),[id,setId]=useState('');
  const data=useResource('/admin/product-analytics?days='+days);
  const rows=(data.data?.products??[]).filter(p=>!id||p.id===id);
  const total=rows.reduce((a,p)=>[a[0]+p.views,a[1]+p.configurations,a[2]+p.applications],[0,0,0]);
  return <><h1>상품별 상담 통계</h1><section className="admin-panel"><div className="filters">
    <label>조회 기간<select value={days} onChange={e=>setDays(e.target.value)}>{[['1','오늘'],['7','최근 7일'],['30','최근 30일'],['90','최근 90일']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    <label>상품<select value={id} onChange={e=>setId(e.target.value)}><option value="">전체</option>{data.data?.products.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
    <Status resource={data}/>{data.data&&<><p>{data.data.from} ~ {data.data.to} · 한국시간</p>
      <p>상세 조회 {total[0]}회 · 조건 선택 시작 {total[1]}회 · 상담 접수 {total[2]}건</p>
      <p>상세 조회와 조건 선택은 이 기능을 적용한 날부터 집계합니다.</p>
      <table><thead><tr><th scope="col">상품</th><th scope="col">상세 조회</th><th scope="col">조건 선택</th><th scope="col">상담 접수</th></tr></thead>
        <tbody>{rows.map(p=><tr key={p.id}><th scope="row">{p.name}</th><td>{p.views}</td><td>{p.configurations}</td><td>{p.applications}</td></tr>)}</tbody></table></>}</section></>;
}

export function Inbox() {
  const data=useResource('/admin/inbox'),rows=data.data;
  return <><h1>통합 받은함</h1><Status resource={data}/>{rows&&<>
    <section className="admin-panel"><h2>상담 접수</h2><p>{rows.totals.map(t=>t.status+' '+t.total+'건').join(' · ')||'접수 0건'}</p>
    <ul>{rows.leads.map(l=><li key={l.id}><Link to={'/admin/leads?q='+encodeURIComponent(l.receipt)}>{l.receipt} · {l.service}</Link> · {l.status}</li>)}</ul></section>
    <section className="admin-panel"><h2>게시판 승인 대기</h2><p>{rows.boards.map(b=>(b.kind==='review'?'후기':'문의')+' '+b.total+'건').join(' · ')||'승인 대기 0건'}</p>
    <ul>{rows.posts.map(row=><li key={row.id}><Link to={'/admin/board-'+row.kind}>{row.title}</Link></li>)}</ul></section>
  </>}</>;
}
