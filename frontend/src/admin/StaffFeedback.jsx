import {useRef, useState} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {feedbackKinds, feedbackLimits, feedbackStatuses} from '../../../shared/staff-feedback.js';
import {Status} from '../components/common.jsx';
import {useResource} from '../hooks/data.js';
import {api} from '../services/api.js';

const boardPath = '/admin/feedback';
const dateFormat = new Intl.DateTimeFormat('ko-KR', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul'});

function boardUrl(params, changes) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return boardPath + (next.size ? '?' + next : '');
}

function ReportDate({value}) {
  const date = new Date(Number(value));
  return <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>;
}

function FeedbackList({params}) {
  const navigate = useNavigate();
  const list = useResource(boardPath + '?' + params);
  const data = list.data;
  function filter(key, value) {
    navigate(boardUrl(params, {[key]: value, page: null}));
  }
  return <section className="admin-panel" aria-label="제보 목록">
    <div className="feedback-filters">
      <label>유형 필터
        <select aria-label="유형 필터" value={params.get('kind') || ''} onChange={e => filter('kind', e.target.value)}>
          <option value="">전체 유형</option>
          {Object.entries(feedbackKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label>상태 필터
        <select aria-label="상태 필터" value={params.get('status') || ''} onChange={e => filter('status', e.target.value)}>
          <option value="">전체 상태</option>
          {Object.entries(feedbackStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </div>
    <Status resource={list}/>
    {data && <>
      {data.items.length === 0 && <p>{params.has('kind') || params.has('status') ? '조건에 맞는 제보가 없습니다.' : '등록된 제보가 없습니다.'}</p>}
      <ul className="feedback-list">{data.items.map(item =>
        <li className="feedback-row" key={item.id}>
          <div>
            <Link className="feedback-title" to={boardUrl(params, {report: item.id})}>{item.title}</Link>
            <div className="feedback-meta">{feedbackKinds[item.kind]} · {item.author} · <ReportDate value={item.created_at}/></div>
          </div>
          <span className="feedback-status" data-state={item.status}>{feedbackStatuses[item.status]}</span>
        </li>
      )}</ul>
      {(data.page > 1 || data.hasMore) && <nav className="feedback-pages" aria-label="제보 목록 페이지">
        {data.page > 1 && <Link to={boardUrl(params, {page: data.page - 1})}>이전 페이지</Link>}
        <span>{data.page}페이지</span>
        {data.hasMore && <Link to={boardUrl(params, {page: data.page + 1})}>다음 페이지</Link>}
      </nav>}
    </>}
  </section>;
}

function FeedbackForm({report, onSaved, onConflict}) {
  const pending = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setError('');
    setNotice('');
    if (report) {
      if (!fields.status && !fields.note.trim()) {
        setError('변경할 상태를 선택하거나 처리 메모를 입력해 주세요.');
        return;
      }
      if (fields.status) fields.previousStatus = report.status;
      else delete fields.status;
    }
    const signature = JSON.stringify(fields);
    if (pending.current?.signature !== signature) pending.current = {signature, id: crypto.randomUUID()};
    const path = report ? boardPath + '/' + encodeURIComponent(report.id) : boardPath;
    setBusy(true);
    try {
      const result = await api(path, {method: 'POST', body: {...fields, requestId: pending.current.id}});
      pending.current = null;
      form.reset();
      if (report) setNotice('처리 이력을 저장했습니다.');
      onSaved(result);
    } catch (cause) {
      setError(cause.message);
      if (cause.code === 'feedback_changed') {
        form.elements.namedItem('status').value = '';
        onConflict();
      }
    } finally {
      setBusy(false);
    }
  }
  return <form className="form-panel feedback-form" onSubmit={submit}>
    <h2>{report ? '처리 내용 추가' : '제보 작성'}</h2>
    {report ? <>
      <label>처리 상태 변경
        <select name="status" aria-label="처리 상태 변경" defaultValue="">
          <option value="">현재 상태 유지</option>
          {Object.entries(feedbackStatuses).filter(([key]) => key !== report.status).map(([key, label]) =>
            <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label>처리 메모<textarea name="note" rows={3} maxLength={feedbackLimits.note}/></label>
    </> : <>
      <label>제보 유형
        <select name="kind" aria-label="제보 유형" defaultValue="bug">
          {Object.entries(feedbackKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label>제목<input name="title" maxLength={feedbackLimits.title} required/></label>
      <label>내용<textarea name="details" rows={6} maxLength={feedbackLimits.details} required/></label>
    </>}
    {error && <p className="message error" role="alert">{error}</p>}
    {notice && <p className="message" role="status">{notice}</p>}
    <button className="btn primary" disabled={busy}>{busy ? '저장 중…' : report ? '처리 내용 저장' : '제보 등록'}</button>
  </form>;
}

function FeedbackDetail({id}) {
  const detail = useResource(boardPath + '/' + encodeURIComponent(id), {keepData: true});
  const report = detail.data;
  return <>
    <Status resource={detail}/>
    {report && <>
      <article className="admin-panel feedback-article">
        <div className="feedback-row">
          <h2>{report.title}</h2>
          <span className="feedback-status" data-state={report.status}>{feedbackStatuses[report.status]}</span>
        </div>
        <div className="feedback-meta">{feedbackKinds[report.kind]} · {report.author} · <ReportDate value={report.created_at}/></div>
        <p className="feedback-text">{report.details}</p>
      </article>
      <section className="admin-panel" aria-label="처리 이력"><h2>처리 이력</h2>
        {report.updates.length ? <ol className="feedback-history">{report.updates.map(update =>
          <li key={update.id}>
            <div className="feedback-meta">{update.author} · <ReportDate value={update.created_at}/></div>
            {update.status && <strong>상태 변경 · {feedbackStatuses[update.status]}</strong>}
            {update.note && <p className="feedback-text">{update.note}</p>}
          </li>
        )}</ol> : <p>아직 등록된 처리 이력이 없습니다.</p>}
      </section>
      <FeedbackForm report={report} onSaved={detail.retry} onConflict={detail.retry}/>
    </>}
  </>;
}

export default function StaffFeedback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const id = params.get('report');
  const write = params.get('write') === '1' && !id;
  const listUrl = boardUrl(params, {report: null, write: null});
  return <>
    <div className="admin-head"><h1>버그·요청사항 제보</h1>
      {id || write ? <Link className="btn" to={listUrl}>제보 목록으로</Link> :
        <Link className="btn primary" to={boardUrl(params, {write: '1'})}>제보 작성</Link>}
    </div>
    {id ? <FeedbackDetail key={id} id={id}/> : write ?
      <FeedbackForm onSaved={result => navigate(boardUrl(params, {write: null, report: result.id}), {replace: true})}/> :
      <FeedbackList params={params}/>}
  </>;
}
