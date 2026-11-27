import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FILTERS, LAYOUTS, beep, detectCrop } from './lib/booth'
import Review from './Review'
import Templates from './Templates'
import Settings from './Settings'
import Gallery from './Gallery'
import { dslr } from './lib/dslr'
import { applyTheme, useSettings } from './lib/settings'
import { loadTemplates } from './lib/templates'

const RES = { 480: [640, 480], 720: [1280, 720], 1080: [1920, 1080] }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function App() {
  const video = useRef(null)
  const stream = useRef(null)
  const [devices, setDevices] = useState([])
  const [deviceId, setDeviceId] = useState('')
  const [mode, setMode] = useState('strip')
  const [filter, setFilter] = useState('Normal')
  const [phase, setPhase] = useState('idle') // idle | counting | review
  const [count, setCount] = useState(null)
  const [shot, setShot] = useState(0)
  const [flash, setFlash] = useState(false)
  const [frames, setFrames] = useState([])
  const [error, setError] = useState('')
  const [templates, setTemplates] = useState([])
  const [tpl, setTpl] = useState(null)
  const [showTpl, setShowTpl] = useState(false)
  const [settings, setSettings] = useSettings()
  useEffect(() => applyTheme(settings.colors), [settings.colors])
  const [showSettings, setShowSettings] = useState(false)
  const [showGallery, setShowGallery] = useState(false)
  const [caps, setCaps] = useState(null)
  const [cur, setCur] = useState(null)
  const live = useRef(null)
  const livePaused = useRef(false)
  const [dslrTry, setDslrTry] = useState(0)
  const dslrOn = settings.source === 'dslr'
  const [queue, setQueue] = useState([])
  const [job, setJob] = useState(null)
  const total = tpl ? tpl.slots.length : LAYOUTS[mode].shots

  useEffect(() => {
    loadTemplates().then(setTemplates).catch(() => {})
  }, [])

  const startCamera = useCallback(async (id, res) => {
    stream.current?.getTracks().forEach((t) => t.stop())
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: RES[res][0], height: RES[res][1], ...(id ? { deviceId: { exact: id } } : {}) },
        audio: false,
      })
      stream.current = s
      video.current.srcObject = s
      setError('')
      setCaps(s.getVideoTracks()[0].getCapabilities?.() || null)
      setCur(s.getVideoTracks()[0].getSettings?.() || null)
    } catch (e) {
      setError(e.message || 'Camera unavailable')
    }
    // list cameras even when the selected one failed, so another can be picked
    const all = await navigator.mediaDevices.enumerateDevices()
    setDevices(all.filter((d) => d.kind === 'videoinput'))
  }, [])

  useEffect(() => {
    if (dslrOn) {
      stream.current?.getTracks().forEach((t) => t.stop()) // release the camera for digiCamControl
      setError('')
      return
    }
    startCamera(deviceId, settings.resolution)
    return () => stream.current?.getTracks().forEach((t) => t.stop())
  }, [deviceId, settings.resolution, startCamera, dslrOn])

  // DSLR live view: poll digiCamControl's liveview.jpg onto a canvas.
  useEffect(() => {
    if (!dslrOn) return
    let stop = false
    let bad = 0
    dslr
      .liveOn()
      .then(() => {
        setError('')
        Object.entries(settings.dslrProps || {}).forEach(([k, v]) => v && dslr.propSet(k, v).catch(() => {}))
      })
      .catch(() => setError("Can't reach digiCamControl. Start it, turn on its web server (File > Settings > Webserver), connect the camera, then retry."))
    const loop = () => {
      if (stop) return
      if (livePaused.current) {
        setTimeout(loop, 150)
        return
      }
      const im = new Image()
      im.onload = () => {
        const c = live.current
        if (c) {
          if (c.width !== im.naturalWidth) {
            c.width = im.naturalWidth
            c.height = im.naturalHeight
          }
          c.getContext('2d').drawImage(im, 0, 0)
        }
        bad = 0
        setTimeout(loop, 30)
      }
      im.onerror = () => {
        if (++bad % 3 === 0) dslr.liveOn().catch(() => {}) // live view dropped: ask for it again
        setTimeout(loop, 700)
      }
      im.src = `/dcc/liveview.jpg?${Date.now()}`
    }
    loop()
    return () => {
      stop = true
      dslr.liveOff().catch(() => {})
    }
  }, [dslrOn, dslrTry])

  const detectNow = () => {
    const c = video.current?.videoWidth && detectCrop(video.current)
    if (c) setSettings((s) => ({ ...s, crop: c }))
  }

  // After the camera starts, find the black bars once (retries while the feed warms up).
  useEffect(() => {
    if (!settings.autoCrop || error || dslrOn) return
    let tries = 0
    const t = setInterval(() => {
      const c = video.current?.videoWidth ? detectCrop(video.current) : null
      if (c) {
        setSettings((s) => ({ ...s, crop: c }))
        clearInterval(t)
      } else if (++tries > 8) clearInterval(t)
    }, 700)
    return () => clearInterval(t)
  }, [deviceId, settings.resolution, settings.autoCrop, error])

  // A camera plugged in (or a webcam utility started) after the page loaded shows up without a reload.
  useEffect(() => {
    const refresh = () => phase === 'idle' && !dslrOn && startCamera(deviceId, settings.resolution)
    navigator.mediaDevices.addEventListener('devicechange', refresh)
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh)
  }, [phase, deviceId, settings.resolution, startCamera, dslrOn])

  // Copy the current frame, mirrored so it matches the preview.
  // Copy the cropped region of the current frame, mirrored to match the preview.
  const grab = () => {
    const v = video.current
    const { l, t, r, b } = settings.crop
    const sw = v.videoWidth * (1 - l - r)
    const sh = v.videoHeight * (1 - t - b)
    const c = document.createElement('canvas')
    c.width = Math.round(sw)
    c.height = Math.round(sh)
    const x = c.getContext('2d')
    if (settings.mirror) {
      x.translate(c.width, 0)
      x.scale(-1, 1)
    }
    x.drawImage(v, l * v.videoWidth, t * v.videoHeight, sw, sh, 0, 0, c.width, c.height)
    return c
  }

  // Real shutter through digiCamControl, so the camera's own flash fires.
  const shootDslr = async () => {
    livePaused.current = true
    await sleep(200) // let an in-flight live view request finish
    try {
      if (settings.dslrPauseLive) await dslr.liveOff().catch(() => {})
      const f = await dslr.capture({ af: settings.dslrAf, mirror: settings.mirror })
      setCount(null)
      return f
    } finally {
      if (settings.dslrPauseLive) {
        await dslr.liveOn().catch(() => {})
        await sleep(1200) // live view needs a moment to restart
      } else {
        await sleep(settings.shotGap * 1000)
      }
      livePaused.current = false
    }
  }

  // One countdown + capture. Returns the captured canvas.
  const shoot = async () => {
    if (dslrOn && settings.dslrAf) dslr.focus().catch(() => {}) // focus in live view while the countdown runs
    for (let n = settings.countdownFrom; n >= 1; n--) {
      setCount(String(n))
      if (settings.sound) beep()
      await sleep(1000)
    }
    setCount('SMILE!')
    if (settings.sound) beep(1320, 0.25)
    if (dslrOn) return shootDslr()
    const track = stream.current?.getVideoTracks()[0]
    const torch = settings.torchFlash && track?.getCapabilities?.().torch
    if (torch) await track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {})
    await sleep(700)
    const lit = settings.flash && settings.flashBefore
    if (lit) {
      setFlash(true)
      await sleep(150)
    }
    const f = grab()
    if (torch) track.applyConstraints({ advanced: [{ torch: !!settings.hw.torch }] }).catch(() => {})
    setCount(null)
    if (settings.flash) {
      if (!lit) setFlash(true)
      setTimeout(() => setFlash(false), settings.flashMs)
    }
    await sleep(settings.shotGap * 1000)
    return f
  }

  const run = useCallback(async () => {
    if (phase !== 'idle' || error) return
    setPhase('counting')
    const shots = []
    try {
      for (let i = 0; i < total; i++) {
        setShot(i + 1)
        shots.push(await shoot())
      }
    } catch (e) {
      setCount(null)
      setPhase('idle')
      setError(e.message || 'Capture failed')
      return
    }
    setFrames(shots)
    setPhase('review')
  }, [phase, total, error, settings])

  const retakeSlot = async (i) => {
    setPhase('retake')
    setShot(i + 1)
    try {
      const f = await shoot()
      setFrames((fr) => fr.map((x, j) => (j === i ? f : x)))
    } catch (e) {
      setCount(null)
      alert(e.message || 'Capture failed')
    }
    setPhase('review')
  }
  const queueOnly = (src, size, copies) => setQueue((q) => [...q, { id: crypto.randomUUID(), src, size, copies }])
  // Prints a frame that touches all four edges, to check the printer's size and borderless settings.
  const testPrint = () => {
    const c = document.createElement('canvas')
    c.width = 1800
    c.height = 1200
    const x = c.getContext('2d')
    x.fillStyle = '#fff'
    x.fillRect(0, 0, 1800, 1200)
    x.strokeStyle = '#e63946'
    x.lineWidth = 24
    x.strokeRect(12, 12, 1776, 1176)
    x.strokeStyle = '#999'
    x.lineWidth = 3
    x.beginPath()
    x.moveTo(0, 0)
    x.lineTo(1800, 1200)
    x.moveTo(1800, 0)
    x.lineTo(0, 1200)
    x.stroke()
    x.fillStyle = '#111'
    x.textAlign = 'center'
    x.font = '700 90px system-ui, sans-serif'
    x.fillText('Test print 6 × 4 in', 900, 560)
    x.font = '400 54px system-ui, sans-serif'
    x.fillText('The red frame should touch all four edges', 900, 660)
    queueOnly(c.toDataURL('image/png'), '6in 4in', 1)
  }
  const deleteSlot = (i) => setFrames((fr) => fr.map((x, j) => (j === i ? null : x)))
  const enqueuePrint = (src, size, copies) => {
    setQueue((q) => [...q, { id: crypto.randomUUID(), src, size, copies }])
    setFrames([])
    setPhase('idle')
  }

  // Print queue: one job at a time. afterprint fires when the dialog closes or kiosk printing finishes.
  useEffect(() => {
    if (job || !queue.length) return
    setJob(queue[0])
    setQueue((q) => q.slice(1))
  }, [queue, job])
  useEffect(() => {
    if (!job) return
    const done = () => setJob(null)
    window.addEventListener('afterprint', done, { once: true })
    const t = setTimeout(async () => {
      // make sure the images are decoded before the print dialog opens
      await Promise.all([...document.querySelectorAll('#print-area img')].map((i) => i.decode().catch(() => {})))
      window.print()
    }, 100)
    return () => {
      clearTimeout(t)
      window.removeEventListener('afterprint', done)
    }
  }, [job])

  // Hardware camera controls (brightness, zoom...) when the webcam supports them.
  useEffect(() => {
    const track = stream.current?.getVideoTracks()[0]
    if (!track || !caps) return
    const one = Object.fromEntries(Object.entries(settings.hw).filter(([k]) => caps[k]))
    if (Object.keys(one).length) track.applyConstraints({ advanced: [one] }).catch(() => {})
  }, [caps, settings.hw])

  const toggleFullscreen = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()

  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || phase !== 'idle') return
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        e.target.blur?.()
        run()
      } else if (e.key.toLowerCase() === 'f') toggleFullscreen()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, run])

  // Zoom the preview onto the cropped region so it fills the box.
  const { l: cl, r: cr, t: ct, b: cb } = settings.crop
  const cw = 1 - cl - cr
  const ch = 1 - ct - cb
  const cx = cl + cw / 2
  const cy = ct + ch / 2
  const cropStyle = {
    transformOrigin: `${cx * 100}% ${cy * 100}%`,
    transform: `translate(${(0.5 - cx) * 100}%, ${(0.5 - cy) * 100}%) scale(${Math.max(1 / cw, 1 / ch)})`,
  }

  return (
    <div className="h-full flex flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight">
          Photo<span className="text-bulb">booth</span>
        </h1>
        <div className="flex items-center gap-2">
          {devices.length > 1 && !dslrOn && (
            <select
              aria-label="Camera"
              className="btn"
              value={deviceId || devices[0]?.deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              disabled={phase !== 'idle'}
            >
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          )}
          {(queue.length > 0 || job) && (
            <button className="btn btn-on" title="Clear the print queue" onClick={() => { setQueue([]); setJob(null) }}>
              Print queue: {queue.length + (job ? 1 : 0)} (clear)
            </button>
          )}
          <button className="btn" onClick={() => setShowGallery(true)}>
            Gallery
          </button>
          <button className="btn" onClick={() => setShowSettings(true)}>
            Settings
          </button>
          <button className="btn" onClick={toggleFullscreen}>
            Fullscreen (F)
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex items-center justify-center">
        <div
          className="relative aspect-video overflow-hidden rounded-3xl bg-panel ring-4 ring-bulb/70"
          style={{ width: 'min(100%, calc((100vh - 15rem) * 16 / 9))' }}
        >
          <div className="absolute inset-0" style={{ transform: settings.mirror ? 'scaleX(-1)' : 'none' }}>
            <video ref={video} autoPlay playsInline muted className={`h-full w-full object-cover ${dslrOn ? 'hidden' : ''}`} style={{ ...cropStyle, filter: FILTERS[filter] }} />
            <canvas ref={live} className={`h-full w-full object-cover ${dslrOn ? '' : 'hidden'}`} style={{ filter: FILTERS[filter] }} />
          </div>
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center">
              <p className="text-curtain">Camera error: {error}</p>
              <p className="max-w-md text-sm text-white/60">
                {dslrOn
                  ? 'Check that the camera shows in digiCamControl, is set to save JPEG, and that its session folder exists, then retry.'
                  : "Pick a different camera above, make sure no other app (OBS, Zoom, the camera maker's webcam utility) is using it, then retry."}
              </p>
              <button className="btn btn-on" onClick={() => (dslrOn ? (setError(''), setDslrTry((n) => n + 1)) : startCamera(deviceId, settings.resolution))}>Retry</button>
            </div>
          )}
          {phase === 'counting' && (
            <p className="absolute left-4 top-4 rounded-full bg-black/60 px-3 py-1 text-sm">
              Photo {shot} of {total}
            </p>
          )}
          <AnimatePresence mode="wait">
            {count && (
              <motion.div
                key={count}
                className="absolute inset-0 grid place-items-center text-[14rem] font-extrabold leading-none text-bulb drop-shadow-[0_6px_30px_rgba(0,0,0,.7)]"
                initial={{ scale: 1.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.7, opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                <span className={count === 'SMILE!' ? 'text-8xl' : ''}>{count}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-4">
        <div className="flex gap-2">
          {Object.entries(LAYOUTS).map(([k, l]) => (
            <button key={k} className={`btn ${!tpl && mode === k ? 'btn-on' : ''}`} disabled={phase !== 'idle'} onClick={() => { setMode(k); setTpl(null) }}>
              {l.label}
            </button>
          ))}
        </div>
        <button className={`btn ${tpl ? 'btn-on' : ''}`} disabled={phase !== 'idle'} onClick={() => setShowTpl(true)}>
          {tpl ? `Template: ${tpl.name}` : 'Templates'}
        </button>
        <div className="flex flex-wrap gap-1.5">
          {Object.keys(FILTERS).map((f) => (
            <button key={f} className={`chip ${filter === f ? 'chip-on' : ''}`} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
        <button
          className="rounded-full bg-curtain px-10 py-4 text-xl font-extrabold shadow-lg transition hover:brightness-110 disabled:opacity-40"
          disabled={phase !== 'idle' || !!error}
          onClick={run}
        >
          Start (Space)
        </button>
      </footer>

      <motion.div
        className="pointer-events-none fixed inset-0 z-50"
        style={{ background: settings.flashColor }}
        initial={false}
        animate={{ opacity: flash ? settings.flashIntensity : 0 }}
        transition={{ duration: flash ? 0 : 0.25 }}
      />

      {showGallery && <Gallery onClose={() => setShowGallery(false)} onPrint={queueOnly} copies={settings.copies} />}

      {showSettings && <Settings settings={settings} setSettings={setSettings} caps={caps} current={cur} onDetect={detectNow} onTestPrint={testPrint} onClose={() => setShowSettings(false)} />}

      {job &&
        (() => {
          // 2x6 strips print two to a 4x6 sheet (cut in half) when enabled
          const two = job.size === '2in 6in' && settings.stripTwoUp
          return (
            <>
              <style>{`@page { size: ${two ? '4in 6in' : job.size}; margin: 0 }`}</style>
              <div id="print-area">
                {Array.from({ length: job.copies }, (_, i) =>
                  two ? (
                    <div key={i} className="sheet-2up">
                      <img src={job.src} alt="" />
                      <img src={job.src} alt="" />
                    </div>
                  ) : (
                    <img key={i} src={job.src} alt="" />
                  ),
                )}
              </div>
            </>
          )
        })()}

      {showTpl && (
        <Templates templates={templates} setTemplates={setTemplates} selected={tpl} onSelect={setTpl} onClose={() => setShowTpl(false)} />
      )}

      {(phase === 'review' || phase === 'retake') && (
        <Review
          frames={frames}
          mode={mode}
          template={tpl}
          templates={templates}
          settings={settings}
          hidden={phase === 'retake'}
          onDeleteSlot={deleteSlot}
          onRetakeSlot={retakeSlot}
          onPrint={enqueuePrint}
          initialFilter={filter}
          onRetake={() => {
            setFrames([])
            setPhase('idle')
          }}
        />
      )}
    </div>
  )
}
