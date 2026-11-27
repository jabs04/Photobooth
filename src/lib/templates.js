import { tx } from './db'

export const saveTemplate = (meta) => tx('templates', 'readwrite', (s) => s.put(meta))
export const deleteTemplate = (id) => tx('templates', 'readwrite', (s) => s.delete(id))

// meta = { id, name, blob, w, h, slots:[{x,y,w,h}], size }  ->  adds url + decoded img
export async function hydrate(meta) {
  const url = URL.createObjectURL(meta.blob)
  const img = new Image()
  img.src = url
  await img.decode()
  return { ...meta, url, img }
}
export async function loadTemplates() {
  const all = (await tx('templates', 'readonly', (s) => s.getAll())) || []
  return Promise.all(all.map(hydrate))
}

export const SIZES = [
  ['2in 6in', 2 / 6],
  ['4in 6in', 4 / 6],
  ['6in 4in', 6 / 4],
  ['5in 7in', 5 / 7],
  ['7in 5in', 7 / 5],
]
export const closestSize = (w, h) =>
  SIZES.reduce((a, b) => (Math.abs(b[1] - w / h) < Math.abs(a[1] - w / h) ? b : a))[0]

// Finds separate transparent regions (alpha < 128) that don't touch the image edge.
export function detectSlots(img) {
  const sc = Math.min(1, 500 / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * sc)
  const h = Math.round(img.naturalHeight * sc)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(img, 0, 0, w, h)
  const d = x.getImageData(0, 0, w, h).data
  const seen = new Uint8Array(w * h)
  const q = new Int32Array(w * h)
  const found = []

  for (let s = 0; s < w * h; s++) {
    if (seen[s] || d[s * 4 + 3] >= 128) continue
    let head = 0, tail = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0, edge = false
    q[tail++] = s
    seen[s] = 1
    while (head < tail) {
      const p = q[head++]
      const px = p % w
      const py = (p / w) | 0
      area++
      if (px < x0) x0 = px
      if (px > x1) x1 = px
      if (py < y0) y0 = py
      if (py > y1) y1 = py
      if (px === 0 || py === 0 || px === w - 1 || py === h - 1) edge = true
      const nb = [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, py > 0 ? p - w : -1, py < h - 1 ? p + w : -1]
      for (const n of nb) {
        if (n >= 0 && !seen[n] && d[n * 4 + 3] < 128) {
          seen[n] = 1
          q[tail++] = n
        }
      }
    }
    if (!edge && area > w * h * 0.005) {
      found.push({ x: x0 / sc, y: y0 / sc, w: (x1 - x0 + 1) / sc, h: (y1 - y0 + 1) / sc })
    }
  }

  // reading order: rows top to bottom, left to right within a row
  found.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))
  const rows = []
  for (const s of found) {
    const cy = s.y + s.h / 2
    const row = rows.find((r) => Math.abs(r.cy - cy) < s.h * 0.5)
    row ? row.items.push(s) : rows.push({ cy, items: [s] })
  }
  return rows
    .flatMap((r) => r.items.sort((a, b) => a.x - b.x))
    .map((s) => ({ x: Math.round(s.x), y: Math.round(s.y), w: Math.round(s.w), h: Math.round(s.h) }))
}
