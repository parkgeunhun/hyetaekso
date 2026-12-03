import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Status} from '../components/common.jsx';
import {useResource} from '../hooks/data.js';
import {api} from '../services/api.js';

const slots=[['limited','한정 혜택'],['recommended','추천 휴대폰']];
export function Highlights({products}) {
  const data=useResource('/admin/highlights'),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const choices=(products??[]).filter(p=>p.status==='published'&&!p.closed&&!p.sample);
  async function save(e){
    e.preventDefault();const fields=Object.fromEntries(new FormData(e.currentTarget));setBusy(true);
    try{await api('/admin/highlights',{method:'PUT',body:fields});data.retry();setMessage('홈 추천을 저장했습니다.');}
    catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  return <><h1>홈 추천 휴대폰</h1><Status resource={data}/>{data.data&&Array.isArray(products)&&<form className="form-panel" onSubmit={save}>
    {slots.map(([key,label])=><label key={key}>{label}<select name={key} aria-label={label} defaultValue={choices.some(p=>p.id===data.data[key])?data.data[key]:''}><option value="">표시 안 함</option>
      {choices.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>)}
    <button className="btn primary" disabled={busy}>홈 추천 저장</button></form>}{message&&<p role="status">{message}</p>}</>;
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
