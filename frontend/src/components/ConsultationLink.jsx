// @ts-check

import { createContext,useContext } from 'react';
import { Link } from 'react-router-dom';

/**
 * @typedef {{initialService?: string, detail?: string, fromPhone?: boolean}} ConsultationOptions
 * @typedef {import('../../../shared/consultation.js').PhoneConsultation} PhoneConsultation
 * @typedef {{open: (options: ConsultationOptions, trigger: HTMLElement) => void,
 *   setPhone: (quote: PhoneConsultation | null) => void,
 *   setArticle: (article: ConsultationOptions | null) => void}} ConsultationActions
 */
export const ConsultationContext=createContext(/** @type {ConsultationActions | null} */ (null));
export const useConsultation=()=>useContext(ConsultationContext);

/** @param {Omit<import('react-router-dom').LinkProps, 'to'> & {service?: string, detail?: string, fromPhone?: boolean}} props */
export function ConsultationLink({service,detail,fromPhone=false,children,...props}) {
  const context=useConsultation();
  const query=new URLSearchParams();
  if(service)query.set('service',service);
  if(detail)query.set('detail',detail);
  const path='/consult'+(query.size?'?'+query:'');
  return <Link {...props} to={path} onClick={event=>{
    if(!context||event.defaultPrevented||event.button!==0||event.metaKey||event.altKey||event.ctrlKey||event.shiftKey)return;
    event.preventDefault();
    context.open({initialService:service,detail,fromPhone},event.currentTarget);
  }}>{children}</Link>;
}
