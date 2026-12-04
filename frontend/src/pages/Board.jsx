import FaqBrowser from '../components/FaqBrowser.jsx';
import SupportNav from '../components/SupportNav.jsx';
import { ArrowLeft, ChevronRight, PenLine, Megaphone, MessagesSquare } from 'lucide-react';
import { RecordDate, firstLine } from '../components/RecordUI.jsx';
import { FormattedText } from '../components/RichText.jsx';
import { useEffect, useState } from 'react';
import { useConsultation } from '../components/ConsultationLink.jsx';
import { serviceByPage, serviceInquiry } from '../../../shared/consultation.js';
import { Link, Navigate, useParams } from 'react-router-dom';
import { usePublicContent } from '../hooks/data.js';
import { api } from '../services/api.js';
import { Breadcrumb, Section, Status, Modal } from '../components/common.jsx';
import { boardTitles, menu, supportBoards } from './content.js';
import FaqTitle from '../components/FaqTitle.jsx';
export default function Board() {
  const { kind, id } = useParams();
  const title = kind === 'page' && id ? '서비스 추가 안내' : boardTitles[kind];
  const [writing, setWriting] = useState(false);
  const support = supportBoards.includes(kind);
  const isQuestion = kind === 'qna';
  const isNotice = kind === 'notice';
  const suffix = id ? '/' + encodeURIComponent(id) : '';
  const data = usePublicContent(title ? '/content/' + kind + suffix : null);
  const item = id ? data.data : null;
  const servicePage =
    kind === 'page' && item && menu.find(([slug]) => item.category === 'service:' + slug);
  const setArticle = useConsultation()?.setArticle;
  useEffect(() => {
    if (!setArticle || !item || !['rental', 'page'].includes(kind)) return;
    const slug = item.category?.startsWith('service:') ? item.category.slice(8) : '';
    const service =
      kind === 'rental'
        ? '렌탈'
        : Object.hasOwn(serviceByPage, slug)
          ? serviceByPage[slug]
          : '고객문의';
    setArticle({ initialService: service, detail: serviceInquiry(service, { title: item.title }) });
    return () => setArticle(null);
  }, [kind, item, setArticle]);
  useEffect(() => {
    setWriting(false);
  }, [kind, id]);
  if (kind === 'page' && !id) return <Navigate replace to="/support" />;
  if (!title) return <Section title="게시판을 찾을 수 없습니다." />;
  const articleTitle = (row) => (kind === 'faq' ? <FaqTitle item={row} /> : row.title);
  const category = (row) =>
    kind !== 'faq' && (
      <span className="record-category">
        {row.category && !row.category.startsWith('service:') ? row.category : title}
      </span>
    );
  const listHeader = !id && (isQuestion || isNotice);
  const list = (rows) => (
    <div className="board-list board-feed">
      {rows?.map((row, index) => {
        const summary = firstLine(row.body);
        return (
          <Link to={'/board/' + kind + '/' + encodeURIComponent(row.id)} key={row.id}>
            {listHeader && (
              <span className="board-row-symbol" aria-hidden="true">
                {isNotice ? <Megaphone size={21} /> : 'Q'}
              </span>
            )}
            <div className="board-entry">
              <div className="board-meta">
                {isNotice && index === 0 ? (
                  <span className="record-category">최신 공지</span>
                ) : (
                  category(row)
                )}
                <RecordDate value={row.created_at} short />
              </div>
              <strong>{articleTitle(row)}</strong>
              {summary && <span className="board-excerpt">{summary}</span>}
            </div>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
        );
      })}
      {kind !== 'faq' && rows && !rows.length && (
        <div className="board-empty">
          {isQuestion ? (
            <MessagesSquare size={32} aria-hidden="true" />
          ) : isNotice ? (
            <Megaphone size={32} aria-hidden="true" />
          ) : null}
          <strong>
            {isQuestion
              ? '아직 공개된 질문이 없습니다.'
              : isNotice
                ? '등록된 공지사항이 없습니다.'
                : '등록된 게시물이 없습니다.'}
          </strong>
          {isQuestion && <p>위의 ‘질문하기’ 버튼으로 첫 질문을 남겨 보세요.</p>}
        </div>
      )}
    </div>
  );
  return (
    <>
      <Breadcrumb title={servicePage ? servicePage[1] + ' 추가 안내' : title} />
      {support && <SupportNav current={kind} />}
      <Section
        className={
          'support-board' +
          (isNotice ? ' notice-board' : kind === 'faq' && !id ? ' support-faq' : '')
        }
        reveal={false}
        title={item ? articleTitle(item) : title}
        actions={
          listHeader && isQuestion ? (
            <button
              className="btn primary ask-question"
              type="button"
              aria-haspopup="dialog"
              onClick={() => setWriting(true)}
            >
              <PenLine size={17} aria-hidden="true" />
              질문하기
            </button>
          ) : null
        }
      >
        {listHeader && (
          <p className="board-intro">
            {isNotice
              ? '혜택소의 새로운 소식과 서비스 변경 사항을 확인하세요.'
              : '찾는 답변이 없으신가요? ‘질문하기’로 문의를 남겨 주세요.'}
          </p>
        )}
        <Status resource={data} skeleton />
        {item ? (
          <article className="form-panel board-article">
            <div className="board-meta">
              <Link className="btn" to={servicePage ? '/' + servicePage[0] : '/board/' + kind}>
                <ArrowLeft size={16} aria-hidden="true" />
                {servicePage ? servicePage[1] + ' 바로가기' : '목록 보기'}
              </Link>
              {category(item)}
              <RecordDate value={item.created_at} short />
            </div>
            {item.image && <img loading="lazy" src={item.image} alt="" />}
            <FormattedText text={item.body} />
          </article>
        ) : (
          !id && (kind === 'faq' ? <FaqBrowser faq={data}>{list}</FaqBrowser> : list(data.data))
        )}
        {!id && kind === 'review' && <BoardSubmission key={kind} kind={kind} />}
        {!id && isQuestion && writing && (
          <Modal title="질문하기" className="question-dialog" onClose={() => setWriting(false)}>
            <BoardSubmission kind={kind} onDone={() => setWriting(false)} />
          </Modal>
        )}
        {!id && kind !== 'rental' && (
          <Link className="btn" to="/support">
            고객센터로 돌아가기
          </Link>
        )}
      </Section>
    </>
  );
}

// Resize locally and re-encode the pixels without the original EXIF metadata.
async function preparePhoto(file) {
  if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024)
    throw new Error('한 장당 20MB 이하의 사진을 골라 주세요.');
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error('읽을 수 없는 사진입니다. JPG 또는 PNG로 다시 선택해 주세요.');
  try {
    const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.64, 0.45]) {
      const encoded = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (encoded && encoded.length <= 1398100) return encoded;
    }
    throw new Error('용량이 더 작은 사진으로 선택해 주세요.');
  } finally {
    image.close();
  }
}

function BoardSubmission({ kind, onDone }) {
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const [images, setImages] = useState([]);
  async function attach(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (files.length + images.length > 3) {
      setMessage('사진은 최대 3장까지 첨부할 수 있어요.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const added = [];
      for (const file of files) added.push(await preparePhoto(file));
      setImages((previous) => [...previous, ...added]);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    try {
      const result = await api('/content/' + kind, {
        method: 'POST',
        body: { ...Object.fromEntries(new FormData(form)), images }
      });
      setMessage(result.message);
      form.reset();
      setImages([]);
      if (onDone) setSent(true);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (sent)
    return (
      <div className="question-sent">
        <strong>질문이 접수됐어요.</strong>
        <p role="status">{message}</p>
        <button type="button" className="btn primary" onClick={onDone}>
          목록으로 돌아가기
        </button>
      </div>
    );
  return (
    <form className="form-panel" onSubmit={submit}>
      {kind === 'review' && <h2>후기 남기기</h2>}
      <p>
        소중한 의견 감사해요. 개인정보 보호를 위해 글과 사진에서 연락처를 빼고 올려 주세요. 확인 후
        바로 게시해 드릴게요.
      </p>
      <label>
        제목
        <input name="title" maxLength="160" required />
      </label>
      <label>
        내용
        <textarea name="body" rows="4" maxLength="5000" required />
      </label>
      <label>
        사진 첨부 (선택 · 최대 3장)
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={busy || images.length >= 3}
          onChange={attach}
        />
      </label>
      {images.length > 0 && (
        <div className="actions board-photos">
          {images.map((src, index) => (
            <button
              key={index}
              type="button"
              disabled={busy}
              onClick={() => setImages(images.filter((_, i) => i !== index))}
              aria-label={index + 1 + '번 사진 삭제'}
            >
              <img src={'data:image/jpeg;base64,' + src} alt="" />
              삭제
            </button>
          ))}
        </div>
      )}
      <button className="btn primary" disabled={busy}>
        {kind === 'qna' ? '질문 등록' : '등록'}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
