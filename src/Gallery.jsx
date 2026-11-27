import { useEffect, useMemo, useRef, useState } from 'react'
import { deletePhoto, listPhotos } from './lib/gallery'

export default function Gallery({ onClose, onPrint, copies }) {
  const [items, setItems] = useState(null)
  const [big, setBig] = useState(null)
  const urls = useRef([])

  useEffect(() => {
    listPhotos()
      .then((list) =>
        setItems(
          list.map((p) => {
            const url = URL.createObjectURL(p.blob)
            urls.current.push(url)
            return { ...p, url }
          }),
        ),
      )
      .catch(() => setItems([]))
    return () => urls.current.forEach(URL.revokeObjectURL)
  }, [])

  const days = useMemo(() => {
    const m = new Map()
    ;(items || []).forEach((p) => m.set(p.day, [...(m.get(p.day) || []), p]))
    return [...m]
  }, [items])

  const remove = async (p) => {
    if (!confirm(`Remove ${p.name} from the gallery? A copy saved in your folder is not deleted.`)) return
    await deletePhoto(p.id)
    setItems((l) => l.filter((x) => x.id !== p.id))
  }
  // fresh blob URL so the queued job survives this modal closing
  const print = (p) => onPrint(URL.createObjectURL(p.blob), p.size, copies)
  const download = (p) => {
    const a = document.createElement('a')
    a.href = p.url
    a.download = p.name
    a.click()
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-6" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-5xl flex-col gap-4 rounded-2xl bg-panel p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">Gallery {items && <span className="text-white/50">({items.length})</span>}</h2>
          <button className="btn btn-on" onClick={onClose}>Close</button>
        </div>
        {items?.length === 0 && <p className="py-10 text-center text-white/60">Nothing saved yet. Photos are saved when they are printed or downloaded.</p>}
        <div className="flex flex-col gap-6 overflow-y-auto">
          {days.map(([day, list]) => (
            <section key={day}>
              <h3 className="mb-2 text-sm font-extrabold text-bulb">{day}</h3>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {list.map((p) => (
                  <div key={p.id} className="flex min-w-0 flex-col gap-2 rounded-xl bg-ink p-2">
                    <button className="flex h-48 items-center justify-center overflow-hidden rounded-lg bg-white/10" onClick={() => setBig(p)}>
                      <img src={p.url} alt={p.name} className="h-full w-full object-contain" />
                    </button>
                    <p className="truncate text-xs font-semibold" title={p.name}>{p.name}</p>
                    <p className="text-xs text-white/50">{p.disk ? 'Saved to folder' : 'Gallery only'}</p>
                    <div className="grid grid-cols-3 gap-1">
                      <button className="chip chip-on" onClick={() => print(p)}>Print</button>
                      <button className="chip" onClick={() => download(p)}>Save</button>
                      <button className="chip" onClick={() => remove(p)}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      {big && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-6" onClick={(e) => { e.stopPropagation(); setBig(null) }}>
          <img src={big.url} alt={big.name} className="max-h-full max-w-full" />
        </div>
      )}
    </div>
  )
}
