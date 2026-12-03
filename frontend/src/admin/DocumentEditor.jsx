import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RichText, FormattedText } from '../components/RichText.jsx';
import {
  bannerDocument,
  cleanHtml,
  documentPrefix,
  plainHtml,
  plainText,
  isDocument,
  readDocument,
  storedHtml
} from '../../../shared/rich-document.js';
import { maxBannerHtml } from '../../../shared/banner-text.js';
import BlogComposer from './BlogComposer.jsx';
import './document-editor.css';

export default function DocumentEditor({
  label,
  value = '',
  update,
  name,
  maxLength = 50000,
  markdown = false,
  required = false,
  compact = false,
  banner = false,
  bannerHtml,
  category = 'other',
  allowImage = true
}) {
  const [mode, setMode] = useState('visual');
  const [legacyHtml, setLegacyHtml] = useState(null);
  const [source, setSource] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [last, setLast] = useState(mode);
  useLayoutEffect(() => {
    if (!expanded) return;
    const host = root.current,
      bar = host.querySelector('.blog-top');
    const measure = () => host.style.setProperty('--bar-height', bar.offsetHeight + 'px');
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(bar);
    return () => observer.disconnect();
  }, [expanded]);
  const root = useRef(null),
    legacy = useRef(null);
  const rich = !banner && isDocument(value);
  const legacyMode = markdown && !rich;
  useLayoutEffect(() => {
    if (legacyMode)
      setLegacyHtml(legacy.current?.firstElementChild?.innerHTML.replaceAll('\n', '<br>') ?? '');
  }, [legacyMode, value]);
  const html =
    bannerHtml ??
    (rich ? value.slice(documentPrefix.length) : legacyMode ? legacyHtml : plainHtml(value));
  // The banner's layer history can also change the value while the HTML tab is open.
  useEffect(() => {
    if (banner && (mode === 'html' || (mode === 'preview' && last === 'html'))) {
      setSource((raw) => (bannerDocument(raw).html === html ? raw : html));
    }
  }, [banner, html, mode, last]);
  const tooLong = value.length > maxLength || (bannerHtml?.length ?? 0) > maxBannerHtml;
  const empty = required && !value.trim();
  const [validation, setValidation] = useState(false);
  const visual = mode === 'visual' || (mode === 'preview' && last === 'visual');
  function finish() {
    const host = root.current;
    setExpanded(false);
    requestAnimationFrame(() => {
      const submit = Array.from(
        host
          .closest('form')
          ?.querySelectorAll('button:not([type]),button[type="submit"],input[type="submit"]') ?? []
      ).find((button) => !button.disabled && button.getClientRects().length);
      (submit ?? host).scrollIntoView({ block: 'center' });
      (submit ?? host.querySelector('.blog-expand'))?.focus({ preventScroll: true });
    });
  }
  function changeMode(next) {
    if (next === mode || uploading) return;
    if (next === 'preview') {
      setLast(mode);
      setMode('preview');
      return;
    }
    if (mode === 'preview' && next === last) {
      setMode(last);
      return;
    }
    if (next === 'html') setSource(rich ? readDocument(value).html : html);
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
  const clean =
    mode === 'html' ? (banner ? bannerDocument(source) : cleanHtml(source, 1, allowImage)) : null;
  return (
    <div
      ref={root}
      className={
        'blog-editor' +
        (expanded ? ' is-expanded' : '') +
        (compact ? ' is-compact' : '') +
        (banner ? ' is-banner' : '')
      }
      role={compact ? undefined : 'region'}
      aria-label={compact ? undefined : label + ' 편집기'}
    >
      {name && <input type="hidden" name={name} value={value} />}
      <div className="blog-top">
        <strong>{label}</strong>
        <div className="blog-modes">
          <button
            type="button"
            aria-pressed={mode === 'visual'}
            onClick={() => changeMode('visual')}
          >
            꾸미기
          </button>
          <button type="button" aria-pressed={plain} onClick={() => changeMode('plain')}>
            일반 텍스트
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
          <button
            type="button"
            className="blog-expand"
            aria-pressed={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? '축소' : '크게'}
          </button>
          {expanded && (
            <button className="blog-done" disabled={uploading} type="button" onClick={finish}>
              작성 완료
            </button>
          )}
        </div>
      </div>
      {markdown && !rich && (
        <div ref={legacy} hidden>
          <RichText minHeading={1} text={value} />
        </div>
      )}
      {plain && (rich || bannerHtml) && (
        <small>일반 텍스트를 수정하면 기존 서식과 첨부 이미지가 제거됩니다.</small>
      )}
      {plain && (
        <textarea
          aria-label={label}
          rows={compact ? 3 : 10}
          required={required}
          maxLength={maxLength}
          value={banner ? value : plainText(value)}
          onChange={(e) => {
            const text = e.target.value;
            update(banner ? { html: plainHtml(text), text } : text);
          }}
        />
      )}
      {visual && html !== null && (
        <div hidden={preview}>
          <BlogComposer
            label={label}
            required={required}
            banner={banner}
            compact={compact}
            html={html}
            update={update}
            onUploading={setUploading}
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
              update(
                banner ? bannerDocument(e.target.value) : storedHtml(e.target.value, allowImage)
              );
            }}
          />
          <small>
            {banner
              ? '배너에는 글자 서식과 줄바꿈만 적용됩니다.'
              : allowImage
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
          {banner ? (
            <span dangerouslySetInnerHTML={{ __html: bannerDocument(html).inline }} />
          ) : markdown ? (
            <RichText minHeading={1} text={value} />
          ) : (
            <FormattedText text={value} />
          )}
        </div>
      )}
      {(!plain || !compact) && (
        <div className="blog-bottom">
          <span>
            {preview
              ? '저장 전 미리보기'
              : banner
                ? '꾸밀 글자를 드래그해 선택하세요. Enter로 줄을 바꿀 수 있습니다.'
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
          {tooLong
            ? banner
              ? '문구 또는 서식을 줄여 주세요.'
              : '서식을 포함한 저장 길이를 줄여 주세요.'
            : label + ' 입력이 필요합니다.'}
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
