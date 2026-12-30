const cache = new Map<number, Intl.NumberFormat>()

/** Número en formato español, con separador de miles siempre: 1.250,5 */
export function fmt(n: number, decimals = 2): string {
  let f = cache.get(decimals)
  if (!f) {
    f = new Intl.NumberFormat('es-ES', { maximumFractionDigits: decimals, useGrouping: 'always' } as Intl.NumberFormatOptions)
    cache.set(decimals, f)
  }
  return f.format(n)
}

/** Kilos hasta 1.000; a partir de ahí, toneladas. */
export function fmtMass(kg: number): string {
  if (kg < 1000) return `${fmt(kg, 0)} kg`
  return `${fmt(kg / 1000, kg < 100_000 ? 1 : 0)} t`
}

/** 95 → 1:35 */
export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function fmtDuration(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

/** Acepta coma o punto decimal. Devuelve null si está vacío o no es un número. */
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null
  return Number(t)
}

const day = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
const dayYear = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const month = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })

export const fmtDay = (t: number) => day.format(t)
export const fmtDate = (t: number) => dayYear.format(t)
export const fmtMonth = (t: number) => {
  const s = month.format(t)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** hoy, ayer, hace 5 días... contando días naturales, no periodos de 24 h. */
export function fmtAgo(t: number, now = Date.now()): string {
  const start = (x: number) => new Date(x).setHours(0, 0, 0, 0)
  const days = Math.round((start(now) - start(t)) / 86_400_000)
  if (days <= 0) return 'hoy'
  if (days === 1) return 'ayer'
  if (days < 14) return `hace ${days} días`
  if (days < 60) return `hace ${Math.round(days / 7)} semanas`
  return `hace ${Math.round(days / 30)} meses`
}

export const plural = (n: number, one: string, many: string) => `${fmt(n, 1)} ${n === 1 ? one : many}`
