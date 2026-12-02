import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {sqlite,seedDemo} from '../scripts/local-db.mjs';
import {handleApi} from '../backend/src/api.js';
import {passwordHash} from '../backend/src/security.js';
import {createReceiptPdf} from '../frontend/src/services/receipt.js';

test('member and admin use separate sessions, receipts, history and recovery from trash',async()=>{
  const db=await sqlite(':memory:');
  const origin='https://example.test';
  const call=async(path,method='GET',body,cookie='')=>{
    const req=new Request(origin+'/api/'+path,{method,headers:{origin,cookie,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
    return handleApi(req,{APP_ORIGIN:origin},db);
  };
  try {
    await seedDemo(db);
    await db.run('INSERT INTO accounts(id,username,password_hash) VALUES(?,?,?)',['one','staff',await passwordHash('testing-pass-123')]);
    const admin=(await call('admin/login','POST',{username:'staff',password:'testing-pass-123'})).headers.get('set-cookie').split(';')[0];
    const auth=await call('members/register','POST',{email:'member@example.test',password:'testing-member-234',name:'테스트 회원',phone:'01000000000',consent:true});
    assert.equal(auth.status,200);
    const member=await auth.json(),cookie=auth.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('admin/members','GET',undefined,cookie)).status,401);
    assert.equal((await call('members/applications','GET',undefined,admin)).status,401);
    const form={service:'렌탈',name:'테스트 회원',phone:'01000000000',details:'문의',consent:true,requestKey:crypto.randomUUID()};
    const submitted=await call('consultations','POST',form,cookie);
    assert.equal(submitted.status,201);
    const {receipt}=await submitted.json();
    assert.equal((await call('consultations','POST',form,cookie)).status,201);
    const own=await (await call('members/applications/'+receipt,'GET',undefined,cookie)).json();
    assert.equal(own.receipt,receipt);assert.ok(!Object.hasOwn(own,'notes'));
    const other=await call('members/register','POST',{email:'another@example.test',password:'another-test-123',phone:'01000000001',name:'다른 회원',consent:true});
    const otherCookie=other.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('members/applications/'+receipt,'GET',undefined,otherCookie)).status,404);
    const [{id}]=await db.all('SELECT id FROM leads WHERE receipt=?',[receipt]);
    assert.equal((await call('admin/member-notes/'+member.id,'POST',{body:'직원 전용 메모'},admin)).status,200);
    assert.equal((await call('admin/member-messages/'+member.id,'POST',{subject:'접수',body:'접수했습니다.'},admin)).status,200);
    assert.equal((await (await call('members/messages','GET',undefined,cookie)).json()).length,1);
    assert.equal((await call('admin/lead-trash/'+id,'POST',{},admin)).status,200);
    assert.equal((await call('members/applications/'+receipt,'GET',undefined,cookie)).status,404);
    assert.equal((await (await call('admin/leads','GET',undefined,admin)).json()).items.length,0);
    assert.equal((await call('admin/lead-restore/'+id,'POST',{},admin)).status,200);
    assert.match(await (await call('admin/lead-csv','GET',undefined,admin)).text(),new RegExp(receipt));
    const font=await readFile(new URL('../frontend/public/fonts/NotoSansKR-Regular.otf',import.meta.url));
    const pdf=await createReceiptPdf(own,font);
    assert.equal(Buffer.from(pdf).subarray(0,4).toString(),'%PDF');
    assert.equal((await call('admin/members/'+member.id,'PATCH',{blocked:true},admin)).status,200);
    assert.equal((await call('members/applications','GET',undefined,cookie)).status,401);
  } finally {db.close();}
});
