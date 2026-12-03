import {plainText} from '../../../shared/rich-document.js';
const fontUrl='/fonts/NotoSansKR-Regular.otf';
let fontBytes;
async function koreanFont() {
  if(!fontBytes) {
    const response=await fetch(fontUrl);
    if(!response.ok)throw new Error('한글 글꼴을 불러올 수 없습니다.');
    fontBytes=await response.arrayBuffer();
  }
  return fontBytes;
}
export async function createReceiptPdf(row,fontData) {
  const [{PDFDocument},fontkit]=await Promise.all([import('pdf-lib'),import('@pdf-lib/fontkit')]);
  const doc=await PDFDocument.create();
  doc.registerFontkit(fontkit.default);
  const font=await doc.embedFont(fontData,{subset:true});
  doc.setTitle('혜택소 상담 신청서 '+row.receipt);
  let page,y;
  function newPage(){page=doc.addPage([595,842]);y=790;}
  function line(text,size=11){
    if(y<55)newPage();
    page.drawText(text,{font,size,x:44,y});y-=size+7;
  }
  function paragraph(value) {
    for(const source of String(value).replaceAll('\r','').split('\n')){
      let text='',width=0;
      for(const char of source.replace(/[\u0000-\u0008\u000b-\u001f]/g,' ')){
        const advance=font.widthOfTextAtSize(char,11);
        if(width+advance>500&&text){line(text);text='';width=0;}
        text+=char;width+=advance;
      }
      line(text);
    }
  }
  newPage();line('혜택소 상담 신청서',20);
  let quote={};try{quote=JSON.parse(row.quote||'{}');}catch{}
  for(const [label,value] of [['신청번호',row.receipt],['접수 시각',new Date(Number(row.created_at)).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})],
    ['상담 유형',row.service],['진행 상태',row.status],['신청인',row.name],['연락처',row.phone],['이메일',row.email],
    ['신청 내용',plainText(row.details)],['접수 당시 견적',quote.summary||quote.product]]) {
    if(value){line(label,12);paragraph(value);y-=6;}
  }
  return doc.save();
}
export async function downloadReceipt(row) {
  const bytes=await createReceiptPdf(row,await koreanFont());
  const href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const link=document.createElement('a');
  link.href=href;link.download='혜택소-신청서-'+String(row.receipt).replace(/[^\w-]/g,'')+'.pdf';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
