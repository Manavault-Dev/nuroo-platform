/**
 * The part of a picture to draw so that it fills a box edge to edge, centered, without
 * stretching (what CSS calls object-fit: cover). Returned as a rectangle in the picture's
 * own pixels, ready for canvas drawImage(picture, x, y, width, height, 0, 0, boxW, boxH).
 */
export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export function coverCrop(picW: number, picH: number, boxW: number, boxH: number): CropRect {
  if (picW <= 0 || picH <= 0 || boxW <= 0 || boxH <= 0) {
    return { x: 0, y: 0, width: Math.max(picW, 0), height: Math.max(picH, 0) }
  }
  const picRatio = picW / picH
  const boxRatio = boxW / boxH
  if (picRatio > boxRatio) {
    // the picture is wider than the box: cut the sides
    const width = picH * boxRatio
    return { x: (picW - width) / 2, y: 0, width, height: picH }
  }
  // the picture is taller than the box (or the same shape): cut the top and bottom
  const height = picW / boxRatio
  return { x: 0, y: (picH - height) / 2, width: picW, height }
}
