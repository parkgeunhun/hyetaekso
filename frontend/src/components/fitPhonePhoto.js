// Measure only transparent margins. The original file and aspect ratio stay intact.
/** @param {HTMLImageElement} image */
export function fitPhonePhoto(image) {
  if (!image.naturalWidth || !image.naturalHeight || !CSS.supports('width', '1cqw')) return;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let pixels;
  try {
    ctx.drawImage(image, 0, 0, size, size);
    pixels = ctx.getImageData(0, 0, size, size).data;
  } catch {
    // External photos may prohibit pixel reads. Keep the standard contain layout.
    return;
  }
  let left = size,
    top = size,
    right = 0,
    bottom = 0;
  for (let i = 0; i < size * size; i++) {
    if (pixels[i * 4 + 3] < 16) continue;
    const x = i % size,
      y = Math.floor(i / size);
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
  }
  const w = right - left,
    h = bottom - top;
  if (w <= 0 || h <= 0 || (w === size && h === size)) return;
  // Leave a small safety margin around the silhouette, including pens and hinges.
  const ratio = image.naturalWidth / image.naturalHeight;
  const fitWidth = (100 * size) / Math.max(w + 4, size / 3);
  const fitHeight = (100 * size * ratio) / Math.max(h + 4, size / 3);
  image.style.width = `min(${fitWidth}cqw, ${fitHeight}cqh)`;
  image.style.height = 'auto';
  image.style.setProperty('--photo-x', `${(-50 * (left + right)) / size}%`);
  image.style.setProperty('--photo-y', `${(-50 * (top + bottom)) / size}%`);
}
