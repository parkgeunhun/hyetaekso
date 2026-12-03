import { connectMysql } from './db.js';
import { handleApi,json } from './api.js';
import { maintenance } from './sync.js';
import { collectionPath } from './carrier-sync-auth.js';
import { collectionResponse } from './carrier-collection.js';

export default {
  async fetch(request,env) {
    let db;
    try {
      const source=new URL(request.url);
      if(env.HYETAEKSO_LOCAL_API) {
        if(!source.pathname.startsWith('/api/')) return json({error:{code:'not_found'}},404);
        const target=new URL('http://127.0.0.1:8789');
        target.pathname=source.pathname;
        target.search=source.search;
        const headers=new Headers();
        for(const name of ['origin','content-type','range','cf-connecting-ip']) {
          const value=request.headers.get(name);
          if(value!==null)headers.set(name,value);
        }
        // Keep the Pages Access token at the edge; the origin only needs our session.
        const cookies=(request.headers.get('cookie')||'').split(';').map(value=>value.trim())
          .filter(value=>/^hyetaekso_(?:session|member|guest)=[a-f0-9]{64}$/.test(value));
        if(cookies.length)headers.set('cookie',cookies.join('; '));
        return await env.HYETAEKSO_LOCAL_API.fetch(new Request(target,{
          method:request.method,headers,body:request.body,duplex:'half',redirect:'manual'
        }));
      }
      if(source.pathname===collectionPath)return await collectionResponse(request,env.APP_ORIGIN,()=>connectMysql(env.HYPERDRIVE));
      db=await connectMysql(env.HYPERDRIVE);
      return await handleApi(request,env,db);
    } catch {
      return json({error:{code:'unavailable',message:'데이터베이스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'}},503);
    } finally { if(db)await db.close(); }
  },
  async scheduled(_event,env) {
    // Preview data has no scheduled retention cleanup. Actions owns carrier collection.
    if(env.HYETAEKSO_LOCAL_API)return;
    const db=await connectMysql(env.HYPERDRIVE);
    try { await maintenance(db); }
    finally { await db.close(); }
  }
};
