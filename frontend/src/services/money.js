// @ts-check

const formatter=new Intl.NumberFormat('ko-KR');

/** @param {unknown} value */
export function hasPrice(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return false;
  const amount=Number(value);
  return Number.isSafeInteger(amount) && amount >= 0;
}

/** @param {unknown} value */
export function won(value) {
  return hasPrice(value) ? formatter.format(Number(value))+'원' : '상담 문의';
}
