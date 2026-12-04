import {isTestPost} from '../../../shared/public-board.js';
import { useEffect,useState,useCallback } from 'react';
import { api } from '../services/api.js';

const pending={loading:true,data:null,error:null};

// Recheck published posts when returning from an editor tab.
export function usePublicContent(path) {
  const resource=useResource(path,{keepData:true});
  const {retry}=resource;
  useEffect(()=>{
    const refresh=()=>{if(document.visibilityState==='visible')retry();};
    document.addEventListener('visibilitychange',refresh);
    return ()=>document.removeEventListener('visibilitychange',refresh);
  },[retry]);
  // Also guard older cached public responses while an API deployment rolls out.
  if(Array.isArray(resource.data))return {...resource,data:resource.data.filter(row=>!isTestPost(row))};
  if(isTestPost(resource.data))return {...resource,data:null,error:new Error('게시물을 찾을 수 없습니다.')};
  return resource;
}

/**
 * @template T
 * @typedef {{loading: boolean, data: T | null, error: Error | null, retry: () => void}} Resource
 */

/**
 * @template T
 * @param {string | null} path
 * @param {{keepData?: boolean}} [options]
 * @returns {Resource<T>}
 */
export function useResource(path,{keepData=false}={}) {
  const [attempt,retry]=useState(0);
  const [state,setState]=useState(null);
  useEffect(()=>{
    if(!path)return;
    const controller=new AbortController();
    setState(prior=>({...pending,path,data:keepData&&prior?.path===path?prior.data:null}));
    api(path,{signal:controller.signal}).then(
      data=>{if(!controller.signal.aborted)setState({path,loading:false,data,error:null});},
      error=>{if(!controller.signal.aborted)setState({path,loading:false,data:null,error});});
    return ()=>controller.abort();
  },[path,attempt,keepData]);
  return {...(state?.path===path?state:pending),retry:useCallback(()=>retry(value=>value+1),[])};
}
