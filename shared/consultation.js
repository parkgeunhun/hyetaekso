// @ts-check

import { won } from './quote.js';

/**
 * @typedef {import('./quote.js').DiscountMode} DiscountMode
 * @typedef {import('./quote.js').InstallmentMonths} InstallmentMonths
 * @typedef {import('./quote.js').PhoneSelection} PhoneSelection
 * @typedef {import('./quote.js').QuoteInput & {color: string, selection: PhoneSelection}} PhoneQuoteInput
 * @typedef {{model: string, storage?: string, carrier?: string, plan?: string, monthly?: number,
 *   pending?: boolean, configured: boolean}} QuoteSummary
 * @typedef {{detail: string, quoteInput: PhoneQuoteInput, summary: QuoteSummary, linkedFrom?: string,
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

export const contactTimes = [
  ['언제든', '언제든'],
  ['오전', '오전 (10~12시)'],
  ['오후', '오후 (12~18시)'],
  ['저녁', '저녁 (18시 이후)']
];

/** Read only the first line added by the consultation form. @param {string} details */
export function contactPreference(details) {
  const match =
    /^\[희망 연락: (카카오톡·문자|전화|카카오톡|문자) \/ ([^\]\r\n]+)\](?:\r?\n|$)/.exec(details);
  if (!match) return null;
  const time = contactTimes.find(([value]) => value === match[2]);
  return time ? { method: match[1], time: time[0] } : null;
}

/** @param {[string, string | undefined | null][]} fields */
function inquiryLines(fields) {
  return fields
    .filter(([, value]) => value?.trim())
    .map(([label, value]) => label + ' : ' + value?.trim().replace(/[\r\n]+/g, ' '))
    .join('\n');
}

/**
 * @param {string} service
 * @param {{title?: string, manufacturer?: string, model?: string, model_year?: string,
 *   category?: string}} [item]
 */
export function serviceInquiry(service, item = {}) {
  const telecom = service === '인터넷' || service === 'TV';
  return inquiryLines([
    ['상담 유형', telecom ? '통신' : service],
    [service === '렌탈' ? '상품명' : '관심 서비스', item.title || (telecom ? service : '')],
    ['분류', item.category],
    ['제조사', item.manufacturer],
    ['모델', item.model],
    ['연식', item.model_year]
  ]);
}

/**
 * @param {{model: string, color: string, selection: PhoneSelection,
 *   mode: DiscountMode | null, months: InstallmentMonths | null,
 *   row?: import('./quote.js').PhoneOffer | null,
 *   result?: ReturnType<typeof import('./quote.js').estimate>}} options
 */
export function phoneInquiry({ model, color, selection, mode, months, row, result }) {
  const discount = discountOptions.find(([value]) => value === mode)?.[1];
  const beforeSupport = result?.pending ? ' (공통지원금 차감 전)' : '';
  return inquiryLines([
    ['모델', model],
    ['통신사', selection.carrier],
    ['가입 유형', selection.join_type],
    ['용량', selection.storage],
    ['색상', color],
    ['요금제', row?.plan],
    ['요금제 월정액', row && won(row.fee)],
    ['할인 방식', discount],
    ['할부 기간', months ? months + '개월' : ''],
    ['출고가', row && won(row.price)],
    [
      '공통지원금',
      mode === 'support' && row ? (row.support_known ? won(row.support) : '확인 중') : ''
    ],
    ['추가 지원금', row && won(row.extra)],
    ['기기 할인 합계', row && result ? won(row.price - result.principal) + beforeSupport : ''],
    ['단말기 원금', result && won(result.principal) + beforeSupport],
    ['선택약정 월 할인', mode === 'contract' && result ? won(result.discount) : ''],
    ['월 기기 할부금', result && won(result.installment)],
    ['월 예상 납부액', result && won(result.monthly) + beforeSupport + ' (할부 이자 제외)']
  ]);
}
