import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { savePhoto } from './lib/gallery'
import { EMOJI_FONT, FILTERS, LAYOUTS, compose, getSlots } from './lib/booth'

const EMOJI = ['😀', '😎', '❤️', '⭐', '🎉', '🔥', '👑', '🕶️', '🎀', '🦄', '🌈', '💋']
const SWATCHES = ['#ffffff', '#111111', '#fbcfe8', '#bfdbfe', '#fde68a', '#bbf7d0']
const clamp = (n) => Math.min(1, Math.max(0, n))
const isLight = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 140
}

export default function Review({ frames, mode, template, templates, settings, hidden, onDeleteSlot, onRetakeSlot, onPrint, initialFilter, onRetake }) {
  const box = useRef(null)
  const lastSaved = useRef('')
  const [layout, setLayout] = useState(mode)
  const [tpl, setTpl] = useState(template)
  const [bg, setBg] = useState('#ffffff')
  const [text, setText] = useState('PHOTOBOOTH')
  const [border, setBorder] = useState(true)
  const [filter, setFilter] = useState(initialFilter)
  const [stickers, setStickers] = useState([])
  const [caption, setCaption] = useState('')
  const [printIn, setPrintIn] = useState(settings.autoPrint ? settings.printDelay : null)
  const [qr, setQr] = useState(null)

  const L = tpl ? { w: tpl.w, h: tpl.h, size: tpl.size } : LAYOUTS[layout]
  const swaps = tpl ? templates.filter((t) => t.slots.length === tpl.slots.length) : []
  const fg = isLight(bg) ? '#111111' : '#ffffff'
  const options = tpl ? [] : Object.keys(LAYOUTS).filter((k) => LAYOUTS[k].shots === frames.length)
  const base = useMemo(
    () => compose(frames, { layout, template: tpl, bg, fg, text, border, filter }).toDataURL('image/jpeg', 0.9),
    [frames, layout, tpl, bg, fg, text, border, filter],
  )
  const final = () => compose(frames, { layout, template: tpl, bg, fg, text, border, filter, stickers }).toDataURL('image/png')

  const complete = frames.every(Boolean)

  // Keep a copy in the gallery / chosen folder; skip if this exact image was already saved.
  const persist = async (src) => {
    if (lastSaved.current === src) return
    lastSaved.current = src
    try {
      await savePhoto({ blob: await (await fetch(src)).blob(), templateName: tpl ? tpl.name : LAYOUTS[layout].label, size: L.size })
    } catch {}
  }
  const slots = tpl ? tpl.slots : getSlots(layout)

  // Countdown before the job goes to the print queue. Cancel sets printIn back to null.
  useEffect(() => {
    if (printIn == null || hidden) return
    if (printIn <= 0) {
      const src = final()
      persist(src)
      onPrint(src, L.size, settings.copies)
      return
    }
    const t = setTimeout(() => setPrintIn(printIn - 1), 1000)
    return () => clearTimeout(t)
  }, [printIn, hidden])

  const add = (t, kind) =>
    setStickers((s) => [...s, { id: crypto.randomUUID(), t, kind, x: 0.5, y: 0.5, size: kind === 'text' ? 0.07 : 0.14 }])
  const move = (id, e) => {
    const r = box.current.getBoundingClientRect()
    setStickers((s) =>
      s.map((k) => (k.id === id ? { ...k, x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) } : k)),
    )
  }

  const download = () => {
    const a = document.createElement('a')
    const src = final()
    persist(src)
    a.href = src
    a.download = `photobooth-${Date.now()}.png`
    a.click()
  }
  const share = async () => {
    setQr({})
    try {
      const url = import.meta.env.VITE_UPLOAD_URL
      if (!url) throw new Error('Set VITE_UPLOAD_URL in .env to turn on QR sharing.')
      const blob = await (await fetch(final())).blob()
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: blob })
      const { url: link } = await res.json()
      setQr({ link })
    } catch (e) {
      setQr({ error: e.message })
    }
  }

  return (
    <div className={`fixed inset-0 z-40 flex bg-ink ${hidden ? 'invisible' : ''}`}>
      <section className="flex flex-1 items-center justify-center p-6">
        <div
          ref={box}
          className="relative select-none shadow-2xl"
          style={{ aspectRatio: `${L.w}/${L.h}`, width: `min(100%, ${78 * (L.w / L.h)}vh)`, containerType: 'inline-size' }}
        >
          <img src={base} alt="Your photos" className="h-full w-full" draggable={false} />
          {printIn == null &&
            slots.map((s, i) => (
              <div
                key={i}
                className={`pointer-events-none absolute flex p-1 ${frames[i] ? 'items-start justify-end' : 'items-center justify-center border-2 border-dashed border-bulb bg-black/60'}`}
                style={{ left: `${(s.x / L.w) * 100}%`, top: `${(s.y / L.h) * 100}%`, width: `${(s.w / L.w) * 100}%`, height: `${(s.h / L.h) * 100}%` }}
              >
                {frames[i] ? (
                  <button className="pointer-events-auto rounded-lg bg-curtain px-2 py-1 text-xs font-bold" onClick={() => onDeleteSlot(i)}>
                    Delete
                  </button>
                ) : (
                  <button className="pointer-events-auto rounded-lg bg-bulb px-3 py-2 text-sm font-bold text-black" onClick={() => onRetakeSlot(i)}>
                    Take photo {i + 1}
                  </button>
                )}
              </div>
            ))}
          {stickers.map((k) => (
            <span
              key={k.id}
              title="Drag to move, double-click to remove"
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => e.buttons && move(k.id, e)}
              onDoubleClick={() => setStickers((s) => s.filter((z) => z.id !== k.id))}
              className="absolute cursor-grab whitespace-nowrap leading-none"
              style={{
                left: `${k.x * 100}%`,
                top: `${k.y * 100}%`,
                transform: 'translate(-50%,-50%)',
                fontSize: `${k.size * 100}cqw`,
                fontFamily: EMOJI_FONT,
                fontWeight: k.kind === 'text' ? 700 : 400,
                color: '#fff',
                WebkitTextStroke: k.kind === 'text' ? `${k.size * 12}cqw #000` : 0,
                paintOrder: 'stroke fill',
                touchAction: 'none',
              }}
            >
              {k.t}
            </span>
          ))}
        </div>
      </section>

      {printIn != null && (
        <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-6 rounded-2xl bg-black/90 px-8 py-4 ring-2 ring-bulb">
          <span className="text-5xl font-extrabold text-bulb">{printIn}</span>
          <span className="text-lg">Printing soon…</span>
          <button className="btn btn-on" onClick={() => setPrintIn(null)}>Cancel</button>
        </div>
      )}

      <aside className="flex w-80 flex-col gap-5 overflow-y-auto bg-panel p-5">
        {options.length > 1 && (
          <div className="flex gap-2">
            {options.map((k) => (
              <button key={k} className={`btn flex-1 ${layout === k ? 'btn-on' : ''}`} onClick={() => setLayout(k)}>
                {LAYOUTS[k].label}
              </button>
            ))}
          </div>
        )}
        {swaps.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {swaps.map((t) => (
              <button key={t.id} className={`chip ${t.id === tpl.id ? 'chip-on' : ''}`} onClick={() => setTpl(t)}>
                {t.name}
              </button>
            ))}
          </div>
        )}
        {!tpl && (
          <>
        <label className="flex flex-col gap-1 text-sm text-white/70">
          Footer text
          <input className="rounded-lg bg-ink px-3 py-2 text-white" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="flex items-center gap-2">
          {SWATCHES.map((c) => (
            <button key={c} aria-label={`Background ${c}`} onClick={() => setBg(c)} className="h-7 w-7 rounded-full ring-2 ring-white/20" style={{ background: c }} />
          ))}
          <input type="color" aria-label="Custom background" value={bg} onChange={(e) => setBg(e.target.value)} className="h-7 w-9 bg-transparent" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={border} onChange={(e) => setBorder(e.target.checked)} /> Border
        </label>
          </>
        )}
        <div className="flex flex-wrap gap-1.5">
          {Object.keys(FILTERS).map((f) => (
            <button key={f} className={`chip ${filter === f ? 'chip-on' : ''}`} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
        <div>
          <p className="mb-2 text-sm text-white/70">Stickers (double-click one to remove it)</p>
          <div className="grid grid-cols-6 gap-1">
            {EMOJI.map((e) => (
              <button key={e} className="rounded-lg p-1 text-2xl hover:bg-white/10" onClick={() => add(e, 'emoji')}>
                {e}
              </button>
            ))}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (caption.trim()) add(caption.trim(), 'text')
              setCaption('')
            }}
          >
            <input className="min-w-0 flex-1 rounded-lg bg-ink px-3 py-2" placeholder="Add a caption" value={caption} onChange={(e) => setCaption(e.target.value)} />
            <button className="btn">Add</button>
          </form>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2">
          <button className="btn" onClick={onRetake}>Retake</button>
          <button className="btn disabled:opacity-40" disabled={!complete} onClick={download}>Download</button>
          <button className="btn btn-on disabled:opacity-40" disabled={!complete || printIn != null} onClick={() => setPrintIn(settings.printDelay)}>
            {printIn != null ? 'Printing…' : 'Print'}
          </button>
          <button className="btn disabled:opacity-40" disabled={!complete} onClick={share}>QR share</button>
        </div>
      </aside>

      {qr && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/70" onClick={() => setQr(null)}>
          <div className="w-72 rounded-2xl bg-white p-6 text-center text-black" onClick={(e) => e.stopPropagation()}>
            {qr.link ? (
              <>
                <QRCodeSVG value={qr.link} size={230} />
                <p className="mt-3 text-sm">Scan to save your photos</p>
              </>
            ) : (
              <p className="text-sm">{qr.error || 'Uploading…'}</p>
            )}
            <button className="mt-4 rounded-lg bg-black px-4 py-2 text-white" onClick={() => setQr(null)}>
              Close
            </button>
          </div>
        </div>
      )}

    </div>
  )
}
