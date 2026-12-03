import {useState} from 'react';
import {Section,Status} from '../components/common.jsx';
import {ConsultationLink} from '../components/ConsultationLink.jsx';
import {useResource} from '../hooks/data.js';
import {serviceInquiry} from '../../../shared/consultation.js';

export default function ServiceModelList({kind}) {
  const cars=kind==='mobility',list=useResource('/service-models/'+kind);
  const [tag,setTag]=useState(''),[brand,setBrand]=useState(''),[query,setQuery]=useState('');
  const rows=list.data??[],tags=[...new Set(rows.flatMap(row=>[row.category,...row.tags]).filter(Boolean))];
  const brands=[...new Set(rows.map(row=>row.manufacturer))];
  const matches=rows.filter(row=>(!brand||row.manufacturer===brand)&&(!tag||row.tags.includes(tag)||row.category===tag)&&
    [row.manufacturer,row.model,row.model_year].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  if(!cars&&list.data&&!rows.length)return null;
  return <Section title={cars?'다양한 브랜드와 차량을 만나보세요':'렌탈 모델 찾기'} className="center"><Status resource={list}/>
    {rows.length>0&&<><div className="tabs" aria-label={cars?'차량 분류':'렌탈 분류'}>
      {['',...tags].map(value=><button type="button" key={value} aria-pressed={tag===value} onClick={()=>setTag(value)}>{value||'전체'}</button>)}</div>
      <div className="filters"><label>제조사<select value={brand} onChange={e=>setBrand(e.target.value)}><option value="">전체</option>{brands.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{cars?'차량·연식 검색':'모델 검색'}<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
      <div className="brands">{matches.map(row=>{
        const label=[row.manufacturer,row.model,row.model_year].filter(Boolean).join(' ');
        const service=cars?'모빌리티':'렌탈';
        return <ConsultationLink key={row.id} service={service} detail={serviceInquiry(service,row)}>{label}</ConsultationLink>;
      })}</div>{!matches.length&&<p className="message">조건에 맞는 모델이 없습니다.</p>}</>}
  </Section>;
}
