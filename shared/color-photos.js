export const maxPhonePhotos = 3;
export const isExamplePhoto = url => /[?&]example=1(?:&|$)/.test(url);

/** @param {{image?: string, images?: string[]}|undefined} row */
export function phonePhotos(row) {
  const urls = [row?.image, ...(row?.images ?? [])];
  return [...new Set(urls.map(url => url?.trim() ?? '').filter(Boolean))];
}
