import { useEffect,useId,useRef,useState } from 'react';
import { Link } from 'react-router-dom';
import { ConsultationLink } from './ConsultationLink.jsx';
import { BannerTextPlane } from './BannerCanvas.jsx';
import { bannerLineBreaks } from '../../../shared/banner-text.js';
import { Smartphone, Building2, Droplet, House, LampFloor, CarFront, BriefcaseBusiness, Handshake, Headset, ShieldCheck, Users, BadgePercent, Heart, Wifi, Tv, Refrigerator, WashingMachine, AirVent, Wind, Armchair, CookingPot, Truck, Sparkles, PanelsTopLeft, Store, Car, Zap, Phone, Printer, ChartNoAxesCombined, GraduationCap, HeartPulse, Baby, HeartHandshake, ClipboardList, Check, ArrowRight } from 'lucide-react';

const icons={Smartphone,Building2,Droplet,House,LampFloor,CarFront,BriefcaseBusiness,Handshake,Headset,ShieldCheck,Users,BadgePercent,Heart,Wifi,Tv,Refrigerator,WashingMachine,AirVent,Wind,Armchair,CookingPot,Truck,Sparkles,PanelsTopLeft,Store,Car,Zap,Phone,Printer,ChartNoAxesCombined,GraduationCap,HeartPulse,Baby,HeartHandshake,ClipboardList,Check,ArrowRight};
export function Icon({name,size=28}) { const Component=icons[name]||Check;return <Component size={size} strokeWidth={1.7} aria-hidden="true"/>; }
export function Art({tile=0,className='',src,mobileImage,fallbackToTile=false}) {
  const [failedSrc,setFailedSrc]=useState(null);
  const showPhoto=src&&src!==failedSrc;
  return <div aria-hidden="true" className={'service-art '+(showPhoto?'service-art-custom ':'')+className} style={{backgroundPosition:(tile%3)*50+'% '+Math.floor(tile/3)*50+'%'}}>
    {showPhoto&&<picture>
      {mobileImage&&<source media="(max-width: 700px)" srcSet={mobileImage}/>}
      <img src={src} alt="" onError={fallbackToTile?()=>setFailedSrc(src):undefined}/>
    </picture>}
  </div>;
}
export function Hero({data,home=false,image,mobileImage,className='',editor,children}) {
  const layered=Array.isArray(data.layers);
  return <section className={['hero',data.dark&&'hero-dark',home&&'hero-home',layered&&'hero-layered',className].filter(Boolean).join(' ')}>
    {home?<picture className="home-scene"><img src={image||'/media/showroom.png'} alt=""/></picture>:<Art tile={data.tile} src={image} mobileImage={mobileImage}/>}
    <div className="hero-shade"/>
    {layered&&<BannerTextPlane className="hero-text-plane" layers={data.layers} editor={editor} headingFallback={data.title.join(' ')}/>}
    <div className="hero-inner wrap">
      {!layered&&<>
        {data.kicker&&<p className="eyebrow preserve">{bannerLineBreaks(data.kicker)}</p>}
        <h1 className="preserve">{bannerLineBreaks(data.title[0])}{data.title[1]&&<>{data.title[0]&&<br/>}<em>{bannerLineBreaks(data.title[1])}</em></>}</h1>
        {data.description&&<p className="hero-description preserve">{bannerLineBreaks(data.description)}</p>}
      </>}
      {children}
    </div>
  </section>;
}
export function ServiceBanner({ slug, data, visual, children }) {
  const image = visual?.image || visual?.mobile;
  if (Array.isArray(data.layers)) return <Hero data={data} image={image} />;
  return (
    <Hero
      className={`service-hero ${slug}-hero`}
      data={{ ...data, dark: true }}
      image={image || `/media/service-showroom/${slug}.webp`}
      mobileImage={visual?.mobile}
    >
      {children}
    </Hero>
  );
}

export function Breadcrumb({title}) {return <nav className="breadcrumb wrap" aria-label="현재 위치"><Link to="/">홈</Link><span aria-hidden="true">›</span><strong>{title}</strong></nav>;}
export function Section({title,description='',children,className='',reveal=true,actions=null}) {return <section className={'section wrap '+className} data-reveal={reveal||undefined}><header className={'section-head'+(actions?' section-with-actions':'')}><h2>{title}</h2>{actions}{description&&<p>{description}</p>}</header>{children}</section>;}
export function Steps({title,items}) {return <Section title={title}><ol className="steps">{items.map((label,i)=><li key={label}><span className="step-icon"><Icon name={['Headset','ClipboardList','Handshake','BadgePercent','Check','Truck','ShieldCheck'][i%7]}/></span><b>{i+1}. {label}</b></li>)}</ol></Section>;}
export function Callout({title,service,phone,detail,description,action='상담 신청하기',banner=false}) {
  return <section className={banner?'callout callout-banner wrap':'callout callout-inline wrap'} data-reveal>
    <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
    {!banner&&phone&&<a className="callout-phone" href={'tel:'+phone.replace(/[^+\d]/g,'')}><Icon name="Phone" size={17}/>{phone}</a>}
    <ConsultationLink className="btn primary" service={service} detail={detail}>{action} <Icon name="ArrowRight" size={17}/></ConsultationLink>
    {banner&&phone&&<a className="btn light-outline" href={'tel:'+phone.replace(/[^+\d]/g,'')}>전화 문의하기</a>}
  </section>;
}
export function PageSkeleton({compact=false}) {
  return <div className={'page-skeleton'+(compact?' compact':' wrap')} role="status" aria-label="화면 불러오는 중" aria-busy="true">
    {!compact&&<div className="skeleton-banner" aria-hidden="true"/>}
    <div className="skeleton-cards" aria-hidden="true">{[0,1,2].map(i=><span key={i}/>)}</div>
  </div>;
}
export function Status({resource,skeleton=false}) {
  if(resource.loading)return skeleton?(resource.data?null:<PageSkeleton compact/>):<p role="status" className="message">불러오는 중…</p>;
  if(resource.error)return <div className="message error" role="alert">{resource.error.message} <button className="btn" onClick={resource.retry}>다시 시도</button></div>;
  return null;
}
export function Modal({title,children,onClose,className=''}) {
  const dialog=useRef(null),titleId=useId();
  useEffect(()=>{const node=dialog.current;node.showModal();return ()=>node.close();},[]);
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}} className={'dialog '+className}><header><h2 id={titleId}>{title}</h2><button className="btn" type="button" onClick={onClose} aria-label="닫기">×</button></header>{children}</dialog>;
}
