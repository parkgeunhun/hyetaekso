import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, Menu, Smartphone, X } from 'lucide-react';
import { navigationGroups } from '../../../shared/navigation.js';

export default function CategoryNav({navigation}) {
  const groups = navigationGroups(navigation);
  const {pathname} = useLocation();
  const [open, setOpen] = useState(null);
  const nav = useRef(null);
  const opener = useRef(null);

  function toggle(id, button) {
    opener.current = button;
    setOpen(current => current === id ? null : id);
  }

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!nav.current?.contains(event.target)) setOpen(null);
    }
    function escape(event) {
      if (event.key === 'Escape' && nav.current?.contains(document.activeElement)) {
        setOpen(null);
        opener.current?.focus();
      }
    }
    const mobile = window.matchMedia('(max-width: 900px)');
    const close = () => setOpen(null);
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
    onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);}}>
    <NavLink className="phone-nav-link" to="/phones" onClick={() => setOpen(null)}>
      <Smartphone size={18} aria-hidden="true"/>휴대폰
    </NavLink>
    {groups.length > 0 && <>
      <button className="category-toggle" type="button" aria-label={open === 'all' ? '전체 메뉴 닫기' : '전체 메뉴 열기'}
        aria-expanded={open === 'all'} aria-controls="service-categories" onClick={event => toggle('all', event.currentTarget)}>
        {open === 'all' ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
      </button>
      <div id="service-categories" className={'category-groups' + (open === 'all' ? ' mobile-open' : '')}>
        {groups.map(({id, label, items}) => <div key={id} className="category-group">
          <button type="button" className="category-trigger" data-current={items.some(item => pathname === '/' + item.slug) || undefined}
            aria-expanded={open === id} aria-controls={'links-' + id} onClick={event => toggle(id, event.currentTarget)}>
            {label}<ChevronDown size={15} aria-hidden="true"/>
          </button>
          <span className="mobile-group-label">{label}</span>
          <ul id={'links-' + id} className={'category-links' + (open === id ? ' expanded' : '')}>
            {items.map(({slug, label: name}) => <li key={slug}><NavLink to={'/' + slug} onClick={() => setOpen(null)}>{name}</NavLink></li>)}
          </ul>
        </div>)}
      </div>
    </>}
  </nav>;
}
