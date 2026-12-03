import {ArrowRight,CarFront,PackageOpen} from 'lucide-react';
import {useState} from 'react';
import {Section,Status} from '../components/common.jsx';
import {ConsultationLink} from '../components/ConsultationLink.jsx';
import {useResource} from '../hooks/data.js';
import {serviceInquiry} from '../../../shared/consultation.js';

export default function ServiceModelList({kind}) {
  const cars=kind==='mobility',list=useResource('/service-models/'+kind);
  const [tag,setTag]=useState(''),[brand,setBrand]=useState(''),[query,setQuery]=useState('');
  const rows=list.data??[],tags=[...new Set(rows.flatMap(row=>[row.category,...row.tags]).filter(Boolean))];
  const ModelIcon=cars?CarFront:PackageOpen;
  const filtered=Boolean(tag||brand||query);
  function reset(){setTag('');setBrand('');setQuery('');}
  const brands=[...new Set(rows.map(row=>row.manufacturer))];
  const matches=rows.filter(row=>(!brand||row.manufacturer===brand)&&(!tag||row.tags.includes(tag)||row.category===tag)&&
    [row.manufacturer,row.model,row.model_year].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const service=cars?'모빌리티':'렌탈';
  return <Section title={cars?'다양한 브랜드와 차량을 만나보세요':'렌탈 모델 찾기'} className="center model-directory"><Status resource={list}/>
    {list.data&&!rows.length&&<div className="lookup-card model-directory-empty">
      <ModelIcon size={28} aria-hidden="true"/>
      <h3>{cars?'찾으시는 차량이 있으신가요?':'찾으시는 렌탈 제품이 있으신가요?'}</h3>
      <p>모델 목록을 준비하고 있습니다. 원하는 브랜드나 모델을 알려 주시면 조건을 비교해 드릴게요.</p>
      <ConsultationLink className="btn primary" service={service}>{service} 무료 상담 <ArrowRight size={16} aria-hidden="true"/></ConsultationLink>
    </div>}
    {rows.length>0&&<><div className="tabs" aria-label={cars?'차량 분류':'렌탈 분류'}>
      {['',...tags].map(value=><button type="button" key={value} aria-pressed={tag===value} onClick={()=>setTag(value)}>{value||'전체'}</button>)}</div>
      <div className="filters"><label>제조사<select value={brand} onChange={e=>setBrand(e.target.value)}><option value="">전체</option>{brands.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{cars?'차량·연식 검색':'모델 검색'}<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
      <div className="model-results"><span role="status">전체 {rows.length}개 중 <strong>{matches.length}개</strong></span>
        <button type="button" className="btn" onClick={reset} disabled={!filtered}>필터 초기화</button></div>
      <div className="model-directory-grid">{matches.map(row=>{
        const chips=[...new Set([row.category,...row.tags,row.model_year&&row.model_year+'년형'].filter(Boolean))];
        return <ConsultationLink key={row.id} className="model-enquiry" service={service} detail={serviceInquiry(service,row)}>
          <span className="model-brand"><b>{row.manufacturer}</b><ModelIcon size={21} aria-hidden="true"/></span>
          <span className="model-tags">{chips.map(chip=><span key={chip}>{chip}</span>)}</span>
          <strong>{row.model||row.manufacturer+' 차량'}</strong>
          <span className="model-action">이 모델 무료 상담 <ArrowRight size={16} aria-hidden="true"/></span>
        </ConsultationLink>;
      })}</div>{!matches.length&&<p className="message">조건에 맞는 모델이 없습니다.</p>}</>}
  </Section>;
}
