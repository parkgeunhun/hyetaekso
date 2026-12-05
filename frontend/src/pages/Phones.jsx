import {FormattedText} from '../components/RichText.jsx';
// @ts-check

import { useEffect,useId,useMemo,useRef,useState } from 'react';
import { useParams,useSearchParams } from 'react-router-dom';
import {api} from '../services/api.js';
import { useResource } from '../hooks/data.js';
import { useSite } from '../layouts/SiteLayout.jsx';
import {phonePhotos,isExamplePhoto} from '../../../shared/color-photos.js';
import './phone-gallery.css';
import {fitPhonePhoto} from '../components/fitPhonePhoto.js';
import { ChevronLeft,ChevronRight,ZoomIn,ZoomOut } from 'lucide-react';
import { Breadcrumb,Modal,Section,Status } from '../components/common.jsx';
import { estimate,bestEstimate,isPublicPhone } from '../../../shared/quote.js';
import QuoteHelp,{QuoteHelpScope} from '../components/QuoteHelp.jsx';
import { ConsultationLink,useConsultation } from '../components/ConsultationLink.jsx';
import { discountOptions,phoneInquiry } from '../../../shared/consultation.js';

import { hasPrice, won } from '../services/money.js';
import { phoneSwatch } from './phone-colors.js';

export { default as Catalog } from './PhoneCatalog.jsx';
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
        onClick={()=>onSelect(value)}>
        {label==='색상'&&<i className="phone-swatch" aria-hidden="true" style={{background:phoneSwatch(name)}}/>}{name}
        {label==='할인 방식'&&<small className="discount-subtitle">{value==='support'?'기기값 바로 할인':'매달 통신비 25% 할인'}</small>}
        {comparison&&(value==='support'||value==='contract')&&
          <OptionCost comparison={comparison} mode={value==='support'?'support':'contract'} id={comparisonId+value}/>}</button>)}
    </div>
    {comparison?.saving===0&&<small>두 방식의 월 예상 납부액이 같습니다.</small>}
    {children}
  </fieldset>;
}
/** @param {{item: import('../../../shared/quote.js').PhoneProduct, color: string, photo:string, overview:boolean, onPhoto:(url:string, overview?:boolean)=>void}} props */
function PhonePhoto({item,color,photo,overview,onPhoto}) {
  const placeholder=/폴드|fold/i.test(item.name)?'/media/catalog-fold.svg':'/media/catalog-phone.svg';
  const [failed,setFailed]=useState(()=>new Set());
  const covers=phonePhotos(item).filter(url=>!failed.has(url));
  const variants=phonePhotos(item.colors.find(entry=>entry.name===color)).filter(url=>!failed.has(url));
  const showCovers=Boolean(covers.length && (overview || !variants.length));
  const photos=showCovers?covers:variants;
  const group=showCovers?'대표':color;
  const index=Math.max(0,photos.indexOf(photo));
  const selected=photos[index];
  const target=selected||item.colors.flatMap(phonePhotos).find(url=>!failed.has(url))||placeholder;
  const strip=useRef(/** @type {HTMLDivElement|null} */ (null));
  useEffect(()=>{
    const track=strip.current;
    const current=track?.querySelector('button[aria-pressed="true"]');
    if(track&&current){
      const bounds=track.getBoundingClientRect(), rect=current.getBoundingClientRect();
      if(rect.left<bounds.left||rect.right>bounds.right)track.scrollLeft+=rect.left-bounds.left+(rect.width-bounds.width)/2;
    }
  },[selected]);
  // Keep the last loaded photo visible until the current selection is ready.
  const [loaded,setLoaded]=useState(placeholder);
  const src=failed.has(loaded)?placeholder:loaded;
  useEffect(()=>{
    if(target===src)return;
    const next=new Image();
    next.onload=()=>setLoaded(target);
    next.onerror=()=>setFailed(prior=>new Set(prior).add(target));
    next.src=target;
    return ()=>{next.onload=null;next.onerror=null;};
  },[target,src]);
  const fallback=()=>{if(src!==placeholder)setFailed(prior=>new Set(prior).add(src));};
  const pictured=item.colors.find(entry=>phonePhotos(entry).includes(src))?.name;
  const caption=isExamplePhoto(src)?'대체 이미지':src===placeholder?'예시 사진':
    src===selected?(showCovers?'대표 사진':color):pictured+' 사진';
  const label=[item.name,caption].filter(Boolean).join(' ');
  const badge=src!==target?'사진 불러오는 중…':!color||overview||caption===color?caption:color+' 선택 · '+caption;
  const [view,setView]=useState('closed');
  const trigger=useRef(/** @type {HTMLButtonElement|null} */ (null));
  const viewport=useRef(/** @type {HTMLDivElement|null} */ (null));
  const zoomed=view==='zoom';
  useEffect(()=>{
    const area=viewport.current;
    if(zoomed&&area)area.scrollTo((area.scrollWidth-area.clientWidth)/2,(area.scrollHeight-area.clientHeight)/2);
  },[zoomed,src]);
  useEffect(()=>{
    if(view==='closed'||photos.length<2)return;
    /** @param {KeyboardEvent} event */
    function navigate(event) {
      if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
      event.preventDefault();
      onPhoto(photos[(index+(event.key==='ArrowLeft'?-1:1)+photos.length)%photos.length]);
    }
    window.addEventListener('keydown',navigate);
    return ()=>window.removeEventListener('keydown',navigate);
  },[view,photos,index,onPhoto]);
  function open() {
    setView(window.matchMedia('(max-width: 700px)').matches?'zoom':'fit');
  }
  function close() {
    setView('closed');
    requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
  }
  const pager=photos.length>1&&<div className="phone-gallery-pager">
    <button type="button" aria-label="이전 사진" onClick={()=>onPhoto(photos[(index+photos.length-1)%photos.length])}><ChevronLeft size={19} aria-hidden="true"/></button>
    <span aria-live="polite">{index+1} / {photos.length}</span>
    <button type="button" aria-label="다음 사진" onClick={()=>onPhoto(photos[(index+1)%photos.length])}><ChevronRight size={19} aria-hidden="true"/></button>
  </div>;
  return <div className="phone-media">
    <button type="button" className="phone-photo" ref={trigger} aria-label={label+' 사진 확대'} aria-haspopup="dialog" onClick={open}>
      <img key={src} src={src} onLoad={e=>fitPhonePhoto(e.currentTarget)} onError={fallback} alt={label}/>
      {(color||isExamplePhoto(src))&&<strong className="photo-color-badge" aria-live="polite">{badge}</strong>}
      <span aria-hidden="true"><ZoomIn size={20}/></span>
    </button>
    {covers.length>0&&variants.length>0&&(covers.length>1||variants.length>1)&&
      <div className="phone-gallery-mode" role="group" aria-label="사진 종류">
        <button type="button" aria-pressed={showCovers} onClick={()=>onPhoto('',true)}>대표 사진</button>
        <button type="button" aria-pressed={!showCovers} onClick={()=>onPhoto('',false)}>{color} 사진</button>
      </div>}
    {photos.length>1&&<div className="phone-gallery-strip" ref={strip} role="group" aria-label={group+' 사진 목록'}>
      {photos.map((url,i)=><button type="button" key={url} aria-label={group+' '+(i+1)+'번 사진'+(isExamplePhoto(url)?' (대체)':'')} aria-pressed={url===selected}
        onClick={()=>onPhoto(url)}>
        <img src={url} alt="" onError={()=>setFailed(prior=>new Set(prior).add(url))}/>
      </button>)}
    </div>}
    {item.description&&<FormattedText text={item.description}/>}
    {view!=='closed'&&<Modal className="phone-viewer" title={label} onClose={close}>
      <div className="phone-viewer-scroll" ref={viewport}>
        <button type="button" className="phone-photo" aria-label={zoomed?'사진 전체 보기':'사진 두 배 확대'}
          aria-pressed={zoomed} onClick={()=>setView(zoomed?'fit':'zoom')}>
          <img key={src} src={src} onError={fallback} alt={label}/>
          <span aria-hidden="true">{zoomed?<ZoomOut size={20}/>:<ZoomIn size={20}/>}</span>
        </button>
      </div>
      {pager}
    </Modal>}
  </div>;
}

/** @param {import('../../../shared/quote.js').PhoneOffer[]} offers
 * @param {24 | 36} months @param {boolean} fromCatalog */
function initialQuote(offers,months,fromCatalog) {
  const candidates=offers.map(row=>({row,result:bestEstimate(row,months)}))
    .filter(entry=>entry.result)
    .sort((a,b)=>(fromCatalog?a.result.monthly-b.result.monthly:0)||
      optionOrder('carrier',a.row.carrier)-optionOrder('carrier',b.row.carrier)||
      optionOrder('join_type',a.row.join_type)-optionOrder('join_type',b.row.join_type)||
      a.row.price-b.row.price||a.row.fee-b.row.fee||a.row.id.localeCompare(b.row.id));
  const first=candidates[0]?.row;
  if(!first)return {selection:{},mode:/** @type {const} */ ('support')};
  const plans=candidates.filter(({row})=>row.carrier===first.carrier&&row.join_type===first.join_type&&row.storage===first.storage);
  const {row,result}=fromCatalog?candidates[0]:plans[Math.floor((plans.length-1)/2)];
  const {carrier,join_type,storage,plan_id}=row;
  return {selection:{carrier,join_type,storage,plan_id},mode:result.mode};
}

/** @param {{item: import('../../../shared/quote.js').PhoneProduct, retry: () => void}} props */
function Calculator({item,retry}) {
  const {settings}=useSite();
  const [params]=useSearchParams();
  const term=params.get('months');
  const initialMonths=term==='36'?36:24;
  const [preset]=useState(()=>{
    const linked=item.preferredStorage?item.offers.filter(row=>row.storage===item.preferredStorage):[];
    return initialQuote(linked.length?linked:item.offers,initialMonths,term==='24'||term==='36');
  });
  const [selection,setSelection]=useState(/** @type {import('../../../shared/quote.js').PhoneSelection} */ (preset.selection));
  const initialGallery={color:item.colors[0]?.name||'',photo:'',overview:(item.images?.length??0)>1};
  const [{color,photo,overview},setGallery]=useState(initialGallery);
  const [mode,setMode]=useState(/** @type {import('../../../shared/quote.js').DiscountMode} */ (preset.mode));
  const [months,setMonths]=useState(/** @type {import('../../../shared/quote.js').InstallmentMonths} */ (initialMonths));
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
        const candidates=options(i,next);
        const available=[...new Set(candidates.map(row=>row[key]))];
        if(available.length===1)next[key]=available[0];
        else if(key==='plan_id'&&next.storage&&next.join_type&&next.carrier&&!available.includes(next.plan_id)){
          const fee=item.offers.find(row=>row.plan_id===prior.plan_id)?.fee??0;
          next.plan_id=candidates.sort((a,b)=>Math.abs(a.fee-fee)-Math.abs(b.fee-fee)||a.fee-b.fee)[0]?.plan_id;
        }
        else if(!available.includes(next[key]))delete next[key];
      }
      return next;
    });
  }
  const row=selectors.every(([key])=>selection[key])?options(selectors.length,selection)[0]:null;
  const canConsult=isPublicPhone(item)&&!item.closed&&Boolean(row||settings.help_enabled===1);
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
    linkedFrom:item.linkedFrom,
    detail:phoneInquiry({model:item.name,color,selection,row,result,mode:hasOffers?mode:null,months:hasOffers?months:null}),
    summary:{model:item.name,storage:selection.storage,carrier:selection.carrier,plan:row?.plan,monthly:result?.monthly,
      pending:result?.pending,configured:Boolean(row)},
    quoteInput:{productId:item.id,color,selection,offerId:row?.id,version:row?.version,mode,months},
    resetConditions(){setSelection({});setGallery({color:item.colors[0]?.name||'',photo:'',overview:(item.images?.length??0)>1});setMode('support');setMonths(24);},
    onQuoteChanged:retry
  }),[item,color,selection,hasOffers,row,mode,months,result,retry]);
  useEffect(()=>{
    if(!setPhone||!canConsult)return;
    setPhone(phoneRequest);
    return ()=>setPhone(null);
  },[setPhone,canConsult,phoneRequest]);
  const joins={기기변경:settings.join_change,신규가입:settings.join_new,번호이동:settings.join_port};
  return <div className="phone-detail">
    <PhonePhoto item={item} color={color} photo={photo} overview={overview} onPhoto={(url,cover=overview)=>setGallery({color,photo:url,overview:cover})}/>
    <div>
      <section className="form-panel purchase-panel" aria-labelledby="purchase-heading"><h2 id="purchase-heading">구매 조건 선택</h2>
      {item.colors.length>0&&<PurchaseOptions label="색상" options={item.colors.map(({name})=>[name,name])} selected={color} onSelect={name=>setGallery({color:name,photo:'',overview:false})}/>}
      {hasOffers&&selectors.map(([key,label],level)=>{
        const choices=options(level,selection);
        if(key==='plan_id')choices.sort((a,b)=>a.fee-b.fee||a.plan.localeCompare(b.plan,'ko'));
        if(key==='storage')choices.sort((a,b)=>a.price-b.price||a.storage.localeCompare(b.storage,'ko',{numeric:true}));
        const available=[...new Map(choices.map(option=>[option[key],key==='plan_id'?option.plan+' · '+won(option.fee):option[key]]))];
        if(preferredOptions[key])available.sort(([left],[right])=>optionOrder(key,left)-optionOrder(key,right));
        if(key==='plan_id')return <div className="purchase-plan" key={key}>
          <div className="quote-field-title"><label htmlFor={planId}>{label}</label><QuoteHelp label={label}>{purchaseHelp.plan}</QuoteHelp></div>
          <select id={planId} value={selection[key]??''} onChange={e=>select(level,e.target.value)}>
            <option value="" disabled>요금제 선택</option>{available.map(([value,name])=><option key={value} value={value}>{name}</option>)}
          </select>
        </div>;
        const isJoin=key==='join_type';
        return <PurchaseOptions key={key} label={label} options={available} selected={selection[key]} onSelect={value=>select(level,value)} hints={isJoin?joins:undefined}>
          {isJoin&&<details className="join-help"><summary>가입 유형 설명</summary>{Object.entries(joins).map(([name,help])=><div key={name}><strong>{name}</strong> <FormattedText text={help} as="span"/></div>)}</details>}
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
        <span className="dock-state">{!isPublicPhone(item)?'관리자 미리보기':item.closed?'상담 접수 마감':'구매 조건을 선택해 주세요.'}</span>}
    </aside>
  </div>;
}
export function PhoneDetail() {
  const {id}=useParams();
  /** @type {import('../hooks/data.js').Resource<import('../../../shared/quote.js').PhoneProduct>} */
  const resource=useResource(id?'/products/'+encodeURIComponent(id):null,{keepData:true});
  return <><Breadcrumb title="휴대폰 상세"/><Section title={resource.data?.name||'휴대폰 상세'} className="phone-quote-page" reveal={false}><Status resource={resource} skeleton/>{resource.data&&<QuoteHelpScope key={resource.data.id+':'+(resource.data.preferredStorage??'')}><Calculator item={resource.data} retry={resource.retry}/></QuoteHelpScope>}</Section></>;
}
