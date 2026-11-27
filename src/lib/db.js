const DB = 'photobooth'

const open = () =>
  new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2)
    r.onupgradeneeded = () => {
      const db = r.result
      for (const s of ['templates', 'photos']) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles')
    }
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })

export async function tx(store, mode, fn) {
  const db = await open()
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode)
    const req = fn(t.objectStore(store))
    t.oncomplete = () => res(req?.result)
    t.onerror = () => rej(t.error)
  })
}
