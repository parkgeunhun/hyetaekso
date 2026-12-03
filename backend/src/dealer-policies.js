import {ApiError,invalid,readJson,text} from './security.js';
import {offer} from './catalog.js';
import {offerTitle} from '../../shared/offer-editor.js';

export async function dealerPolicies(request,db,actor) {
  if(request.method==='GET') {
    const params=new URL(request.url).searchParams;
    const q='%'+(params.get('q')||'').slice(0,100)+'%';
    return db.all('SELECT * FROM dealer_policy_entries WHERE partner LIKE ? OR label LIKE ? ORDER BY effective_at DESC,created_at DESC LIMIT 300',[q,q]);
  }
  if(request.method!=='POST')throw new ApiError(405,'method','허용되지 않는 요청입니다.');
  const input=await readJson(request,6000);
  const id=text(input?.requestId,'요청 번호',64),offerId=text(input?.offerId,'가격 조건',64);
  if(!/^[a-f0-9-]{36}$/i.test(id))throw invalid('요청 번호를 확인해 주세요.');
  const partner=text(input.partner,'거래처',100),memo=text(input.memo??'','메모',500,false);
  if(!/^-?\d{1,9}$/.test(String(input.amount)))throw invalid('정책 금액을 원 단위로 입력해 주세요.');
  const amount=Number(input.amount),effective=Number(input.effectiveAt);
  if(!Number.isSafeInteger(effective)||effective<=0||effective>4102444800000)throw invalid('적용 시각을 확인해 주세요.');
  const row=await offer(db,offerId);
  if(!row)throw invalid('가격 조건을 찾을 수 없습니다.');
  try {
    await db.run('INSERT INTO dealer_policy_entries(id,offer_id,partner,amount,effective_at,memo,label,author,created_at) VALUES(?,?,?,?,?,?,?,?,?)',[id,offerId,partner,amount,effective,memo,offerTitle(row),actor,Date.now()]);
  } catch(error) {
    const [prior]=await db.all('SELECT * FROM dealer_policy_entries WHERE id=?',[id]);
    if(!prior)throw error;
    if(prior.offer_id!==offerId||prior.partner!==partner||prior.amount!==amount||Number(prior.effective_at)!==effective||prior.memo!==memo||prior.author!==actor)throw new ApiError(409,'changed','다시 열고 저장해 주세요.');
  }
  return {id};
}
