// Real DSLR control through digiCamControl's web server (Windows). Requests go through the /dcc proxy in vite.config.js.
const BASE = '/dcc'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Small request log, shown in Settings so failures can be diagnosed.
export const dslrLog = []
const listeners = new Set()
export const onDslrLog = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const note = (line) => {
  dslrLog.push(`${new Date().toLocaleTimeString()} ${line}`)
  if (dslrLog.length > 40) dslrLog.shift()
  listeners.forEach((f) => f())
}

async function text(path) {
  let r
  try {
    r = await fetch(`${BASE}${path}`)
  } catch (e) {
    note(`${path} -> network error`)
    throw e
  }
  const body = (await r.text().catch(() => '')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (!r.ok) {
    note(`${path} -> ${r.status} ${body.slice(0, 120)}`)
    throw new Error(`digiCamControl error ${r.status} on ${path.slice(0, 50)}${body ? `: ${body.slice(0, 160)}` : ''}`)
  }
  if (!path.includes('lastcaptured')) note(`${path} -> ${body.slice(0, 120) || 'OK'}`)
  return body
}
const slc = (cmd, p1 = '', p2 = '') => text(`/?slc=${cmd}&param1=${encodeURIComponent(p1)}&param2=${encodeURIComponent(p2)}`)
const parseList = (t) =>
  t
    .replace(/[[\]"']/g, '')
    .split(/[\r\n,;]+/)
    .map((x) => x.trim())
    .filter((x) => x && x.toLowerCase() !== 'ok')

async function fetchImage(name) {
  for (let i = 0; i < 12; i++) {
    const r = await fetch(`${BASE}/image/${encodeURIComponent(name)}`).catch(() => null)
    if (r?.ok) {
      const b = await r.blob()
      if (b.size > 1000) {
        note(`photo ${name} downloaded (${Math.round(b.size / 1024)} KB)`)
        return b
      }
    }
    await sleep(300)
  }
  note(`photo ${name} could not be downloaded`)
  throw new Error('Could not download the photo from digiCamControl. Set the camera to save JPEG.')
}

// Camera properties from the docs. A few installs use other names (iso / isonumber, aperture / fnumber), so try each.
const PROPS = {
  iso: ['camera.iso', 'camera.isonumber'],
  shutterspeed: ['camera.shutterspeed'],
  aperture: ['camera.aperture', 'camera.fnumber'],
  focusmode: ['camera.focusmode'],
  compressionsetting: ['camera.compressionsetting'],
  whitebalance: ['camera.whitebalance'],
}
const resolved = {}
async function propList(key) {
  for (const n of PROPS[key]) {
    try {
      const l = await slc('list', n).then(parseList)
      if (l.length) {
        resolved[key] = n
        return l
      }
    } catch {}
  }
  return []
}

export const dslr = {
  status: () => slc('list', 'cameras'), // serial numbers of connected cameras
  list: (prop) => slc('list', prop).then(parseList),
  get: (prop) => slc('get', prop),
  set: (prop, value) => slc('set', prop, value),
  propList,
  propGet: (key) => slc('get', resolved[key] || PROPS[key][0]),
  propSet: async (key, v) => {
    if (!resolved[key]) await propList(key)
    return slc('set', resolved[key] || PROPS[key][0], v)
  },
  liveOn: () => text('/?CMD=LiveViewWnd_Show'),
  liveOff: () => text('/?CMD=LiveViewWnd_Hide'),
  focus: () => slc('do', 'LiveView_Focus'), // autofocus while live view is running

  // Fires the real shutter (so the camera's own flash fires), waits for the file, returns a canvas.
  async capture({ af = true, mirror = true } = {}) {
    const base = (n) => n.split(/[\\/]/).pop()
    const before = base(await slc('get', 'lastcaptured').catch(() => ''))
    const waitNew = async (tries) => {
      for (let i = 0; i < tries; i++) {
        await sleep(200)
        const n = base(await slc('get', 'lastcaptured').catch(() => ''))
        if (n && n !== '-' && n !== before) return n
      }
      return ''
    }
    // digiCamControl sometimes answers an error even though the shot was taken, so check for a new file anyway
    let err = ''
    await slc(af ? 'capture' : 'CaptureNoAf').catch((e) => (err = e.message))
    let name = await waitNew(err ? 20 : 100)
    if (!name && af) {
      // autofocus may have failed (dark room): try once without it
      err = ''
      await slc('CaptureNoAf').catch((e) => (err = e.message))
      name = await waitNew(err ? 20 : 100)
    }
    if (!name) throw new Error(err || 'The camera did not return a photo. Check the camera and digiCamControl.')
    const bmp = await createImageBitmap(await fetchImage(name))
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k)
    c.height = Math.round(bmp.height * k)
    const x = c.getContext('2d')
    if (mirror) {
      x.translate(c.width, 0)
      x.scale(-1, 1)
    }
    x.drawImage(bmp, 0, 0, c.width, c.height)
    return c
  },
}
