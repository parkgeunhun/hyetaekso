import ConfirmAction from './ConfirmAction.jsx';
import {useRef,useState} from 'react';
import {Status} from '../components/common.jsx';
import {api} from '../services/api.js';
import {useResource} from '../hooks/data.js';

export function MediaTrash({refresh,onChange}) {
  const list=useResource('/admin/media-trash?refresh='+refresh);
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function update(id,purge) {
    setBusy(true);
    try{await api('/admin/media-trash/'+(purge?'purge':'restore'),{method:'POST',body:{ids:[id]}});onChange();setMessage(purge?'영구 삭제했습니다.':'복원했습니다.');}
    catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  return <details className="admin-panel"><summary>이미지 휴지통</summary><Status resource={list}/>{message&&<p role="status">{message}</p>}
    {list.data?.map(row=><div className="actions" key={row.id}><span>{row.label||row.id}</span>
      <button type="button" className="btn" disabled={busy} onClick={()=>update(row.id,false)}>복원</button>
      <ConfirmAction title="이미지 영구 삭제" disabled={busy} message="이 파일과 저장된 원본을 영구 삭제할까요? 삭제 후에는 복구할 수 없습니다." onConfirm={()=>update(row.id,true)}>영구 삭제</ConfirmAction></div>)}
    {list.data?.length===0&&<p>휴지통이 비어 있습니다.</p>}
  </details>;
}
export function ImageCrop({item,onSaved}) {
  const image=useRef(null);
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  if(!/\.(jpg|png|webp)$/i.test(item.id))return null;
  async function crop(e){
    e.preventDefault();const fields=new FormData(e.currentTarget),img=image.current;
    const [x,y,w,h]=['x','y','w','h'].map(k=>Number(fields.get(k))/100);
    if(!img?.naturalWidth||x+w>1||y+h>1){setMessage('잘라낼 영역이 원본 안에 들어오도록 입력해 주세요.');return;}
    setBusy(true);
    try{
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(img.naturalWidth*w));canvas.height=Math.max(1,Math.round(img.naturalHeight*h));
      const ctx=canvas.getContext('2d');ctx.drawImage(img,Math.round(img.naturalWidth*x),Math.round(img.naturalHeight*y),canvas.width,canvas.height,0,0,canvas.width,canvas.height);
      const type=item.id.endsWith('.jpg')?'image/jpeg':item.id.endsWith('.png')?'image/png':'image/webp';
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,0.94));
      if(!blob||blob.type!==type)throw new Error('이 브라우저에서 이 형식으로 저장할 수 없습니다.');
      await api('/admin/media-crop/'+item.id,{method:'POST',raw:true,body:blob});onSaved();
    }catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  async function restore(){
    setBusy(true);
    try{await api('/admin/media-revert/'+item.id,{method:'POST'});onSaved();}catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  return <details><summary>이미지 자르기·원본 복원</summary>
    <img ref={image} src={item.url} alt="자르기 원본" style={{maxWidth:'100%',maxHeight:'220px'}}/>
    <form className="form-stack" onSubmit={crop}>{[['x','왼쪽 시작',0],['y','위 시작',0],['w','너비',100],['h','높이',100]].map(([name,label,value])=><label key={name}>{label} (%)<input name={name} type="number" min={value?1:0} max={value?100:99} defaultValue={value} required/></label>)}
      <button disabled={busy} className="btn">선택한 영역 저장</button><button type="button" className="btn" disabled={busy} onClick={restore}>원본으로 복원</button>
    </form>{message&&<p role="status">{message}</p>}</details>;
}
