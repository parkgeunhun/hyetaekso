export const productDefaults={q:'',manufacturer:'',status:''};
const statuses={published:'공개 전체',draft:'비공개',selling:'판매 중',sample:'전시 예시',closed:'상담 마감'};

export function readProductFilters(params) {
  const status=params.get('status');
  return {q:params.get('q')??'',manufacturer:params.get('manufacturer')??'',status:Object.hasOwn(statuses,status)?status:''};
}

export function productSalesState(row) {
  const flags=[Number(row.sample)?'전시 예시':'',Number(row.closed)?'상담 마감':''].filter(Boolean);
  return flags.length?flags.join(' · '):row.status==='published'?'판매 중':'판매 준비';
}

export function filterProducts(rows,{q,manufacturer,status}) {
  const words=q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(row=>{
    if(manufacturer&&row.manufacturer_id!==manufacturer)return false;
    if((status==='published'||status==='draft')&&row.status!==status)return false;
    if(status==='selling'&&(row.status!=='published'||Number(row.sample)||Number(row.closed)))return false;
    if((status==='sample'||status==='closed')&&!Number(row[status]))return false;
    const text=Object.values(row).join(' ').toLowerCase();
    return words.every(word=>text.includes(word));
  });
}

export default function ProductFilters({filters,update,rows,count,loaded}) {
  const makers=[...new Map(rows.map(row=>[row.manufacturer_id,row.manufacturer]))]
    .filter(([id,name])=>id&&name).sort((a,b)=>a[1].localeCompare(b[1],'ko'));
  const filtered=Boolean(filters.q||filters.manufacturer||filters.status);
  return <section className="plan-filters" aria-label="휴대폰 상품 필터">
    <div className="plan-filter-grid">
      <label className="plan-filter-search">모델명·제조사 검색<input type="search" value={filters.q} onChange={e=>update({q:e.target.value})}/></label>
      <label>제조사<select aria-label="제조사" value={filters.manufacturer} onChange={e=>update({manufacturer:e.target.value})}>
        <option value="">전체 제조사</option>{filters.manufacturer&&!makers.some(([id])=>id===filters.manufacturer)&&<option value={filters.manufacturer}>목록에 없는 제조사</option>}
        {makers.map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label>
      <label>상품 상태<select aria-label="상품 상태" value={filters.status} onChange={e=>update({status:e.target.value})}>
        <option value="">전체 상태</option>{Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    <div className="results-toolbar">{loaded&&<p role="status">전체 {rows.length}개 중 <strong>{count}개 표시</strong></p>}
      <button type="button" className="btn" disabled={!filtered} onClick={()=>update(productDefaults)}>필터 초기화</button></div>
  </section>;
}
