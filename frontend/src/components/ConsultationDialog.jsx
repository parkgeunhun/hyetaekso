import { lazy,Suspense,useCallback,useEffect,useRef,useState } from 'react';
import { useLocation,useMatch } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { ConsultationContext } from './ConsultationLink.jsx';
import { Modal,PageSkeleton } from './common.jsx';

const ConsultationForm=lazy(()=>import('../pages/Consultation.jsx').then(module=>({default:module.ConsultationForm})));

export default function ConsultationDialog({children,service,fromPhone}) {
  const {pathname}=useLocation();
  const [request,setRequest]=useState(null),[registration,setRegistration]=useState(null),[busy,setBusy]=useState(false);
  const opener=useRef(null);
  const productId=useMatch('/phones/:id')?.params.id;
  const setPhone=useCallback(quote=>setRegistration(quote?{pathname,quote}:null),[pathname]);
  const currentPhone=registration?.pathname===pathname&&registration.quote.quoteInput.productId===productId?registration.quote:null;
  useEffect(()=>{
    setRegistration(previous=>previous?.pathname===pathname?previous:null);
    setRequest(null);setBusy(false);opener.current=null;
  },[pathname]);
  function open(options,trigger) {
    opener.current=trigger;
    setRequest({...options,pathname,phone:options.fromPhone?currentPhone:null});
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
  return <ConsultationContext.Provider value={{open,setPhone}}>
    {children}
    <button type="button" className="consultation-launcher" aria-haspopup="dialog"
      onClick={event=>open({initialService:service,fromPhone},event.currentTarget)}>
      <MessageCircle size={22} strokeWidth={2} aria-hidden="true"/>
      <span>상담하기</span>
    </button>
    {request?.pathname===pathname&&<Modal title="상담 신청" className="consultation-dialog" onClose={close}>
      <Suspense fallback={<PageSkeleton compact/>}>
        <ConsultationForm initialService={request.initialService} detail={request.detail} {...linkedPhone} onClearQuote={linkedPhone?clearQuote:undefined}
          quoteUnavailable={Boolean(initialPhone&&!sameOffer)} onBusyChange={setBusy}/>
      </Suspense>
    </Modal>}
  </ConsultationContext.Provider>;
}
