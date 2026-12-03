// @ts-check

import { useEffect,useId,useMemo,useRef,useState } from 'react';
import { Link,useParams,useSearchParams } from 'react-router-dom';
import {api} from '../services/api.js';
import { useResource } from '../hooks/data.js';
import { useSite } from '../layouts/SiteLayout.jsx';
import { ZoomIn,ZoomOut } from 'lucide-react';
import { Breadcrumb,Modal,Section,Status } from '../components/common.jsx';
import { estimate } from '../../../shared/quote.js';
import QuoteHelp,{QuoteHelpScope} from '../components/QuoteHelp.jsx';
import { ConsultationLink,useConsultation } from '../components/ConsultationLink.jsx';
import { discountOptions,phoneInquiry } from '../../../shared/consultation.js';

import { hasPrice, won } from '../services/money.js';

const sortLabels={display:'기본 순서',price:'출고가 낮은 순',name:'모델명 순'};

function EmptyCatalog({items,filtered,onReset}) {
  /** @type {import('../hooks/data.js').Resource<{id: string, name: string}[]>} */
  const popular=useResource(filtered&&items.length?'/popular-phones':null);
  const ranked=popular.data??[];
  const alternatives=ranked.length?ranked:popular.loading?[]:items.filter(item=>!item.closed&&!item.sample).slice(0,3);
  return <div className="catalog-empty">
    <h3>{filtered?'조건에 맞는 모델이 없습니다.':'공개된 휴대폰을 준비하고 있습니다.'}</h3>
    {filtered&&<><button type="button" className="btn" onClick={onReset}>검색 조건 초기화</button>
      {alternatives.length>0&&<div><p>{ranked.length?'최근 30일간 많이 본 모델':'다른 모델 살펴보기'}</p>
        <ul>{alternatives.map(item=><li key={item.id}><Link to={'/phones/'+encodeURIComponent(item.id)}>{item.name}</Link></li>)}</ul>
      </div>}</>}
  </div>;
}
export function Catalog() {
  /** @type {import('../hooks/data.js').Resource<import('../../../shared/quote.js').PhoneCatalog>} */
  const resource=useResource('/products');
  const [params,setParams]=useSearchParams();
  const filter={name:params.get('name')||'',manufacturer:params.get('manufacturer')||'',category:params.get('category')||'',sort:params.get('sort')||'display'};
  const update=(key,value)=>setParams(previous=>{
    const next=new URLSearchParams(previous);
    if(value&&(key!=='sort'||value!=='display'))next.set(key,value);else next.delete(key);
    return next;
  },{replace:true,preventScrollReset:true});
  const filtered=Boolean(filter.name||filter.manufacturer||filter.category||filter.sort!=='display');
  function resetFilters() {
    setParams(previous=>{
      const next=new URLSearchParams(previous);
      for(const key of Object.keys(filter))next.delete(key);
      return next;
    },{replace:true,preventScrollReset:true});
  }
  const manufacturers=[...new Map(resource.data?.items.map(row=>[row.manufacturer_id,row.manufacturer])||[])];
  const byCategory=useMemo(()=>{
    const index=new Map();
    for(const {category_id,product_id} of resource.data?.links??[]){
      if(!index.has(category_id))index.set(category_id,new Set());
      index.get(category_id).add(product_id);
    }
    return index;
  },[resource.data?.links]);
  const {name,manufacturer,category,sort}=filter;
  const rows=useMemo(()=>{
    const search=name.trim().toLowerCase(),members=byCategory.get(category);
    const matching=(resource.data?.items??[]).filter(row=>
      (!manufacturer||row.manufacturer_id===manufacturer)&&(!category||members?.has(row.id))&&
      row.name.toLowerCase().includes(search));
    if(sort==='price')matching.sort((a,b)=>(hasPrice(a.price)?Number(a.price):Infinity)-(hasPrice(b.price)?Number(b.price):Infinity));
    if(sort==='name')matching.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
    return matching;
  },[resource.data?.items,byCategory,name,manufacturer,category,sort]);
  const chips=[
    ['name','검색어',filter.name],['manufacturer','제조사',new Map(manufacturers).get(filter.manufacturer)||filter.manufacturer],
    ['category','카테고리',resource.data?.categories.find(row=>row.id===filter.category)?.name||filter.category],
    ['sort','정렬',filter.sort!=='display'&&(sortLabels[filter.sort]||filter.sort)]
  ].filter(([, ,value])=>value);
  return <><Breadcrumb title="휴대폰"/><Section title="휴대폰 전체 모델" reveal={false} description="기종부터 통신사별 요금과 지원금까지 확인하세요.">
    <div className="filters"><label>모델 검색<input type="search" value={filter.name} onChange={e=>update('name',e.target.value)} placeholder="모델명 입력"/></label>
      <label>제조사<select value={filter.manufacturer} onChange={e=>update('manufacturer',e.target.value)}><option value="">전체</option>{manufacturers.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>카테고리<select value={filter.category} onChange={e=>update('category',e.target.value)}><option value="">전체</option>{resource.data?.categories.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}</select></label>
      <label>정렬<select value={filter.sort} onChange={e=>update('sort',e.target.value)}>{Object.entries(sortLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
    {chips.length>0&&<ul className="filter-chips" aria-label="적용한 검색 조건">{chips.map(([key,label,value])=>
      <li key={key}><button type="button" onClick={()=>update(key,'')} aria-label={label+' '+value+' 해제'}>{label} · {value} <span aria-hidden="true">×</span></button></li>)}</ul>}
    <Status resource={resource} skeleton/>{resource.data&&<div className="results-toolbar"><p role="status">전체 {resource.data.items.length}개 중 <strong>{rows.length}개</strong> 모델</p>{(rows.length>0||!filtered)&&<button type="button" className="btn" disabled={!filtered} onClick={resetFilters}>검색 조건 초기화</button>}</div>}
    <div className="card-grid columns-4">{rows.map(item=><Link key={item.id} className="service-card catalog-card" to={'/phones/'+item.id}><small>{item.sample?'전시 예시':item.closed?'상담 마감':item.manufacturer}</small>{item.image&&<img src={item.image} alt="" loading="lazy"/>}<h3>{item.name}</h3><p>{hasPrice(item.price)?won(item.price)+'부터':'상담 문의'}</p><span>조건 선택하기 ›</span></Link>)}</div>
    {resource.data&&!rows.length&&<EmptyCatalog items={resource.data.items} filtered={filtered} onReset={resetFilters}/>}</Section></>;
}
const selectors=[['carrier','구매할 통신사'],['join_type','가입 유형'],['storage','용량'],['plan_id','요금제']];
const preferredOptions={carrier:['SKT','KT','LG U+','LGU+'],join_type:['기기변경','신규가입','번호이동']};
/** @type {import('../../../shared/quote.js').InstallmentMonths[]} */
const installmentMonths=[24,30,36];
/** @type {[import('../../../shared/quote.js').InstallmentMonths, string][]} */
const installmentOptions=installmentMonths.map(value=>[value,value+'개월']);
function optionOrder(key,value) {
  const order=preferredOptions[key];
  const index=order.indexOf(value);
  return index<0?order.length:index;
}
const purchaseHelp={
  plan:'요금제 옆 금액은 매달 내는 통신 요금의 기본 금액입니다. 기기 할부금은 월 예상 납부액에서 더해집니다.',
  discount:'공통지원금은 기기값을 한 번 낮추고, 선택약정은 매달 통신 요금을 할인합니다. 두 방식 중 하나를 골라 비교할 수 있습니다.',
  months:'단말기 원금을 몇 달에 나눠 낼지 정합니다. 할부 기간을 바꿔도 요금제 월정액은 그대로입니다.'
};

function QuoteLine({label,help,amount,variant=''}) {
  return <div className={variant?'quote-line quote-'+variant:'quote-line'}>
    <span className="quote-field-title">{label}<QuoteHelp label={label}>{help}</QuoteHelp></span>
    {variant==='total'?<strong>{amount}</strong>:<b key={variant==='extra'?amount:undefined}>{amount}</b>}
  </div>;
}

function QuoteSummary({row,result}) {
  const contract=result.mode==='contract';
  const supportHelp=contract?'선택약정으로 계산할 때는 공통지원금을 기기값에서 빼지 않아 0원으로 표시합니다.':
    result.pending?'이 조건의 공통지원금이 아직 확인되지 않았습니다. 지금 보이는 단말기 원금과 월 예상 납부액은 공통지원금을 빼기 전 금액입니다.':
    '선택한 통신사·가입 유형·요금제에 적용되는 기기 할인액입니다. 이 금액만큼 단말기 원금이 줄어듭니다.';
  const discountHelp=contract?'선택한 요금제의 월정액은 '+won(row.fee)+'입니다. 선택약정 25%를 적용하면 매달 '+won(result.discount)+'을 할인받습니다.':
    '선택약정을 고르면 요금제 월정액의 25%를 매달 할인합니다. 지금은 공통지원금을 선택해 월 요금 할인은 0원입니다.';
  const planFee=won(row.fee-result.discount),installment=won(result.installment);
  const planHelp=contract?'요금제 월정액 '+won(row.fee)+'에서 선택약정 할인 '+won(result.discount)+'을 뺀 금액입니다.':
    '공통지원금을 선택하면 선택약정 할인이 적용되지 않아 요금제 월정액을 그대로 납부합니다.';
  const monthlyHelp='월 통신요금 '+planFee+'과 월 기기 할부금 '+installment+'을 더했습니다. '+
    (result.pending?'공통지원금 확인 전 금액이며, 할부 이자는 제외합니다.':'할부 이자는 제외합니다.');
  return <div className="quote-box">
    <QuoteLine label="출고가" amount={won(row.price)} help="선택한 용량의 휴대폰 가격입니다. 기기 지원금을 빼기 전 금액입니다."/>
    <QuoteLine label="공통지원금" amount={result.pending?'확인 중':won(result.support)} help={supportHelp}/>
    <QuoteLine label="선택약정 월 할인" amount={won(result.discount)} help={discountHelp}/>
    <QuoteLine label="추가 지원금" amount={won(row.extra)} help="혜택소 단독 추가 지원금" variant="extra"/>
    <QuoteLine label="단말기 원금" amount={won(result.principal)} help="출고가에서 적용되는 기기 지원금을 뺀 뒤 할부로 나눠 낼 금액입니다."/>
    <QuoteLine label="월 기기 할부금" amount={installment} variant="installment"
      help={'단말기 원금을 '+result.months+'개월로 나눈 금액입니다. 1원 미만은 올리고 할부 이자는 제외합니다.'}/>
    <QuoteLine label="월 요금제 금액" amount={planFee} help={planHelp}/>
    <QuoteLine label="월 예상 납부액" amount={won(result.monthly)} help={monthlyHelp} variant="total"/>
    <small>할부 이자 제외. {result.pending&&'공통지원금 차감 전 금액입니다.'}</small>
  </div>;
}

/** @typedef {{support: ReturnType<typeof estimate>, contract: ReturnType<typeof estimate>, saving: number | null}} Comparison */

/** @param {{comparison: Comparison, mode: import('../../../shared/quote.js').DiscountMode, id: string}} props */
function OptionCost({comparison,mode,id}) {
  const current=comparison[mode];
  const other=comparison[mode==='contract'?'support':'contract'];
  return <span className="option-cost" id={id}>
    <span>월 {won(current.monthly)}</span>
    {current.pending&&<small>공통지원금 확인 전</small>}
    {comparison.saving!==null&&current.monthly<other.monthly&&
      <small className="price-advantage">월 {won(comparison.saving)} 유리</small>}
  </span>;
}

/**
 * @template {string | number} T
 * @param {{label: string, options: [T, string][], selected?: T, onSelect: (value: T) => void,
 *   hints?: Record<string,string>, help?: string, children?: import('react').ReactNode,
 *   comparison?: Comparison | null}} props
 */
function PurchaseOptions({label,options,selected,onSelect,hints,help,comparison,children}) {
  const comparisonId=useId();
  const columns=Math.max(2,Math.min(options.length,3));
  /** @type {import('react').CSSProperties & {'--option-columns': number}} */
  const gridStyle={'--option-columns':columns};
  return <fieldset className="purchase-group" aria-label={help?label:undefined}>
    <legend>{help?<span className="quote-field-title">{label}<QuoteHelp label={label}>{help}</QuoteHelp></span>:label}</legend>
    <div className="purchase-buttons" style={gridStyle}>
      {options.map(([value,name])=><button key={value} type="button" title={hints?.[name]} aria-pressed={selected===value}
        aria-label={comparison?name:undefined} aria-describedby={comparison?comparisonId+value:undefined}
        onClick={()=>onSelect(value)}>{name}
        {comparison&&(value==='support'||value==='contract')&&
          <OptionCost comparison={comparison} mode={value==='support'?'support':'contract'} id={comparisonId+value}/>}</button>)}
    </div>
    {comparison?.saving===0&&<small>두 방식의 월 예상 납부액이 같습니다.</small>}
    {children}
  </fieldset>;
}
/** @param {{src:string,label:string,description?:string}} props */
function PhonePhoto({src,label,description}) {
  const [view,setView]=useState('closed');
  const trigger=useRef(/** @type {HTMLButtonElement|null} */ (null));
  const viewport=useRef(/** @type {HTMLDivElement|null} */ (null));
  const zoomed=view==='zoom';
  useEffect(()=>{
    const area=viewport.current;
    if(zoomed&&area)area.scrollTo((area.scrollWidth-area.clientWidth)/2,(area.scrollHeight-area.clientHeight)/2);
  },[zoomed]);
  function open() {
    setView(window.matchMedia('(max-width: 700px)').matches?'zoom':'fit');
  }
  function close() {
    setView('closed');
    requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
  }
  return <div className="phone-media">
    <button type="button" className="phone-photo" ref={trigger} aria-label={label+' 사진 확대'} aria-haspopup="dialog" onClick={open}>
      <img src={src} alt={label}/>
      <span aria-hidden="true"><ZoomIn size={20}/></span>
    </button>
    {description&&<p className="preserve">{description}</p>}
    {view!=='closed'&&<Modal className="phone-viewer" title={label} onClose={close}>
      <div className="phone-viewer-scroll" ref={viewport}>
        <button type="button" className="phone-photo" aria-label={zoomed?'사진 전체 보기':'사진 두 배 확대'}
          aria-pressed={zoomed} onClick={()=>setView(zoomed?'fit':'zoom')}>
          <img src={src} alt={label}/>
          <span aria-hidden="true">{zoomed?<ZoomOut size={20}/>:<ZoomIn size={20}/>}</span>
        </button>
      </div>
    </Modal>}
  </div>;
}

/** @param {{item: import('../../../shared/quote.js').PhoneProduct, retry: () => void}} props */
function Calculator({item,retry}) {
  const {settings}=useSite();
  const [selection,setSelection]=useState(/** @type {import('../../../shared/quote.js').PhoneSelection} */ ({}));
  const [color,setColor]=useState(item.colors[0]?.name||'');
  const [mode,setMode]=useState(/** @type {import('../../../shared/quote.js').DiscountMode} */ ('support'));
  const [months,setMonths]=useState(/** @type {import('../../../shared/quote.js').InstallmentMonths} */ (24));
  const planId=useId();
  const tracked=useRef({product:'',configured:false});
  useEffect(()=>{
    if(tracked.current.product===item.id)return;
    tracked.current={product:item.id,configured:false};
    void api('/product-events/'+encodeURIComponent(item.id),{method:'POST',body:{kind:'view'}}).catch(()=>{});
  },[item.id]);
  const hasOffers=item.offers.length>0;
  const options=(level,values)=>item.offers.filter(row=>selectors.slice(0,level).every(([key])=>!values[key]||values[key]===row[key]));
  function select(level,value) {
    if(!tracked.current.configured){
      tracked.current.configured=true;
      void api('/product-events/'+encodeURIComponent(item.id),{method:'POST',body:{kind:'configure'}}).catch(()=>{});
    }
    setSelection(prior=>{
      const next={...prior,[selectors[level][0]]:value};
      for(let i=level+1;i<selectors.length;i++) {
        const key=selectors[i][0];
        if(next[key]&&!options(i,next).some(row=>row[key]===next[key]))delete next[key];
      }
      return next;
    });
  }
  const row=selectors.every(([key])=>selection[key])?options(selectors.length,selection)[0]:null;
  const canConsult=!item.sample&&!item.closed&&Boolean(row||settings.help_enabled===1);
  const validPrices=row&&[row.price,row.extra,row.fee].every(hasPrice)&&(!row.support_known||hasPrice(row.support));
  const comparison=useMemo(()=>{
    if(!validPrices)return null;
    const support=estimate(row,'support',months),contract=estimate(row,'contract',months);
    return {support,contract,saving:support.pending?null:Math.abs(support.monthly-contract.monthly)};
  },[row,validPrices,months]);
  const result=comparison?.[mode];
  const setPhone=useConsultation()?.setPhone;
  /** @type {import('../../../shared/consultation.js').PhoneConsultation} */
  const phoneRequest=useMemo(()=>({
    detail:phoneInquiry({model:item.name,color,selection,row,result,mode:hasOffers?mode:null,months:hasOffers?months:null}),
    summary:{model:item.name,storage:selection.storage,carrier:selection.carrier,plan:row?.plan,monthly:result?.monthly,
      pending:result?.pending,configured:Boolean(row)},
    quoteInput:{productId:item.id,color,selection,offerId:row?.id,version:row?.version,mode,months},
    resetConditions(){setSelection({});setColor(item.colors[0]?.name||'');setMode('support');setMonths(24);},
    onQuoteChanged:retry
  }),[item,color,selection,hasOffers,row,mode,months,result,retry]);
  useEffect(()=>{
    if(!setPhone||!canConsult)return;
    setPhone(phoneRequest);
    return ()=>setPhone(null);
  },[setPhone,canConsult,phoneRequest]);
  const picture=item.colors.find(entry=>entry.name===color)?.image||item.image;
  const joins={기기변경:settings.join_change,신규가입:settings.join_new,번호이동:settings.join_port};
  return <div className={picture?'phone-detail':'phone-detail no-photo'}>
    {picture&&<PhonePhoto src={picture} label={[item.name,color].filter(Boolean).join(' ')} description={item.description}/>}
    <div>
      {!picture&&item.description&&<p className="preserve">{item.description}</p>}
      <section className="form-panel purchase-panel" aria-labelledby="purchase-heading"><h2 id="purchase-heading">구매 조건 선택</h2>
      {item.colors.length>0&&<PurchaseOptions label="색상" options={item.colors.map(({name})=>[name,name])} selected={color} onSelect={setColor}/>}
      {hasOffers&&selectors.map(([key,label],level)=>{
        const available=[...new Map(options(level,selection).map(option=>[option[key],key==='plan_id'?option.plan+' · '+won(option.fee):option[key]]))];
        if(preferredOptions[key])available.sort(([left],[right])=>optionOrder(key,left)-optionOrder(key,right));
        if(key==='plan_id')return <div className="purchase-plan" key={key}>
          <div className="quote-field-title"><label htmlFor={planId}>{label}</label><QuoteHelp label={label}>{purchaseHelp.plan}</QuoteHelp></div>
          <select id={planId} value={selection[key]??''} onChange={e=>select(level,e.target.value)}>
            <option value="">요금제 선택</option>{available.map(([value,name])=><option key={value} value={value}>{name}</option>)}
          </select>
        </div>;
        const isJoin=key==='join_type';
        return <PurchaseOptions key={key} label={label} options={available} selected={selection[key]} onSelect={value=>select(level,value)} hints={isJoin?joins:undefined}>
          {isJoin&&<details className="join-help"><summary>가입 유형 설명</summary>{Object.entries(joins).map(([name,help])=><p key={name}><strong>{name}</strong> {help}</p>)}</details>}
        </PurchaseOptions>;
      })}
      {hasOffers&&<div className="purchase-payment">
        <PurchaseOptions label="할인 방식" help={purchaseHelp.discount} options={discountOptions} comparison={comparison} selected={mode} onSelect={setMode}/>
        <PurchaseOptions label="할부 개월" help={purchaseHelp.months} options={installmentOptions} selected={months} onSelect={setMonths}/>
      </div>}
      {result?<QuoteSummary row={row} result={result}/>:<p className="message">{row?'정확한 견적은 상담으로 확인해 주세요.':hasOffers?'통신사, 가입 유형, 용량, 요금제를 선택해 주세요.':'이 모델의 통신사와 요금제 조건을 준비 중입니다.'}</p>}
    </section>
    </div>
    <aside className="quote-dock" aria-label="견적 요약">
      <div className="dock-model"><b>{item.name}</b><small>{[selection.carrier,selection.storage,row?.plan].filter(Boolean).join(' · ')}</small></div>
      <div className="dock-amount" aria-live="polite"><span>월 예상 납부액</span>
        <strong>{row?won(result?.monthly):'조건 선택 전'}</strong>
        <small>{result?.pending?'공통지원금 확인 전':row?'할부 이자 제외':hasOffers?selectors.filter(([key])=>selection[key]).length+'/4개 조건 선택':'요금제 준비 중'}</small>
      </div>
      {canConsult?<ConsultationLink className="btn primary phone-consultation-button" service="휴대폰" fromPhone>{row?'이 조건으로 상담하기':'휴대폰 상담하기'}</ConsultationLink>:
        <span className="dock-state">{item.sample?'전시 예시 상품':item.closed?'상담 접수 마감':'구매 조건을 선택해 주세요.'}</span>}
    </aside>
  </div>;
}
export function PhoneDetail() {
  const {id}=useParams();
  /** @type {import('../hooks/data.js').Resource<import('../../../shared/quote.js').PhoneProduct>} */
  const resource=useResource(id?'/products/'+encodeURIComponent(id):null,{keepData:true});
  return <><Breadcrumb title="휴대폰 상세"/><Section title={resource.data?.name||'휴대폰 상세'} className="phone-quote-page" reveal={false}><Status resource={resource} skeleton/>{resource.data&&<QuoteHelpScope key={resource.data.id}><Calculator item={resource.data} retry={resource.retry}/></QuoteHelpScope>}</Section></>;
}
