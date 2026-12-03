// @ts-check

const formatter = new Intl.NumberFormat('ko-KR');

/** @param {unknown} value */
export function hasPrice(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return false;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 0;
}

/** @param {unknown} value */
export function won(value) {
  return hasPrice(value) ? formatter.format(Number(value)) + '원' : '상담 문의';
}

/**
 * @typedef {'support' | 'contract'} DiscountMode
 * @typedef {24 | 30 | 36} InstallmentMonths
 * @typedef {{price: number, extra: number, fee: number, support: number, support_known: boolean}} QuotePrices
 * @typedef {{carrier?: string, join_type?: string, storage?: string, plan_id?: string}} PhoneSelection
 * @typedef {QuotePrices & Required<PhoneSelection> & {id: string, version: string, plan: string}} PhoneOffer
 * @typedef {{id: string, name: string, sample: number, closed: number, image?: string,
 *   manufacturer_id: string, manufacturer: string, price: number | null, monthly_from?: number | null,
 *   capacities?: {name: string, price: number}[], colors?: string[]}} CatalogItem
 * @typedef {{items: CatalogItem[], categories: {id: string, name: string}[],
 *   links: {category_id: string, product_id: string}[]}} PhoneCatalog
 * @typedef {{id: string, name: string, sample: number, closed: number, image?: string, description?: string,
 *   colors: {name: string, image?: string}[], offers: PhoneOffer[]}} PhoneProduct
 * @typedef {{ productId: string, offerId?: string, version?: string, mode?: DiscountMode, months?: InstallmentMonths }} QuoteInput
 */

/**
 * @param {QuotePrices} row
 * @param {DiscountMode} mode
 * @param {InstallmentMonths} months
 */
export function estimate(row, mode, months) {
  const support = mode === 'support' && row.support_known ? row.support : 0;
  const principal = Math.max(0, row.price - row.extra - support);
  const discount = mode === 'contract' ? Math.floor(row.fee * 0.25) : 0;
  const installment = Math.ceil(principal / months);
  return {
    principal,
    discount,
    installment,
    monthly: row.fee - discount + installment,
    support,
    pending: mode === 'support' && !row.support_known,
    months,
    mode
  };
}
