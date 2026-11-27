import { useEffect, useState } from 'react'

// All dark backgrounds: the interface text is white.
export const THEMES = {
  Marquee: { bg: '#0d0d10', panel: '#1a1a20', accent: '#ffd23f', action: '#e63946' },
  Midnight: { bg: '#080b16', panel: '#131a2e', accent: '#6ea8ff', action: '#ff5d8f' },
  Forest: { bg: '#09120d', panel: '#14241b', accent: '#8be28b', action: '#ff8a3d' },
  Rose: { bg: '#140a10', panel: '#25131d', accent: '#ff9ecb', action: '#b388ff' },
  Mono: { bg: '#0a0a0a', panel: '#1c1c1c', accent: '#f5f5f5', action: '#ff3b30' },
}

const trip = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
export function applyTheme(c) {
  const st = document.documentElement.style
  st.setProperty('--ink', trip(c.bg).join(' '))
  st.setProperty('--panel', trip(c.panel).join(' '))
  st.setProperty('--bulb', trip(c.accent).join(' '))
  st.setProperty('--curtain', trip(c.action).join(' '))
  const [r, g, b] = trip(c.accent)
  st.setProperty('--on-bulb', 0.299 * r + 0.587 * g + 0.114 * b > 140 ? '17 17 17' : '255 255 255')
}

export const DEFAULTS = {
  colors: THEMES.Marquee,
  stripBg: '#ffffff', // starting background of the photostrip on the review screen
  resolution: '720', // '480' | '720' | '1080'
  mirror: true,
  source: 'webcam', // 'webcam' (webcam / virtual camera) or 'dslr' (digiCamControl)
  dslrAf: true,
  dslrPauseLive: true, // stop live view during the shot so the built-in flash can fire
  dslrProps: {}, // camera settings chosen here (iso, shutterspeed, ...), reapplied when the camera connects
  autoCrop: true, // trim black bars baked into the feed (Nikon/Canon webcam utilities add them)
  crop: { l: 0, t: 0, r: 0, b: 0 }, // fractions of the frame to cut from each side
  hw: {}, // hardware controls the webcam exposes: brightness, contrast, zoom...
  countdownFrom: 3,
  shotGap: 1,
  sound: true,
  flash: true,
  flashColor: '#ffffff',
  flashIntensity: 1,
  flashMs: 100,
  flashBefore: false, // fire the flash just before the shot so the screen lights the subject
  torchFlash: false, // pulse the camera's torch when the camera has one
  autoPrint: false,
  printDelay: 10,
  copies: 1,
  stripTwoUp: true, // print two 2x6 strips side by side on one 4x6 sheet
}

export function useSettings() {
  const [s, set] = useState(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('booth-settings')) }
    } catch {
      return DEFAULTS
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('booth-settings', JSON.stringify(s))
    } catch {}
  }, [s])
  return [s, set]
}
