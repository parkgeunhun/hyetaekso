import {offerEditLimit} from '../../../shared/offer-editor.js';

export const joinColumns=['기기변경','번호이동','신규가입'];
export const cellKey=(plan,join)=>plan+'|'+join;
const editable=({capacity_id,plan_id,join_type,extra,source_key})=>({capacity_id,plan_id,join_type,extra,source_key});

// Keep the first server snapshot even if the same offer is edited in both views.
export function updateDrafts(prior,edits) {
  const next=new Map(prior);
  for(const {row,patch} of edits){
    const change=next.get(row.id);
    const before=change?.before??editable(row);
    const after={...(change?.after??before),...patch};
    if(Object.keys(before).every(key=>String(before[key])===String(after[key])))next.delete(row.id);
    else next.set(row.id,{id:row.id,before,after});
  }
  return next;
}

// List mode can move an offer to another plan, capacity or join type before saving.
export function indexOffers(rows,drafts,plans) {
  const carriers=new Map(plans.map(p=>[p.id,p.carrier_id]));
  const index=new Map();
  for(const row of rows){
    const current=drafts.get(row.id)?.after??row;
    const carrier=carriers.get(current.plan_id)??row.carrier_id;
    if(!index.has(current.capacity_id))index.set(current.capacity_id,new Map());
    const groups=index.get(current.capacity_id);
    if(!groups.has(carrier))groups.set(carrier,{cells:new Map(),pending:0,keys:new Set(),duplicate:false,duplicates:new Map()});
    const group=groups.get(carrier);
    const key=cellKey(current.plan_id,current.join_type);
    if(group.cells.has(key)){
      group.duplicate=true;
      const conflict=group.duplicates.get(key)??{
        planId:current.plan_id,join:current.join_type,ids:[group.cells.get(key).row.id]
      };
      conflict.ids.push(row.id);
      group.duplicates.set(key,conflict);
    }
    group.cells.set(key,{row,current});
    group.keys.add(current.source_key??'');
    if(drafts.has(row.id))group.pending++;
  }
  return index;
}

export function amount(value,price){
  const text=String(value).trim().replace(/\s*원$/,'');
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text))throw new Error('지원금은 0 이상의 정수로 입력해 주세요.');
  const n=Number(text.replaceAll(',',''));
  if(!Number.isSafeInteger(n)||n>price)throw new Error('추가 지원금은 출고가를 넘을 수 없습니다.');
  return n;
}

export function changeAmounts(cells,keys,price,operation) {
  const edits=[];
  for(const key of keys){
    const cell=cells.get(key);
    if(!cell)continue;
    const extra=amount(operation(cell.current.extra,key),price);
    edits.push({row:cell.row,patch:{extra}});
  }
  return edits;
}

export function pasteAmounts(text,plans,cells,startRow,startColumn,price) {
  const lines=text.replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n');
  const values=new Map();
  let missing=0;
  for(const [i,line] of lines.entries()){
    for(const [j,raw] of line.split('\t').entries()){
      if(!raw.trim())continue;
      const plan=plans[startRow+i],join=joinColumns[startColumn+j];
      if(!plan||!join)throw new Error('붙여넣을 범위가 표를 벗어납니다. 시작 칸과 복사한 범위를 확인해 주세요.');
      const key=cellKey(plan.id,join);
      if(!cells.has(key)){missing++;continue;}
      try{values.set(key,amount(raw,price));}
      catch(error){throw new Error(plan.name+' · '+join+' — '+error.message);}
    }
  }
  return {edits:changeAmounts(cells,values.keys(),price,(_,key)=>values.get(key)),missing};
}

export async function saveBatches(changes,send,committed){
  for(let i=0;i<changes.length;i+=offerEditLimit){
    const batch=changes.slice(i,i+offerEditLimit);
    const result=await send(batch);
    if(result.saved!==batch.length)throw new Error('저장 건수를 확인하지 못했습니다. 다시 저장해 주세요.');
    committed(batch);
  }
}
