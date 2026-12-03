import {FormEditor} from './DocumentEditor.jsx';
import {FormattedText} from '../components/RichText.jsx';
import {plainText} from '../../../shared/rich-document.js';
import {useRef, useState} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {RotateCcw, Trash2} from 'lucide-react';
import {feedbackKinds, feedbackLimits, feedbackStatuses} from '../../../shared/staff-feedback.js';
import {Modal, Status} from '../components/common.jsx';
import {useResource} from '../hooks/data.js';
import {api} from '../services/api.js';

const boardPath = '/admin/feedback';
const dateFormat = new Intl.DateTimeFormat('ko-KR', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul'});

function boardUrl(params, changes = {}) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return boardPath + (next.size ? '?' + next : '');
}

function listParamsFor(params) {
  const next = new URLSearchParams(params);
  const legacyStatus = params.get('status') || 'open';
  if (params.has('page') && Object.hasOwn(feedbackStatuses, legacyStatus)) {
    next.set(legacyStatus + 'Page', params.get('page'));
  }
  for (const key of ['report', 'write', 'page', 'status']) next.delete(key);
  return next;
}

function ReportMeta({report}) {
  const date = new Date(Number(report.created_at));
  return <div className="feedback-meta">
    {report.kind && report.kind !== 'general' && <>{feedbackKinds[report.kind]} · </>}
    {report.author} · <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>
  </div>;
}

function FeedbackMove({item, onClose, onMoved, onConflict}) {
  const restore = item.status === 'trash';
  const action = restore ? '복구' : '삭제';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api(boardPath + '/' + encodeURIComponent(item.id), {
        method: restore ? 'PATCH' : 'DELETE',
        body: {revision: item.revision, ...(restore ? {action: 'restore'} : {})}
      });
      onMoved(result.status);
    } catch (cause) {
      if (cause.code === 'feedback_changed' || cause.code === 'not_found') onConflict(cause.message);
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }
  return <Modal title={'제보 ' + action} className="feedback-confirm" onClose={() => {if (!busy) onClose();}}>
    <strong className="feedback-text">{item.title}</strong>
    <p>{restore ? '삭제 전 처리 상태와 코멘트를 함께 복구합니다.' : '이 제보를 휴지통으로 이동할까요? 처리 이력과 코멘트는 복구할 수 있습니다.'}</p>
    {error && <p className="message error" role="alert">{error}</p>}
    <div className="actions">
      <button type="button" className="btn" disabled={busy} onClick={onClose}>취소</button>
      <button type="button" className={'btn ' + (restore ? 'primary' : 'danger')} disabled={busy} onClick={confirm}>
        {busy ? action + ' 중…' : action}
      </button>
    </div>
  </Modal>;
}

function FeedbackGroup({status, params, onNotice}) {
  const trash = status === 'trash';
  const label = trash ? '휴지통' : feedbackStatuses[status], pageKey = status + 'Page';
  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);
  const query = new URLSearchParams({status, page: params.get(pageKey) || '1'});
  if (params.get('kind')) query.set('kind', params.get('kind'));
  const list = useResource(boardPath + '?' + query);
  const data = list.data;
  function refresh(message, moved = false) {
    setSelected(null);
    onNotice(message);
    if (moved && data.page > 1 && data.items.length === 1 && !data.hasMore) {
      navigate(boardUrl(params, {[pageKey]: data.page === 2 ? null : data.page - 1}), {replace: true, preventScrollReset: true});
    } else list.retry();
  }
  return <section className="admin-panel feedback-group" aria-label={label}>
    <h2 className="feedback-status" data-state={status}>{label}</h2>
    {data?.total != null && <span className="feedback-count">{data.total}건</span>}
    <Status resource={list}/>
    {data && <>
      {data.items.length === 0 && <p className="feedback-empty">{trash ? '삭제된 제보가 없습니다.' : '표시할 제보가 없습니다.'}</p>}
      <ul className="feedback-list">{data.items.map(item => <li key={item.id}>
        {trash ? <strong className="feedback-text">{item.title}</strong> : <Link className="feedback-item-link" to={boardUrl(params, {report: item.id})}>
          <strong>{item.title}</strong><span aria-hidden="true">{status === 'done' ? '상세 보기' : '처리하기'} ›</span>
        </Link>}
        <p className="feedback-text feedback-preview">{plainText(item.details)}</p>
        {item.completion_note && <div className="feedback-completion"><strong>완료 코멘트</strong>
          <p className="feedback-text feedback-preview">{plainText(item.completion_note)}</p></div>}
        <div className="feedback-item-footer">
          <ReportMeta report={item}/>
          <button type="button" className={'feedback-move' + (trash ? ' restore' : '')}
            aria-label={item.title + (trash ? ' 복구' : ' 삭제')} onClick={() => setSelected(item)}>
            {trash ? <RotateCcw size={15} aria-hidden="true"/> : <Trash2 size={15} aria-hidden="true"/>}
            {trash ? '복구' : '삭제'}
          </button>
        </div>
      </li>)}</ul>
      {(data.page > 1 || data.hasMore) && <nav className="feedback-pages" aria-label={label + ' 목록 페이지'}>
        {data.page > 1 && <Link to={boardUrl(params, {[pageKey]: data.page === 2 ? null : data.page - 1})}>이전 페이지</Link>}
        <span>{data.page}페이지</span>
        {data.hasMore && <Link to={boardUrl(params, {[pageKey]: data.page + 1})}>다음 페이지</Link>}
      </nav>}
    </>}
    {selected && <FeedbackMove item={selected} onClose={() => setSelected(null)} onConflict={refresh}
      onMoved={target => refresh(trash ? feedbackStatuses[target] + ' 상태로 복구했습니다.' : '제보를 휴지통으로 이동했습니다.', true)}/>}
  </section>;
}

function FeedbackForm({report, draft, onDraft, focusTitle, onSaved, onConflict, onBusy}) {
  const pending = useRef(null);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const completing = target === 'done';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setError('');
    if (report) {
      if (completing && !fields.note.trim()) {
        setError('처리완료로 변경하려면 완료 코멘트를 입력해 주세요.');
        return;
      }
      if (!target && !fields.note.trim()) {
        setError('변경할 상태를 선택하거나 처리 메모를 입력해 주세요.');
        return;
      }
      if (target) fields.previousStatus = report.status;
      else delete fields.status;
    }
    const signature = JSON.stringify(fields);
    if (pending.current?.signature !== signature) pending.current = {signature, id: crypto.randomUUID()};
    setBusy(true);
    onBusy?.(true);
    try {
      const path = report ? boardPath + '/' + encodeURIComponent(report.id) : boardPath;
      await api(path, {method: 'POST', body: {...fields, requestId: pending.current.id}});
      pending.current = null;
      form.reset();
      onSaved(report?.status, target);
    } catch (cause) {
      setError(cause.message);
      if (cause.code === 'feedback_changed') {
        setTarget('');
        onConflict?.();
      }
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }

  return <form aria-label={report ? '제보 처리' : '제보 추가'} onSubmit={submit}
    className={report ? 'feedback-edit-form' : 'admin-panel feedback-board-form'}>
    <fieldset className="feedback-fields" disabled={busy}>
      {report ? <>
        <label>처리 상태 변경
          <select name="status" value={target} onChange={event => {setTarget(event.target.value); setError('');}}>
            <option value="">현재 상태 유지</option>
            {Object.entries(feedbackStatuses).filter(([key]) => key !== report.status).map(([key, label]) =>
              <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <FormEditor label={completing ? '완료 코멘트' : '처리 메모'} name="note" maxLength={feedbackLimits.note} required={completing}/>
      </> : <>
        <label>제목<input name="title" maxLength={feedbackLimits.title} required autoFocus={focusTitle}
          value={draft.title} onChange={event => onDraft({...draft, title: event.target.value})}/></label>
        <FormEditor label="내용" name="details" maxLength={feedbackLimits.details} required
          value={draft.details} update={details => onDraft({...draft, details})}/>
      </>}
      {error && <p className="message error" role="alert">{error}</p>}
      <button className="btn primary" type="submit">
        {busy ? '저장 중…' : !report ? '추가' : completing ? '처리완료로 변경' : target ? '상태 변경' : '메모 추가'}
      </button>
    </fieldset>
  </form>;
}

function FeedbackDetail({id, onClose, onSaved, onConflict}) {
  const detail = useResource(boardPath + '/' + encodeURIComponent(id), {keepData: true});
  const [busy, setBusy] = useState(false);
  const report = detail.data;
  return <Modal title={report?.title || '제보 상세'} className="feedback-detail" onClose={() => {if (!busy) onClose();}}>
    <Status resource={detail}/>
    {report && <>
      <span className="feedback-status" data-state={report.status}>{feedbackStatuses[report.status]}</span>
      <ReportMeta report={report}/>
      <FormattedText className="feedback-text" text={report.details}/>
      <FeedbackForm report={report} onBusy={setBusy} onSaved={onSaved} onConflict={() => {detail.retry(); onConflict();}}/>
      <section aria-label="처리 이력"><h3>처리 이력</h3>
        {report.updates.length ? <ol className="feedback-history">{report.updates.map(update => <li key={update.id}>
          <ReportMeta report={update}/>
          {update.status && <strong>{update.status === 'trash' ? '휴지통으로 이동' : '상태 변경 · ' + feedbackStatuses[update.status]}</strong>}
          {update.note && <FormattedText className="feedback-text" text={update.note}/>}
        </li>)}</ol> : <p className="feedback-empty">아직 등록된 처리 이력이 없습니다.</p>}
      </section>
    </>}
  </Modal>;
}

export default function StaffFeedback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState({title: '', details: ''});
  const listParams = listParamsFor(params);
  const trash = params.get('trash') === '1';
  const id = params.get('report');

  function saved(previous, target) {
    const changes = {};
    if (!previous) {
      setDraft({title: '', details: ''});
      changes.kind = null;
      changes.trash = null;
      changes.openPage = null;
      setNotice('제보를 추가했습니다.');
    } else if (target) {
      changes[previous + 'Page'] = null;
      changes[target + 'Page'] = null;
      setNotice('처리 상태를 변경했습니다.');
    } else {
      setNotice('처리 메모를 추가했습니다.');
    }
    navigate(boardUrl(listParams, changes), {replace: true});
    setVersion(value => value + 1);
  }

  return <>
    <div className="admin-head"><h1>버그·요청사항 제보</h1></div>
    <FeedbackForm draft={draft} onDraft={setDraft} focusTitle={!id && params.get('write') === '1'} onSaved={saved}/>
    {notice && <p className="message" role="status">{notice}</p>}
    <div className="feedback-toolbar">
      <label className="feedback-kind-filter">유형 필터
        <select value={listParams.get('kind') || ''} onChange={event => {
          setNotice('');
          navigate(boardUrl(new URLSearchParams(), {kind: event.target.value, trash: trash ? '1' : null}));
        }}>
          <option value="">전체 유형</option>
          {Object.entries(feedbackKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <Link className="btn" to={boardUrl(listParams, {trash: trash ? null : '1'})} onClick={() => setNotice('')} preventScrollReset>
        {trash ? '제보 목록으로' : <><Trash2 size={16} aria-hidden="true"/>휴지통</>}
      </Link>
    </div>
    <div className={'feedback-groups' + (trash ? ' feedback-trash' : '')} key={version}>{(trash ? ['trash'] : Object.keys(feedbackStatuses)).map(status =>
      <FeedbackGroup key={status} status={status} params={listParams} onNotice={setNotice}/>
    )}</div>
    {id && <FeedbackDetail key={id} id={id} onClose={() => navigate(boardUrl(listParams), {replace: true})}
      onSaved={saved} onConflict={() => setVersion(value => value + 1)}/>}
  </>;
}
