import {plainText} from './rich-document.js';

const boards = new Set(['faq', 'notice', 'review', 'qna']);

// Match whole placeholders and explicit labels, not real questions about a test or a price.
function placeholder(value) {
  const text = (value ?? '').normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').trim();
  return /^\[\s*(?:테스트|test+)\s*\]/i.test(text)
    || /^(?:(?:123)+|(?:test+|테스트)(?:[\s_-]*\d+)?)[.!?…]*$/i.test(text);
}

export function isTestPost(row) {
  if (!boards.has(row?.kind)) return false;
  if (placeholder(row.title)) return true;
  const body = plainText(row.body ?? '').trim();
  return placeholder(body) || (/^\d{3,}$/.test(body) && row.title?.trim() === body);
}
