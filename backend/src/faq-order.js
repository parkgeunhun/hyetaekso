import { replace, saveRecord } from './records.js';
import { ApiError, invalid } from './security.js';

const orderKey = 'faq_order';
const adminLimit = 2000;

// Keep IDs separate from post content so editing a question never overwrites its position.
async function orderedIds(db, publicOnly = false) {
  const [setting] = await db.all('SELECT value FROM settings WHERE id=?', [orderKey]);
  const saved = setting ? JSON.parse(setting.value) : [];
  const visibility = publicOnly ? " AND status='published'" : '';
  const rows = await db.all(
    "SELECT id FROM content WHERE kind='faq'" + visibility + ' ORDER BY created_at DESC,id'
  );
  const remaining = new Set(rows.map((row) => row.id));
  return [...saved.filter((id) => remaining.delete(id)), ...remaining];
}

export async function listFaq(db, publicOnly) {
  // Apply the public limit after ranking and filtering, without reading every answer.
  const ids = (await orderedIds(db, publicOnly)).slice(0, publicOnly ? 200 : adminLimit);
  if (!ids.length) return [];
  const visibility = publicOnly ? " AND status='published'" : '';
  const rows = await db.all(
    "SELECT * FROM content WHERE kind='faq'" +
      visibility +
      ' AND id IN (' +
      ids.map(() => '?').join(',') +
      ')',
    ids
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

async function lockOrder(db) {
  // Both adapters support this write lock within the caller's transaction.
  await db.run('UPDATE settings SET value=value WHERE id=?', [orderKey]);
  return orderedIds(db);
}

export async function createFaq(db, input) {
  const ids = await lockOrder(db);
  const question = await saveRecord(db, 'content', input);
  ids.push(question.id);
  await replace(db, 'settings', orderKey, { value: JSON.stringify(ids) });
  return question;
}

export async function moveFaq(db, { id, to, previous }) {
  if (
    !Array.isArray(previous) ||
    previous.length > adminLimit ||
    !previous.includes(id) ||
    !Number.isInteger(to) ||
    to < 1 ||
    to > previous.length
  ) {
    throw invalid('이동할 질문과 순서를 확인해 주세요.');
  }
  return db.transaction(async () => {
    const ids = await lockOrder(db);
    if (
      previous.length !== Math.min(ids.length, adminLimit) ||
      previous.some((key, index) => key !== ids[index])
    ) {
      throw new ApiError(
        409,
        'faq_order_changed',
        '질문 목록이 변경됐습니다. 최신 순서를 확인하고 다시 이동해 주세요.'
      );
    }
    ids.splice(ids.indexOf(id), 1);
    ids.splice(to - 1, 0, id);
    await replace(db, 'settings', orderKey, { value: JSON.stringify(ids) });
    return { ids: ids.slice(0, adminLimit) };
  });
}
