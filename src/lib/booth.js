export const FILTERS = {
  Normal: 'none',
  'B&W': 'grayscale(1) contrast(1.1)',
  Sepia: 'sepia(0.9)',
  Vintage: 'sepia(0.4) contrast(1.1) saturate(1.3) hue-rotate(-10deg) brightness(0.95)',
  Cool: 'saturate(1.1) hue-rotate(15deg) brightness(1.05)',
  Warm: 'sepia(0.25) saturate(1.3) hue-rotate(-15deg) brightness(1.05)',
}

// Canvas sizes are 300 dpi. size = CSS @page size for printing.
export const LAYOUTS = {
  single: { label: 'Single photo', w: 1800, h: 1200, cols: 1, rows: 1, shots: 1, m: 40, f: 130, size: '6in 4in' },
  strip: { label: 'Photostrip 2×6', w: 600, h: 1800, cols: 1, rows: 4, shots: 4, m: 30, f: 150, size: '2in 6in' },
  grid: { label: '2×2 grid 4×6', w: 1800, h: 1200, cols: 2, rows: 2, shots: 4, m: 40, f: 200, size: '6in 4in' },
}

export const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif'

export function getSlots(key) {
  const L = LAYOUTS[key]
  const sw = (L.w - L.m * (L.cols + 1)) / L.cols
  const sh = (L.h - L.f - L.m * (L.rows + 1)) / L.rows
  return Array.from({ length: L.shots }, (_, i) => ({
    x: L.m + (i % L.cols) * (sw + L.m),
    y: L.m + Math.floor(i / L.cols) * (sh + L.m),
    w: sw,
    h: sh,
  }))
}

// frames: canvases already mirrored to match the preview. Filter is applied here
// (ctx.filter: Chrome, Edge, Firefox; Safari ignores it).
export function compose(frames, o) {
  const T = o.template
  const L = T ? { w: T.w, h: T.h } : LAYOUTS[o.layout]
  const c = document.createElement('canvas')
  c.width = L.w
  c.height = L.h
  const x = c.getContext('2d')
  x.fillStyle = o.bg
  x.fillRect(0, 0, L.w, L.h)

  if (T) {
    // photos first, then the template on top so its transparent slots reveal them
    frames.slice(0, T.slots.length).forEach((f, i) => {
      if (!f) return
      const s = T.slots[i]
      const k = Math.max(s.w / f.width, s.h / f.height)
      x.save()
      x.beginPath()
      x.rect(s.x, s.y, s.w, s.h)
      x.clip()
      x.filter = FILTERS[o.filter] || 'none'
      x.drawImage(f, s.x + (s.w - f.width * k) / 2, s.y + (s.h - f.height * k) / 2, f.width * k, f.height * k)
      x.restore()
    })
    x.drawImage(T.img, 0, 0, T.w, T.h)
  } else {
  const sw = (L.w - L.m * (L.cols + 1)) / L.cols
  const sh = (L.h - L.f - L.m * (L.rows + 1)) / L.rows
  frames.slice(0, L.shots).forEach((f, i) => {
    if (!f) return
    const dx = L.m + (i % L.cols) * (sw + L.m)
    const dy = L.m + Math.floor(i / L.cols) * (sh + L.m)
    const s = Math.max(sw / f.width, sh / f.height)
    x.save()
    x.beginPath()
    x.rect(dx, dy, sw, sh)
    x.clip()
    x.filter = FILTERS[o.filter] || 'none'
    x.drawImage(f, dx + (sw - f.width * s) / 2, dy + (sh - f.height * s) / 2, f.width * s, f.height * s)
    x.restore()
  })

  if (o.border) {
    x.strokeStyle = o.fg
    x.lineWidth = 8
    x.strokeRect(L.m / 2, L.m / 2, L.w - L.m, L.h - L.m)
  }

  const fy = L.h - (L.f + L.m) / 2
  x.fillStyle = o.fg
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.font = `800 ${L.f * 0.3}px "Bricolage Grotesque",system-ui,sans-serif`
  x.fillText(o.text, L.w / 2, fy - L.f * 0.1, L.w - 2 * L.m)
  x.font = `400 ${L.f * 0.16}px "Bricolage Grotesque",system-ui,sans-serif`
  x.fillText(new Date().toLocaleDateString(), L.w / 2, fy + L.f * 0.17)

  }

  for (const s of o.stickers || []) {
    x.font = `${s.kind === 'text' ? 700 : 400} ${s.size * L.w}px ${EMOJI_FONT}`
    x.fillStyle = s.kind === 'text' ? '#ffffff' : '#000'
    if (s.kind === 'text') {
      x.lineWidth = s.size * L.w * 0.12
      x.strokeStyle = '#000'
      x.lineJoin = 'round'
      x.strokeText(s.t, s.x * L.w, s.y * L.h)
    }
    x.fillText(s.t, s.x * L.w, s.y * L.h)
  }
  return c
}

// Finds the picture inside a frame that has black borders. Returns fractions to trim, or null if unsure.
export function detectCrop(v) {
  const W = 320
  const H = Math.round((W * v.videoHeight) / v.videoWidth)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(v, 0, 0, W, H)
  const d = x.getImageData(0, 0, W, H).data
  const col = new Array(W).fill(0)
  const row = new Array(H).fill(0)
  for (let y = 0; y < H; y++) {
    for (let i = 0; i < W; i++) {
      const k = (y * W + i) * 4
      if (d[k] + d[k + 1] + d[k + 2] > 60) {
        col[i]++
        row[y]++
      }
    }
  }
  const okCol = (i) => col[i] > H * 0.03
  const okRow = (y) => row[y] > W * 0.03
  let l = 0, r = W - 1, t = 0, b = H - 1
  while (l < W && !okCol(l)) l++
  while (r > l && !okCol(r)) r--
  while (t < H && !okRow(t)) t++
  while (b > t && !okRow(b)) b--
  if (r - l < W * 0.3 || b - t < H * 0.3) return null
  const adj = (n) => (n > 0.01 ? n + 0.006 : 0) // shave a hair off trimmed edges
  return { l: adj(l / W), r: adj((W - 1 - r) / W), t: adj(t / H), b: adj((H - 1 - b) / H) }
}

let ac
export function beep(freq = 880, dur = 0.12) {
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)()
    const o = ac.createOscillator()
    const g = ac.createGain()
    o.frequency.value = freq
    g.gain.setValueAtTime(0.25, ac.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur)
    o.connect(g).connect(ac.destination)
    o.start()
    o.stop(ac.currentTime + dur)
  } catch {}
}
