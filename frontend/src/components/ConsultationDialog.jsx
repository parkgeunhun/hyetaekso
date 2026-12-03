// @ts-check

import { lazy,Suspense,useCallback,useEffect,useId,useRef,useState } from 'react';
import { useLocation,useMatch } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, MessageCircle, Phone, X } from 'lucide-react';
import { KakaoIcon, kakaoChannel } from './SocialChannels.jsx';
import { ConsultationContext } from './ConsultationLink.jsx';
import { Modal,PageSkeleton } from './common.jsx';

const ConsultationForm=lazy(()=>import('../pages/Consultation.jsx').then(module=>({default:module.ConsultationForm})));

/**
 * @typedef {import('../../../shared/consultation.js').PhoneConsultation} PhoneConsultation
 * @typedef {import('./ConsultationLink.jsx').ConsultationOptions} ConsultationOptions
 * @typedef {ConsultationOptions & {pathname: string, phone: PhoneConsultation | null}} DialogRequest
 */
/** @param {{onPhone: (trigger: HTMLButtonElement) => void}} props */
function ConsultationLauncher({onPhone}) {
  const [expanded,setExpanded]=useState(false);
  const group=useRef(/** @type {HTMLDivElement | null} */ (null));
  const trigger=useRef(/** @type {HTMLButtonElement | null} */ (null));
  const phone=useRef(/** @type {HTMLButtonElement | null} */ (null));
  const optionsId=useId();
  function dismiss() {
    setExpanded(false);
    trigger.current?.focus({preventScroll:true});
  }
  useEffect(()=>{
    if(!expanded)return;
    phone.current?.focus({preventScroll:true});
    function outside(event) {
      if(!group.current?.contains(event.target))setExpanded(false);
    }
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside,true);
    return ()=>{
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('focusin',outside,true);
    };
  },[expanded]);
  return <div className="consultation-switch" ref={group} onKeyDown={event=>{
    if(expanded&&event.key==='Escape'){
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
  }}>
    <button type="button" className="consultation-launcher" ref={trigger} aria-expanded={expanded}
      aria-controls={expanded?optionsId:undefined} onClick={()=>setExpanded(!expanded)}>
      {expanded?<X size={22} aria-hidden="true"/>:<MessageCircle size={22} aria-hidden="true"/>}
      <span>{expanded?'닫기':'상담하기'}</span>
    </button>
    {expanded&&<div id={optionsId} className="consultation-options" role="group" aria-label="상담 방법 선택">
      <button type="button" ref={phone} aria-haspopup="dialog" onClick={()=>{
        setExpanded(false);
        if(trigger.current)onPhone(trigger.current);
      }}>
        <span className="channel-symbol"><Phone size={18} aria-hidden="true"/></span>
        전화 상담 신청
        <ChevronRight size={17} aria-hidden="true"/>
      </button>
      <a href={kakaoChannel} target="_blank" rel="noopener noreferrer" title="카카오톡 채널 열기 (새 창)" onClick={dismiss}>
        <span className="channel-symbol"><KakaoIcon/></span>
        카카오톡 상담 신청
        <ArrowUpRight size={17} aria-hidden="true"/>
      </a>
    </div>}
  </div>;
}

export default function ConsultationDialog({children,service,fromPhone}) {
  const {pathname}=useLocation();
  const [request,setRequest]=useState(/** @type {DialogRequest | null} */ (null));
  const [registration,setRegistration]=useState(/** @type {{pathname: string, quote: PhoneConsultation} | null} */ (null));
  const [article,setCurrentArticle]=useState(/** @type {{pathname: string, options: ConsultationOptions} | null} */ (null));
  /** @type {import('./ConsultationLink.jsx').ConsultationActions['setArticle']} */
  const setArticle=useCallback(options=>setCurrentArticle(options?{pathname,options}:null),[pathname]);
  const [busy,setBusy]=useState(false);
  const opener=useRef(/** @type {HTMLElement | null} */ (null));
  const productId=useMatch('/phones/:id')?.params.id;
  /** @type {import('./ConsultationLink.jsx').ConsultationActions['setPhone']} */
  const setPhone=useCallback(quote=>setRegistration(quote?{pathname,quote}:null),[pathname]);
  const quote=registration?.quote;
  const currentPhone=quote&&registration.pathname===pathname&&(quote.linkedFrom??quote.quoteInput.productId)===productId?quote:null;
  useEffect(()=>{
    setRegistration(previous=>previous?.pathname===pathname?previous:null);
    setRequest(null);setBusy(false);opener.current=null;
  },[pathname]);
  /** @param {import('./ConsultationLink.jsx').ConsultationOptions} options @param {HTMLElement} trigger */
  function open(options,trigger) {
    opener.current=trigger;
    const linkedArticle=article?.pathname===pathname&&!options.detail?article.options:null;
    setRequest({...options,...linkedArticle,pathname,phone:options.fromPhone?currentPhone:null});
  }
  function close() {
    if(busy)return;
    const trigger=opener.current;
    opener.current=null;
    setRequest(null);
    requestAnimationFrame(()=>trigger?.focus({preventScroll:true}));
  }
  const initialPhone=request?.phone;
  const sameOffer=currentPhone&&(!initialPhone?.quoteInput.offerId||currentPhone.quoteInput.offerId===initialPhone.quoteInput.offerId);
  const linkedPhone=initialPhone&&(sameOffer?currentPhone:initialPhone);
  function clearQuote() {
    linkedPhone?.resetConditions();
    setRequest(previous=>previous&&{...previous,phone:null,detail:'',initialService:'휴대폰'});
  }
  return <ConsultationContext.Provider value={{open,setPhone,setArticle}}>
    {children}
    {!productId&&<ConsultationLauncher key={pathname} onPhone={trigger=>open({initialService:service,fromPhone},trigger)}/>}
    {request?.pathname===pathname&&<Modal title="상담 신청" className="consultation-dialog" onClose={close}>
      <Suspense fallback={<PageSkeleton compact/>}>
        <ConsultationForm initialService={request.initialService} detail={request.detail} {...linkedPhone} onClearQuote={linkedPhone?clearQuote:undefined}
          quoteUnavailable={Boolean(initialPhone&&!sameOffer)} onBusyChange={setBusy}/>
      </Suspense>
    </Modal>}
  </ConsultationContext.Provider>;
}
