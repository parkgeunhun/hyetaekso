import {FormattedText} from '../components/RichText.jsx';
import { useEffect,useState } from 'react';
import { useConsultation } from '../components/ConsultationLink.jsx';
import { serviceByPage,serviceInquiry } from '../../../shared/consultation.js';
import { Link,useParams } from 'react-router-dom';
import { useResource } from '../hooks/data.js';
import { api } from '../services/api.js';
import { Breadcrumb,Section,Status } from '../components/common.jsx';
import { boardTitles } from './content.js';
import FaqTitle from '../components/FaqTitle.jsx';
export default function Board() {
  const {kind,id}=useParams(), title=boardTitles[kind],data=useResource(title?'/content/'+kind+(id?'/'+encodeURIComponent(id):''):null);
  const item=id?data.data:null;
  const setArticle=useConsultation()?.setArticle;
  useEffect(()=>{
    if(!setArticle||!item||!['rental','page'].includes(kind))return;
    const slug=item.category?.startsWith('service:')?item.category.slice(8):'';
    const service=kind==='rental'?'렌탈':Object.hasOwn(serviceByPage,slug)?serviceByPage[slug]:'고객문의';
    setArticle({initialService:service,detail:serviceInquiry(service,{title:item.title})});
    return ()=>setArticle(null);
  },[kind,item,setArticle]);
  if(!title)return <Section title="게시판을 찾을 수 없습니다."/>;
  const articleTitle=row=>kind==='faq'?<FaqTitle item={row}/>:row.title;
  return <><Breadcrumb title={title}/><Section title={item?articleTitle(item):title}><Status resource={data} skeleton/>
    {item?<article className="form-panel">{item.image&&<img loading="lazy" src={item.image} alt=""/>}<FormattedText text={item.body}/><Link className="btn" to={'/board/'+kind}>목록 보기</Link></article>:
      !id&&<div className="board-list">{data.data?.map(row=><Link to={'/board/'+kind+'/'+row.id} key={row.id}><strong>{articleTitle(row)}</strong><span>›</span></Link>)}{data.data&&!data.data.length&&<p className="message">등록된 게시물이 없습니다.</p>}</div>}
    {!id&&['review','qna'].includes(kind)&&<BoardSubmission key={kind} kind={kind}/>}
  </Section></>;
}

function BoardSubmission({kind}) {
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e) {
    e.preventDefault();const form=e.currentTarget;setBusy(true);
    try {const result=await api('/content/'+kind,{method:'POST',body:Object.fromEntries(new FormData(form))});setMessage(result.message);form.reset();}
    catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  return <form className="form-panel" onSubmit={submit}><h2>{kind==='qna'?'질문 남기기':'후기 남기기'}</h2><p>연락처 등 개인정보는 입력하지 마세요. 관리자가 확인한 후 공개합니다.</p><label>제목<input name="title" maxLength="160" required/></label><label>내용<textarea name="body" rows="4" maxLength="5000" required/></label><button className="btn primary" disabled={busy}>등록</button>{message&&<p role="status">{message}</p>}</form>;
}
