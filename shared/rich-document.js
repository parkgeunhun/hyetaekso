import { parseFragment } from 'parse5';
import { bannerLineBreaks, bannerSize } from './banner-text.js';
import { fontChoices } from './editor-fonts.js';

// Only explicitly formatted fields use HTML. Older text and Markdown keep their original meaning.
export const documentPrefix = '<!--hyetaekso:rich-->';
export const isDocument = (value) => typeof value === 'string' && value.startsWith(documentPrefix);
export const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const plainHtml = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => '<p>' + escapeHtml(line) + '</p>')
    .join('');

export function safeLink(value) {
  return (
    typeof value === 'string' &&
    !/[\s\\\u0000-\u001f]/.test(value) &&
    /^(?:https:\/\/[^/]|mailto:[^@\s]+@[^@\s]+|tel:\+?[\d-]+$|\/(?!\/)|#[\w-]+$)/i.test(value)
  );
}
const tags = new Set(
  'p h1 h2 h3 h4 h5 h6 br hr strong b em i s del u mark code pre blockquote sub sup span a ul ol li img table thead tbody tfoot tr td th'.split(
    ' '
  )
);
const ignore = new Set(
  'script style noscript iframe object embed svg math form input button textarea select template video audio head'.split(
    ' '
  )
);
const colors =
  /^(?:#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|rgba?\([\d.,% ]{5,36}\)|black|white|red|green|blue|yellow|orange|purple|gray|pink|transparent)$/i;
const styles = {
  color: colors,
  'background-color': colors,
  'font-size': /^(?:[89]|[1-8]\d|9[0-6])px$/,
  'letter-spacing': /^(?:-[12]|[0-5])px$/,
  'font-weight': /^(?:bold|normal|[1-9]00)$/,
  'font-style': /^(?:italic|normal)$/,
  'text-decoration': /^(?:underline|line-through)$/,
  'line-height': /^(?:[1-2](?:\.\d{1,2})?|3)$/,
  'text-align': /^(?:left|right|center|justify)$/
};
function cleanStyle(input) {
  const out = [];
  for (const entry of input.split(';')) {
    const at = entry.indexOf(':');
    if (at < 1) continue;
    const key = entry.slice(0, at).trim().toLowerCase();
    const value = entry.slice(at + 1).trim();
    if (key === 'font-family') {
      const family = value.split(',')[0].replace(/["']/g, '').trim();
      if (Object.hasOwn(fontChoices, family) && family) out.push('font-family: ' + family);
    } else if (Object.hasOwn(styles, key) && styles[key].test(value)) out.push(key + ': ' + value);
  }
  return out.join('; ');
}
const bannerTags = new Set('p br span strong b em i u s del sub sup'.split(' '));
export function cleanHtml(source, minHeading = 1, allowImage = true, banner = false) {
  const root = parseFragment(String(source));
  const texts = [],
    images = [];
  let removed = false;
  const attr = (name, value) => (value ? ' ' + name + '="' + escapeHtml(value) + '"' : '');
  function render(node, depth = 0) {
    if (depth > 60) {
      removed = true;
      return '';
    }
    if (node.nodeName === '#text') {
      texts.push(node.value);
      return escapeHtml(node.value);
    }
    if (
      !node.tagName ||
      ignore.has(node.tagName) ||
      node.namespaceURI !== 'http://www.w3.org/1999/xhtml'
    ) {
      removed = true;
      return '';
    }
    let tag = node.tagName;
    if (tag === 'div') tag = 'p';
    const children = () => node.childNodes.map((n) => render(n, depth + 1)).join('');
    if (banner && /^(?:h[1-6]|li|pre)$/.test(tag)) tag = 'p';
    if (!(banner ? bannerTags : tags).has(tag)) {
      removed = true;
      return children();
    }
    if (/^h[1-6]$/.test(tag)) tag = 'h' + Math.max(Number(tag[1]), minHeading);
    const a = Object.fromEntries(node.attrs.map((item) => [item.name, item.value]));
    let extra = '';
    if (tag === 'a') {
      if (!safeLink(a.href)) {
        removed = true;
        return children();
      }
      extra += attr('href', a.href) + ' rel="noopener noreferrer"';
    }
    if (tag === 'img') {
      if (
        !allowImage ||
        !/^\/(?:api\/media|media)\/[\w./-]+$/.test(a.src ?? '') ||
        a.src.includes('..')
      ) {
        removed = true;
        return '';
      }
      images.push(a.src);
      texts.push(a.alt || '이미지');
      extra += attr('src', a.src) + attr('alt', a.alt || '');
      if (/^\d{1,4}$/.test(a.width)) extra += attr('width', a.width);
    }
    if (tag === 'ol' && /^\d{1,6}$/.test(a.start)) extra += attr('start', a.start);
    if (tag === 'th' || tag === 'td')
      for (const key of ['colspan', 'rowspan'])
        if (/^[1-9]\d?$/.test(a[key])) extra += attr(key, a[key]);
    if (a.style && (!banner || tag === 'span')) extra += attr('style', cleanStyle(a.style));
    const open = '<' + tag + extra + '>';
    if (tag === 'br' || tag === 'hr') {
      texts.push('\n');
      return open;
    }
    if (tag === 'img') return open;
    const content = children();
    if (/^(p|h[1-6]|li|tr|blockquote|pre)$/.test(tag)) texts.push('\n');
    else if (tag === 'td' || tag === 'th') texts.push(' ');
    return open + content + '</' + tag + '>';
  }
  const html = root.childNodes.map((n) => render(n)).join('');
  const text = texts.join('').trim();
  return { html, text, images, removed };
}
// Banners sit inside headings, links or drag handles. Only inline text can go in the canvas.
export function bannerDocument(source) {
  const doc = cleanHtml(source, 1, false, true);
  const inline = bannerLineBreaks(
    doc.html
      .replaceAll('<p>', '')
      .replace(/<\/p>$/, '')
      .replace(/<\/p>|<br>/g, '\n')
  ).replace(/<span style="[^"]*">/g, (tag) =>
    tag.replace(/font-size: (\d+)px/g, (_, size) => 'font-size: ' + bannerSize(size))
  );
  return { ...doc, text: bannerLineBreaks(doc.text), inline };
}
export function readDocument(value, minHeading = 1) {
  return cleanHtml(value.slice(documentPrefix.length), minHeading);
}
export const plainText = (value) => (isDocument(value) ? readDocument(value).text : value);
export function documentImages(...values) {
  return [...new Set(values.filter(isDocument).flatMap((v) => readDocument(v).images))];
}
export function normalizeDocument(value) {
  return isDocument(value) ? storedHtml(value.slice(documentPrefix.length)) : value;
}
export function storedHtml(source, allowImage = true) {
  const { html, text } = cleanHtml(source, 1, allowImage);
  return text || html.includes('<hr>') ? documentPrefix + html : '';
}
