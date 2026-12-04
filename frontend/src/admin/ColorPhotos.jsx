import {useState} from 'react';
import {ArrowLeft, ArrowRight, X} from 'lucide-react';
import {colorPhotos, maxColorPhotos} from '../../../shared/color-photos.js';
import {MediaPicker} from './ImageLibrary.jsx';
import './color-photos.css';

export default function ColorPhotos({row, setRow}) {
  const photos = colorPhotos(row);
  const [picker,setPicker] = useState(null);
  const [error,setError] = useState('');
  const full = photos.length >= maxColorPhotos;

  function update(images) {
    setError('');
    setRow(prior => ({...prior, image:images[0] ?? '', images}));
  }
  function move(from,to) {
    const next = [...photos];
    next.splice(to,0,...next.splice(from,1));
    update(next);
  }
  function add(urls) {
    setPicker(null);
    if (urls.some(url => photos.includes(url))) return setError('이미 이 색상에 등록한 사진입니다.');
    update([...photos,...urls]);
  }

  return <div className="color-photos" role="group" aria-label="색상 이미지">
    <div className="actions">
      <strong>색상 이미지 <small>{photos.length} / {maxColorPhotos}장</small></strong>
      <button className="btn" type="button" disabled={full} aria-label="색상 이미지 보관함에서 선택"
        onClick={()=>setPicker('single')}>{photos.length?'사진 추가':'보관함에서 선택'}</button>
      {!full && photos.length+1<maxColorPhotos && <button type="button" className="btn"
        onClick={()=>setPicker('multiple')}>여러 장 선택</button>}
    </div>
    {photos.length>0 && <>
      <small>첫 번째 사진이 이 색상의 대표 사진입니다. 화살표로 순서를 바꿀 수 있어요.</small>
      <ol className="color-photo-list">
        {photos.map((url,i)=><li key={url}>
          <img alt={i?'색상 이미지 '+(i+1)+' 미리보기':'색상 이미지 미리보기'} src={url}/>
          <strong>{i?i+1:'대표'}</strong>
          <div>
            <button type="button" aria-label={(i+1)+'번 사진 앞으로'} disabled={!i} onClick={()=>move(i,i-1)}><ArrowLeft size={16} aria-hidden="true"/></button>
            <button type="button" aria-label={(i+1)+'번 사진 뒤로'} disabled={i===photos.length-1} onClick={()=>move(i,i+1)}><ArrowRight size={16} aria-hidden="true"/></button>
            <button type="button" aria-label={photos.length===1?'선택 해제':(i+1)+'번 사진 빼기'}
              onClick={()=>update(photos.filter(photo=>photo!==url))}><X size={16} aria-hidden="true"/></button>
          </div>
        </li>)}
      </ol>
    </>}
    {error && <p role="alert" className="message error">{error}</p>}
    {picker && <MediaPicker type="picture" category="phone" onClose={()=>setPicker(null)}
      onSelect={url=>add([url])} multiple={picker==='multiple'?{exclude:photos,limit:maxColorPhotos-photos.length,onAdd:add}:null}/>}
  </div>;
}
