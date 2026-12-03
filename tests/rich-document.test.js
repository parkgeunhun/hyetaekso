import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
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
});
