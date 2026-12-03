import ConfirmAction from './ConfirmAction.jsx';
import { useState } from 'react';
import { Status } from '../components/common.jsx';
import { useResource } from '../hooks/data.js';
import { phoneSwatch } from '../pages/phone-colors.js';
import { api } from '../services/api.js';
import { colorPhotoHint } from './fields.js';
import { MediaField } from './ImageLibrary.jsx';

const commonColors = ['블랙','화이트','실버','그레이','블루','그린','퍼플','핑크','골드','네이비'];
const normalized = name => name.trim().toLowerCase();

export function ColorShortcuts({colors, onAdd, disabled}) {
  const used = new Set(colors.map(row => normalized(row.name)));
  return <div className="color-shortcuts" role="group" aria-label="색상 빠른 추가">
    {commonColors.map(name => <button key={name} type="button" className="btn"
      disabled={disabled || used.has(normalized(name))} onClick={() => onAdd(name)}>
      <i className="phone-swatch" aria-hidden="true" style={{background:phoneSwatch(name)}}/>{name}
    </button>)}
  </div>;
}

function ColorPreview({row}) {
  const [failed,setFailed] = useState(false);
  return <>
    {row.image && !failed ?
      <img src={row.image} alt={row.name+' 사진'} loading="lazy" onError={() => setFailed(true)}/> :
      <i className="phone-swatch" aria-hidden="true" style={{background:phoneSwatch(row.name)}}/>}
    <div><strong>{row.name}</strong><small>{failed ? '사진 불러오기 실패' : row.image ? '색상 사진' : '대표 사진 사용'}</small></div>
  </>;
}

export default function ProductColors({productId, draft, setDraft, busy, setBusy}) {
  const resource = useResource('/admin/colors', {keepData:true});
  const rows = (resource.data ?? []).filter(row => row.product_id === productId);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const locked = busy || resource.loading || !!resource.error;
  function edit(row) {
    setDraft(row);
    setError('');
    setNotice('');
  }
  async function change(row, remove = false) {
    if (locked) return;
    const name = row.name.trim();
    setError('');
    setNotice('');
    if (!remove) {
      if (!name) return setError('색상명을 입력해 주세요.');
      if (rows.some(other => other.id !== row.id && normalized(other.name) === normalized(name))) {
        return setError('이 휴대폰에 이미 등록된 색상입니다.');
      }
    }
    setBusy(true);
    try {
      await api('/admin/colors' + (row.id ? '/' + encodeURIComponent(row.id) : ''), remove
        ? {method:'DELETE'}
        : {method:row.id ? 'PUT' : 'POST', body:{product_id:productId, name, image:row.image || ''}});
      setDraft(null);
      setNotice(name + (remove ? ' 색상을 삭제했습니다.' : ' 색상을 저장했습니다.'));
      resource.retry();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const editor = draft && <form className="color-edit" onSubmit={event => {event.preventDefault();change(draft);}}>
    <fieldset className="editor-fieldset" disabled={locked}>
      <legend>{draft.id ? '색상 수정' : '새 색상'}</legend>
      <label>색상명<input autoFocus required maxLength={50} value={draft.name}
        onChange={e => setDraft({...draft, name:e.target.value})}/></label>
      <MediaField label="색상 이미지" type="picture" category="phone" value={draft.image}
        update={image => setDraft({...draft, image})}/>
      <small>{colorPhotoHint}</small>
      {error && <p className="message error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn primary" type="submit">색상 저장</button>
        <button className="btn" type="button" onClick={() => edit(null)}>취소</button>
      </div>
    </fieldset>
  </form>;

  return <section className="product-colors" aria-label="이 휴대폰의 색상·사진">
    <div className="admin-head">
      <h3>이 휴대폰의 색상·사진</h3>
      <button className="btn" type="button" disabled={locked || !!draft}
        onClick={() => edit({name:'',image:''})}>색상 추가</button>
    </div>
    <small>빠른 추가를 누르면 상품 기본 정보와 별도로 색상이 바로 저장됩니다.</small>
    <ColorShortcuts colors={rows} disabled={locked || !!draft} onAdd={name => change({name})}/>
    {!draft && <small>{colorPhotoHint}</small>}
    <Status resource={resource}/>
    {notice && <div role="status">{notice}</div>}
    {!draft && error && <p role="alert" className="message error">{error}</p>}
    {!draft?.id && editor}
    {resource.data && !rows.length && !draft && <p>등록된 색상이 없습니다.</p>}
    {rows.map(row => draft?.id === row.id ? <div key={row.id}>{editor}</div> :
      <article key={row.id} aria-label={row.name} className="product-color-row">
        <ColorPreview key={row.image} row={row}/>
        <button type="button" className="btn" disabled={locked || !!draft} onClick={() => edit(row)}>수정</button>
        <ConfirmAction title="색상 삭제" className="btn" disabled={locked || !!draft}
          message={'이 휴대폰에서 ‘'+row.name+'’ 색상을 삭제할까요?'} onConfirm={() => change(row, true)}>삭제</ConfirmAction>
      </article>)}
  </section>;
}
