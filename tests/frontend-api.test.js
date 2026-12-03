import assert from 'node:assert/strict';
import test from 'node:test';
import {api} from '../frontend/src/services/api.js';

test('the client accepts 204, preserves binary uploads and rejects an empty JSON response',async t=>{
  const file=new Blob(['demo'],{type:'image/webp'});
  const fetch=t.mock.method(globalThis,'fetch',async(_url,options)=>{
    assert.equal(options.body,file);
    assert.equal(options.headers['Content-Type'],'image/webp');
    return new Response(null,{status:204});
  });
  assert.equal(await api('/admin/media',{method:'POST',raw:true,body:file}),null);
  fetch.mock.mockImplementation(async()=>new Response(null,{status:200}));
  await assert.rejects(api('/site'),error=>error.status===200);
});
