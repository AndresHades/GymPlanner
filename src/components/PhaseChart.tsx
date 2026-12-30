import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { PHASES, PHASE_KEYS, type Phase } from '../db/types'
import { fmt, fmtDate } from '../domain/format'

export interface Point {
  at: number
  value: number
  phase: Phase
  /** Línea extra en el detalle al tocar. */
  note?: string
}

const H = 236
const PAD = { top: 26, right: 14, bottom: 34, left: 48 }
const STRIP = 5

/** Marcas redondas que cubren el rango. */
export function ticks(min: number, max: number, count = 4): number[] {
  const span = max - min || Math.max(1, Math.abs(max) * 0.1)
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const from = Math.floor(min / step)
  const to = Math.ceil((min + span) / step)
  return Array.from({ length: to - from + 1 }, (_, i) => Math.round((from + i) * step * 1000) / 1000)
}

const shortDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
const monthYear = new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit' })

/** Línea de evolución con el área coloreada según la fase (volumen, definición o mantenimiento). */
export function PhaseChart({ points, unit, zero, label }: { points: Point[]; unit: string; zero: boolean; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => setActive(null), [points])

  const g = useMemo(() => {
    if (!width || points.length === 0) return null
    const values = points.map((p) => p.value)
    const y0 = zero ? 0 : Math.min(...values)
    const marks = ticks(y0, Math.max(...values))
    const lo = marks[0]!
    const hi = marks.at(-1)!
    const first = points[0]!.at
    const span = points.at(-1)!.at - first
    const right = width - PAD.right
    const base = H - PAD.bottom
    const x = (t: number) => (span ? PAD.left + ((t - first) / span) * (right - PAD.left) : (PAD.left + right) / 2)
    const y = (v: number) => base - ((v - lo) / (hi - lo)) * (base - PAD.top)
    const xy = points.map((p) => ({ x: x(p.at), y: y(p.value), phase: p.phase }))

    // Un tramo por fase; el cambio cae a medio camino entre los dos entrenos.
    const areas: { phase: Phase; x1: number; x2: number; d: string }[] = []
    let i = 0
    while (i < xy.length) {
      let j = i
      while (j + 1 < xy.length && xy[j + 1]!.phase === xy[i]!.phase) j++
      const mid = (a: number, b: number) => ({ x: (xy[a]!.x + xy[b]!.x) / 2, y: (xy[a]!.y + xy[b]!.y) / 2 })
      const pts = [...(i > 0 ? [mid(i - 1, i)] : []), ...xy.slice(i, j + 1), ...(j + 1 < xy.length ? [mid(j, j + 1)] : [])]
      const x1 = pts[0]!.x
      const x2 = pts.at(-1)!.x
      areas.push({ phase: xy[i]!.phase, x1, x2, d: `M${x1},${base}${pts.map((p) => `L${p.x},${p.y}`).join('')}L${x2},${base}Z` })
      i = j + 1
    }

    const long = span > 300 * 86_400_000
    const slots = Math.max(2, Math.min(4, Math.floor(width / 100)))
    const dates = span === 0 ? [first] : Array.from({ length: slots }, (_, k) => first + (span * k) / (slots - 1))
    return { marks, xy, areas, base, right, x, y, dates, dateFormat: long ? monthYear : shortDate }
  }, [points, width, zero])

  const used = PHASE_KEYS.filter((p) => points.some((q) => q.phase === p))
  const last = points.length - 1
  const at = active === null ? null : points[active]

  const pick = (e: PointerEvent) => {
    if (!g || !box.current) return
    const px = e.clientX - box.current.getBoundingClientRect().left
    let best = 0
    g.xy.forEach((p, i) => {
      if (Math.abs(p.x - px) < Math.abs(g.xy[best]!.x - px)) best = i
    })
    setActive(best)
  }
  const key = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (move) {
      e.preventDefault()
      setActive((a) => Math.min(last, Math.max(0, (a ?? (move > 0 ? -1 : last + 1)) + move)))
    } else if (e.key === 'Escape') setActive(null)
  }

  const ax = g && active !== null ? g.xy[active] : null
  return (
    <div className="stack">
      <div className="chart" ref={box} style={{ minHeight: H }}>
        {g && (
          <svg
            height={H} viewBox={`0 0 ${width} ${H}`} tabIndex={0} role="img"
            aria-label={`${label}: ${points.length} entrenos, último valor ${fmt(points[last]!.value, 1)} ${unit}. Usa las flechas para recorrerlo.`}
            onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => setActive(null)} onKeyDown={key} onBlur={() => setActive(null)}
          >
            {g.areas.map((a) => <path key={a.x1} d={a.d} fill={`var(--${a.phase})`} opacity="0.26" />)}
            {g.marks.map((m) => (
              <g key={m}>
                <line x1={PAD.left} x2={g.right} y1={g.y(m)} y2={g.y(m)} stroke="var(--line)" />
                <text x={PAD.left - 8} y={g.y(m) + 4.5} textAnchor="end">{fmt(m, 1)}</text>
              </g>
            ))}
            {g.areas.map((a, i) => (
              <rect
                key={a.x1} y={g.base} height={STRIP} rx="1.5" fill={`var(--${a.phase})`}
                x={g.areas.length === 1 && a.x1 === a.x2 ? a.x1 - 6 : a.x1 + (i ? 1 : 0)}
                width={g.areas.length === 1 && a.x1 === a.x2 ? 12 : Math.max(1, a.x2 - a.x1 - (i ? 1 : 0) - (i < g.areas.length - 1 ? 1 : 0))}
              />
            ))}
            {g.dates.map((d, i) => (
              <text key={d} x={g.x(d)} y={H - 8} textAnchor={g.dates.length === 1 ? 'middle' : i === 0 ? 'start' : i === g.dates.length - 1 ? 'end' : 'middle'}>
                {g.dateFormat.format(d)}
              </text>
            ))}
            <polyline points={g.xy.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {ax && <line x1={ax.x} x2={ax.x} y1={PAD.top - 8} y2={g.base} stroke="var(--ink-2)" />}
            {(ax ?? g.xy[last]) && <circle cx={(ax ?? g.xy[last]!).x} cy={(ax ?? g.xy[last]!).y} r="5" fill="var(--ink)" stroke="var(--bg)" strokeWidth="2" />}
            {!ax && (
              <text className="end" x={g.right} y={13} textAnchor="end">
                Último: {fmt(points[last]!.value, 1)} {unit}
              </text>
            )}
          </svg>
        )}
        {at && ax && (
          <div className="tooltip" style={ax.x > width / 2 ? { right: width - ax.x + 10 } : { left: ax.x + 10 }}>
            <strong>{fmt(at.value, 1)} {unit}</strong>
            {fmtDate(at.at)} · {PHASES[at.phase]}
            {at.note && <><br />{at.note}</>}
          </div>
        )}
      </div>
      <div className="legend">
        {used.map((p) => <span key={p}><i style={{ background: `var(--${p})` }} />{PHASES[p]}</span>)}
      </div>
    </div>
  )
}
