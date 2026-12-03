import {useEffect, useMemo, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';

const aliases={
  supports:'공시지원금 수동 지원금', sync:'공시지원금 공식 조회 스마트초이스',
  offers:'가격 조건 추가 지원금',
  leads:'상담 접수 신청', feedback:'버그 요청사항 제보', 'product-analytics':'상품별 상담 통계',
  products:'상품 목록', 'board-faq':'FAQ', 'board-qna':'Q&A', 'page-home':'홈·배너'
};
const pathFor=section=>section==='dashboard'?'/admin':'/admin/'+section;

function searchEntries(items,parents=[]) {
  return items.flatMap(item=>item.tabs
    ? searchEntries(item.tabs,[...parents,item.label])
    : item.items
    ? searchEntries(item.items,[...parents,item.label])
    : [{...item,group:parents.join(' › '),text:[...parents.filter(label=>label!=='공시지원금·갱신'),item.label,item.section,aliases[item.section]??''].join(' ').toLowerCase().replace(/\s+/g,'')}]);
}

function active(item,section) {
  return item.section===section||item.tabs?.some(tab=>tab.section===section);
}

function SidebarItem({item,section,onNavigate}) {
  if(item.items) {
    return <details open={item.items.some(entry=>active(entry,section))||undefined}>
      <summary>{item.label}</summary>
      {item.items.map(entry=><SidebarItem key={entry.section??entry.label} item={entry} section={section} onNavigate={onNavigate}/>)}
    </details>;
  }
  return <Link to={pathFor(item.section)} className={active(item,section)?'active':undefined}
    aria-current={active(item,section)?'page':undefined} onClick={onNavigate}>{item.label}</Link>;
}

export default function AdminMenu({items,section,searchRef,onNavigate,onDismiss}) {
  const [query,setQuery]=useState('');
  const navigate=useNavigate();
  const entries=useMemo(()=>searchEntries(items),[items]);
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches=terms.length?entries.filter(item=>terms.every(term=>item.text.includes(term))):null;
  useEffect(()=>setQuery(''),[section]);
  function choose() {setQuery('');onNavigate();}
  return <>
    <form className="admin-menu-search" role="search" aria-label="관리 메뉴 찾기" onSubmit={event=>{
      event.preventDefault();
      if(matches?.length){navigate(pathFor(matches[0].section));choose();}
    }}>
      <label htmlFor="admin-section-search">메뉴 검색</label>
      <input ref={searchRef} id="admin-section-search" type="search" placeholder="메뉴명 또는 업무" value={query}
        aria-keyshortcuts="Control+K Meta+K" title="메뉴 검색 (Ctrl+K / ⌘K)" onChange={event=>setQuery(event.target.value)}
        onKeyDown={event=>{if(event.key==='Escape'&&!event.nativeEvent.isComposing){
          event.preventDefault();
          if(query)setQuery('');else onDismiss();
        }}}/>
    </form>
    <nav aria-label="관리 메뉴">
      {matches?<><p role="status" className="menu-result-count">{matches.length?'메뉴 '+matches.length+'개':'검색된 메뉴가 없습니다.'}</p>
        {matches.map(item=><Link key={item.section} to={pathFor(item.section)} onClick={choose}
          className={item.section===section?'active':undefined} aria-current={item.section===section?'page':undefined}>
          {item.label}{item.group&&<small className="menu-result-group">{item.group}</small>}
        </Link>)}
      </>:items.map(item=><SidebarItem key={item.section??item.label} item={item} section={section} onNavigate={choose}/>)}
    </nav>
  </>;
}
