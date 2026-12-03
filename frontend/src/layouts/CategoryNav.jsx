import { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu, Smartphone, X } from 'lucide-react';
import { visibleServices } from '../../../shared/navigation.js';

export default function CategoryNav({navigation}) {
  const services = visibleServices(navigation);
  const [open, setOpen] = useState(false);
  const nav = useRef(null);
  const toggle = useRef(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!nav.current?.contains(event.target)) setOpen(false);
    }
    function escape(event) {
      if (event.key === 'Escape' && nav.current?.contains(document.activeElement)) {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    const mobile = window.matchMedia('(max-width: 900px)');
    const close = () => setOpen(false);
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
    onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);}}>
    <NavLink className="phone-nav-link" to="/phones" onClick={() => setOpen(false)}>
      <Smartphone size={18} aria-hidden="true"/>휴대폰
    </NavLink>
    {services.length > 0 && <>
      <button ref={toggle} className="category-toggle" type="button" aria-label={open ? '전체 메뉴 닫기' : '전체 메뉴 열기'}
        aria-expanded={open} aria-controls="service-links" onClick={() => setOpen(current => !current)}>
        {open ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
      </button>
      <ul id="service-links" className={'category-links' + (open ? ' mobile-open' : '')}>
        {services.map(({slug, label}) => <li key={slug}>
          <NavLink to={'/' + slug} title={label} onClick={() => setOpen(false)}>{label}</NavLink>
        </li>)}
      </ul>
    </>}
  </nav>;
}
