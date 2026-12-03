import test from 'node:test';
import assert from 'node:assert/strict';
import {localRequestQueue} from '../scripts/local-api-queue.mjs';

test('local reads overlap while queued transactions remain isolated',async()=>{
  const schedule=localRequestQueue(),events=[];
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const a=schedule('GET',async()=>{events.push('read A');await gate;});
  const b=schedule('HEAD',async()=>{events.push('read B');await gate;});
  const w=schedule('PATCH',async()=>events.push('write'));
  const after=schedule('GET',async()=>events.push('after'));
  await Promise.resolve();
  assert.deepEqual(events,['read A','read B']);
  release();await Promise.all([a,b,w,after]);
  assert.deepEqual(events,['read A','read B','write','after']);
  await assert.rejects(schedule('POST',async()=>{throw Error('failed write');}));
  assert.equal(await schedule('GET',()=>4),4);
});
