import {createContext,useContext,useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './quote-help.css';

const ActiveHelp=createContext(null);

export function QuoteHelpScope({children}) {
  const state=useState(null);
  return <ActiveHelp.Provider value={state}>{children}</ActiveHelp.Provider>;
}

export default function QuoteHelp({label,children}) {
  const [active,setActive]=useContext(ActiveHelp);
  const id=useId(),trigger=useRef(null),bubble=useRef(null),timer=useRef(null);
  const open=active?.id===id;

  function show(reason) {
    clearTimeout(timer.current);
    setActive(current=>current?.id===id&&(current.reason==='pinned'||reason==='hover')?current:{id,reason});
  }
  function close() {
    clearTimeout(timer.current);
    setActive(current=>current?.id===id?null:current);
  }
  function leave() {
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>setActive(current=>current?.id===id&&current.reason==='hover'?null:current),150);
  }
  useEffect(()=>()=>clearTimeout(timer.current),[]);

  useLayoutEffect(()=>{
    if(!open)return;
    const button=trigger.current,tip=bubble.current,margin=8;
    const dialog=button.closest('dialog');
    function dismiss() {setActive(current=>current?.id===id?null:current);}
    function position() {
      const anchor=button.getBoundingClientRect();
      if(dialog) {
        // A native modal is above the document. Anchor the tip inside its scrollable surface.
        const rect=dialog.getBoundingClientRect();
        const x=anchor.left-rect.left-dialog.clientLeft,y=anchor.top-rect.top-dialog.clientTop;
        const width=dialog.clientWidth,height=dialog.clientHeight;
        if(y+anchor.height<=0||y>=height){dismiss();return;}
        tip.style.position='absolute';
        tip.style.maxWidth='min(19rem, '+(width-2*margin)+'px)';
        const box=tip.getBoundingClientRect();
        const right=x+anchor.width+4,below=height-y-anchor.height;
        const fitsRight=right+box.width+margin<=width;
        const left=fitsRight?right:x+(anchor.width-box.width)/2;
        const top=fitsRight?y+(anchor.height-box.height)/2:
          (below>=box.height+margin||below>=y?y+anchor.height:y-box.height);
        tip.style.left=Math.max(margin,Math.min(left,width-box.width-margin))+'px';
        tip.style.top=dialog.scrollTop+Math.max(margin,Math.min(top,height-box.height-margin))+'px';
        tip.style.visibility='visible';
        return;
      }
      const dock=button.closest('.phone-detail')?.querySelector('.quote-dock');
      const width=document.documentElement.clientWidth;
      const height=dock&&getComputedStyle(dock).position==='fixed'?dock.getBoundingClientRect().top:window.innerHeight;
      if(anchor.bottom<=0||anchor.top>=height){dismiss();return;}
      const row=button.closest('.quote-line')?.getBoundingClientRect()??anchor;
      const box=tip.getBoundingClientRect();
      const left=anchor.left+(anchor.width-box.width)/2;
      const below=height-row.bottom,above=row.top;
      const top=below>=box.height+margin||below>=above?row.bottom:row.top-box.height;
      tip.style.left=Math.max(margin,Math.min(left,width-box.width-margin))+'px';
      tip.style.top=Math.max(margin,Math.min(top,height-box.height-margin))+'px';
      tip.style.visibility='visible';
    }
    function outside(event) {if(!button.contains(event.target)&&!tip.contains(event.target))dismiss();}
    function escape(event) {
      if(event.key!=='Escape')return;
      if(dialog)event.preventDefault();
      dismiss();
    }
    position();
    const observer=new ResizeObserver(position);
    observer.observe(tip);
    if(dialog)observer.observe(dialog);
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,true);
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('keydown',escape);
    return ()=>{
      observer.disconnect();
      window.removeEventListener('resize',position);
      window.removeEventListener('scroll',position,true);
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('keydown',escape);
    };
  },[open,id,setActive]);

  return <>
    <button ref={trigger} className="quote-help-button" type="button" aria-label={label+' 도움말'}
      aria-expanded={open} aria-describedby={open?id:undefined}
      onPointerEnter={event=>{if(event.pointerType!=='touch')show('hover');}}
      onPointerLeave={leave}
      onFocus={event=>{if(event.currentTarget.matches(':focus-visible'))show('focus');}}
      onBlur={close}
      onClick={()=>{clearTimeout(timer.current);setActive(current=>current?.id===id&&current.reason==='pinned'?null:{id,reason:'pinned'});}}>
      <span aria-hidden="true">?</span>
    </button>
    {open&&createPortal(<span ref={bubble} id={id} role="tooltip" className="quote-help-popover"
      onPointerEnter={()=>clearTimeout(timer.current)} onPointerLeave={leave}>
      <span className="quote-help-copy">{children}</span>
    </span>,trigger.current.closest('dialog, .site-shell')??document.body)}
  </>;
}
