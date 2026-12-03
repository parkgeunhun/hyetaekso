import {plainText} from '../../../shared/rich-document.js';

const dateOptions={timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'};
const dateFormat=new Intl.DateTimeFormat('ko-KR',dateOptions);
const timeFormat=new Intl.DateTimeFormat('ko-KR',{...dateOptions,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

export function RecordDate({value,short=false}){
  if(!value)return null;
  const date=new Date(Number.isFinite(Number(value))?Number(value):value);
  if(!Number.isFinite(date.getTime()))return null;
  return <time dateTime={date.toISOString()}>{(short?dateFormat:timeFormat).format(date)}</time>;
}

export function StatusBadge({children}){
  const tone=['완료','상담완료','처리완료','개통완료','진행완료','정상','공개'].includes(children)?'green':
    ['상담중','처리중','진행중','상담 중','승인 대기','새 메시지'].includes(children)?'amber':
    ['차단','차단됨','취소','접수취소','회원 차단','거절'].includes(children)?'red':
    ['초안','비공개','보류','미처리'].includes(children)?'gray':'blue';
  return <span className={'record-badge tone-'+tone}>{children}</span>;
}

export function firstLine(value){
  return (plainText(value||'')||'').trim().split(/\r?\n/,1)[0].trim();
}
