import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bannerDocument,
  cleanHtml,
  storedHtml,
  readDocument,
  documentImages,
  normalizeDocument,
  plainText,
  isDocument
} from '../shared/rich-document.js';
import { validateBannerLayers } from '../backend/src/banner-text.js';

test('formatted documents round trip through HTML and still have readable search and receipt text', () => {
  const before = '기존 **설명**\n# 제목 <일반 텍스트>';
  assert.equal(normalizeDocument(before), before);
  assert.equal(plainText(before), before);
  assert.equal(isDocument(before), false);
  const value = storedHtml(
    '<h1>혜택소</h1><p><span style="font-family: &quot;Nanum Myeongjo&quot;;font-size: 28px; color: rgb(80, 30, 50)">상담</span> 내용</p><table><tr><td>가격</td></tr></table>'
  );
  assert.equal(normalizeDocument(value), value);
  assert.match(readDocument(value, 3).html, /<h3>혜택소<\/h3>/);
  assert.match(
    readDocument(value).html,
    /font-family: Nanum Myeongjo; font-size: 28px; color: rgb/
  );
  assert.equal(plainText(value), '혜택소\n상담 내용\n가격');
  assert.equal(storedHtml('<p><br></p>'), '');
});
test('only supported formatting, addresses and local library pictures survive the source editor', () => {
  const html =
    '<p class="abc" style="text-align: center; position: fixed">기기 <a href="/phones">보기</a></p><img src="/media/phone-0.svg" alt="폰"><img src="https://example.com/photo.png"><iframe></iframe>';
  const clean = cleanHtml(html);
  assert.equal(clean.removed, true);
  assert.deepEqual(documentImages(storedHtml(html)), ['/media/phone-0.svg']);
  assert.deepEqual(documentImages(storedHtml(html, false)), []);
  assert.match(clean.html, /text-align: center/);
  assert.match(clean.html, /href="\/phones"/);
  assert.doesNotMatch(clean.html, /position|iframe|example|class=/);
});
test('banner font choice is optional and survives validation', () => {
  const layer = {
    id: 'title',
    x: 2,
    y: 4,
    color: '#101010',
    heading: true,
    bold: true,
    size: 32,
    text: '배너'
  };
  assert.deepEqual(validateBannerLayers([layer]), [layer]);
  assert.equal(validateBannerLayers([{ ...layer, font: 'Jua' }])[0].font, 'Jua');
  assert.throws(() => validateBannerLayers([{ ...layer, font: 'unknown' }]));
  const rich =
    '<p>첫 줄</p><p><strong><span style="letter-spacing: 2px; font-size: 24px">두 번째</span></strong><br>줄</p>';
  const [saved] = validateBannerLayers([{ ...layer, rich, shadow: 'soft', backdrop: 'dark' }]);
  assert.equal(saved.text, '첫 줄\n두 번째\n줄');
  assert.equal(saved.rich, rich);
  assert.deepEqual(validateBannerLayers([saved]), [saved]);
  assert.throws(() => validateBannerLayers([{ ...layer, rich: '가'.repeat(1001) }]));
  assert.throws(() => validateBannerLayers([{ ...layer, shadow: 'bogus' }]));
  assert.throws(() => validateBannerLayers([{ ...layer, backdrop: 'unknown' }]));
});

test('banner canvas keeps only inline text styles and scales nested text with its container', () => {
  const doc = bannerDocument(
    '<p>혜택\\r\\n<a href="/phones"><span style="font-size: 32px; letter-spacing: 1px">보기</span></a></p><p>다음 &amp; 문구<img src="/media/phone-0.svg"></p>'
  );
  assert.equal(doc.text, '혜택\n보기\n다음 & 문구');
  assert.match(
    doc.inline,
    /혜택\n<span style="font-size: clamp\(10px, [0-9.]+ \* var\(--banner-unit, 1cqw\), 32px\); letter-spacing: 1px">보기<\/span>\n다음 &amp; 문구/
  );
  assert.doesNotMatch(doc.inline, /<p|<a|<img/);
  assert.equal(doc.removed, true);
  assert.equal(bannerDocument('<p>&lt;서식&gt;</p><p></p><p>끝</p>').inline, '&lt;서식&gt;\n\n끝');
});
