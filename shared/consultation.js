// @ts-check

/**
 * @typedef {import('./quote.js').DiscountMode} DiscountMode
 * @typedef {import('./quote.js').InstallmentMonths} InstallmentMonths
 * @typedef {import('./quote.js').PhoneSelection} PhoneSelection
 * @typedef {import('./quote.js').QuoteInput & {color: string, selection: PhoneSelection}} PhoneQuoteInput
 * @typedef {{model: string, storage?: string, carrier?: string, plan?: string, monthly?: number,
 *   pending?: boolean, configured: boolean}} QuoteSummary
 * @typedef {{detail: string, quoteInput: PhoneQuoteInput, summary: QuoteSummary,
 *   resetConditions: () => void, onQuoteChanged: () => void}} PhoneConsultation
 */

export const serviceReceiptCodes = {
  휴대폰: 'A',
  통신: 'E',
  인터넷: 'C',
  TV: 'D',
  렌탈: 'B',
  '이사·홈': 'F',
  공간: 'G',
  모빌리티: 'H',
  보험: 'I',
  '사업자 서비스': 'J',
  가맹안내: 'K',
  고객문의: 'L',
  '제휴·입점': 'M',
  '고객의 소리': 'N'
};

export const serviceTypes = Object.keys(serviceReceiptCodes);

export const serviceByPage = {
  about: '고객문의',
  telecom: '통신',
  phones: '휴대폰',
  catalog: '휴대폰',
  rental: '렌탈',
  moving: '이사·홈',
  space: '공간',
  mobility: '모빌리티',
  insurance: '보험',
  business: '사업자 서비스',
  franchise: '가맹안내',
  support: '고객문의'
};

/** @type {[DiscountMode, string][]} */
export const discountOptions = [
  ['support', '공통지원금'],
  ['contract', '선택약정 25%']
];
export const consultationEmailNotice = '이메일 회신을 원하는 경우 입력해 주세요.';

/**
 * @param {{model: string, color: string, carrier?: string, join?: string, storage?: string,
 *   plan?: string, mode: DiscountMode | null, months: InstallmentMonths | null}} options
 */
export function phoneInquiry({ model, color, carrier, join, storage, plan, mode, months }) {
  const discount = discountOptions.find(([value]) => value === mode)?.[1];
  return [
    model,
    [carrier, join].filter(Boolean).join(' '),
    discount,
    storage,
    color,
    plan,
    months ? months + '개월 할부' : ''
  ]
    .filter(Boolean)
    .join(', ');
}
