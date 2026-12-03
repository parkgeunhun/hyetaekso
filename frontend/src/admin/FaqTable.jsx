import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, X } from 'lucide-react';
import { api } from '../services/api.js';
import FaqTitle from '../components/FaqTitle.jsx';
import CopyCode, { CopyCodeHeader } from './CopyCode.jsx';
import './faq-table.css';

function Position({ item, number, count, busy, move, editing, onEdit }) {
  const numberButton = useRef(null);
  const finish = () => {
    onEdit(null);
    requestAnimationFrame(() => numberButton.current?.focus({ preventScroll: true }));
  };
  const label = item.title + ' 순서';
  if (editing)
    return (
      <form
        className="faq-position"
        onSubmit={(event) => {
          event.preventDefault();
          const next = Number(new FormData(event.currentTarget).get('position'));
          finish();
          move(next);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            finish();
          }
        }}
      >
        <input
          type="number"
          name="position"
          aria-label={label + ' 입력'}
          min={1}
          max={count}
          required
          defaultValue={number}
          autoFocus
          onFocus={(event) => event.target.select()}
          disabled={busy}
        />
        <button type="submit" title="이동" aria-label={label + ' 적용'} disabled={busy}>
          <Check size={17} />
        </button>
        <button type="button" title="취소" aria-label={label + ' 취소'} onClick={finish}>
          <X size={17} />
        </button>
      </form>
    );
  return (
    <div className="faq-position">
      <button
        type="button"
        className="faq-number"
        ref={numberButton}
        disabled={busy || count < 2}
        aria-label={label + ' 변경, 현재 ' + number + '번'}
        title="순서 직접 입력"
        onClick={() => onEdit(item.id)}
      >
        {number}
        <Pencil size={12} aria-hidden="true" />
      </button>
      <button
        type="button"
        title="위로 이동"
        aria-label={item.title + ' 위로 이동'}
        disabled={busy || number === 1}
        onClick={() => move(number - 1)}
      >
        <ArrowUp size={17} />
      </button>
      <button
        type="button"
        title="아래로 이동"
        aria-label={item.title + ' 아래로 이동'}
        disabled={busy || number === count}
        onClick={() => move(number + 1)}
      >
        <ArrowDown size={17} />
      </button>
    </div>
  );
}

export default function FaqTable({ rows, records, busy, setBusy, onEdit, onDelete, reload }) {
  const [saved, setSaved] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const movedRow = useRef(null);
  const [feedback, setFeedback] = useState(null);
  const order = saved?.source === rows ? saved.ids : rows.map((item) => item.id);
  const visible = new Map(records.map((item) => [item.id, item]));

  useEffect(() => {
    if (!feedback?.id || !movedRow.current) return;
    movedRow.current.scrollIntoView({ block: 'nearest' });
    movedRow.current.querySelector('.faq-number')?.focus({ preventScroll: true });
  }, [feedback]);

  async function move(item, from, to) {
    if (busy || from === to) return;
    setEditingId(null);
    setBusy(true);
    setFeedback(null);
    try {
      const result = await api('/admin/faq-order', {
        method: 'PATCH',
        body: { id: item.id, to, previous: order }
      });
      setSaved({ source: rows, ids: result.ids });
      setFeedback({ id: item.id, message: from + '번 질문을 ' + to + '번으로 옮겼습니다.' });
    } catch (error) {
      setFeedback({ error: true, message: error.message });
      if (error.code === 'faq_order_changed') reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="faq-order-guide">
        <span>번호를 눌러 직접 입력하거나 화살표로 이동하세요. 변경 즉시 저장됩니다.</span>
        {feedback && (feedback.error || saved?.source === rows) && (
          <span role={feedback.error ? 'alert' : 'status'}>{feedback.message}</span>
        )}
      </div>
      <div className="table-scroll">
        <table className="faq-admin-table" aria-label="자주 묻는 질문 순서" aria-busy={busy}>
          <thead>
            <tr>
              <th scope="col">순서</th>
              <th scope="col">제목</th>
              <th scope="col">관리</th>
              <CopyCodeHeader />
            </tr>
          </thead>
          <tbody>
            {order.map((id, index) => {
              const item = visible.get(id);
              if (!item) return null;
              return (
                <tr
                  key={id}
                  ref={feedback?.id === id ? movedRow : undefined}
                  className={
                    feedback?.id === id && saved?.source === rows ? 'faq-moved' : undefined
                  }
                >
                  <td>
                    <Position
                      item={item}
                      number={index + 1}
                      count={order.length}
                      editing={editingId === id}
                      onEdit={setEditingId}
                      busy={busy}
                      move={(to) => move(item, index + 1, to)}
                    />
                  </td>
                  <td>
                    <FaqTitle item={item} />
                    {item.status !== 'published' && <span className="faq-private">비공개</span>}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => onEdit(item)}
                    >
                      수정
                    </button>{' '}
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => onDelete(item)}
                    >
                      삭제
                    </button>
                  </td>
                  <td className="code-copy-cell">
                    <CopyCode code={id} label={item.title} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
