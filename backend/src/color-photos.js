import {phonePhotos, maxPhonePhotos} from '../../shared/color-photos.js';
import {mediaId} from './media-store.js';
import {invalid, pictureUrl} from './security.js';

// The legacy image column remains the cover. Only the following photos need rows.
export function parsePhonePhotos(value, product) {
  if (!Array.isArray(value) || value.length > maxPhonePhotos) {
    throw invalid((product ? '대표 사진' : '색상별 사진')+'은 최대 '+maxPhonePhotos+'장까지 등록할 수 있습니다.');
  }
  const images = value.map(url => pictureUrl(url));
  if (images.includes('') || new Set(images.map(url => mediaId(url) || url)).size !== images.length) {
    throw invalid('비어 있거나 중복된 사진을 확인해 주세요.');
  }
  return images;
}

export async function savePhonePhotos(db, id, images, product) {
  const table = product ? 'product_photos' : 'color_photos';
  const key = product ? 'product_id' : 'color_id';
  await db.run(`DELETE FROM ${table} WHERE ${key}=?`, [id]);
  for (const [index, url] of images.slice(1).entries()) {
    await db.run(`INSERT INTO ${table}(${key},sort_order,image) VALUES(?,?,?)`, [id,index+1,url]);
  }
}

// Batch the admin list, and only read the requested product on a detail page.
export async function withProductPhotos(db, products) {
  const byId = new Map(products.map(p => [p.id, {...p, images:phonePhotos(p)}]));
  if (!byId.size) return [];
  const single = products.length === 1;
  const rows = await db.all('SELECT product_id,image FROM product_photos' +
    (single ? ' WHERE product_id=?' : '') + ' ORDER BY product_id,sort_order', single ? [products[0].id] : []);
  for (const {product_id, image} of rows) {
    const images = byId.get(product_id)?.images;
    if (images && !images.includes(image)) images.push(image);
  }
  return [...byId.values()];
}

export async function listColors(db, productId) {
  const query = productId
    ? 'SELECT id,name,image FROM colors WHERE product_id=?'
    : 'SELECT c.*,p.name AS product_name FROM colors c LEFT JOIN products p ON p.id=c.product_id ORDER BY p.name,c.name,c.id LIMIT 2000';
  const rows = await db.all(`SELECT c.*,f.image AS extra_image FROM (${query}) c
    LEFT JOIN color_photos f ON f.color_id=c.id
    ORDER BY ${productId ? '' : 'c.product_name,'}c.name,c.id,f.sort_order`, productId ? [productId] : []);
  const colors = new Map();
  for (const {extra_image, ...row} of rows) {
    if (!colors.has(row.id)) {
      const data = productId ? {name:row.name,image:row.image} : row;
      colors.set(row.id, {...data, images:phonePhotos(row)});
    }
    const {images} = colors.get(row.id);
    if (extra_image && !images.includes(extra_image)) images.push(extra_image);
  }
  return [...colors.values()];
}
