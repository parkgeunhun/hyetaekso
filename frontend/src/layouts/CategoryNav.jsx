import {boardTitles,supportBoards} from '../pages/content.js';
import { useEffect, useRef, useState } from 'react';
import { NavLink,useLocation } from 'react-router-dom';
import { ConsultationLink } from '../components/ConsultationLink.jsx';
import { Menu, X, ChevronDown } from 'lucide-react';
import { customerServices } from '../../../shared/navigation.js';

export default function CategoryNav({navigation,settings,themeButton,service,fromPhone}) {
  const services = customerServices(navigation);
  const life=services.filter(item=>['moving','space','mobility','insurance'].includes(item.slug));
  const partners=services.filter(item=>['business','franchise'].includes(item.slug));
  const {pathname}=useLocation();
  const [expanded,setExpanded]=useState(null);
  const supportButton=useRef(null);
  const support=services.find(item=>item.slug==='support');
  const lifeButton=useRef(null);
  const close=()=>{setExpanded(null);setOpenPath(null);};
  const boardLinks=supportBoards.map(kind=><li key={kind}><NavLink to={'/board/'+kind} onClick={close}>{boardTitles[kind]}</NavLink></li>);
  const link=({slug,label})=><li key={slug}><NavLink to={'/'+slug} onClick={close} title={label}>{label}</NavLink></li>;
  const [openPath,setOpenPath]=useState(null);
  const open=openPath===pathname;
  useEffect(()=>{close();},[pathname]);
  const nav = useRef(null);
  const toggle = useRef(null);

  useEffect(() => {
    if (!open&&!expanded) return;
    function dismiss(event) {
      if (!nav.current?.contains(event.target)) close();
    }
    function escape(event) {
      if (event.key === 'Escape') {
        close();
        (expanded==='support'?supportButton:expanded?lifeButton:toggle).current?.focus();
      }
    }
    const mobile = window.matchMedia('(max-width: 900px)');
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    mobile.addEventListener('change', close);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
      mobile.removeEventListener('change', close);
    };
  }, [open,expanded]);

  return <nav ref={nav} className="category-nav" aria-label="주 메뉴"
    onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) close();}}>
    <NavLink className="phone-nav-link" to="/phones" onClick={close}>
      <svg className="phone-nav-icon" viewBox="0 0 18 24" width="18" height="24" aria-hidden="true">
        <rect x="2" y="1.5" width="14" height="21" rx="3.5" fill="var(--accent)" stroke="currentColor" strokeWidth="1.7"/>
        <path d="M4 5.2a1.7 1.7 0 0 1 1.7-1.7h6.6A1.7 1.7 0 0 1 14 5.2V9L4 15Z" fill="#fff" opacity=".48"/>
        <path d="M7.5 4h3M7 19.7h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
      <span>휴대폰</span>
    </NavLink>
    <ul className="category-links desktop-links">
      {services.filter(item=>['telecom','rental'].includes(item.slug)).map(link)}
      {life.length>0&&<li className="life-menu">
        <button type="button" ref={lifeButton} aria-expanded={expanded==='life'} aria-controls="life-links" onClick={()=>setExpanded(expanded==='life'?null:'life')}>
          생활 서비스 <ChevronDown size={15} aria-hidden="true"/>
        </button>
        <ul hidden={expanded!=='life'} id="life-links">{life.map(link)}</ul>
      </li>}
      {support&&<li className="life-menu support-dropdown">
        <NavLink to="/support" onClick={close}>{support.label}</NavLink>
        <button type="button" ref={supportButton} aria-label="고객센터 하위 메뉴" aria-expanded={expanded==='support'}
          aria-controls="support-links" onClick={()=>setExpanded(expanded==='support'?null:'support')}>
          <ChevronDown size={15} aria-hidden="true"/>
        </button>
        <ul hidden={expanded!=='support'} id="support-links">{boardLinks}</ul>
      </li>}
    </ul>
    {partners.length>0&&<ul className="category-links desktop-links partner-links">
      {partners.map(link)}
    </ul>}
    <ConsultationLink className="btn primary mobile-consult" service={service} fromPhone={fromPhone} aria-label="상담 신청">상담</ConsultationLink>
    {themeButton}
    <>
      <button ref={toggle} className="category-toggle" type="button" aria-label={open ? '전체 메뉴 닫기' : '전체 메뉴 열기'}
        aria-expanded={open} aria-controls="service-links" onClick={() => setOpenPath(open?null:pathname)}>
        {open ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
      </button>
      {open&&<div className="category-backdrop" aria-hidden="true" onPointerDown={event=>{
        event.preventDefault();setOpenPath(null);toggle.current?.focus({preventScroll:true});
      }}/>}
      <ul id="service-links" className={'category-links mobile-links' + (open ? ' mobile-open' : '')}>
        {services.map(link)}
        {support&&<li className="drawer-boards"><span>고객센터 게시판</span><ul>{boardLinks}</ul></li>}
        {(settings.phone||settings.hours)&&<li className="drawer-contact">
          {settings.phone&&<a href={'tel:'+settings.phone.replace(/[^+\d]/g,'')}>{settings.phone}</a>}
          {settings.hours&&<small>{settings.hours}</small>}
        </li>}
      </ul>
    </>
  </nav>;
}
