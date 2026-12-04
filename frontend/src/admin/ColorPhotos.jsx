import {useState} from 'react';
import {ArrowLeft, ArrowRight, X} from 'lucide-react';
import {phonePhotos, isExamplePhoto, maxPhonePhotos} from '../../../shared/color-photos.js';
import {MediaPicker} from './ImageLibrary.jsx';
import './color-photos.css';

export default function PhotoPicker({row, setRow, product=false}) {
  const label = product ? '대표 이미지' : '색상 이미지';
  const photos = phonePhotos(row);
  const [picker,setPicker] = useState(null);
  const [error,setError] = useState('');
  const full = photos.length >= maxPhonePhotos;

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
    if (photos.length+urls.length>maxPhonePhotos) return setError('사진은 최대 3장까지 등록할 수 있습니다.');
    const keys = [...photos,...urls].map(url=>url.split('?example=1')[0]);
    if (new Set(keys).size!==keys.length) return setError('이미 등록한 사진입니다.');
    update([...photos,...urls]);
  }

  return <div className="color-photos" role="group" aria-label={label}>
    <div className="actions">
      <strong>{label} <small>{photos.length} / {maxPhonePhotos}장</small></strong>
      <button className="btn" type="button" disabled={full} aria-label={label+' 보관함에서 선택'}
        onClick={()=>setPicker('single')}>{photos.length?'사진 추가':'보관함에서 선택'}</button>
      {!full && photos.length+1<maxPhonePhotos && <button type="button" className="btn"
        onClick={()=>setPicker('multiple')}>여러 장 선택</button>}
    </div>
    {photos.length>0 && <>
      <small>첫 번째 사진이 {product?'상품 목록에 표시되는 대표 사진':'이 색상의 대표 사진'}입니다. 화살표로 순서를 바꿀 수 있어요.</small>
      <ol className="color-photo-list">
        {photos.map((url,i)=><li key={url}>
          <img alt={label+(i?' '+(i+1):'')+' 미리보기'} src={url}/>
          <strong>{i?i+1:'대표'}{isExamplePhoto(url)&&' · 대체'}</strong>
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
    {picker && <MediaPicker canUpload={picker==='single'} type="picture" category="phone" onClose={()=>setPicker(null)}
      onSelect={url=>add([url])} multiple={picker==='multiple'?{exclude:photos,limit:maxPhonePhotos-photos.length,onAdd:add}:null}/>}
  </div>;
}
