import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, Search } from 'lucide-react';
import { plainText } from '../../../shared/rich-document.js';
import { faqCategories, faqCategory } from '../pages/content.js';

export default function FaqBrowser({ faq, children }) {
  const [tab, setTab] = useState('전체'),
    [search, setSearch] = useState('');
  if (faq.data?.length === 0) {
    return (
      <div className="faq-empty">
        <p>아직 등록된 답변이 없습니다.</p>
        <Link to="/board/qna">질문답변 게시판으로 이동 →</Link>
      </div>
    );
  }
  const topics = ['전체', ...faqCategories(faq.data ?? [])];
  const terms = search.trim().toLocaleLowerCase('ko').split(/\s+/).filter(Boolean);
  const questions =
    faq.data?.filter(
      (item) =>
        (tab === '전체' || faqCategory(item.category) === tab) &&
        terms.every((term) =>
          (item.title + ' ' + plainText(item.body)).toLocaleLowerCase('ko').includes(term)
        )
    ) ?? [];
  return (
    <>
      <label className="faq-search">
        <Search size={21} strokeWidth={2} aria-hidden="true" />
        <input
          type="search"
          aria-label="질문 검색"
          value={search}
          placeholder="궁금한 내용을 검색해 보세요"
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <div className="tabs faq-filters" role="group" aria-label="질문 분류">
        {topics.map((topic) => (
          <button
            type="button"
            key={topic}
            aria-pressed={tab === topic}
            onClick={() => setTab(topic)}
          >
            {topic}
          </button>
        ))}
      </div>
      {faq.data && (
        <div className="results-toolbar">
          <p role="status">질문 {questions.length}개</p>
          <button
            className="btn"
            type="button"
            disabled={!search && tab === '전체'}
            onClick={() => {
              setSearch('');
              setTab('전체');
            }}
          >
            <RotateCcw size={15} aria-hidden="true" /> 검색 조건 초기화
          </button>
        </div>
      )}
      {children(questions)}
      {faq.data && !questions.length && (
        <p className="message">
          {search
            ? '검색 결과가 없습니다. 다른 검색어나 분류를 선택해 주세요.'
            : '이 분류의 등록된 질문이 없습니다.'}
        </p>
      )}
    </>
  );
}
