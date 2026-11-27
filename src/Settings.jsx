import { useEffect, useState } from 'react'
import { DEFAULTS, THEMES } from './lib/settings'
import { folderStatus, getFolder, pickFolder } from './lib/gallery'
import { dslr, dslrLog, onDslrLog } from './lib/dslr'

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

// Controls the browser can read from the camera (shown only when the camera reports them)
const NUM = [
  ['iso', 'ISO'],
  ['exposureCompensation', 'Exposure compensation'],
  ['exposureTime', 'Shutter (exposure time)'],
  ['colorTemperature', 'White balance (K)'],
  ['focusDistance', 'Focus distance'],
  ['brightness', 'Brightness'],
  ['contrast', 'Contrast'],
  ['saturation', 'Saturation'],
  ['sharpness', 'Sharpness'],
  ['zoom', 'Zoom'],
]
const MODES = [
  ['exposureMode', 'Auto exposure'],
  ['whiteBalanceMode', 'Auto white balance'],
  ['focusMode', 'Auto focus'],
]
// moving these sliders switches the matching mode to manual
const MODE_OF = { iso: 'exposureMode', exposureTime: 'exposureMode', colorTemperature: 'whiteBalanceMode', focusDistance: 'focusMode' }

// camera settings read from the DSLR through digiCamControl
const PROP_ROWS = [
  ['iso', 'ISO'],
  ['shutterspeed', 'Shutter speed'],
  ['aperture', 'Aperture'],
  ['focusmode', 'Focus mode'],
  ['compressionsetting', 'Image quality'],
  ['whitebalance', 'White balance'],
]

const KIOSK_CMD = '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing http://localhost:5173'

const Section = ({ title, children }) => (
  <section className="flex min-w-0 flex-col gap-3 rounded-xl bg-ink/60 p-4">
    <h3 className="text-sm font-extrabold uppercase tracking-wide text-bulb">{title}</h3>
    {children}
  </section>
)
const Row = ({ label, hint, children }) => (
  <label className="flex items-center justify-between gap-4 text-sm">
    <span>
      {label}
      {hint && <span className="block text-xs text-white/50">{hint}</span>}
    </span>
    {children}
  </label>
)
const Field = ({ label, hint, children }) => (
  <label className="flex min-w-0 flex-col gap-1 text-sm">
    <span>
      {label}
      {hint && <span className="ml-2 text-xs text-white/50">{hint}</span>}
    </span>
    {children}
  </label>
)
const Num = ({ value, min, max, onChange }) => (
  <input
    type="number"
    min={min}
    max={max}
    value={value}
    onChange={(e) => onChange(clamp(Number(e.target.value) || 0, min, max))}
    className="w-20 rounded-lg bg-ink px-2 py-1 text-right"
  />
)
const Toggle = ({ checked, onChange }) => (
  <input type="checkbox" className="h-5 w-5 accent-bulb" checked={checked} onChange={(e) => onChange(e.target.checked)} />
)
const Color = ({ value, onChange }) => (
  <input type="color" className="h-8 w-12 bg-transparent" value={value} onChange={(e) => onChange(e.target.value)} />
)

export default function Settings({ settings: s, setSettings, caps, current, onDetect, onTestPrint, onClose }) {
  const [folder, setFolder] = useState(null)
  useEffect(() => {
    folderStatus().then(setFolder)
  }, [])
  const choose = async () => {
    try {
      await pickFolder()
    } catch {
      return
    }
    setFolder(await folderStatus())
  }
  const reconnect = async () => {
    await getFolder(true)
    setFolder(await folderStatus())
  }
  const up = (patch) => setSettings((v) => ({ ...v, ...patch }))
  const hwUp = (patch) => setSettings((v) => ({ ...v, hw: { ...v.hw, ...patch } }))

  const [info, setInfo] = useState(null)
  const [msg, setMsg] = useState('')
  const [, tick] = useState(0)
  useEffect(() => onDslrLog(() => tick((n) => n + 1)), [])
  const detect = async () => {
    setMsg('Checking…')
    let cams
    try {
      cams = await dslr.status()
    } catch (e) {
      setMsg(`Can't reach digiCamControl: ${e.message}`)
      return
    }
    const props = {}
    for (const [k] of PROP_ROWS) {
      const list = await dslr.propList(k).catch(() => [])
      if (list.length) props[k] = { list, cur: await dslr.propGet(k).catch(() => '') }
    }
    setInfo({ props })
    setMsg(
      cams.trim()
        ? `Camera connected: ${cams.replace(/\s+/g, ' ').slice(0, 60)}`
        : 'digiCamControl is running but sees no camera. Connect it and switch it on.',
    )
  }
  useEffect(() => {
    if (s.source === 'dslr') detect()
  }, [s.source])
  const setProp = (k, label, v) => {
    up({ dslrProps: { ...s.dslrProps, [k]: v } })
    if (v) {
      dslr
        .propSet(k, v)
        .then((r) => setMsg(`${label} ${v}: ${r || 'OK'}`))
        .catch((e) => setMsg(`Could not set ${label}: ${e.message}`))
    }
  }

  const numKeys = NUM.filter(([k]) => caps?.[k]?.max !== undefined)
  const modeKeys = MODES.filter(([k]) => Array.isArray(caps?.[k]) && caps[k].includes('manual') && caps[k].includes('continuous'))

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-6" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-6xl flex-col gap-5 overflow-y-auto overflow-x-hidden rounded-2xl bg-panel p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">Settings</h2>
          <div className="flex gap-2">
            <button className="btn" onClick={() => setSettings(DEFAULTS)}>Reset all</button>
            <button className="btn btn-on" onClick={onClose}>Done</button>
          </div>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-5">
            <Section title="Camera">
              <Row label="Resolution">
                <select className="rounded-lg bg-ink px-3 py-1.5" value={s.resolution} onChange={(e) => up({ resolution: e.target.value })}>
                  <option value="480">640 × 480</option>
                  <option value="720">1280 × 720</option>
                  <option value="1080">1920 × 1080</option>
                </select>
              </Row>
              <Row label="Mirror preview and photos"><Toggle checked={s.mirror} onChange={(v) => up({ mirror: v })} /></Row>
              <Row label="Auto-trim black bars" hint="Camera utilities often add black borders">
                <Toggle checked={s.autoCrop} onChange={(v) => up({ autoCrop: v })} />
              </Row>
              {[['l', 'Trim left'], ['r', 'Trim right'], ['t', 'Trim top'], ['b', 'Trim bottom']].map(([k, label]) => (
                <Row key={k} label={`${label} (${Math.round(s.crop[k] * 100)}%)`}>
                  <input
                    type="range"
                    className="w-40 accent-bulb"
                    min={0}
                    max={0.45}
                    step={0.005}
                    value={s.crop[k]}
                    onChange={(e) => up({ autoCrop: false, crop: { ...s.crop, [k]: Number(e.target.value) } })}
                  />
                </Row>
              ))}
              <div className="flex gap-2">
                <button type="button" className="chip" onClick={onDetect}>Detect now</button>
                <button type="button" className="chip" onClick={() => up({ crop: DEFAULTS.crop })}>Reset trim</button>
              </div>
            </Section>
            <Section title="DSLR control (digiCamControl)">
              <Row label="Camera source">
                <select className="rounded-lg bg-ink px-3 py-1.5" value={s.source} onChange={(e) => up({ source: e.target.value })}>
                  <option value="webcam">Webcam / virtual camera</option>
                  <option value="dslr">DSLR via digiCamControl</option>
                </select>
              </Row>
              {s.source === 'dslr' && (
                <>
                  {PROP_ROWS.filter(([k]) => info?.props?.[k]).map(([k, label]) => (
                    <Field key={k} label={label} hint={info.props[k].cur && !/unknow/i.test(info.props[k].cur) ? `now: ${info.props[k].cur}` : undefined}>
                      <select className="w-full min-w-0 truncate rounded-lg bg-ink px-3 py-1.5" value={s.dslrProps[k] || ''} onChange={(e) => setProp(k, label, e.target.value)}>
                        <option value="">Keep camera setting</option>
                        {info.props[k].list.map((v) => (
                          <option key={v} value={v}>{v}</option>
                        ))}
                      </select>
                    </Field>
                  ))}
                  <Row label="Autofocus on capture"><Toggle checked={s.dslrAf} onChange={(v) => up({ dslrAf: v })} /></Row>
                  <Row label="Pause live view during the shot" hint="Needed for the built-in flash on most DSLRs">
                    <Toggle checked={s.dslrPauseLive} onChange={(v) => up({ dslrPauseLive: v })} />
                  </Row>
                  <div className="flex flex-col items-start gap-2">
                    <button type="button" className="chip whitespace-nowrap" onClick={detect}>Detect camera</button>
                    <span className="text-xs text-white/60">{msg}</span>
                  </div>
                  <details className="text-xs text-white/60">
                    <summary className="cursor-pointer">Request log</summary>
                    <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-ink p-2">{dslrLog.join('\n') || 'No requests yet.'}</pre>
                  </details>
                </>
              )}
              <p className="text-xs text-white/50">
                Needs digiCamControl running with its web server on (port 5513). Close Nikon Webcam Utility, set the camera to JPEG, raise the pop-up flash and use P mode.
              </p>
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Section title="Countdown">
              <Row label="Count from (seconds)"><Num value={s.countdownFrom} min={1} max={10} onChange={(v) => up({ countdownFrom: v })} /></Row>
              <Row label="Pause between photos (seconds)"><Num value={s.shotGap} min={0} max={10} onChange={(v) => up({ shotGap: v })} /></Row>
              <Row label="Beep sounds"><Toggle checked={s.sound} onChange={(v) => up({ sound: v })} /></Row>
            </Section>
            <Section title="Camera controls (detected)">
              {modeKeys.map(([k, label]) => (
                <Row key={k} label={label}>
                  <Toggle checked={(s.hw[k] ?? 'continuous') === 'continuous'} onChange={(v) => hwUp({ [k]: v ? 'continuous' : 'manual' })} />
                </Row>
              ))}
              {numKeys.map(([k, label]) => {
                const mid = (caps[k].min + caps[k].max) / 2
                const val = s.hw[k] ?? current?.[k] ?? mid
                const mode = MODE_OF[k] && caps[MODE_OF[k]] ? { [MODE_OF[k]]: 'manual' } : {}
                return (
                  <Row key={k} label={label}>
                    <span className="flex items-center gap-2">
                      <input
                        type="range"
                        className="w-36 accent-bulb"
                        min={caps[k].min}
                        max={caps[k].max}
                        step={caps[k].step || 1}
                        value={val}
                        onChange={(e) => hwUp({ ...mode, [k]: Number(e.target.value) })}
                      />
                      <span className="w-12 text-right text-xs text-white/60">{Math.round(val * 100) / 100}</span>
                    </span>
                  </Row>
                )
              })}
              {caps?.torch && (
                <Row label="Camera light (torch) on"><Toggle checked={!!s.hw.torch} onChange={(v) => hwUp({ torch: v })} /></Row>
              )}
              {caps && !caps.iso && (
                <p className="text-xs text-white/50">
                  This camera doesn't report ISO or flash to the browser. A DSLR used through a webcam utility never does, so set ISO on the camera body.
                </p>
              )}
              {!caps && <p className="text-xs text-white/50">No camera connected.</p>}
            </Section>
            <Section title="Printing">
              <Row label="Auto print after each session" hint="Starts the print countdown right after the photos">
                <Toggle checked={s.autoPrint} onChange={(v) => up({ autoPrint: v })} />
              </Row>
              <Row label="Countdown before printing (s)" hint="Guests can cancel and retake">
                <Num value={s.printDelay} min={0} max={60} onChange={(v) => up({ printDelay: v })} />
              </Row>
              <Row label="Copies"><Num value={s.copies} min={1} max={10} onChange={(v) => up({ copies: v })} /></Row>
              <Row label="Photostrips: 2 per 4×6 sheet" hint="Two strips side by side, cut the sheet in half">
                <Toggle checked={s.stripTwoUp} onChange={(v) => up({ stripTwoUp: v })} />
              </Row>
              <details className="rounded-lg bg-ink/70 p-3 text-xs text-white/70" open>
                <summary className="cursor-pointer text-sm font-semibold text-white">Printer setup (do this once)</summary>
                <p className="mt-2">The browser can't read or change printer properties, so set them once in Windows and they apply to every print:</p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>Document size: <b>10 × 15 cm (4 × 6 in)</b></li>
                  <li>Orientation: <b>Landscape</b> for single and 2×2. Strips switch to portrait themselves.</li>
                  <li><b>Borderless</b>: on</li>
                  <li>Paper type: your photo paper. Quality: High.</li>
                  <li>Copies: <b>1</b>. Use the Copies setting above instead.</li>
                </ul>
                <p className="mt-2">
                  Windows <b>Settings &gt; Bluetooth &amp; devices &gt; Printers &amp; scanners &gt; your printer &gt; Printing preferences</b>. Change them there and click OK. Changes made
                  inside the print dialog only last for that one print.
                </p>
                <p className="mt-2">To skip the print dialog, close every Chrome window and start Chrome with <code>--kiosk-printing</code>. It prints to the default printer:</p>
                <code className="mt-1 block break-all rounded bg-ink p-2">{KIOSK_CMD}</code>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="chip" onClick={() => navigator.clipboard?.writeText(KIOSK_CMD)}>Copy command</button>
                  <button type="button" className="chip" onClick={onTestPrint}>Print test page</button>
                </div>
              </details>
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Section title="Flash">
              <Row label="Screen flash"><Toggle checked={s.flash} onChange={(v) => up({ flash: v })} /></Row>
              <Row label="Light the subject first" hint="Flash fires just before the photo, as a fill light">
                <Toggle checked={s.flashBefore} onChange={(v) => up({ flashBefore: v })} />
              </Row>
              <Row label="Flash color"><Color value={s.flashColor} onChange={(v) => up({ flashColor: v })} /></Row>
              <Row label={`Brightness (${Math.round(s.flashIntensity * 100)}%)`}>
                <input type="range" className="w-40 accent-bulb" min={0.3} max={1} step={0.05} value={s.flashIntensity} onChange={(e) => up({ flashIntensity: Number(e.target.value) })} />
              </Row>
              <Row label="Duration (ms)"><Num value={s.flashMs} min={50} max={1500} onChange={(v) => up({ flashMs: v })} /></Row>
              {caps?.torch && (
                <Row label="Use camera torch as flash"><Toggle checked={s.torchFlash} onChange={(v) => up({ torchFlash: v })} /></Row>
              )}
              <p className="text-xs text-white/50">With a webcam feed the camera's own flash can't fire. In DSLR mode the real flash fires with every shot (raise the pop-up flash) and the screen flash is skipped.</p>
            </Section>
            <Section title="Colors">
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(THEMES).map(([name, c]) => (
                  <button key={name} type="button" className="chip ring-1 ring-white/20" style={{ background: c.bg, color: c.accent }} onClick={() => up({ colors: c })}>
                    {name}
                  </button>
                ))}
              </div>
              {[
                ['bg', 'Background'],
                ['panel', 'Panels and buttons'],
                ['accent', 'Accent (highlights, active)'],
                ['action', 'Action (Start, delete)'],
              ].map(([k, label]) => (
                <Row key={k} label={label}>
                  <Color value={s.colors[k]} onChange={(v) => up({ colors: { ...s.colors, [k]: v } })} />
                </Row>
              ))}
              <Row label="Default photostrip background" hint="Starting color on the review screen">
                <Color value={s.stripBg} onChange={(v) => up({ stripBg: v })} />
              </Row>
              <p className="text-xs text-white/50">Interface text is white, so pick dark backgrounds.</p>
            </Section>
            <Section title="Saving">
              <p className="text-xs text-white/50">
                Printed and downloaded photos are kept in the Gallery. Choose a folder to also save each one to disk in a dated subfolder, named like Template-Name_2026-11-11_14-30-05.png.
              </p>
              {folder?.supported ? (
                <Row label={folder.name ? `Folder: ${folder.name}${folder.granted ? '' : ' (needs permission)'}` : 'No folder chosen'}>
                  <span className="flex gap-2">
                    {folder.name && !folder.granted && (
                      <button type="button" className="chip chip-on" onClick={reconnect}>Reconnect</button>
                    )}
                    <button type="button" className="chip" onClick={choose}>Choose folder</button>
                  </span>
                </Row>
              ) : (
                <p className="text-xs text-white/50">This browser can't save to a folder. Use Chrome or Edge.</p>
              )}
            </Section>
          </div>
        </div>
      </div>
    </div>
  )
}
