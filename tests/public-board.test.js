import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sqlite} from '../scripts/local-db.mjs';
import {handleApi} from '../backend/src/api.js';
import {saveRecord} from '../backend/src/records.js';
import {storedHtml} from '../shared/rich-document.js';
import {isTestPost} from '../shared/public-board.js';
import {pages} from '../shared/site-content.js';
import {serviceCardTile} from '../shared/site-appearance.js';

test('public lists, details and latest posts omit placeholders without removing originals',async()=>{
  const db=await sqlite(':memory:');
  const origin='https://example.test';
  const get=path=>handleApi(new Request(origin+'/api/content'+path),{APP_ORIGIN:origin},db);
  const add=(kind,title,body)=>saveRecord(db,'content',{kind,title,body,status:'published'});
  try {
    const valid=await add('notice','인터넷 속도 테스트 방법','월 123,000원 요금 안내');
    await db.run('UPDATE content SET created_at=1 WHERE id=?',[valid.id]);
    for(const [kind,title,body] of [
      ['faq','123','답변'],['qna',' testt ','문의'],['qna','123213','123213'],
      ['review','사용 후기',storedHtml('<p><strong>TEST</strong></p>')],
      ['notice','[테스트] 공지 확인','안내입니다.']
    ]){
      const hidden=await add(kind,title,body);
      const list=await get('/'+kind);
      assert.equal(list.status,200);
      assert.equal((await list.json()).some(row=>row.id===hidden.id),false);
      assert.equal((await get('/'+kind+'/'+hidden.id)).status,404);
      assert.equal((await db.all('SELECT status FROM content WHERE id=?',[hidden.id]))[0].status,'published');
    }
    const latest=await (await get('?scope=support')).json();
    assert.equal(latest.find(row=>row.kind==='notice').id,valid.id);
    assert.equal((await get('/notice/'+valid.id)).status,200);
    assert.equal(isTestPost({kind:'page',title:'123'}),false);
    assert.equal(isTestPost({kind:'faq',title:'신청번호 조회',body:'123456'}),false);
  } finally {db.close();}
});

test('rental cards have distinct default artwork tiles',()=>{
  const data=pages.rental;
  const tiles=data.cards.map((_,index)=>serviceCardTile('rental',data,index));
  assert.ok(tiles.length>=4);
  assert.equal(new Set(tiles).size,tiles.length);
  assert.ok(tiles.every(n=>Number.isInteger(n)&&n>=0&&n<9));
});
