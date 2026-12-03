import {ApiError, choice, invalid, readJson, text} from './security.js';
import {feedbackKinds, feedbackLimits, feedbackStatuses} from '../../shared/staff-feedback.js';

const pageSize = 20;
const missing = () => new ApiError(404, 'not_found', '제보를 찾을 수 없습니다.');
const reused = () => new ApiError(409, 'request_conflict', '이미 다른 내용으로 사용한 등록 번호입니다.');
const changed = () => new ApiError(409, 'feedback_changed', '다른 직원이 제보를 변경했습니다. 목록을 다시 확인해 주세요.');

function requestId(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) {
    throw invalid('등록 번호를 확인해 주세요.');
  }
  return value.toLowerCase();
}

async function listFeedback(db, params) {
  const page = Number(params.get('page') ?? 1);
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(offset)) {
    throw invalid('페이지 번호를 확인해 주세요.');
  }
  const conditions = [], values = [];
  for (const [field, labels] of [['kind', feedbackKinds], ['status', {...feedbackStatuses, trash: '휴지통'}]]) {
    const value = params.get(field);
    if (value) {
      conditions.push('f.' + field + ' = ?');
      values.push(choice(value, Object.keys(labels), '조회 조건'));
    }
  }
  if (!params.get('status')) conditions.push("f.status <> 'trash'");
  const where = ' WHERE ' + conditions.join(' AND ');
  const [{total}] = await db.all('SELECT COUNT(*) AS total FROM staff_feedback f' + where, values);
  const order = params.get('status') ? 'COALESCE(u.created_at, f.created_at) DESC, ' : '';
  const rows = await db.all(
    `SELECT f.id, f.kind, f.title, f.details, f.status, f.author, f.created_at, f.revision,
            CASE WHEN f.status = 'done' THEN u.note END AS completion_note
       FROM staff_feedback f
       LEFT JOIN staff_feedback_updates u ON u.feedback_id = f.id AND u.sequence_no = (
         SELECT MAX(s.sequence_no) FROM staff_feedback_updates s WHERE s.feedback_id = f.id AND s.status = f.status
       )` + where + ' ORDER BY ' + order + 'f.created_at DESC, f.id DESC LIMIT ' + (pageSize + 1) + ' OFFSET ' + offset,
    values
  );
  return {items: rows.slice(0, pageSize), page, total: Number(total), hasMore: rows.length > pageSize};
}

async function createFeedback(db, input, author) {
  const id = requestId(input?.requestId);
  const kind = choice(input.kind ?? 'general', Object.keys(feedbackKinds), '제보 유형');
  const title = text(input.title, '제목', feedbackLimits.title);
  const details = text(input.details, '내용', feedbackLimits.details);
  try {
    await db.run(
      'INSERT INTO staff_feedback (id, kind, title, details, author, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, kind, title, details, author, Date.now()]
    );
  } catch (error) {
    const [prior] = await db.all('SELECT kind, title, details, author, status FROM staff_feedback WHERE id = ?', [id]);
    if (!prior) throw error;
    if (prior.status === 'trash') throw changed();
    if (prior.kind !== kind || prior.title !== title || prior.details !== details || prior.author !== author) throw reused();
  }
  return {id};
}

async function feedbackDetail(db, id) {
  const [report] = await db.all('SELECT * FROM staff_feedback WHERE id = ?', [id]);
  if (!report || report.status === 'trash') throw missing();
  const updates = await db.all(
    'SELECT id, author, status, note, created_at FROM staff_feedback_updates WHERE feedback_id = ? AND sequence_no <= ? ORDER BY sequence_no',
    [id, report.revision]
  );
  return {...report, updates};
}

async function addUpdate(db, reportId, input, author) {
  const id = requestId(input?.requestId);
  const note = text(input.note ?? '', '처리 메모', feedbackLimits.note, false);
  const status = input.status == null ? null : choice(input.status, Object.keys(feedbackStatuses), '처리 상태');
  const previous = status && choice(input.previousStatus, Object.keys(feedbackStatuses), '이전 처리 상태');
  if ((!status && !note) || (status && status === previous)) {
    throw invalid('변경할 상태를 선택하거나 처리 메모를 입력해 주세요.');
  }
  try {
    if (status === 'done' && !note) throw invalid('처리완료로 변경하려면 완료 코멘트를 입력해 주세요.');
    await db.transaction(async () => {
      const result = status
        ? await db.run('UPDATE staff_feedback SET status = ?, revision = revision + 1 WHERE id = ? AND status = ?', [status, reportId, previous])
        : await db.run("UPDATE staff_feedback SET revision = revision + 1 WHERE id = ? AND status <> 'trash'", [reportId]);
      const [report] = await db.all('SELECT revision, status FROM staff_feedback WHERE id = ?', [reportId]);
      if (!report || report.status === 'trash') throw missing();
      if (!(result.affectedRows ?? result.changes)) {
        throw new ApiError(409, 'feedback_changed', '다른 직원이 상태를 변경했습니다. 현재 상태를 확인해 주세요.');
      }
      await db.run(
        'INSERT INTO staff_feedback_updates (feedback_id, id, author, status, note, sequence_no, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [reportId, id, author, status, note, report.revision, Date.now()]
      );
    });
  } catch (error) {
    const [prior] = await db.all('SELECT author, status, note FROM staff_feedback_updates WHERE feedback_id = ? AND id = ?', [reportId, id]);
    if (!prior) throw error;
    if (prior.author !== author || prior.status !== status || prior.note !== note) throw reused();
  }
  return {id};
}

async function moveFeedback(db, id, revision, author, restore) {
  if (!Number.isSafeInteger(revision) || revision < 0) throw invalid('제보를 다시 불러와 주세요.');
  return db.transaction(async () => {
    const [report] = await db.all('SELECT status, revision FROM staff_feedback WHERE id = ?', [id]);
    if (!report) throw missing();
    if (report.revision !== revision || (report.status === 'trash') !== restore) throw changed();
    let status = 'trash';
    if (restore) {
      // Notes and trash events must not replace the last actual status or its completion comment.
      const [last] = await db.all(
        "SELECT status FROM staff_feedback_updates WHERE feedback_id = ? AND status IS NOT NULL AND status <> 'trash' ORDER BY sequence_no DESC LIMIT 1",
        [id]
      );
      status = last?.status ?? 'open';
    }
    const result = await db.run(
      'UPDATE staff_feedback SET status = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND status = ?',
      [status, id, revision, report.status]
    );
    if (!(result.affectedRows ?? result.changes)) throw changed();
    await db.run(
      'INSERT INTO staff_feedback_updates (feedback_id, id, author, status, note, sequence_no, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, crypto.randomUUID(), author, restore ? null : 'trash',
        restore ? '휴지통에서 ' + feedbackStatuses[status] + ' 상태로 복구했습니다.' : '', revision + 1, Date.now()]
    );
    return {id, status};
  });
}

export async function staffFeedback(request, db, id, author) {
  if (request.method === 'GET') {
    return id ? feedbackDetail(db, id) : listFeedback(db, new URL(request.url).searchParams);
  }
  if (id && (request.method === 'DELETE' || request.method === 'PATCH')) {
    const input = await readJson(request, 1024);
    const restore = request.method === 'PATCH';
    if (restore && input?.action !== 'restore') throw invalid('복구할 제보를 확인해 주세요.');
    return moveFeedback(db, requestId(id), input?.revision, author, restore);
  }
  if (request.method === 'POST') {
    const input = await readJson(request, 32000);
    return id ? addUpdate(db, id, input, author) : createFeedback(db, input, author);
  }
  throw new ApiError(405, 'method', '허용되지 않는 요청입니다.');
}
