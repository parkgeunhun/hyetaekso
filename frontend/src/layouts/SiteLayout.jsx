import { createContext,Suspense,useContext,useEffect,useLayoutEffect,useRef,useState } from 'react';
import { Link,Outlet,useLocation,useNavigationType } from 'react-router-dom';
import { Moon,Sun } from 'lucide-react';
import { customerServices,menuLabel } from '../../../shared/navigation.js';
import { useResource } from '../hooks/data.js';
import { Icon,PageSkeleton } from '../components/common.jsx';
import { defaultBrandImage } from '../../../shared/site-appearance.js';
import { serviceByPage } from '../../../shared/consultation.js';
import ConsultationDialog from '../components/ConsultationDialog.jsx';
import SocialChannels from '../components/SocialChannels.jsx';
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
      {staff?<Suspense fallback={<PageSkeleton/>}><Outlet context={site}/></Suspense>:
        <Storefront consultationService={consultationService} fromPhone={fromPhone}/>}
    </ConsultationDialog>
  </div></SiteContext.Provider>;
}

function usePageScroll(location,main) {
  const action=useNavigationType(),lastPath=useRef(null),positions=useRef(new Map());
  useLayoutEffect(()=>{
    const previous=history.scrollRestoration;
    history.scrollRestoration='manual';
    return ()=>{history.scrollRestoration=previous;};
  },[]);
  useLayoutEffect(()=>{
    const {key,pathname,hash}=location,previous=lastPath.current;
    lastPath.current=pathname;
    const target=previous!==null&&previous!==pathname&&!hash&&action==='POP'?positions.current.get(key):undefined;
    let restoring=target!==undefined,observer,frame;
    function stop(){
      restoring=false;observer?.disconnect();cancelAnimationFrame(frame);
    }
    function remember(){
      if(!restoring&&(window.history.state?.key??'default')===key)positions.current.set(key,window.scrollY);
    }
    function restore(){
      if(!restoring||!main.current||main.current.querySelector('.page-skeleton'))return;
      window.scrollTo(0,target);
      if(Math.abs(window.scrollY-target)<2)stop();
    }
    if(restoring){
      observer=new ResizeObserver(restore);observer.observe(main.current);
      frame=requestAnimationFrame(restore);
    }else if(previous!==null&&previous!==pathname&&!hash){
      window.scrollTo(0,0);
    }
    remember();
    window.addEventListener('scroll',remember,{passive:true});
    // Capture the outgoing entry before a link can replace it with a shorter page.
    document.addEventListener('click',remember,true);
    for(const event of ['wheel','touchstart','keydown'])window.addEventListener(event,stop,{passive:true});
    return ()=>{
      stop();window.removeEventListener('scroll',remember);document.removeEventListener('click',remember,true);
      for(const event of ['wheel','touchstart','keydown'])window.removeEventListener(event,stop);
    };
  },[location,action,main]);
}

function Storefront({consultationService,fromPhone}) {
  const {settings,navigation,appearance}=useSite();
  const favicon=appearance?.favicon?.image;
  const location=useLocation();
  const main=useRef(null),manualTheme=useRef(null);
  const [dark,setDark]=useState(false);
  usePageScroll(location,main);
  useEffect(()=>{

    function apply(){
      let saved=manualTheme.current;
      try {saved=localStorage.getItem('hyetaekso-site-theme')??saved;} catch {}
      const theme=saved==='dark'||saved==='light'?saved:'light';
      document.documentElement.dataset.siteTheme=theme;setDark(theme==='dark');
    }
    function fromStorage(event){if(!event.key||event.key==='hyetaekso-site-theme'){manualTheme.current=null;apply();}}
    apply();window.addEventListener('storage',fromStorage);
    return ()=>{window.removeEventListener('storage',fromStorage);};
  },[]);
  function toggleTheme() {
    const next=dark?'light':'dark';
    manualTheme.current=next;document.documentElement.dataset.siteTheme=next;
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
  useEffect(()=>{
    if(location.pathname.replace(/\/+$/,'')==='/catalog')return;
    void fetch('/api/page-views',{method:'POST',keepalive:true,credentials:'omit'}).catch(()=>{});
  },[location.pathname]);
  useEffect(()=>{
    const key=location.pathname.split('/')[1];
    document.title=(menuLabel(key,navigation)??({login:'회원 로그인',register:'회원가입',account:'내 계정',application:'신청 상세',phones:'휴대폰',consult:'상담 신청',lookup:'상담 조회',privacy:'개인정보처리방침',terms:'이용약관',sitemap:'사이트맵',board:location.pathname.startsWith('/board/page/')?'서비스 추가 안내':boardTitles[location.pathname.split('/')[2]]}[key]||'생활에 필요한 혜택'))+' | 혜택소';
  },[location.pathname,navigation]);
  useEffect(()=>{
    if(settings.motion==='off'||!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('entered');observer.unobserve(entry.target);}
    },{threshold:.08});
    const elements=new Set();
    function watch(element){
      if(elements.has(element)||element.getBoundingClientRect().top<window.innerHeight)return;
      elements.add(element);element.classList.add('will-reveal');observer.observe(element);
    }
    function scan(node){
      if(node.nodeType!==1)return;
      if(node.matches('[data-reveal]'))watch(node);
      node.querySelectorAll('[data-reveal]').forEach(watch);
    }
    scan(main.current);
    const inserted=new MutationObserver(records=>{
      for(const record of records)record.addedNodes.forEach(scan);
    });
    inserted.observe(main.current,{childList:true,subtree:true});
    return ()=>{inserted.disconnect();observer.disconnect();elements.forEach(el=>el.classList.remove('will-reveal','entered'));};
  },[location.pathname,settings.motion]);
  const themeButton=<button type="button" className="btn theme-toggle" aria-label="다크 모드" aria-pressed={dark}
            title={dark?'라이트 모드로 전환':'다크 모드로 전환'} onClick={toggleTheme}>
            {dark?<Sun size={18} aria-hidden="true"/>:<Moon size={18} aria-hidden="true"/>}
          </button>;
  return <>
    <a className="skip" href="#content">본문으로 바로가기</a>
    <header className="site-header">
      <div className="header-inner"><Logo/><CategoryNav navigation={navigation} settings={settings} themeButton={themeButton} service={consultationService} fromPhone={fromPhone}/>
      <div className="header-contact">
        {settings.phone&&<a href={'tel:'+settings.phone.replace(/[^+\d]/g,'')}><Icon name="Phone" size={17}/>{settings.phone}</a>}
        {settings.hours&&<small>{settings.hours}</small>}
        <div className="header-actions">
          {themeButton}
          <ConsultationLink className="btn primary" service={consultationService} fromPhone={fromPhone}>상담 신청</ConsultationLink>
        </div>
      </div></div>
    </header>
    <main id="content" ref={main} className={'page '+(settings.motion==='off'?'no-motion':'')}>
      <Suspense fallback={<PageSkeleton/>}><Outlet/></Suspense>
    </main>
    <footer className="site-footer"><div className="wrap footer-grid"><div><Logo/><p>{settings.company}</p>{settings.representative&&<p>대표이사 {settings.representative}</p>}{settings.registration&&<p>사업자등록번호 {settings.registration}</p>}{settings.address&&<p>{settings.address}</p>}<SocialChannels/></div>
      <div className="footer-contact"><strong>고객센터</strong>{settings.phone&&<a className="footer-phone" href={'tel:'+settings.phone.replace(/[^+\d]/g,'')}>{settings.phone}</a>}{settings.hours&&<p>{settings.hours}</p>}{settings.email&&<a href={'mailto:'+settings.email}>{settings.email}</a>}</div>
      <div className="footer-links"><strong>바로가기</strong>{customerServices(navigation).filter(item=>['about','business','franchise'].includes(item.slug)).map(({slug,label})=><Link key={slug} to={'/'+slug}>{label}</Link>)}<Link to="/account">내 계정</Link><Link to="/login">회원 로그인</Link><Link to="/register">회원가입</Link><Link to="/lookup">상담 조회</Link><Link to="/privacy">개인정보처리방침</Link><Link to="/terms">이용약관</Link><Link to="/support">고객센터</Link><Link to="/sitemap">사이트맵</Link></div>
      <div className="footer-sign"><span>© {settings.company || '혜택소'}</span><a href="#content">본문으로 ↑</a></div></div></footer>
  </>;
}
