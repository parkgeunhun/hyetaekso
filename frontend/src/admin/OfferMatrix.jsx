import {useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Copy,Search} from 'lucide-react';
import {amount,cellKey,changeAmounts,indexOffers,joinColumns,pasteAmounts} from './offer-matrix.js';
import {won} from './fields.js';

const empty={cells:new Map(),keys:new Set(),pending:0};
const carrierName=name=>name.replace(/^LG\s*U\+$/i,'LG U+');
const carrierOrder=name=>({SKT:0,KT:1,'LG U+':2})[carrierName(name)]??3;
const normalize=value=>value.toLowerCase().replace(/[\s·]+/g,'');
const compareFee=(a,b)=>a.fee-b.fee||a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id);

export default function OfferMatrix({rows,drafts,refs,options,scope,setScope,stage,disabled,create,onDuplicate}) {
  const index=useMemo(()=>indexOffers(rows,drafts,refs.plans),[rows,drafts,refs.plans]);
  const carriers=useMemo(()=>refs.carriers.filter(c=>carrierOrder(c.name)<3||options.plans.some(p=>p.carrier_id===c.id))
    .sort((a,b)=>carrierOrder(a.name)-carrierOrder(b.name)),[refs.carriers,options.plans]);
  const matches=options.capacities.filter(c=>normalize(c.label).includes(normalize(scope.search)));
  const cap=matches.find(c=>c.id===scope.capacity)??matches.find(c=>c.id===rows[0]?.capacity_id)??matches[0];
  const groups=index.get(cap?.id);
  const carrier=carriers.find(c=>c.id===scope.carrier)??carriers.find(c=>groups?.has(c.id))??carriers[0];
  const plans=useMemo(()=>options.plans.filter(p=>p.carrier_id===carrier?.id).sort(compareFee),[options.plans,carrier]);
  const group=groups?.get(carrier?.id)??empty;
  function set(patch){setScope(previous=>({...previous,...patch}));}
  return <fieldset className="offer-matrix" disabled={disabled}>
    <div className="matrix-device">
      <label>기종·용량 검색
        <span className="matrix-search"><Search size={17} aria-hidden="true"/>
          <input type="search" placeholder="예: 갤럭시 S25" value={scope.search} onChange={e=>set({search:e.target.value})}/>
        </span>
      </label>
      <label>기기·용량
        <select value={cap?.id??''} disabled={!matches.length} onChange={e=>set({capacity:e.target.value})}>
          {!matches.length&&<option value="">검색 결과 없음</option>}
          {matches.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      {cap&&<div className="matrix-price"><span>출고가</span><strong>{won(cap.price)}</strong></div>}
    </div>
    {!cap?<p className="message">{options.capacities.length?'일치하는 기기가 없습니다. 검색어를 변경해 주세요.':'먼저 용량·출고가를 등록해 주세요.'}</p>:<>
      <div className="matrix-carriers" role="group" aria-label="통신사 선택">
        {carriers.map(c=>{
          const info=groups?.get(c.id)??empty;
          return <button key={c.id} type="button" aria-pressed={carrier?.id===c.id} onClick={()=>set({carrier:c.id})}>
            {carrierName(c.name)} <span className={info.pending?'has-edits':''}>{info.pending?'수정 '+info.pending:info.cells.size}</span>
          </button>;
        })}
      </div>
      {group.duplicate?<div className="message error" role="alert">
        <strong>같은 요금제와 가입 유형이 중복됩니다.</strong>
        <p>목록에서 아래 조건을 수정하거나 변경을 취소해 주세요.</p>
        <div className="offer-conflicts">
          {[...group.duplicates.entries()].map(([key,conflict])=>{
            const name=refs.plans.find(p=>p.id===conflict.planId)?.name??group.cells.get(key).row.plan;
            const condition=name+' · '+conflict.join;
            return <button type="button" className="btn" key={key}
              onClick={()=>onDuplicate({ids:conflict.ids,label:[cap.label,carrier.name,condition].join(' · ')})}>
              {condition} ({conflict.ids.length}건) · 목록에서 보기
            </button>;
          })}
        </div>
      </div>:carrier&&<MatrixGrid key={cap.id+':'+carrier.id} {...{group,cap,carrier,plans,stage,create,drafts,index}} capacities={options.capacities}/>}
    </>}
  </fieldset>;
}

function MatrixGrid({cap,carrier,group,plans,stage,create,drafts,index,capacities}) {
  const [selected,setSelected]=useState(()=>new Set());
  const [target,setTarget]=useState(''),[value,setValue]=useState('');
  const [descending,setDescending]=useState(false),[registered,setRegistered]=useState(false);
  const [tool,setTool]=useState(''),[source,setSource]=useState(''),[mapping,setMapping]=useState('');
  const [error,setError]=useState('');
  const table=useRef(null);
  const {cells,keys}=group;
  const common=keys.size===1?[...keys][0]:'';
  const selectable=plans.filter(p=>joinColumns.some(j=>cells.has(cellKey(p.id,j))));
  const visible=[...(registered?selectable:plans)];
  if(descending)visible.reverse();
  const chosen=selectable.filter(p=>selected.has(p.id));
  const all=Boolean(chosen.length)&&chosen.length===selectable.length;
  const columns=target?[target]:joinColumns;
  const targets=chosen.flatMap(p=>columns.map(join=>cellKey(p.id,join))).filter(key=>cells.has(key));
  const sourceGroup=index.get(source)?.get(carrier.id);
  const copyKeys=sourceGroup&&!sourceGroup.duplicate?selectable.flatMap(p=>joinColumns.map(j=>cellKey(p.id,j)))
    .filter(k=>cells.has(k)&&sourceGroup.cells.has(k)):[];
  const sources=capacities.filter(c=>c.id!==cap.id&&index.get(c.id)?.has(carrier.id));
  const label=carrierName(carrier.name);

  function apply(edits,action,missing=0){
    if(!edits.length){setError('적용할 조건이 없습니다. 등록된 칸을 선택해 주세요.');return;}
    setError('');
    stage(edits,action+' '+edits.length+'개 적용'+(missing?' · 미등록 '+missing+'개 건너뜀':'')+' · 변경사항 저장 전까지 임시로 반영됩니다.');
  }
  function bulk(delta){
    try{
      const fixed=delta===null?amount(value,cap.price):null;
      apply(changeAmounts(cells,targets,cap.price,current=>fixed??amount(current,cap.price)+delta),'선택한 조건');
    }catch(e){setError(e.message+' 선택한 조건은 변경하지 않았습니다.');}
  }
  function adjust(direction){
    try{bulk(direction*amount(value,cap.price));}catch(e){setError(e.message);}
  }
  function copy(){
    try{
      apply(changeAmounts(cells,copyKeys,cap.price,(_,key)=>sourceGroup.cells.get(key).current.extra),'지원금 복사');
      setTool('');
    }catch(e){setError(e.message+' 복사한 금액은 반영하지 않았습니다.');}
  }
  function toggleTool(next){
    setTool(tool===next?'':next);setError('');setMapping(common);setSource('');
  }
  function paste(event,i,j){
    event.preventDefault();
    try{
      const {edits,missing}=pasteAmounts(event.clipboardData.getData('text/plain'),visible,cells,i,j,cap.price);
      apply(edits,'붙여넣기',missing);
    }catch(e){setError(e.message+' 붙여넣기 전 값이 유지됩니다.');}
  }
  function move(event,i,j){
    if(event.nativeEvent.isComposing||event.ctrlKey||event.altKey||event.metaKey)return;
    const {key,shiftKey}=event;
    const tab=key==='Tab';
    if(!tab&&!['Enter','ArrowUp','ArrowDown'].includes(key))return;
    const direction=key==='ArrowUp'||(shiftKey&&key!=='ArrowDown')?-1:1;
    const width=joinColumns.length,step=direction*(tab?1:width);
    const inputs=table.current;
    if(!tab)event.preventDefault();
    for(let n=i*width+j+step;n>=0&&n<visible.length*width;n+=step){
      const input=inputs.querySelector('input[data-cell="'+n+'"]');
      if(input){event.preventDefault();input.focus();input.select();return;}
    }
  }
  return <>
    <div className="matrix-mapping">
      <span>공개 조회 매핑</span>
      <strong>{keys.size>1?'조건별 매핑 '+keys.size+'종':common||'미연결'}</strong>
      <button type="button" className="btn" disabled={!cells.size} aria-expanded={tool==='mapping'} onClick={()=>toggleTool('mapping')}>매핑 일괄 수정</button>
    </div>
    {tool==='mapping'&&<div className="matrix-tool">
      <p>{cap.label} · {label}에 등록된 전체 {cells.size}개 조건에 적용합니다. 미사용 요금제도 포함됩니다.</p>
      <label>새 공개 조회 매핑<input maxLength={160} value={mapping} placeholder="외부 단말 매핑 또는 피드 키" onChange={e=>setMapping(e.target.value)}/></label>
      <button className="btn" type="button" disabled={!mapping.trim()||mapping.trim()===common} onClick={()=>{
        apply([...cells.values()].map(({row})=>({row,patch:{source_key:mapping.trim()}})),'매핑');setTool('');
      }}>전체 매핑 적용</button>
    </div>}
    <div className="matrix-bulk">
      <div className="matrix-bulk-head">
        <strong>선택한 요금제 {chosen.length}개 <small>· 대상 {targets.length}칸</small></strong>
        <button className="btn" type="button" aria-expanded={tool==='copy'} onClick={()=>toggleTool('copy')}><Copy size={15} aria-hidden="true"/> 다른 기종·용량에서 복사</button>
      </div>
      <div className="matrix-operations">
        <select aria-label="대상 가입 유형" value={target} onChange={e=>setTarget(e.target.value)}>
          <option value="">전체 가입 유형</option>{joinColumns.map(join=><option key={join}>{join}</option>)}
        </select>
        <input type="text" inputMode="numeric" aria-label="일괄 입력 금액(원)" placeholder="금액(원)" value={value} onChange={e=>setValue(e.target.value)}/>
        <button className="btn" type="button" disabled={!targets.length||!value.trim()} onClick={()=>bulk(null)}>금액 적용</button>
        <button className="btn" type="button" disabled={!targets.length||!value.trim()} onClick={()=>adjust(1)}>더하기</button>
        <button className="btn" type="button" disabled={!targets.length||!value.trim()} onClick={()=>adjust(-1)}>빼기</button>
        <button className="btn" type="button" disabled={!targets.length} onClick={()=>bulk(50000)}>+50,000</button>
        <button className="btn" type="button" disabled={!targets.length} onClick={()=>bulk(-50000)}>−50,000</button>
      </div>
      {tool==='copy'&&<div className="matrix-tool">
        <p>{label}의 요금제와 가입 유형이 같은 칸만 복사합니다. 원본의 미저장 금액도 포함하며 매핑은 유지됩니다.</p>
        <label>복사 원본<select value={source} onChange={e=>setSource(e.target.value)}>
          <option value="">{sources.length?'기기·용량 선택':'복사할 기기 없음'}</option>
          {sources.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
        </select></label>
        <button type="button" className="btn" disabled={!copyKeys.length} onClick={copy}>{copyKeys.length}칸 복사</button>
        {source&&!copyKeys.length&&<p>복사할 수 있는 동일한 조건이 없습니다.</p>}
      </div>}
    </div>
    {error&&<p role="alert" className="message error">{error}</p>}
    <div className="matrix-guide"><strong>추가 지원금 (원)</strong>
      <span className="matrix-keys">Tab 가로 이동 · Enter / ↑ ↓ 세로 이동 · Ctrl+V 시트 붙여넣기</span>
      <span className="matrix-swipe">표를 좌우로 밀어 다른 가입 유형을 확인하세요.</span>
      <label><input type="checkbox" checked={registered} onChange={e=>setRegistered(e.target.checked)}/>등록된 요금제만 ({selectable.length}/{plans.length})</label>
    </div>
    <div className="table-wrap offer-table-wrap" role="region" aria-label="요금제별 지원금 입력" tabIndex={0}>
      <table className="offer-table" ref={table} aria-label={cap.label+' '+label+' 추가 지원금'}>
        <thead><tr>
          <th scope="col" aria-sort={descending?'descending':'ascending'}>
            <div className="matrix-label">
              <input type="checkbox" aria-label="요금제 전체 선택" checked={all} disabled={!selectable.length}
                ref={node=>{if(node)node.indeterminate=chosen.length>0&&!all;}}
                onChange={()=>setSelected(new Set(all?[]:selectable.map(p=>p.id)))}/>
              <button type="button" onClick={()=>setDescending(v=>!v)}>요금제 · 월정액 {descending?<ArrowDown size={15}/>:<ArrowUp size={15}/>}</button>
            </div>
          </th>
          {joinColumns.map(join=><th key={join} scope="col">{join}</th>)}
        </tr></thead>
        <tbody>{visible.map((plan,i)=>{
          const available=joinColumns.some(j=>cells.has(cellKey(plan.id,j)));
          return <tr key={plan.id} className={selected.has(plan.id)?'matrix-selected':''}>
            <th scope="row"><label className="matrix-label">
              <input type="checkbox" aria-label={plan.name+' 선택'} checked={available&&selected.has(plan.id)} disabled={!available}
                onChange={()=>setSelected(prior=>{const next=new Set(prior);if(!next.delete(plan.id))next.add(plan.id);return next;})}/>
              <span>{plan.name}<small>{won(plan.fee)}</small></span>
            </label></th>
            {joinColumns.map((join,j)=>{
              const cell=cells.get(cellKey(plan.id,join));
              const name=plan.name+' '+join;
              if(!cell)return <td key={join}><button className="matrix-add" type="button" aria-label={name+' 추가'}
                onClick={()=>create({capacity_id:cap.id,plan_id:plan.id,join_type:join,source_key:common})}>+ 추가</button></td>;
              const {row,current}=cell;
              return <td key={join}>
                <input type="number" inputMode="numeric" min="0" max={cap.price} step="1" required
                  aria-label={name+' 추가 지원금(원)'} data-cell={i*joinColumns.length+j} className={drafts.has(row.id)?'matrix-edited':''}
                  value={current.extra} onFocus={e=>e.target.select()} onKeyDown={e=>move(e,i,j)} onPaste={e=>paste(e,i,j)}
                  onChange={e=>{setError('');stage([{row,patch:{extra:e.target.value}}]);}}/>
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table>
      {!visible.length&&<p className="message">{registered?'등록된 가격 조건이 없습니다. 전체 요금제에서 새 조건을 추가해 주세요.':'사용 중인 요금제가 없습니다.'}</p>}
    </div>
  </>;
}
