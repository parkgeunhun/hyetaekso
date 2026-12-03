import { defineConfig,loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { Readable } from 'node:stream';
import { localDatabase,seedDemo } from './scripts/local-db.mjs';
import { localMedia } from './scripts/local-media.mjs';
import { localRequestQueue } from './scripts/local-api-queue.mjs';
import { handleApi } from './backend/src/api.js';

import {sendPreviewMail} from './scripts/preview-mail.mjs';

function localApi(env) {
  return {
    name:'hyetaekso-local-api',
    async configureServer(server) {
      const db=await localDatabase(env.DATABASE_URL??'');
      if(!env.DATABASE_URL)await seedDemo(db);
      const MEDIA=await localMedia('.local/media');
      const schedule=localRequestQueue();
      server.middlewares.use((incoming,outgoing,next)=>{
        if(!incoming.url?.startsWith('/api/'))return next();
        const work=async()=>{
          try {
            const origin='http://'+incoming.headers.host;
            const init={method:incoming.method,headers:incoming.headers};
            if(!['GET','HEAD'].includes(init.method))Object.assign(init,{body:Readable.toWeb(incoming),duplex:'half'});
            const request=new Request(new URL(incoming.url,origin),init);
            const response=await handleApi(request,{...env,APP_ORIGIN:env.APP_ORIGIN||origin,LOCAL_DEV:true,MEDIA,SEND_MAIL:(config,message)=>sendPreviewMail(config,message,env)},db);
            outgoing.writeHead(response.status,Object.fromEntries(response.headers));
            if(response.body)Readable.fromWeb(response.body).pipe(outgoing);else outgoing.end();
          } catch(error) {
            const frame=error.stack?.split('\n').find(line=>line.trimStart().startsWith('at '));
            console.error('Local API request failed',incoming.method,error.name,error.code??error.cause?.code??'',frame?.trim()??'');
            if(outgoing.headersSent)outgoing.destroy();
            else outgoing.writeHead(500).end();
          }
        };
        void schedule(incoming.method,work);
      });
      server.httpServer?.once('close',()=>db.close());
    }
  };
}
export default defineConfig(({mode,command})=>({
  root:'frontend',plugins:[react(),...(command==='serve'&&mode!=='prerender'?[localApi(mode==='browser-test'?{}:loadEnv(mode,process.cwd(),''))]:[])],
  server:{host:'127.0.0.1',port:5173,strictPort:true},
  build:{outDir:'dist',emptyOutDir:true,rollupOptions:{output:{
    onlyExplicitManualChunks:true,
    manualChunks(id) {
      const path=id.replaceAll('\\','/');
      if(path.includes('/node_modules/@pdf-lib/fontkit/'))return 'pdf-fontkit';
      if(path.includes('/node_modules/pdf-lib/'))return 'pdf-lib';
      if(path.includes('/node_modules/lucide-react/'))return 'icons';
      if(/\/node_modules\/react-router(?:-dom)?\//.test(path))return 'router';
    }
  }}}
}));
