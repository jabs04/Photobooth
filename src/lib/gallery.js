import { tx } from './db'

const p = (n) => String(n).padStart(2, '0')
const stamp = (d) => ({
  day: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
  time: `${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`,
})
const safe = (s) => s.replace(/×/g, 'x').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '-') || 'photo'

// Folder access uses the File System Access API (Chrome/Edge). ask=true must come from a click.
export async function getFolder(ask = false) {
  const h = await tx('handles', 'readonly', (s) => s.get('root'))
  if (!h) return null
  let perm = await h.queryPermission({ mode: 'readwrite' })
  if (perm !== 'granted' && ask) perm = await h.requestPermission({ mode: 'readwrite' })
  return perm === 'granted' ? h : null
}

export async function pickFolder() {
  const h = await window.showDirectoryPicker({ mode: 'readwrite' })
  await tx('handles', 'readwrite', (s) => s.put(h, 'root'))
}

export async function folderStatus() {
  const supported = 'showDirectoryPicker' in window
  try {
    const h = await tx('handles', 'readonly', (s) => s.get('root'))
    if (!h) return { supported, name: null, granted: false }
    return { supported, name: h.name, granted: (await h.queryPermission({ mode: 'readwrite' })) === 'granted' }
  } catch {
    return { supported, name: null, granted: false }
  }
}

// Keeps a copy in the gallery (IndexedDB) and, when a folder is connected,
// writes <folder>/<YYYY-MM-DD>/<Template-Name>_<YYYY-MM-DD>_<HH-MM-SS>.png
export async function savePhoto({ blob, templateName, size }) {
  const now = new Date()
  const { day, time } = stamp(now)
  const name = `${safe(templateName)}_${day}_${time}.png`
  let disk = false
  try {
    const root = await getFolder()
    if (root) {
      const dir = await root.getDirectoryHandle(day, { create: true })
      const w = await (await dir.getFileHandle(name, { create: true })).createWritable()
      await w.write(blob)
      await w.close()
      disk = true
    }
  } catch {}
  await tx('photos', 'readwrite', (s) =>
    s.put({ id: crypto.randomUUID(), name, day, createdAt: now.getTime(), templateName, size, blob, disk }),
  )
}

export async function listPhotos() {
  const all = (await tx('photos', 'readonly', (s) => s.getAll())) || []
  return all.sort((a, b) => b.createdAt - a.createdAt)
}
export const deletePhoto = (id) => tx('photos', 'readwrite', (s) => s.delete(id))
