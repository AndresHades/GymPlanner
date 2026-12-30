import { use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getProfile } from '../db/db'
import { fmtClock } from '../domain/format'
import { RestContext, RestState, type Rest } from './context'

const KEY = 'gymcount-rest'
let audio: AudioContext | null = null

/** El navegador solo deja sonar si el audio se activó con un toque: se llama al guardar la serie. */
function unlockAudio() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    audio = null
  }
}

function beep() {
  if (!audio) return
  for (const [i, freq] of [660, 660, 990].entries()) {
    const t = audio.currentTime + i * 0.22
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t + 0.2)
  }
}

function load(): Rest | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Rest | null
    return r && r.endAt > Date.now() ? r : null
  } catch {
    return null
  }
}

export function RestProvider({ children }: { children: ReactNode }) {
  const [rest, setRest] = useState<Rest | null>(load)

  useEffect(() => {
    if (rest) localStorage.setItem(KEY, JSON.stringify(rest))
    else localStorage.removeItem(KEY)
  }, [rest])

  const start = useCallback((seconds: number, label: string) => {
    unlockAudio()
    setRest({ endAt: Date.now() + seconds * 1000, total: seconds, label })
  }, [])
  const stop = useCallback(() => setRest(null), [])
  const shift = useCallback((s: number) => setRest((r) => {
    if (!r) return r
    const endAt = Math.max(Date.now(), r.endAt) + s * 1000
    return endAt <= Date.now() ? null : { ...r, endAt, total: Math.max(r.total, (endAt - Date.now()) / 1000) }
  }), [])

  return (
    <RestContext value={useMemo(() => ({ start, stop }), [start, stop])}>
      <RestState value={useMemo(() => ({ rest, shift, stop }), [rest, shift, stop])}>{children}</RestState>
    </RestContext>
  )
}

export function RestBar() {
  const { rest, shift, stop } = use(RestState)!
  const [now, setNow] = useState(Date.now)
  const alerted = useRef<number | null>(null)

  useEffect(() => {
    if (!rest) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [rest])

  const left = rest ? (rest.endAt - now) / 1000 : 0
  const over = rest !== null && left <= 0

  useEffect(() => {
    if (!rest || !over || alerted.current === rest.endAt) return
    alerted.current = rest.endAt
    void getProfile().then((p) => {
      if (p.sound) beep()
      if (p.vibrate) navigator.vibrate?.([250, 120, 250])
    })
  }, [rest, over])

  if (!rest) return null
  return (
    <div className={`rest ${over ? 'over' : ''}`} role="timer" aria-label="Descanso">
      <div className="bar" style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / rest.total))})` }} />
      <div className="grow">
        <div className="time">{over ? `+${fmtClock(-left)}` : fmtClock(Math.ceil(left))}</div>
        <div style={{ fontSize: 13 }}>{over ? 'Descanso terminado' : rest.label}</div>
      </div>
      {!over && <button onClick={() => shift(-15)} aria-label="15 segundos menos">−15</button>}
      <button onClick={() => shift(15)} aria-label="15 segundos más">+15</button>
      <button onClick={stop}>{over ? 'Cerrar' : 'Saltar'}</button>
    </div>
  )
}

/** Mantiene la pantalla encendida mientras el componente está montado. Solo funciona en HTTPS o localhost. */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let gone = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const l = await navigator.wakeLock.request('screen')
        if (gone) void l.release()
        else lock = l
      } catch {
        // Batería baja o sin permiso: la app funciona igual.
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [enabled])
}
