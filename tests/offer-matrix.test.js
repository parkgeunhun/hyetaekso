import test from 'node:test';
import assert from 'node:assert/strict';
import {cellKey,changeAmounts,indexOffers,joinColumns,pasteAmounts,saveBatches,updateDrafts} from '../frontend/src/admin/offer-matrix.js';

const plans=[{id:'basic',name:'기본',carrier_id:'s'},{id:'plus',name:'플러스',carrier_id:'s'}];
const rows=plans.flatMap(p=>joinColumns.map(join=>({
  id:p.id+join,capacity_id:'device',plan_id:p.id,join_type:join,extra:50000,source_key:'original'
})));
const group=drafts=>indexOffers(rows,drafts,plans).get('device').get('s');

test('sheet paste keeps blank and missing positions, strips formatting and rejects invalid blocks',()=>{
  const {cells}=group(new Map());
  cells.delete(cellKey('basic','번호이동'));
  const result=pasteAmounts('300,000원\t40\t 20,000 원\r\n\t0\t10\r\n',plans,cells,0,0,300000);
  assert.equal(result.missing,1);
  assert.deepEqual(result.edits.map(e=>[e.row.id,e.patch.extra]),[['basic기기변경',300000],['basic신규가입',20000],['plus번호이동',0],['plus신규가입',10]]);
  assert.equal(pasteAmounts('23',plans,cells,1,2,300000).edits[0].row.id,'plus신규가입');
  for(const invalid of ['100\t\t-1','0\n300001','1.25','5,00','12x','2e4','1\t2\t3\t4','1\n2\n3']){
    assert.throws(()=>pasteAmounts(invalid,plans,cells,0,0,300000));
  }
  assert.throws(()=>changeAmounts(cells,cells.keys(),300000,x=>x-50001));
  assert.equal(cells.get(cellKey('basic','기기변경')).row.extra,50000);
});

test('list and grid edits retain one original snapshot and are removed on revert',()=>{
  const row=rows[0],change=(drafts,patch)=>updateDrafts(drafts,[{row,patch}]);
  let drafts=change(new Map(),{extra:'250000'});
  drafts=change(drafts,{source_key:'new'});
  assert.equal(drafts.size,1);
  assert.equal(drafts.get(row.id).before.extra,50000);
  assert.equal(drafts.get(row.id).after.extra,'250000');
  assert.equal(group(drafts).keys.size,2);
  const moved=change(drafts,{capacity_id:'other'});
  assert.equal(group(moved).cells.size,5);
  assert.equal(indexOffers(rows,moved,plans).get('other').get('s').pending,1);
  assert.equal(group(change(drafts,{plan_id:'plus'})).duplicate,true);
  assert.equal(change(drafts,{extra:'50000',source_key:'original'}).size,0);
});

test('only acknowledged batches are removed on failure',async()=>{
  const edits=Array.from({length:205},(_,id)=>({id}));
  const sizes=[],done=[];
  await assert.rejects(saveBatches(edits,async batch=>{
    sizes.push(batch.length);
    if(batch[0].id===100)throw new Error('conflict');
    return {saved:batch.length};
  },batch=>done.push(...batch)),/conflict/);
  assert.deepEqual(done,edits.slice(0,100));
  await saveBatches(edits.slice(done.length),async batch=>{sizes.push(batch.length);return {saved:batch.length};},batch=>done.push(...batch));
  assert.deepEqual(sizes,[100,100,100,5]);
  assert.deepEqual(done,edits);
});
