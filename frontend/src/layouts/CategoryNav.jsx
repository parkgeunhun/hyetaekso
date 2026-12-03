import { useEffect, useRef, useState } from 'react';
import { NavLink,useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { visibleServices } from '../../../shared/navigation.js';

export default function CategoryNav({navigation}) {
  const services = visibleServices(navigation);
  const {pathname}=useLocation();
  const [openPath,setOpenPath]=useState(null);
  const open=openPath===pathname;
  useEffect(()=>{setOpenPath(null);},[pathname]);
  const nav = useRef(null);
  const toggle = useRef(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!nav.current?.contains(event.target)) setOpenPath(null);
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setOpenPath(null);
        toggle.current?.focus();
      }
    }
    const mobile = window.matchMedia('(max-width: 900px)');
    const close = () => setOpenPath(null);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    mobile.addEventListener('change', close);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
      mobile.removeEventListener('change', close);
    };
  }, [open]);

  return <nav ref={nav} className="category-nav" aria-label="주 메뉴"
    onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setOpenPath(null);}}>
    <NavLink className="phone-nav-link" to="/phones" onClick={() => setOpenPath(null)}>
      <svg className="phone-nav-icon" viewBox="0 0 18 24" width="18" height="24" aria-hidden="true">
        <rect x="2" y="1.5" width="14" height="21" rx="3.5" fill="var(--accent)" stroke="currentColor" strokeWidth="1.7"/>
        <path d="M4 5.2a1.7 1.7 0 0 1 1.7-1.7h6.6A1.7 1.7 0 0 1 14 5.2V9L4 15Z" fill="#fff" opacity=".48"/>
        <path d="M7.5 4h3M7 19.7h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
      <span>휴대폰</span>
    </NavLink>
    {services.length > 0 && <>
      <button ref={toggle} className="category-toggle" type="button" aria-label={open ? '전체 메뉴 닫기' : '전체 메뉴 열기'}
        aria-expanded={open} aria-controls="service-links" onClick={() => setOpenPath(open?null:pathname)}>
        {open ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
      </button>
      {open&&<div className="category-backdrop" aria-hidden="true" onPointerDown={event=>{
        event.preventDefault();setOpenPath(null);toggle.current?.focus({preventScroll:true});
      }}/>}
      <ul id="service-links" className={'category-links' + (open ? ' mobile-open' : '')}>
        {services.map(({slug, label}) => <li key={slug}>
          <NavLink to={'/' + slug} title={label} onClick={() => setOpenPath(null)}>{label}</NavLink>
        </li>)}
      </ul>
    </>}
  </nav>;
}
