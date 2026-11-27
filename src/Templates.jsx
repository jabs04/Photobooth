import { useRef, useState } from 'react'
import { closestSize, deleteTemplate, detectSlots, hydrate, saveTemplate } from './lib/templates'
import SlotEditor from './SlotEditor'

export default function Templates({ templates, setTemplates, selected, onSelect, onClose }) {
  const input = useRef(null)
  const [draft, setDraft] = useState(null)

  const pick = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch {
      alert('That file could not be read as an image. Use a PNG or WebP with transparent slots.')
      return
    }
    const w = img.naturalWidth
    const h = img.naturalHeight
    setDraft({ file, url, name: file.name.replace(/\.[^.]+$/, ''), w, h, slots: detectSlots(img), size: closestSize(w, h) })
  }

  const save = async (d) => {
    const meta = { id: d.id || crypto.randomUUID(), name: d.name.trim(), blob: d.file, w: d.w, h: d.h, slots: d.slots, size: d.size }
    await saveTemplate(meta)
    const t = await hydrate(meta)
    setTemplates((ts) => (ts.some((x) => x.id === t.id) ? ts.map((x) => (x.id === t.id ? t : x)) : [...ts, t]))
    if (selected?.id === t.id) onSelect(t)
    setDraft(null)
  }

  const remove = async (t) => {
    await deleteTemplate(t.id)
    setTemplates((ts) => ts.filter((x) => x.id !== t.id))
    if (selected?.id === t.id) onSelect(null)
  }

  if (draft) return <SlotEditor draft={draft} onSave={save} onCancel={() => setDraft(null)} />

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-6" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-4xl flex-col gap-4 rounded-2xl bg-panel p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">Templates</h2>
          <div className="flex gap-2">
            <button className="btn btn-on" onClick={() => input.current.click()}>Upload template</button>
            <button className="btn" onClick={onClose}>Close</button>
          </div>
        </div>
        <input ref={input} type="file" accept="image/png,image/webp" hidden onChange={pick} />
        {templates.length === 0 && (
          <p className="py-10 text-center text-white/60">
            No templates yet. Upload a PNG or WebP with transparent holes where the photos go.
          </p>
        )}
        <div className="grid grid-cols-2 gap-4 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
          {templates.map((t) => (
            <div key={t.id} className={`flex flex-col gap-2 rounded-xl bg-ink p-2 ${selected?.id === t.id ? 'ring-2 ring-bulb' : ''}`}>
              <div className="flex h-44 items-center justify-center overflow-hidden rounded-lg bg-white/10">
                <img src={t.url} alt={t.name} className="h-full w-full object-contain" />
              </div>
              <p className="truncate text-sm font-semibold">{t.name}</p>
              <p className="text-xs text-white/60">{t.slots.length} photos, {t.size.replace(' ', ' × ')}</p>
              <div className="grid grid-cols-3 gap-1">
                <button className="chip chip-on" onClick={() => { onSelect(t); onClose() }}>Use</button>
                <button className="chip" onClick={() => setDraft({ ...t, file: t.blob })}>Slots</button>
                <button className="chip" onClick={() => remove(t)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
