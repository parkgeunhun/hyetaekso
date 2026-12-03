import {useRef, useState} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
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

function FeedbackGroup({status, params}) {
  const label = feedbackStatuses[status], pageKey = status + 'Page';
  const query = new URLSearchParams({status, page: params.get(pageKey) || '1'});
  if (params.get('kind')) query.set('kind', params.get('kind'));
  const list = useResource(boardPath + '?' + query);
  const data = list.data;
  return <section className="admin-panel feedback-group" aria-label={label}>
    <h2 className="feedback-status" data-state={status}>{label}</h2>
    <Status resource={list}/>
    {data && <>
      {data.items.length === 0 && <p className="feedback-empty">표시할 제보가 없습니다.</p>}
      <ul className="feedback-list">{data.items.map(item => <li key={item.id}>
        <Link className="feedback-item-link" to={boardUrl(params, {report: item.id})}>
          <strong>{item.title}</strong><span aria-hidden="true">{status === 'done' ? '상세 보기' : '처리하기'} ›</span>
        </Link>
        <p className="feedback-text feedback-preview">{item.details}</p>
        {item.completion_note && <div className="feedback-completion"><strong>완료 코멘트</strong>
          <p className="feedback-text feedback-preview">{item.completion_note}</p></div>}
        <ReportMeta report={item}/>
      </li>)}</ul>
      {(data.page > 1 || data.hasMore) && <nav className="feedback-pages" aria-label={label + ' 목록 페이지'}>
        {data.page > 1 && <Link to={boardUrl(params, {[pageKey]: data.page === 2 ? null : data.page - 1})}>이전 페이지</Link>}
        <span>{data.page}페이지</span>
        {data.hasMore && <Link to={boardUrl(params, {[pageKey]: data.page + 1})}>다음 페이지</Link>}
      </nav>}
    </>}
  </section>;
}

function FeedbackForm({report, focusTitle, onSaved, onConflict, onBusy}) {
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
        <label>{completing ? '완료 코멘트' : '처리 메모'}
          <textarea name="note" rows={3} maxLength={feedbackLimits.note} required={completing}/>
        </label>
      </> : <>
        <label>제목<input name="title" maxLength={feedbackLimits.title} required autoFocus={focusTitle}/></label>
        <label>내용<textarea name="details" rows={3} maxLength={feedbackLimits.details} required/></label>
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
      <p className="feedback-text">{report.details}</p>
      <FeedbackForm report={report} onBusy={setBusy} onSaved={onSaved} onConflict={() => {detail.retry(); onConflict();}}/>
      <section aria-label="처리 이력"><h3>처리 이력</h3>
        {report.updates.length ? <ol className="feedback-history">{report.updates.map(update => <li key={update.id}>
          <ReportMeta report={update}/>
          {update.status && <strong>상태 변경 · {feedbackStatuses[update.status]}</strong>}
          {update.note && <p className="feedback-text">{update.note}</p>}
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
  const listParams = listParamsFor(params);
  const id = params.get('report');

  function saved(previous, target) {
    const changes = {};
    if (!previous) {
      changes.kind = null;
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
    <FeedbackForm focusTitle={!id && params.get('write') === '1'} onSaved={saved}/>
    {notice && <p className="message" role="status">{notice}</p>}
    <label className="feedback-kind-filter">유형 필터
      <select value={listParams.get('kind') || ''} onChange={event => {
        setNotice('');
        navigate(boardUrl(new URLSearchParams(), {kind: event.target.value}));
      }}>
        <option value="">전체 유형</option>
        {Object.entries(feedbackKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <div className="feedback-groups" key={version}>{Object.keys(feedbackStatuses).map(status =>
      <FeedbackGroup key={status} status={status} params={listParams}/>
    )}</div>
    {id && <FeedbackDetail key={id} id={id} onClose={() => navigate(boardUrl(listParams), {replace: true})}
      onSaved={saved} onConflict={() => setVersion(value => value + 1)}/>}
  </>;
}
