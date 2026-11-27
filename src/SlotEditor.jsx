import { useRef, useState } from 'react'
import { SIZES } from './lib/templates'

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const checker = {
  backgroundImage: 'conic-gradient(#2a2a32 25%, #1a1a20 0 50%, #2a2a32 0 75%, #1a1a20 0)',
  backgroundSize: '24px 24px',
}

export default function SlotEditor({ draft, onSave, onCancel }) {
  const box = useRef(null)
  const start = useRef(null)
  const [d, setD] = useState(draft)
  const [sel, setSel] = useState(null)

  const set = (i, patch) => setD((v) => ({ ...v, slots: v.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))

  const handlers = (i, mode) => ({
    onPointerDown: (e) => {
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      setSel(i)
      start.current = { mode, sx: e.clientX, sy: e.clientY, s0: d.slots[i], k: d.w / box.current.getBoundingClientRect().width }
    },
    onPointerMove: (e) => {
      const g = start.current
      if (!g) return
      const dx = (e.clientX - g.sx) * g.k
      const dy = (e.clientY - g.sy) * g.k
      if (g.mode === 'move') set(i, { x: clamp(g.s0.x + dx, 0, d.w - g.s0.w), y: clamp(g.s0.y + dy, 0, d.h - g.s0.h) })
      else set(i, { w: clamp(g.s0.w + dx, 40, d.w - g.s0.x), h: clamp(g.s0.h + dy, 40, d.h - g.s0.y) })
    },
    onPointerUp: () => (start.current = null),
  })

  const addSlot = () => {
    setD((v) => ({ ...v, slots: [...v.slots, { x: v.w * 0.3, y: v.h * 0.3, w: v.w * 0.4, h: v.h * 0.25 }] }))
    setSel(d.slots.length)
  }
  const remove = () => {
    if (sel == null) return
    setD((v) => ({ ...v, slots: v.slots.filter((_, j) => j !== sel) }))
    setSel(null)
  }
  const save = () =>
    onSave({ ...d, slots: d.slots.map((s) => ({ x: Math.round(s.x), y: Math.round(s.y), w: Math.round(s.w), h: Math.round(s.h) })) })

  return (
    <div className="fixed inset-0 z-50 flex bg-ink">
      <section className="flex flex-1 items-center justify-center p-6">
        <div
          ref={box}
          className="relative"
          style={{ ...checker, aspectRatio: `${d.w}/${d.h}`, width: `min(100%, ${78 * (d.w / d.h)}vh)` }}
        >
          <img src={d.url} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
          {d.slots.map((s, i) => (
            <div
              key={i}
              {...handlers(i, 'move')}
              className={`absolute cursor-move border-2 bg-bulb/25 ${sel === i ? 'border-curtain' : 'border-bulb'}`}
              style={{ left: `${(s.x / d.w) * 100}%`, top: `${(s.y / d.h) * 100}%`, width: `${(s.w / d.w) * 100}%`, height: `${(s.h / d.h) * 100}%`, touchAction: 'none' }}
            >
              <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-sm">{i + 1}</span>
              <span {...handlers(i, 'resize')} className="absolute bottom-0 right-0 h-5 w-5 cursor-nwse-resize bg-curtain" />
            </div>
          ))}
        </div>
      </section>
      <aside className="flex w-80 flex-col gap-4 bg-panel p-5">
        <p className="text-sm text-white/70">
          {d.slots.length} photo slot{d.slots.length === 1 ? '' : 's'}. Drag a box to move it, drag the red corner to resize. Numbers are the shot order.
        </p>
        <label className="flex flex-col gap-1 text-sm text-white/70">
          Template name
          <input className="rounded-lg bg-ink px-3 py-2 text-white" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/70">
          Print size
          <select className="rounded-lg bg-ink px-3 py-2 text-white" value={d.size} onChange={(e) => setD({ ...d, size: e.target.value })}>
            {SIZES.map(([s]) => (
              <option key={s} value={s}>{s.replace(' ', ' × ')}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={addSlot}>Add slot</button>
          <button className="btn" onClick={remove} disabled={sel == null}>Delete slot</button>
        </div>
        <div className="mt-auto grid grid-cols-2 gap-2">
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn btn-on disabled:opacity-40" disabled={!d.slots.length || !d.name.trim()} onClick={save}>Save template</button>
        </div>
      </aside>
    </div>
  )
}
