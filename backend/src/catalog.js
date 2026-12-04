import {listColors,withProductPhotos} from './color-photos.js';
// @ts-check

import { estimate, bestEstimate, isPublicPhone } from '../../shared/quote.js';
import { digest, ApiError, invalid, choice, money, text } from './security.js';

export const joins=['기기변경','신규가입','번호이동'];
export const storageKey=value=>value.trim().replace(/^(\d+(?:\.\d+)?)\s*(GB|TB)$/i,(_,n,unit)=>n+unit.toUpperCase());
export const supportSignature=row=>digest(JSON.stringify([row.id,row.carrier_id,row.plan_id,row.fee,row.price,row.storage,row.join_type,row.source_key,row.plan_source]));
export function pickSupport(row,snapshots,now=Date.now()) {
  const snapshot=['manual','feed'].map(mode=>snapshots.find(item=>item.mode===mode)).find(item=>item&&
    item.signature===supportSignature(row)&&item.amount>=0&&item.amount<=row.price&&
    item.updated_at>0&&item.updated_at<=now+300000&&item.expires_at>now);
  return {support:snapshot?.amount??0,support_known:!!snapshot,support_source:snapshot?.source??''};
}
/**
 * @param {import('../../shared/quote.js').QuotePrices} row
 * @param {import('../../shared/quote.js').DiscountMode} [mode]
 * @param {import('../../shared/quote.js').InstallmentMonths} [months]
 */
export function calculate(row,mode='support',months=24) {
  choice(mode,['support','contract'],'할인 유형');
  const duration=money(months,'할부 기간',24,36);
  if (duration!==24&&duration!==30&&duration!==36) throw invalid('할부 기간을 확인해 주세요.');
  return estimate(row,mode,duration);
}
const offerSql=`SELECT o.*, cap.product_id,cap.name AS storage,cap.price,pr.name AS product_name,pr.sample,pr.closed,p.name AS plan,p.fee,p.carrier_id,
 p.source_key AS plan_source,p.enabled,c.name AS carrier FROM offers o JOIN capacities cap ON cap.id=o.capacity_id
 JOIN products pr ON pr.id=cap.product_id JOIN plans p ON p.id=o.plan_id JOIN carriers c ON c.id=p.carrier_id`;
const available='p.enabled=1 AND o.extra<=cap.price';
export async function offer(db,id) {
  return (await db.all(offerSql+' WHERE o.id=?',[id]))[0];
}
export function activeOffers(db) {
  return db.all(offerSql+' WHERE '+available+' ORDER BY o.id');
}
/** @returns {Promise<import('../../shared/quote.js').PhoneProduct>} */
export async function product(db,id,followCapacityLink=false) {
  id=text(id,'휴대폰',64);
  const [item]=await db.all(`SELECT p.*,m.name AS manufacturer FROM products p
    JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.id=? AND p.status='published'`,[id]);
  if (!item && followCapacityLink) {
    // A bookmarked capacity may now belong to a consolidated model.
    const [target]=await db.all("SELECT c.product_id,c.name FROM settings s JOIN capacities c ON c.id=s.value WHERE s.id=?",['phone-link:'+id]);
    if(target) return {...await product(db,target.product_id),linkedFrom:id,preferredStorage:target.name};
  }
  if (!item) throw new ApiError(404,'not_found','휴대폰을 찾을 수 없습니다.');
  const rows=await db.all(offerSql+' WHERE cap.product_id=? AND '+available,[id]);
  const snapshots=await db.all('SELECT s.* FROM supports s JOIN offers o ON o.id=s.offer_id JOIN capacities c ON c.id=o.capacity_id WHERE c.product_id=?',[id]);
  const byOffer=new Map();
  for(const snapshot of snapshots){
    if(!byOffer.has(snapshot.offer_id))byOffer.set(snapshot.offer_id,[]);
    byOffer.get(snapshot.offer_id).push(snapshot);
  }
  const [detail]=await withProductPhotos(db,[item]);
  return {...detail,colors:await listColors(db,id),offers:rows.map(row=>{
    const result={...row,...pickSupport(row,byOffer.get(row.id)??[])};
    return {...result,version:digest(JSON.stringify([supportSignature(row),row.plan,row.extra,result.support,result.support_known]))};
  })};
}
/** @param {import('../../shared/quote.js').QuoteInput} input */
export async function quote(db,input) {
  const offerId=text(input.offerId,'가격 조건',64);
  const item=await product(db,input.productId);
  if(!isPublicPhone(item))throw invalid('공개된 휴대폰을 선택해 주세요.');
  const row=item.offers.find(value=>value.id===offerId);
  if (!row) throw invalid('현재 이용할 수 있는 통신사와 요금제를 선택해 주세요.');
  if (input.version && input.version!==row.version) throw new ApiError(409,'quote_changed','가격 조건이 바뀌었습니다. 상품 화면을 다시 열어 확인해 주세요.');
  return {product:item.name,productId:item.id,row,...calculate(row,input.mode,input.months)};
}
// The products and manufacturers aliases are shared by catalog, highlights and media reads.
export const publicPhoneSql="p.status='published' AND p.sample=0 AND TRIM(p.name) NOT LIKE '[테스트]%' AND TRIM(m.name) NOT LIKE '[테스트]%'";

// Keep monthly_from at 36 months for older clients. Calculate both terms in one pass.
async function monthlyMinimums(db) {
  const rows=await db.all(offerSql+" WHERE pr.status='published' AND pr.sample=0 AND "+available);
  const now=Date.now();
  const snapshots=await db.all(`SELECT s.* FROM supports s JOIN offers o ON o.id=s.offer_id
    JOIN capacities cap ON cap.id=o.capacity_id JOIN products pr ON pr.id=cap.product_id
    WHERE pr.status='published' AND pr.sample=0 AND s.expires_at>?`,[now]);
  const byOffer=new Map();
  for(const snapshot of snapshots) {
    if(!byOffer.has(snapshot.offer_id))byOffer.set(snapshot.offer_id,[]);
    byOffer.get(snapshot.offer_id).push(snapshot);
  }
  const minimums=new Map();
  for(const row of rows) {
    const prices={...row,...pickSupport(row,byOffer.get(row.id)??[],now)};
    const terms=minimums.get(row.product_id)??{24:null,36:null};
    for(const months of /** @type {const} */ ([24,36])) {
      const result=bestEstimate(prices,months);
      if(result&&result.monthly<(terms[months]??Infinity))terms[months]=result.monthly;
    }
    minimums.set(row.product_id,terms);
  }
  return minimums;
}
/** @returns {Promise<import('../../shared/quote.js').CatalogItem[]>} */
export async function listProducts(db) {
  const products=await db.all(`SELECT p.id,p.name,p.image,p.sample,p.closed,p.manufacturer_id,m.name AS manufacturer
    FROM products p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE ${publicPhoneSql} ORDER BY p.sort_order,p.name LIMIT 1000`);
  if(!products.length)return [];
  // Fetch the public options in batches instead of loading every phone detail.
  const minimums=await monthlyMinimums(db);
  const byId=new Map(products.filter(isPublicPhone).map(item=>[item.id,{...item,price:null,monthly_from:minimums.get(item.id)?.[36]??null,monthly_by_term:minimums.get(item.id)??{24:null,36:null},capacities:[],colors:[]}]));
  const options=await db.all(`SELECT c.product_id,c.name,c.price FROM capacities c
    JOIN products p ON p.id=c.product_id WHERE p.status='published' AND p.sample=0 ORDER BY c.price,c.name`);
  for(const {product_id,name,price} of options) {
    const item=byId.get(product_id);
    if(!item)continue;
    item.price??=price;
    item.capacities.push({name,price});
  }
  const colors=await db.all(`SELECT c.product_id,c.name,c.image FROM colors c
    JOIN products p ON p.id=c.product_id WHERE p.status='published' AND p.sample=0 ORDER BY c.name`);
  for(const {product_id,name,image} of colors){
    const item=byId.get(product_id);
    if(!item)continue;
    item.colors.push(name);
    if(image&&image!==item.image){
      item.color_images??=[];
      if(!item.color_images.includes(image))item.color_images.push(image);
    }
  }
  return [...byId.values()];
}
