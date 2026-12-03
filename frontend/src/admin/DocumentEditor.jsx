import { useEffect, useRef, useState } from 'react';
import { RichText, FormattedText } from '../components/RichText.jsx';
import {
  cleanHtml,
  documentPrefix,
  escapeHtml,
  isDocument,
  readDocument,
  storedHtml
} from '../../../shared/rich-document.js';
import BlogComposer from './BlogComposer.jsx';
import './document-editor.css';

const plainHtml = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => '<p>' + escapeHtml(line) + '</p>')
    .join('');

export default function DocumentEditor({
  label,
  value = '',
  update,
  name,
  maxLength = 50000,
  markdown = false,
  required = false,
  compact = false,
  category = 'other',
  allowImage = true
}) {
  const [mode, setMode] = useState(
    (compact || markdown) && !isDocument(value) ? 'plain' : 'visual'
  );
  const [source, setSource] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [last, setLast] = useState(mode);
  const root = useRef(null),
    legacy = useRef(null);
  const rich = isDocument(value);
  const html = rich ? value.slice(documentPrefix.length) : plainHtml(value);
  const tooLong = value.length > maxLength;
  const empty = required && !value.trim();
  const [validation, setValidation] = useState(false);
  const visual = mode === 'visual' || (mode === 'preview' && last === 'visual');
  function fromText() {
    if (rich) return readDocument(value).html;
    if (!markdown) return plainHtml(value);
    return legacy.current?.firstElementChild?.innerHTML.replaceAll('\n', '<br>') ?? '';
  }
  function changeMode(next) {
    if (next === mode) return;
    if (next === 'preview') {
      setLast(mode);
      setMode('preview');
      return;
    }
    if (mode === 'preview' && next === last) {
      setMode(last);
      return;
    }
    const content = fromText();
    if (next === 'html') setSource(content);
    if (next === 'visual' && !rich && markdown && value) update(storedHtml(content));
    setMode(next);
  }
  useEffect(() => {
    const form = root.current?.closest('form');
    function validate(event) {
      if (!tooLong && !empty) return;
      event.preventDefault();
      event.stopPropagation();
      setValidation(true);
      root.current?.scrollIntoView({ block: 'center' });
    }
    form?.addEventListener('submit', validate, true);
    return () => form?.removeEventListener('submit', validate, true);
  }, [tooLong, empty]);
  useEffect(() => {
    if (!expanded) return;
    function close(event) {
      if (
        event.key === 'Escape' &&
        !document.querySelector('dialog[open] .media-library,dialog[open] .media-gallery')
      ) {
        event.preventDefault();
        setExpanded(false);
      }
    }
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [expanded]);
  const plain = mode === 'plain';
  const preview = mode === 'preview';
  const clean = mode === 'html' ? cleanHtml(source, 1, allowImage) : null;
  return (
    <div
      ref={root}
      className={'blog-editor' + (expanded ? ' is-expanded' : '') + (compact ? ' is-compact' : '')}
      role={compact ? undefined : 'region'}
      aria-label={compact ? undefined : label + ' 편집기'}
    >
      {name && <input type="hidden" name={name} value={value} />}
      <div className="blog-top">
        <strong>{label}</strong>
        <div className="blog-modes">
          {plain && <span className="blog-hint">{markdown ? '기존 문법' : '일반 텍스트'}</span>}
          <button
            type="button"
            aria-pressed={mode === 'visual'}
            onClick={() => changeMode('visual')}
          >
            {compact && plain ? '서식 편집' : '꾸미기'}
          </button>
          <button type="button" aria-pressed={mode === 'html'} onClick={() => changeMode('html')}>
            HTML
          </button>
          <button
            type="button"
            aria-pressed={preview}
            onClick={() => changeMode(preview ? last : 'preview')}
          >
            {preview ? '본문 편집' : '미리보기'}
          </button>
          <button type="button" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? '축소' : '크게'}
          </button>
        </div>
      </div>
      {markdown && !rich && (
        <div ref={legacy} hidden>
          <RichText minHeading={1} text={value} />
        </div>
      )}
      {plain && (
        <textarea
          aria-label={label}
          rows={compact ? 3 : 10}
          required={required}
          maxLength={maxLength}
          value={value}
          onChange={(e) => update(e.target.value)}
        />
      )}
      {visual && (
        <div hidden={preview}>
          <BlogComposer
            label={label}
            html={html}
            update={update}
            category={category}
            allowImage={allowImage}
          />
        </div>
      )}
      {mode === 'html' && (
        <>
          <textarea
            className="blog-source"
            aria-label={label + ' HTML'}
            spellCheck={false}
            rows={12}
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              update(storedHtml(e.target.value, allowImage));
            }}
          />
          <small>
            본문에 사용할 HTML을 입력하세요.{' '}
            {allowImage
              ? '지원하는 서식과 보관함 이미지만 저장됩니다.'
              : '텍스트와 표 서식만 저장됩니다.'}
          </small>
          {clean.removed && (
            <small role="status">지원하지 않는 태그나 주소는 미리보기와 저장 시 제외됩니다.</small>
          )}
        </>
      )}
      {preview && (
        <div className="blog-preview">
          {markdown ? <RichText minHeading={1} text={value} /> : <FormattedText text={value} />}
        </div>
      )}
      {(!plain || !compact) && (
        <div className="blog-bottom">
          <span>
            {preview
              ? '저장 전 미리보기'
              : plain
                ? '꾸미기에서 글꼴과 문단 서식을 적용할 수 있습니다.'
                : '서식을 포함한 저장 길이'}
          </span>
          <span>
            {value.length.toLocaleString('ko-KR')} / {maxLength.toLocaleString('ko-KR')}
          </span>
        </div>
      )}
      {(tooLong || (validation && empty)) && (
        <p role="alert" className="message error">
          {tooLong ? '서식을 포함한 저장 길이를 줄여 주세요.' : label + '을 입력해 주세요.'}
        </p>
      )}
    </div>
  );
}

export function FormEditor({ defaultValue = '', value, update, ...props }) {
  const [local, setLocal] = useState(defaultValue);
  const host = useRef(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const form = host.current?.closest('form');
    const reset = () => {
      setLocal(defaultValue);
      setVersion((n) => n + 1);
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [defaultValue]);
  return (
    <div ref={host} className="form-blog">
      <DocumentEditor
        key={version}
        compact
        allowImage={false}
        {...props}
        value={value ?? local}
        update={update ?? setLocal}
      />
    </div>
  );
}
