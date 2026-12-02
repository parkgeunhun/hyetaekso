import { createContext,Suspense,useContext,useEffect,useState } from 'react';
import { Link,Outlet,useLocation } from 'react-router-dom';
import { Moon,Sun } from 'lucide-react';
import { menuLabel } from '../../../shared/navigation.js';
import { useResource } from '../hooks/data.js';
import { Icon } from '../components/common.jsx';
import { defaultBrandImage } from '../../../shared/site-appearance.js';
import { serviceByPage } from '../../../shared/consultation.js';
import ConsultationDialog from '../components/ConsultationDialog.jsx';
import { ConsultationLink } from '../components/ConsultationLink.jsx';
import { boardTitles } from '../pages/content.js';
import CategoryNav from './CategoryNav.jsx';
import './site-theme.css';
import './categories.css';

const defaultSite={settings:{company:'혜택소'},banners:[],appearance:{}};
const SiteContext=createContext(defaultSite);
export const useSite=()=>useContext(SiteContext);
export function Logo({image}={}) {
  const {appearance}=useSite();
  return <Link className="brand" to="/" aria-label="혜택소 홈"><img src={image||appearance?.logo?.image||defaultBrandImage} alt="" width="43" height="43"/><span>혜택소</span></Link>;
}
export default function SiteLayout({staff=false}) {
  const site=useResource('/site');
  const publicInfo=useResource(site.error?.status===401?'/public-info':null);
  const config=site.data??(publicInfo.data?{...defaultSite,settings:publicInfo.data}:defaultSite);
  const location=useLocation();
  const [,currentPage,subpage]=location.pathname.split('/');
  const consultationService=Object.hasOwn(serviceByPage,currentPage)?serviceByPage[currentPage]:
    currentPage==='board'?(subpage==='rental'?'렌탈':'고객문의'):undefined;
  const fromPhone=currentPage==='phones'&&Boolean(subpage);
  return <SiteContext.Provider value={config}><div className={staff?'consultation-layout':'site-shell consultation-layout'}>
    <ConsultationDialog service={consultationService} fromPhone={fromPhone}>
      <Suspense fallback={<p className="message" role="status">화면을 불러오는 중…</p>}>
        {staff?<Outlet context={site}/>:<Storefront consultationService={consultationService} fromPhone={fromPhone}/>}
      </Suspense>
    </ConsultationDialog>
  </div></SiteContext.Provider>;
}

function Storefront({consultationService,fromPhone}) {
  const {settings,navigation,appearance}=useSite();
  const favicon=appearance?.favicon?.image;
  const location=useLocation();
  const [dark,setDark]=useState(false);
  useEffect(()=>setDark(document.documentElement.dataset.siteTheme==='dark'),[]);
  function toggleTheme() {
    const next=dark?'light':'dark';
    document.documentElement.dataset.siteTheme=next;
    setDark(next==='dark');
    try {localStorage.setItem('hyetaekso-site-theme',next);} catch {}
  }
  useEffect(()=>{
    const icon=document.querySelector('link[rel="icon"]');
    if(!icon)return;
    icon.href=favicon||defaultBrandImage;
    if(favicon)icon.removeAttribute('type');
    else icon.type='image/svg+xml';
  },[favicon]);
  useEffect(()=>{window.scrollTo(0,0);},[location.pathname]);
  useEffect(()=>{
    if(location.pathname.replace(/\/+$/,'')==='/catalog')return;
    void fetch('/api/page-views',{method:'POST',keepalive:true,credentials:'omit'}).catch(()=>{});
  },[location.pathname]);
  useEffect(()=>{
    const key=location.pathname.split('/')[1];
    document.title=(menuLabel(key,navigation)??({login:'회원 로그인',register:'회원가입',account:'내 계정',application:'신청 상세',phones:'휴대폰',consult:'상담 신청',lookup:'상담 조회',privacy:'개인정보처리방침',terms:'이용약관',sitemap:'사이트맵',board:boardTitles[location.pathname.split('/')[2]]}[key]||'생활에 필요한 혜택'))+' | 혜택소';
  },[location.pathname,navigation]);
  useEffect(()=>{
    if(settings.motion==='off'||!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('entered');observer.unobserve(entry.target);}
    },{threshold:.08});
    const elements=document.querySelectorAll('[data-reveal]');
    elements.forEach(element=>{element.classList.add('will-reveal');observer.observe(element);});
    return ()=>{observer.disconnect();elements.forEach(el=>el.classList.remove('will-reveal','entered'));};
  },[location.pathname,settings.motion]);
  return <>
    <a className="skip" href="#content">본문으로 바로가기</a>
    <header className="site-header">
      <div className="header-inner"><Logo/><CategoryNav key={location.pathname} navigation={navigation}/>
      <div className="header-contact">
        {settings.phone&&<a href={'tel:'+settings.phone.replace(/[^+\d]/g,'')}><Icon name="Phone" size={17}/>{settings.phone}</a>}
        {settings.hours&&<small>{settings.hours}</small>}
        <div className="header-actions">
          <button type="button" className="btn theme-toggle" aria-label="다크 모드" aria-pressed={dark}
            title={dark?'라이트 모드로 전환':'다크 모드로 전환'} onClick={toggleTheme}>
            {dark?<Sun size={18} aria-hidden="true"/>:<Moon size={18} aria-hidden="true"/>}
          </button>
          <ConsultationLink className="btn primary" service={consultationService} fromPhone={fromPhone}>상담 신청</ConsultationLink>
        </div>
      </div></div>
    </header>
    <main id="content" key={location.pathname} className={'page '+(settings.motion==='off'?'no-motion':'')}><Outlet/></main>
    <footer className="site-footer"><div className="wrap footer-grid"><div><Logo/><p>{settings.company}</p>{settings.representative&&<p>대표이사 {settings.representative}</p>}{settings.registration&&<p>사업자등록번호 {settings.registration}</p>}{settings.address&&<p>{settings.address}</p>}</div>
      <div><strong>고객센터</strong>{settings.phone&&<p>{settings.phone}</p>}{settings.hours&&<p>{settings.hours}</p>}{settings.email&&<a href={'mailto:'+settings.email}>{settings.email}</a>}</div>
      <div><strong>바로가기</strong><Link to="/account">내 계정</Link><Link to="/login">회원 로그인</Link><Link to="/register">회원가입</Link><Link to="/lookup">상담 조회</Link><Link to="/privacy">개인정보처리방침</Link><Link to="/terms">이용약관</Link><Link to="/support">고객센터</Link><Link to="/sitemap">사이트맵</Link></div>
      <div className="footer-sign">더 나은 일상의 시작<br/><b>혜택소</b><small>LIFE BENEFIT PLATFORM</small></div></div></footer>
  </>;
}
