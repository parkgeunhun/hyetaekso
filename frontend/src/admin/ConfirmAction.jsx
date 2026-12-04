import {useState} from 'react';
import {Modal} from '../components/common.jsx';

export function ConfirmDialog({title,message,confirmLabel,onCancel,onConfirm,disabled,confirmTone='danger',children}) {
  return <Modal title={title} className="confirm-action" onClose={()=>{if(!disabled)onCancel();}}>
    <p>{message}</p>
    {children}
    <div className="actions">
      <button type="button" className="btn" disabled={disabled} onClick={onCancel}>취소</button>
      <button type="button" className={'btn '+confirmTone} disabled={disabled} onClick={onConfirm}>{confirmLabel}</button>
    </div>
  </Modal>;
}

export default function ConfirmAction({children,title,message,disabled,onConfirm,className='btn danger'}) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className={className} disabled={disabled} onClick={()=>setOpen(true)}>{children}</button>
    {open&&<ConfirmDialog title={title} message={message} confirmLabel={children} disabled={disabled}
      onCancel={()=>setOpen(false)} onConfirm={()=>{setOpen(false);void onConfirm();}}/>}
  </>;
}
