import {Highlights,ProductAnalytics,Inbox} from './StorefrontOperations.jsx';
import StaffFeedback from './StaffFeedback.jsx';
import { useEffect,useRef,useState } from 'react';
import { Link,useNavigate,useOutletContext,useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useResource } from '../hooks/data.js';
import { Logo } from '../layouts/SiteLayout.jsx';
import { Icon,Status } from '../components/common.jsx';
import { entities } from './fields.js';
import {MailAdmin,StaffAccount} from './MailAdmin.jsx';
import CatalogHistory from './CatalogHistory.jsx';
import ServiceModels from './ServiceModels.jsx';
import DealerPolicies from './DealerPolicies.jsx';
import {Members,LeadTrash,StaffNotes} from './CustomerWorkspace.jsx';
import Leads from './Leads.jsx';
import { Records,SiteSettings,Excel } from './Editors.jsx';
import AppearanceEditor from './AppearanceEditor.jsx';
import ImageLibrary from './ImageLibrary.jsx';
import NavigationEditor from './NavigationEditor.jsx';
import AdminMenu from './AdminMenu.jsx';
import PhoneRegistration from './PhoneRegistration.jsx';
import OfferEditor from './OfferEditor.jsx';
import CopyCode from './CopyCode.jsx';
import SupportSetup from './SupportSetup.jsx';
import { boardTitles, menu } from '../pages/content.js';
import { mediaCategories } from '../../../shared/media-library.js';
import './admin.css';

const pageSections=Object.fromEntries([['page-home','홈'],...menu.map(([slug,label])=>['page-'+slug,label])]);
const serviceSections=Object.fromEntries(menu.map(([slug,label])=>['service-'+slug,{slug,label}]));
const boardSections=Object.fromEntries(Object.keys(boardTitles).map(kind=>['board-'+kind,kind]));
const imageSections={images:'all',...Object.fromEntries(Object.keys(mediaCategories).map(category=>['images-'+category,category]))};
const settingSections={
  settings:['motion'],
  contact:['company','phone','email','hours','address','registration','representative','kakao','about_title','about_info_title','about_intro'],
  privacy:['privacy','consent','consent_label'],
  terms:['terms'],
  'phone-guide':['join_change','join_new','join_port','help_enabled','help_text'],
  'support-sources':['skt_notice','sc_price'],
  'intake-settings':['intake','retention_days','success_text']
};
const bannerSettings=['banner_autoplay','banner_interval'];
const titles={
  ...pageSections,
  ...Object.fromEntries(Object.entries(serviceSections).map(([section,{label}])=>[section,label+' 추가 안내'])),
  ...Object.fromEntries(Object.entries(boardSections).map(([section,kind])=>[section,boardTitles[kind]])),
  ...Object.fromEntries(Object.entries(imageSections).map(([section,category])=>[section,mediaCategories[category]??'전체 이미지'])),
  highlights:'홈 추천 휴대폰',inbox:'통합 받은함','product-analytics':'상품별 상담 통계',feedback:'버그·요청사항 제보',
  'mobility-models':'차량 목록','rental-models':'렌탈 모델 목록','mail-settings':'이메일 관리','staff-account':'관리자 계정',
  'catalog-history':'카탈로그 버전','dealer-policies':'거래처 정책',members:'회원 관리','lead-trash':'상담 휴지통','staff-notes':'업무 메모',
  sync:'지원금 갱신',excel:'엑셀 일괄 작업',leads:'상담 접수',settings:'화면 움직임',
  appearance:'로고·탭 아이콘',navigation:'메뉴 관리',contact:'회사·고객센터 정보',privacy:'개인정보처리방침',
  terms:'이용약관','phone-registration':'휴대폰 등록','phone-guide':'휴대폰 안내 문구',
  'support-sources':'지원금 조회 주소','intake-settings':'상담 접수 설정'
};
const link=(section,label=entities[section]?.title||titles[section])=>({section,label});
const links=(...sections)=>sections.map(section=>link(section));
const group=(label,tabs)=>({section:tabs[0].section,label,tabs});
const serviceTabs=menu.flatMap(([slug,label])=>[
  link('page-'+slug,label+' 화면·배너'),link('service-'+slug,label+' 추가 안내')
]);
const adminMenu=[
  link('dashboard','대시보드'),...links('leads','inbox'),
  {label:'휴대폰 관리',items:[
    group('상품 목록',links('products','manufacturers','categories','capacities','phone-guide','catalog-history')),
    link('phone-registration'),link('offers','가격 조건(매트릭스)'),
    group('요금제',links('plans','carriers')),
    group('공시지원금·갱신',links('supports','sync','support-sources')),
    link('highlights'),link('product-analytics','상품별 통계')
  ]},
  {label:'페이지·게시판 관리',items:[
    group('홈·배너',[link('page-home','홈 기본 화면'),link('banners')]),
    group('서비스 페이지',serviceTabs),
    group('게시판',links('board-notice','board-faq','board-review','board-qna')),
    group('렌탈·차량 목록',links('rental-models','mobility-models','board-rental'))
  ]},
  {label:'고객·직원',items:[...links('members','staff-notes','lead-trash'),link('feedback','제보')]},
  {label:'환경 설정',items:[
    group('기본·회사 정보',links('settings','contact','intake-settings')),
    group('메뉴·외관',links('navigation','appearance')),
    group('이미지 보관함',links(...Object.keys(imageSections))),
    group('약관·이메일·계정·엑셀',links('privacy','terms','mail-settings','staff-account','excel'))
  ]}
];
const sections=adminMenu.flatMap(item=>item.items??[item]);
function SectionTabs({section}){
  const navigate=useNavigate();
  const group=sections.find(item=>item.tabs?.some(tab=>tab.section===section));
  if(!group)return null;
  const service=group.tabs===serviceTabs;
  const [type,slug]=section.split('-');
  const tabs=service?[link('page-'+slug,'화면·배너'),link('service-'+slug,'추가 안내')]:group.tabs;
  return <nav className="workspace-tabs" aria-label={group.label+' 세부 메뉴'}>
    {service&&<label>서비스 선택<select value={slug} onChange={e=>navigate('/admin/'+type+'-'+e.target.value)}>
      {menu.map(([key,name])=><option value={key} key={key}>{name}</option>)}</select></label>}
    {tabs.map(tab=><Link key={tab.section} to={'/admin/'+tab.section} aria-current={section===tab.section?'page':undefined}>{tab.label}</Link>)}
  </nav>;
}

const time=(value,timeZone)=>value?new Date(Number(value)).toLocaleString('ko-KR',{timeZone}):'기록 없음';
const syncLabels={waiting:'실제 상품 대기',unconfigured:'연결 설정 필요',success:'갱신 완료',partial:'일부 갱신',empty:'일치 조건 없음',failed:'갱신 실패'};
function Login({onLogin,logo}) {
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(event) {
    event.preventDefault();setBusy(true);setError('');
    try {onLogin(await api('/admin/login',{method:'POST',body:Object.fromEntries(new FormData(event.currentTarget))}));}
    catch(error){setError(error.message);}finally{setBusy(false);}
  }
  return <main className="login-page"><form className="form-panel" onSubmit={submit}><Logo image={logo}/><h1>관리자 로그인</h1><p>혜택소 운영 계정으로 로그인하세요.</p><label>아이디<input name="username" autoComplete="username" required/></label><label>비밀번호<input name="password" type="password" autoComplete="current-password" required/></label>{error&&<p role="alert" className="message error">{error}</p>}<button className="btn primary" disabled={busy}>{busy?'로그인 중…':'로그인'}</button><Link to="/admin/reset-password">관리자 비밀번호 찾기</Link></form></main>;
}
const formatCount=value=>Number(value).toLocaleString('ko-KR');

function DashboardTraffic({pageViews,newLeadsToday,pendingQuestions}) {
  const today=pageViews.at(-1);
  const total=pageViews.reduce((sum,point)=>sum+(point.views??0),0);
  const max=Math.max(1,...pageViews.map(point=>point.views??0));
  const shortDate=day=>day.slice(5).replace('-','.');
  return <>
    <div className="dashboard-today">
      <section className="admin-panel">
        <h2><Icon name="ChartNoAxesCombined" size={20}/>오늘 조회수</h2>
        <p><strong>{formatCount(today.views??0)}</strong> 회</p>
      </section>
      <section className="admin-panel">
        <h2><Icon name="ClipboardList" size={20}/>오늘 새 상담</h2>
        <p><strong>{formatCount(newLeadsToday)}</strong> 건</p>
        <Link to="/admin/leads?today=1">오늘 상담 보기 ›</Link>
      </section>
      <Link className={'admin-panel pending-questions'+(pendingQuestions?' has-pending':'')} to="/admin/board-qna?status=draft">
        <h2><Icon name="Headset" size={20}/>질문답변 대기</h2>
        <p><strong>{pendingQuestions==null?'—':formatCount(pendingQuestions)}</strong> 건</p>
        <span>공개 대기 질문 보기 ›</span>
      </Link>
    </div>
    <section className="admin-panel dashboard-traffic" aria-labelledby="page-views-title">
      <div className="admin-head">
        <div>
          <h2 id="page-views-title">최근 30일 조회수</h2>
          <p>{pageViews[0].day} ~ {today.day} · 한국시간 기준</p>
        </div>
        <strong>합계 {formatCount(total)}회</strong>
      </div>
      <div className="traffic-bars" aria-hidden="true">
        {pageViews.map(point=><div className="traffic-column" key={point.day}
          title={point.day+' · '+(point.views===null?'집계 전':formatCount(point.views)+'회')}>
          {point.views!==null&&<span className={point.day===today.day?'traffic-today':''}
            style={{height:point.views?100*point.views/max+'%':'2px'}}/>}
        </div>)}
      </div>
      <div className="traffic-dates" aria-hidden="true">
        {[0,7,14,21,29].map(index=><span key={index}>{shortDate(pageViews[index].day)}</span>)}
      </div>
      {pageViews[0].views===null&&<p className="traffic-note">조회수는 집계를 시작한 날부터 표시됩니다.</p>}
      <details>
        <summary>일별 조회수 보기</summary>
        <table className="traffic-table">
          <thead><tr><th scope="col">날짜</th><th scope="col">조회수</th></tr></thead>
          <tbody>{[...pageViews].reverse().map(point=><tr key={point.day}>
            <th scope="row">{point.day}</th><td>{point.views===null?'집계 전':formatCount(point.views)+'회'}</td>
          </tr>)}</tbody>
        </table>
      </details>
    </section>
  </>;
}
function Dashboard() {
  const resource=useResource('/admin/dashboard'),data=resource.data;
  const count=status=>data?.leads.find(row=>row.status===status)?.count??0;
  return <><div className="admin-head"><div><h1>대시보드</h1><p>상담 접수, 공개 상품과 지원금 상태를 확인하세요.</p></div><div className="actions"><Link className="btn primary" to="/admin/phone-registration">휴대폰 등록</Link><Link className="btn" to="/admin/navigation">메뉴 관리</Link><Link className="btn" to="/admin/banners">홈 배너</Link></div></div><Status resource={resource}/>
    {data&&<>{data.pageViews&&<DashboardTraffic pageViews={data.pageViews} newLeadsToday={data.newLeadsToday} pendingQuestions={data.pendingQuestions}/>}
    <div className="admin-metrics">{[['접수 대기',count('접수완료'),'/admin/leads?status=접수완료','ClipboardList'],['상담 중',count('상담중'),'/admin/leads?status=상담중','Headset'],['상담 완료',count('상담완료'),'/admin/leads?status=상담완료','Check'],['공개 휴대폰',data.products,'/admin/products?status=published','Smartphone'],['24시간 지난 새 상담',data.overdue,'/admin/leads?status=접수완료&overdue=1','Phone'],['최근 갱신',syncLabels[data.sync?.status]??data.sync?.status??'기록 없음','/admin/sync','BadgePercent']].map(([label,value,url,icon])=><Link to={url} key={label}><span className="card-icon"><Icon name={icon} size={22}/></span><strong>{value}</strong><span>{label}</span></Link>)}</div>
    <div className="admin-panels"><section className="admin-panel"><h2>오늘 확인할 일</h2><p>처리 대기 상담 {count('접수완료')}건</p><Link to="/admin/leads?status=접수완료">대기 상담 보기 ›</Link></section><section className="admin-panel"><h2>지원금 갱신</h2><p>{data.sync?.message??'지원금 갱신 기록이 없습니다.'}</p><Link to="/admin/sync">실행 기록 보기 ›</Link></section></div></>}
  </>;
}
function Sync({refs,onChanged}) {
  const resource=useResource('/admin/sync'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const status=useResource('/admin/sync/status'),summary=status.data;
  async function run() {
    setBusy(true);
    try {const result=await api('/admin/sync',{method:'POST'});setMessage(result.message);resource.retry();status.retry();onChanged();}catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  return <>
    <div className="admin-head"><h1>지원금 갱신</h1><button className="btn primary" disabled={busy||summary?.ready===0} onClick={run}>{busy?'갱신 중…':'지금 갱신'}</button></div>
    <section className="admin-panel">
      <h2>공개 조회 연결 상태</h2>
      <p>매일 오전 10시 15분에 요금제와 연결된 지원금을 확인합니다. 오후 1시에는 당일 갱신을 마치지 못한 통신사만 다시 확인합니다. 시간은 한국 기준이며 유효한 수동 지원금을 우선 적용합니다.</p>
      <Status resource={status}/>
      {summary&&<>
        <p className="message">실제 가격 조건 {summary.total}개 중 자동 갱신 가능 {summary.ready}개</p>
        {(summary.samples>0||summary.closed>0)&&<p>전시 예시 {summary.samples}개 · 상담 마감 {summary.closed}개 조건은 자동 갱신에서 제외됩니다.</p>}
        {summary.total===0&&<p>아래에서 실제 휴대폰과 요금제를 연결하면 자동 갱신이 시작됩니다.</p>}
        <ul className="sync-list">
          {summary.unlinked>0&&<li>공개 조회 매핑 없음 {summary.unlinked}개. <Link to="/admin/offers">가격 조건 열기</Link></li>}
          {summary.missingPlan>0&&<li>외부 요금제 코드 없음 {summary.missingPlan}개. <Link to="/admin/plans">요금제 관리 열기</Link></li>}
          {summary.invalidMapping>0&&<li>통신사 또는 매핑 형식 확인 필요 {summary.invalidMapping}개</li>}
          {summary.missingFeed>0&&<li>별도 피드 연결 필요 {summary.missingFeed}개</li>}
        </ul>
        <SyncIssues issues={summary.issues}/>
      </>}
      <details><summary>공개 조회 연결 방법</summary>
        <ol>
          <li><Link to="/admin/plans">요금제 관리</Link>에서 실제 통신사의 외부 요금제 코드를 입력합니다.</li>
          <li><Link to="/admin/offers">가격 조건</Link>에서 단말을 연결합니다. SKT는 <code>skt:모델코드:5G</code>, 스마트초이스는 <code>smartchoice:모델코드:5G:삼성전자</code> 형식입니다.</li>
        </ol>
        <p>통신사, 용량, 출고가와 월정액이 공개 자료와 일치하는 조건만 반영됩니다. 예시 상품은 실제 단말과 요금제로 등록한 뒤 연결하세요.</p>
      </details>
    </section>
    <SupportSetup products={refs.products} onConnected={()=>{resource.retry();status.retry();onChanged();}}/>
    <section className="admin-panel">
      <h2>최근 갱신 기록</h2>
      {message&&<p role="status">{message}</p>}<Status resource={resource}/>
      <ul className="sync-list">{resource.data?.map(row=><li key={row.id}>
        <div className="sync-run-heading">
          <span><strong>{syncLabels[row.status]??row.status}</strong> {time(row.created_at,'Asia/Seoul')}</span>
          <CopyCode code={row.id} label={time(row.created_at,'Asia/Seoul')+' 지원금 갱신'}/>
        </div>
        <p>{row.message}</p>
        {row.changes?.length>0&&<SupportChanges changes={row.changes}/>}
        <SyncIssues issues={row.issues}/>
      </li>)}</ul>
    </section>
  </>;
}
function SupportChanges({changes}) {
  const won=value=>Number(value).toLocaleString('ko-KR')+'원';
  return <details><summary>지원금 변동 내역 ({changes.length}개)</summary>
    <ul>{changes.map(change=><li key={change.offerId}>
      <strong>{[change.product,change.storage,change.carrier,change.plan,change.join].join(' · ')}</strong>
      <p>{change.previous===null?'최초 조회':won(change.previous)} → {won(change.amount)} · {change.source}</p>
      {change.manual&&<p>현재 고객 견적에는 수동 지원금 {won(change.applied)} 적용 중</p>}
    </li>)}</ul>
  </details>;
}
function SyncIssues({issues=[]}) {
  if(!issues.length)return null;
  return <details className="sync-issues"><summary>미반영 조건과 이유 보기 ({issues.length}개{issues.length===100?'까지':''})</summary>
    <ul>{issues.map((item,index)=><li key={item.offerId+'-'+index}><strong>{[item.product,item.storage,item.carrier,item.plan,item.join].filter(Boolean).join(' · ')}</strong><p>{item.message}</p></li>)}</ul>
  </details>;
}
function Workspace({user,logout,site}) {
  const {section='dashboard'}=useParams(),[refs,setRefs]=useState({}),[error,setError]=useState(''),[nav,setNav]=useState(false);
  const menuSearch=useRef(null),menuToggle=useRef(null);
  const servicePage=Object.hasOwn(serviceSections,section)?serviceSections[section]:null;
  const closeMenu=()=>setNav(false);
  async function refresh() {
    try {
      const keys=['manufacturers','categories','products','capacities','carriers','plans','offers'];
      const pairs=await Promise.all(keys.map(async key=>[key,await api('/admin/'+key)]));
      setRefs(Object.fromEntries(pairs));setError('');
    } catch(error) {setError(error.message);}
  }
  useEffect(()=>{refresh();},[]);
  useEffect(()=>{
    function searchShortcut(event) {
      if(!(event.ctrlKey||event.metaKey)||event.altKey||event.shiftKey||event.key.toLowerCase()!=='k'||event.isComposing||document.querySelector('dialog[open]'))return;
      event.preventDefault();
      if(window.matchMedia('(max-width:750px)').matches)setNav(true);
      requestAnimationFrame(()=>menuSearch.current?.focus());
    }
    window.addEventListener('keydown',searchShortcut);
    return ()=>window.removeEventListener('keydown',searchShortcut);
  },[]);
  function dismissMenu() {
    closeMenu();
    if(window.matchMedia('(max-width:750px)').matches)requestAnimationFrame(()=>menuToggle.current?.focus());
  }
  useEffect(()=>{setNav(false);window.scrollTo(0,0);},[section]);
  return <div className="admin-shell"><aside id="admin-sidebar" className={'admin-sidebar '+(nav?'open':'')}><Logo image={site.data?.appearance?.logo?.image}/><button type="button" className="btn admin-menu-close" onClick={dismissMenu}>메뉴 닫기</button><span className="admin-sidebar-label">관리자</span>
    <AdminMenu items={adminMenu} section={section} searchRef={menuSearch} onNavigate={closeMenu} onDismiss={dismissMenu}/>
    <button className="btn" onClick={logout}>로그아웃</button></aside>
    <main className="admin-main"><header className="admin-toolbar"><button ref={menuToggle} className="btn admin-menu-toggle" aria-controls="admin-sidebar" aria-expanded={nav} onClick={()=>setNav(!nav)}>관리 메뉴 ☰</button><span>혜택소 관리자 › {entities[section]?.title||titles[section]||'대시보드'}</span><span>{user.username}</span></header>
      <div className="admin-work"><SectionTabs section={section}/>{error&&<p role="alert" className="message error">{error} <button className="btn" onClick={refresh}>다시 시도</button></p>}
      {section==='dashboard'&&<Dashboard/>}
      {section==='highlights'&&<Highlights products={refs.products} capacities={refs.capacities}/>} {section==='product-analytics'&&<ProductAnalytics/>} {section==='inbox'&&<Inbox/>}
      {section==='feedback'&&<StaffFeedback/>}
      {section==='appearance'&&<AppearanceEditor page="공통" onChanged={site.retry}/>}
      {Object.hasOwn(pageSections,section)&&<AppearanceEditor key={section} page={pageSections[section]} onChanged={site.retry}/>}
      {servicePage&&<Records key={section} entity="content" kind="page" category={'service:'+servicePage.slug} title={titles[section]} onChanged={site.retry}/>}
      {section==='navigation'&&<NavigationEditor onChanged={site.retry}/>}
      {Object.hasOwn(imageSections,section)&&<ImageLibrary key={section} category={imageSections[section]} title={titles[section]}/>}
      {section==='phone-registration'&&<PhoneRegistration refs={refs} onChanged={refresh}/>}
      {Object.hasOwn(settingSections,section)&&<SiteSettings key={section} only={settingSections[section]} title={titles[section]} onChanged={site.retry}/>}
      {section==='excel'&&<Excel/>}
      {section==='leads'&&<Leads/>}
      {section==='mail-settings'&&<MailAdmin/>}{section==='staff-account'&&<StaffAccount/>}
      {section==='mobility-models'&&<ServiceModels key={section} kind="mobility"/>}
      {section==='rental-models'&&<ServiceModels key={section} kind="rental"/>}
      {section==='catalog-history'&&<CatalogHistory onChanged={refresh}/>}
      {section==='dealer-policies'&&<DealerPolicies offers={refs.offers}/>}
      {section==='members'&&<Members/>}{section==='lead-trash'&&<LeadTrash/>}{section==='staff-notes'&&<StaffNotes/>}
      {section==='sync'&&<Sync refs={refs} onChanged={refresh}/>}
      {section==='offers'&&<OfferEditor refs={refs} onChanged={refresh}/>}
      {section!=='offers'&&Object.hasOwn(entities,section)&&<Records key={section} entity={section} refs={refs} onChanged={section==='banners'?site.retry:refresh}/>}
      {section==='banners'&&<SiteSettings only={bannerSettings} title="슬라이드 재생 설정" subsection onChanged={site.retry}/>}
      {Object.hasOwn(boardSections,section)&&<Records key={section} entity="content" kind={boardSections[section]} title={titles[section]} onChanged={site.retry}/>}
      {section!=='dashboard'&&!Object.hasOwn(titles,section)&&!Object.hasOwn(entities,section)&&<h1>관리 메뉴를 찾을 수 없습니다.</h1>}</div>
    </main></div>;
}
export default function Admin() {
  const resource=useResource('/admin/session'),[user,setUser]=useState(null),[loggedOut,setLoggedOut]=useState(false),[error,setError]=useState('');
  useEffect(()=>{document.title='관리자 | 혜택소';},[]);
  const account=loggedOut?null:user||resource.data;
  const site=useOutletContext();
  if(resource.loading&&!account)return <main className="login-page"><p>관리자 세션 확인 중…</p></main>;
  if(!account) {
    if(resource.error&&resource.error.status!==401&&!loggedOut)return <main className="login-page"><Status resource={resource}/></main>;
    return <Login logo={site.data?.appearance?.logo?.image} onLogin={account=>{setUser(account);setLoggedOut(false);site.retry();}}/>;
  }
  async function logout(){try{await api('/admin/logout',{method:'POST'});setUser(null);setLoggedOut(true);site.retry();}catch(error){setError(error.message);}}
  return <>{error&&<p role="alert" className="message error">{error}</p>}<Workspace user={account} logout={logout} site={site}/></>;
}
