export const maxColorPhotos = 10;

/** @param {{image?: string, images?: string[]}|undefined} color */
export function colorPhotos(color) {
  const urls = [color?.image, ...(color?.images ?? [])];
  return [...new Set(urls.map(url => url?.trim() ?? '').filter(Boolean))];
}
