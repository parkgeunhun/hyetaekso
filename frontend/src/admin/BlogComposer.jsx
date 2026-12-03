import { Extension } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Subscript as Sub,
  Superscript as Sup,
  Undo2,
  Redo2,
  List,
  ListOrdered,
  Quote,
  Code2,
  Minus,
  Link2,
  Unlink,
  ImagePlus,
  Table2,
  RemoveFormatting,
  IndentIncrease,
  IndentDecrease,
  Highlighter,
  Baseline
} from 'lucide-react';
import { fontChoices } from '../../../shared/editor-fonts.js';
import {
  bannerDocument,
  cleanHtml,
  plainHtml,
  safeLink,
  storedHtml,
  documentPrefix
} from '../../../shared/rich-document.js';
import { MediaPicker, uploadMedia } from './ImageLibrary.jsx';

const sizes = [10, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 48, 56, 64, 72];
const heights = ['1', '1.2', '1.4', '1.6', '1.8', '2', '2.5', '3'];
const highlights = [
  ['햇살', '#683900', '#ffe399'],
  ['민트', '#075348', '#bcf3e0'],
  ['하늘', '#134890', '#d5e8ff'],
  ['로즈', '#901e4a', '#ffd9e6']
];
const spacing = Extension.create({
  name: 'letterSpacing',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          letterSpacing: {
            default: null,
            parseHTML: (element) => element.style.letterSpacing || null,
            renderHTML: (attrs) =>
              attrs.letterSpacing ? { style: 'letter-spacing: ' + attrs.letterSpacing } : {}
          }
        }
      }
    ];
  }
});
const inlineExtensions = [TextStyleKit, spacing, Subscript, Superscript];
const bannerExtensions = [
  StarterKit.configure({
    link: false,
    horizontalRule: false,
    heading: false,
    blockquote: false,
    code: false,
    codeBlock: false,
    bulletList: false,
    orderedList: false,
    listItem: false,
    listKeymap: false
  }),
  ...inlineExtensions
];
const extensions = [
  StarterKit.configure({
    link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: safeLink }
  }),
  ...inlineExtensions,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TableKit
];
const tableTools = [
  ['행 추가', 'addRowAfter'],
  ['행 삭제', 'deleteRow'],
  ['열 추가', 'addColumnAfter'],
  ['열 삭제', 'deleteColumn'],
  ['셀 합치기', 'mergeCells'],
  ['셀 나누기', 'splitCell'],
  ['제목 행', 'toggleHeaderRow'],
  ['표 삭제', 'deleteTable']
];

function normalizeLink(input) {
  const value = input.trim();
  if (!value) return '';
  if (/^(?:\/|#|tel:|mailto:)/i.test(value)) return safeLink(value) ? value : '';
  const href = /^https:\/\//i.test(value) ? value : 'https://' + value;
  if (!safeLink(href)) return '';
  try {
    const url = new URL(href);
    if (
      url.username ||
      url.password ||
      !/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/i.test(url.hostname)
    )
      return '';
    return href;
  } catch {
    return '';
  }
}

export default function BlogComposer({
  label,
  html,
  update,
  onUploading,
  category,
  allowImage,
  required,
  banner,
  compact
}) {
  const [picker, setPicker] = useState(false),
    [link, setLink] = useState(null);
  const [more, setMore] = useState(false);
  const [notice, setNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const current = useRef(html);
  const working = useRef(false);
  async function insertImages(view, files, position) {
    if (working.current) return;
    if (!allowImage || banner) {
      setNotice('이 입력란은 이미지 첨부를 지원하지 않습니다.');
      return;
    }
    if (
      files.some(
        (file) => !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)
      )
    ) {
      setNotice('JPG, PNG, WebP, GIF 이미지를 선택해 주세요.');
      return;
    }
    if (position != null) editor.commands.setTextSelection(position);
    const form = view.dom.closest('form');
    const wait = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    form?.addEventListener('submit', wait, true);
    working.current = true;
    onUploading(true);
    setUploading(true);
    setNotice('이미지를 보관함에 올리고 있습니다.');
    try {
      for (const file of files) {
        const { url } = await uploadMedia(file, category);
        if (editor.isDestroyed) return;
        editor.chain().focus().setImage({ src: url, alt: '' }).run();
      }
      setNotice('이미지를 본문에 넣었습니다.');
    } catch (error) {
      setNotice(error.message || '보관함에서 이미지를 다시 선택해 주세요.');
    } finally {
      working.current = false;
      onUploading(false);
      setUploading(false);
      form?.removeEventListener('submit', wait, true);
    }
  }
  function transfer(view, data, position) {
    const files = Array.from(data?.files ?? []);
    if (!files.length) return false;
    void insertImages(view, files, position);
    return true;
  }
  const sanitize = (source) =>
    banner ? bannerDocument(source).html : cleanHtml(source, 1, allowImage).html;
  const [initial] = useState(() => sanitize(html));
  const editor = useEditor({
    extensions: banner ? bannerExtensions : allowImage ? [...extensions, Image] : extensions,
    content: initial,
    shouldRerenderOnTransaction: true,
    injectCSS: false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        'aria-required': String(required),
        class: 'formatted-body blog-canvas'
      },
      transformPastedHTML: sanitize,
      handlePaste: (view, event) => transfer(view, event.clipboardData),
      handleDrop: (view, event) =>
        transfer(
          view,
          event.dataTransfer,
          view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        )
    },
    onUpdate: ({ editor }) => {
      const source = editor.getHTML();
      if (banner) {
        const next = bannerDocument(source);
        current.current = next.html;
        update(next);
        return;
      }
      // Keep unformatted short notes as text so markup doesn't count toward their limit.
      if (compact && !/<(?!\/?p>)/.test(source)) {
        const lines = [];
        editor.state.doc.forEach((node) => lines.push(node.textContent));
        const plain = lines.join('\n');
        if (!plain.startsWith(documentPrefix)) {
          current.current = plainHtml(plain);
          update(plain);
          return;
        }
      }
      const next = storedHtml(source, allowImage);
      current.current = next ? next.slice(documentPrefix.length) : '<p></p>';
      update(next);
    }
  });
  useEffect(() => {
    if (!editor || current.current === html) return;
    current.current = html;
    const content = banner ? bannerDocument(html).html : cleanHtml(html, 1, allowImage).html;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [html, editor, banner, allowImage]);
  if (!editor) return <p>편집기를 준비하고 있습니다.</p>;
  const chain = () => editor.chain().focus();
  const active = (name) => editor.isActive(name);
  const tools = (name, Icon, action, pressed, disabled = false) => (
    <button
      type="button"
      key={name}
      title={name}
      aria-label={name}
      aria-pressed={pressed}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={action}
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
  const style = editor.getAttributes('textStyle');
  const format = (name, Icon, mark, command) =>
    tools(name, Icon, () => chain()[command]().run(), active(mark));
  const applyLink = () => {
    const href = normalizeLink(link);
    if (!href) return;
    if (editor.state.selection.empty && !active('link'))
      chain()
        .insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
        .run();
    else chain().extendMarkRange('link').setLink({ href }).run();
    setLink(null);
  };
  return (
    <>
      <div
        className="blog-toolbar"
        role="group"
        aria-label="문서 서식"
        onMouseDownCapture={(event) => {
          if (event.target.closest('button')) editor.view.dispatch(closeHistory(editor.state.tr));
        }}
      >
        <div className="blog-row">
          <select
            aria-label="글꼴"
            value={style.fontFamily || ''}
            onChange={(e) =>
              e.target.value
                ? chain().setFontFamily(e.target.value).run()
                : chain().unsetFontFamily().run()
            }
          >
            {Object.entries(fontChoices).map(([key, name]) => (
              <option key={key} value={key} style={{ fontFamily: key }}>
                {name}
              </option>
            ))}
          </select>
          {!banner && (
            <select
              aria-label="문단 스타일"
              value={editor.getAttributes('heading').level || ''}
              onChange={(e) =>
                e.target.value
                  ? chain()
                      .setHeading({ level: Number(e.target.value) })
                      .run()
                  : chain().setParagraph().run()
              }
            >
              <option value="">본문</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  제목 {n}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="글자 크기"
            value={style.fontSize || ''}
            onChange={(e) =>
              e.target.value
                ? chain().setFontSize(e.target.value).run()
                : chain().unsetFontSize().run()
            }
          >
            <option value="">크기</option>
            {sizes.map((n) => (
              <option key={n} value={n + 'px'}>
                {n}px
              </option>
            ))}
          </select>
          <div className="blog-group">
            {tools(
              banner ? '문구 실행 취소' : '실행 취소',
              Undo2,
              () => chain().undo().run(),
              undefined,
              !editor.can().undo()
            )}
            {tools(
              banner ? '문구 다시 실행' : '다시 실행',
              Redo2,
              () => chain().redo().run(),
              undefined,
              !editor.can().redo()
            )}
            {tools('서식 지우기', RemoveFormatting, () =>
              banner
                ? chain().unsetAllMarks().run()
                : chain().unsetAllMarks().clearNodes().unsetTextAlign().run()
            )}
          </div>
        </div>
        <div className="blog-row">
          <div className="blog-group blog-marks">
            {format('굵게', Bold, 'bold', 'toggleBold')}
            {format('기울임', Italic, 'italic', 'toggleItalic')}
            {format('밑줄', Underline, 'underline', 'toggleUnderline')}
            <label
              className="blog-color"
              title="글자 색"
              style={{ '--swatch': style.color || '#202936' }}
            >
              <Baseline size={17} />
              <input
                type="color"
                aria-label="글자 색"
                defaultValue="#202936"
                onChange={(e) => chain().setColor(e.target.value).run()}
              />
            </label>
            <label
              className="blog-color"
              title="형광펜"
              style={{ '--swatch': style.backgroundColor || '#ffdf75' }}
            >
              <Highlighter size={17} />
              <input
                type="color"
                aria-label="형광펜"
                defaultValue="#ffdf75"
                onChange={(e) => chain().setBackgroundColor(e.target.value).run()}
              />
            </label>
            {tools('글자색 초기화', RemoveFormatting, () => chain().unsetColor().run())}
            {tools('형광펜 초기화', Highlighter, () => chain().unsetBackgroundColor().run())}
          </div>
          {!banner && (
            <>
              <div className="blog-group">
                {Object.entries({
                  left: ['왼쪽 정렬', AlignLeft],
                  center: ['가운데 정렬', AlignCenter],
                  right: ['오른쪽 정렬', AlignRight]
                }).map(([align, [name, Icon]]) =>
                  tools(
                    name,
                    Icon,
                    () => chain().setTextAlign(align).run(),
                    editor.isActive({ textAlign: align })
                  )
                )}
              </div>
              <div className="blog-group">
                {format('글머리 목록', List, 'bulletList', 'toggleBulletList')}
                {format('번호 목록', ListOrdered, 'orderedList', 'toggleOrderedList')}
              </div>
              <div className="blog-group">
                {tools(
                  '링크 삽입',
                  Link2,
                  () => setLink(link === null ? editor.getAttributes('link').href || '' : null),
                  active('link')
                )}
                {tools(
                  '링크 해제',
                  Unlink,
                  () => chain().extendMarkRange('link').unsetLink().run(),
                  undefined,
                  !active('link')
                )}
                {allowImage && tools('이미지 보관함', ImagePlus, () => setPicker(true))}
                {tools(
                  '표 삽입',
                  Table2,
                  () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
                  active('table'),
                  active('table')
                )}
              </div>
            </>
          )}
          <button
            type="button"
            aria-expanded={more}
            className="more-tools"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setMore(!more)}
          >
            {more ? '접기' : '더보기'}
          </button>
        </div>
        {more && (
          <div className="blog-row blog-more">
            <select
              aria-label="줄 간격"
              value={style.lineHeight || ''}
              onChange={(e) =>
                e.target.value
                  ? chain().setLineHeight(e.target.value).run()
                  : chain().unsetLineHeight().run()
              }
            >
              <option value="">줄 간격</option>
              {heights.map((n) => (
                <option key={n} value={n}>
                  {Number(n) * 100}%
                </option>
              ))}
            </select>
            <select
              aria-label="자간"
              value={style.letterSpacing || ''}
              onChange={(e) =>
                chain()
                  .setMark('textStyle', { letterSpacing: e.target.value || null })
                  .removeEmptyTextStyle()
                  .run()
              }
            >
              <option value="">자간</option>
              {[-2, -1, 0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n + 'px'}>
                  {n > 0 ? '+' : ''}
                  {n}px
                </option>
              ))}
            </select>

            <div className="blog-group">
              {' '}
              {format('취소선', Strikethrough, 'strike', 'toggleStrike')}
              {format('위 첨자', Sup, 'superscript', 'toggleSuperscript')}
              {format('아래 첨자', Sub, 'subscript', 'toggleSubscript')}
            </div>
            {!banner && (
              <div className="blog-group">
                {tools(
                  '양쪽 정렬',
                  AlignJustify,
                  () => chain().setTextAlign('justify').run(),
                  editor.isActive({ textAlign: 'justify' })
                )}
                {tools(
                  '목록 들여쓰기',
                  IndentIncrease,
                  () => chain().sinkListItem('listItem').run(),
                  undefined,
                  !editor.can().sinkListItem('listItem')
                )}
                {tools(
                  '목록 내어쓰기',
                  IndentDecrease,
                  () => chain().liftListItem('listItem').run(),
                  undefined,
                  !editor.can().liftListItem('listItem')
                )}
                {format('인용문', Quote, 'blockquote', 'toggleBlockquote')}
                {format('코드 블록', Code2, 'codeBlock', 'toggleCodeBlock')}
                {tools('구분선', Minus, () => chain().setHorizontalRule().run())}
              </div>
            )}
            <div className="blog-group blog-accents" role="group" aria-label="빠른 강조">
              <span>빠른 강조</span>
              {highlights.map(([name, color, backgroundColor]) => (
                <button
                  key={name}
                  type="button"
                  title={name + ' 강조'}
                  aria-label={name + ' 강조'}
                  style={{ color, backgroundColor }}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => chain().setColor(color).setBackgroundColor(backgroundColor).run()}
                >
                  {name}
                </button>
              ))}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => chain().unsetColor().unsetBackgroundColor().run()}
              >
                색상 초기화
              </button>
            </div>
          </div>
        )}
        {link !== null && (
          <div className="blog-row blog-extra">
            <input
              type="text"
              aria-label="링크 주소"
              placeholder="https:// 또는 /페이지"
              value={link}
              autoFocus
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyLink();
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setLink(null);
                }
              }}
            />
            <button type="button" disabled={!normalizeLink(link)} onClick={applyLink}>
              링크 적용
            </button>
            {link.trim() && !normalizeLink(link) && (
              <small role="alert">올바른 링크 주소를 입력해 주세요.</small>
            )}
            <button type="button" onClick={() => setLink(null)}>
              취소
            </button>
          </div>
        )}
        {active('table') && (
          <div className="blog-row blog-extra">
            {tableTools.map(([name, command]) => (
              <button
                type="button"
                key={name}
                disabled={!editor.can()[command]()}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => chain()[command]().run()}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {active('image') && (
          <div className="blog-row blog-extra">
            <input
              aria-label="이미지 설명"
              placeholder="이미지 설명"
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  editor.commands.focus();
                }
              }}
              value={editor.getAttributes('image').alt || ''}
              onChange={(e) => editor.commands.updateAttributes('image', { alt: e.target.value })}
            />
            {[240, 480, 720, null].map((width) => (
              <button
                type="button"
                key={width || 'auto'}
                onClick={() => chain().updateAttributes('image', { width }).run()}
              >
                {width ? width + 'px' : '원본 크기'}
              </button>
            ))}
          </div>
        )}
      </div>
      {notice && (
        <small role="status" aria-busy={uploading}>
          {notice}
        </small>
      )}
      <EditorContent editor={editor} />
      {picker && (
        <MediaPicker
          type="picture"
          canUpload
          category={category}
          onClose={() => setPicker(false)}
          onSelect={(url) => {
            setPicker(false);
            chain().setImage({ src: url, alt: '' }).run();
          }}
        />
      )}
    </>
  );
}
