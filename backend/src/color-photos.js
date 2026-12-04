import {colorPhotos, maxColorPhotos} from '../../shared/color-photos.js';
import {invalid, pictureUrl} from './security.js';

// The legacy image column remains the cover. Only the following photos need rows.
export function parseColorPhotos(value) {
  if (!Array.isArray(value) || value.length > maxColorPhotos) {
    throw invalid('색상별 사진은 최대 '+maxColorPhotos+'장까지 등록할 수 있습니다.');
  }
  const images = value.map(url => pictureUrl(url));
  if (images.includes('') || new Set(images).size !== images.length) {
    throw invalid('비어 있거나 중복된 색상 사진을 확인해 주세요.');
  }
  return images;
}

export async function saveColorPhotos(db, id, images) {
  await db.run('DELETE FROM color_photos WHERE color_id=?', [id]);
  for (const [index, url] of images.slice(1).entries()) {
    await db.run('INSERT INTO color_photos(color_id,sort_order,image) VALUES(?,?,?)', [id,index+1,url]);
  }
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
      colors.set(row.id, {...data, images:colorPhotos(row)});
    }
    const {images} = colors.get(row.id);
    if (extra_image && !images.includes(extra_image)) images.push(extra_image);
  }
  return [...colors.values()];
}
