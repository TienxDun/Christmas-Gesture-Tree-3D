// Detect letterbox / pillarbox black bars so captures and live preview crop to real content

export function detectContentRect(
  { width, height, data },
  { threshold = 16, minFraction = 0.2, minBarFraction = 0.08, maxSkewFraction = 0.03 } = {}
) {
  const full = { x: 0, y: 0, w: width, h: height };
  if (!width || !height || !data || data.length < width * height * 4) return full;

  const colMax = new Uint8Array(width);
  const rowMax = new Uint8Array(height);
  for (let y = 0; y < height; y += 1) {
    const rowBase = y * width;
    for (let x = 0; x < width; x += 1) {
      const i = (rowBase + x) * 4;
      const lum = Math.max(data[i], data[i + 1], data[i + 2]);
      if (lum > colMax[x]) colMax[x] = lum;
      if (lum > rowMax[y]) rowMax[y] = lum;
    }
  }

  let left = 0;
  while (left < width && colMax[left] <= threshold) left += 1;
  if (left === width) return full;
  let right = width - 1;
  while (right > left && colMax[right] <= threshold) right -= 1;
  let top = 0;
  while (top < height && rowMax[top] <= threshold) top += 1;
  if (top === height) return full;
  let bottom = height - 1;
  while (bottom > top && rowMax[bottom] <= threshold) bottom -= 1;

  // Real pillarbox/letterbox bars are sizeable and centered; lone dark edges are scene content
  const barsBalanced = (a, b, size) =>
    a >= Math.ceil(size * minBarFraction) &&
    b >= Math.ceil(size * minBarFraction) &&
    Math.abs(a - b) <= Math.max(2, Math.ceil(size * maxSkewFraction));

  const leftBar = left;
  const rightBar = width - 1 - right;
  const topBar = top;
  const bottomBar = height - 1 - bottom;

  let x = 0;
  let w = width;
  if (barsBalanced(leftBar, rightBar, width)) {
    x = left;
    w = right - left + 1;
    if (w < Math.ceil(width * minFraction)) {
      x = 0;
      w = width;
    }
  }
  let y = 0;
  let h = height;
  if (barsBalanced(topBar, bottomBar, height)) {
    y = top;
    h = bottom - top + 1;
    if (h < Math.ceil(height * minFraction)) {
      y = 0;
      h = height;
    }
  }
  return { x, y, w, h };
}
