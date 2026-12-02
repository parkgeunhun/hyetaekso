import {useLayoutEffect,useRef,useState} from 'react';
import {useNavigationType,useSearchParams} from 'react-router-dom';

export function useListFilters(readFilters,defaults) {
  const [params,setParams]=useSearchParams(),navigationType=useNavigationType();
  const [filters,setFilters]=useState(()=>readFilters(params));
  const latestParams=useRef(params),pendingSearch=useRef(null);
  useLayoutEffect(()=>{
    const search=params.toString();
    if(pendingSearch.current===search){pendingSearch.current=null;return;}
    if(pendingSearch.current!==null&&navigationType==='REPLACE')return;
    pendingSearch.current=null;
    latestParams.current=params;
    setFilters(readFilters(params));
  },[params,navigationType,readFilters]);
  function update(patch) {
    const next=new URLSearchParams(latestParams.current);
    for(const [key,value] of Object.entries(patch)) {
      if(value===defaults[key])next.delete(key);else next.set(key,value);
    }
    latestParams.current=next;
    pendingSearch.current=next.toString();
    // Keep controlled inputs synchronous; router transitions only persist the URL.
    setFilters(readFilters(next));
    setParams(next,{replace:true,preventScrollReset:true});
  }
  return [filters,update];
}
