import {isTestPost} from '../../shared/public-board.js';
import {publicPhoneSql} from './catalog.js';
import {documentImages} from '../../shared/rich-document.js';
import { appearance } from './appearance.js';
import { mediaId } from './media-store.js';

export async function isPublishedMedia(db,key,origin) {
  const matches=value=>{
    if(!value)return false;
    try {
      const url=new URL(value,origin);
      return url.origin===origin&&mediaId(url.href)===key;
    } catch {return false;}
  };
  // An upload alone is not publication. Only customer-visible references allow guest access.
  const references=await db.all(`SELECT p.image AS url FROM products p JOIN manufacturers m ON m.id=p.manufacturer_id
    WHERE ${publicPhoneSql} AND p.image<>''
    UNION ALL SELECT f.image FROM product_photos f JOIN products p ON p.id=f.product_id JOIN manufacturers m ON m.id=p.manufacturer_id WHERE ${publicPhoneSql}
    UNION ALL SELECT c.image FROM colors c JOIN products p ON p.id=c.product_id JOIN manufacturers m ON m.id=p.manufacturer_id
    WHERE ${publicPhoneSql} AND c.image<>''
    UNION ALL SELECT f.image FROM color_photos f JOIN colors c ON c.id=f.color_id
      JOIN products p ON p.id=c.product_id JOIN manufacturers m ON m.id=p.manufacturer_id WHERE ${publicPhoneSql}
    UNION ALL SELECT image FROM banners WHERE enabled=1 AND image<>''
    UNION ALL SELECT mobile FROM banners WHERE enabled=1 AND mobile<>''
    UNION ALL SELECT link FROM banners WHERE enabled=1 AND link<>''
    `);
  if(references.some(({url})=>matches(url)))return true;
  const pattern='%/api/media/'+key+'%';
  const articles=await db.all("SELECT kind,title,image,body FROM content WHERE status='published' AND (image<>'' OR body LIKE ?)",[pattern]);
  if(articles.some(row=>!isTestPost(row)&&(matches(row.image)||documentImages(row.body).some(matches))))return true;
  return Object.values(await appearance(db)).some(value=>matches(value.image)||matches(value.mobile));
}
