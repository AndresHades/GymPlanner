import type { Exercise, Muscle, Phase, SetEntry, Workout } from '../db/types'
import { MUSCLE_KEYS } from '../db/types'

/** Todas las series de un ejercicio en un mismo entreno. */
export interface Perf {
  workoutId: string
  at: number
  phase: Phase
  sets: SetEntry[]
}

/** Kilos desplazados en una serie. En peso corporal solo cuenta el lastre; en tiempo no aplica. */
export function setVolume(ex: Pick<Exercise, 'kind' | 'dumbbell'>, s: Pick<SetEntry, 'weight' | 'reps'>): number {
  if (ex.kind === 'time') return 0
  return s.weight * (ex.dumbbell ? 2 : 1) * s.reps
}

/**
 * 1RM estimado con la fórmula de Epley, sumando el RIR a las repeticiones hechas.
 * Por encima de 15 repeticiones posibles la estimación deja de ser fiable y se descarta.
 */
export function e1rm(s: Pick<SetEntry, 'weight' | 'reps' | 'rir'>): number | null {
  const reps = s.reps + (s.rir ?? 0)
  if (s.weight <= 0 || s.reps < 1 || reps > 15) return null
  return reps === 1 ? s.weight : s.weight * (1 + reps / 30)
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const maxOrNull = (xs: number[]) => (xs.length ? Math.max(...xs) : null)

export type MetricKey = 'volume' | 'e1rm' | 'weight' | 'reps' | 'bestReps' | 'seconds' | 'bestSeconds'

export interface Metric {
  key: MetricKey
  label: string
  unit: string
  hint: string
  /** El eje empieza en cero (totales) o se ajusta a los datos (marcas). */
  zero: boolean
  value: (ex: Exercise, p: Perf) => number | null
}

const METRICS: Record<MetricKey, Metric> = {
  volume: {
    key: 'volume', label: 'Volumen', unit: 'kg', zero: true,
    hint: 'Peso × repeticiones, sumando todas las series del día. Sube también si haces más series.',
    value: (ex, p) => sum(p.sets.map((s) => setVolume(ex, s))),
  },
  e1rm: {
    key: 'e1rm', label: '1RM estimado', unit: 'kg', zero: false,
    hint: 'Lo que podrías levantar a una repetición, según tu mejor serie (peso, repeticiones y RIR).',
    value: (_ex, p) => maxOrNull(p.sets.map(e1rm).filter((x) => x !== null)),
  },
  weight: {
    key: 'weight', label: 'Peso máximo', unit: 'kg', zero: false,
    hint: 'El peso más alto que usaste ese día.',
    value: (_ex, p) => maxOrNull(p.sets.map((s) => s.weight)),
  },
  reps: {
    key: 'reps', label: 'Repeticiones', unit: 'reps', zero: true,
    hint: 'Todas las repeticiones del día.',
    value: (_ex, p) => sum(p.sets.map((s) => s.reps)),
  },
  bestReps: {
    key: 'bestReps', label: 'Mejor serie', unit: 'reps', zero: false,
    hint: 'La serie con más repeticiones del día.',
    value: (_ex, p) => maxOrNull(p.sets.map((s) => s.reps)),
  },
  seconds: {
    key: 'seconds', label: 'Tiempo total', unit: 's', zero: true,
    hint: 'Todos los segundos del día.',
    value: (_ex, p) => sum(p.sets.map((s) => s.seconds)),
  },
  bestSeconds: {
    key: 'bestSeconds', label: 'Mejor serie', unit: 's', zero: false,
    hint: 'La serie más larga del día.',
    value: (_ex, p) => maxOrNull(p.sets.map((s) => s.seconds)),
  },
}

export function metricsFor(ex: Pick<Exercise, 'kind'>): Metric[] {
  const keys: MetricKey[] =
    ex.kind === 'weight' ? ['volume', 'e1rm', 'weight']
    : ex.kind === 'bodyweight' ? ['reps', 'bestReps', 'weight']
    : ['seconds', 'bestSeconds', 'weight']
  return keys.map((k) => {
    const m = METRICS[k]
    return k === 'weight' && ex.kind !== 'weight'
      ? { ...m, label: 'Lastre', hint: 'El mayor peso añadido que usaste ese día.', zero: true }
      : m
  })
}

/** Agrupa series por entreno terminado, de la más antigua a la más reciente. */
export function groupPerf(sets: SetEntry[], workouts: Map<string, Workout>): Perf[] {
  const by = new Map<string, Perf>()
  for (const s of sets) {
    const w = workouts.get(s.workoutId)
    if (!w || w.status !== 'done') continue
    let p = by.get(w.id)
    if (!p) by.set(w.id, (p = { workoutId: w.id, at: w.startedAt, phase: w.phase, sets: [] }))
    p.sets.push(s)
  }
  for (const p of by.values()) p.sets.sort((a, b) => a.at - b.at)
  return [...by.values()].sort((a, b) => a.at - b.at)
}

export interface Records {
  /** La mejor serie según el tipo: más peso, más repeticiones (o lastre) o más tiempo. */
  best: { set: SetEntry; at: number } | null
  bestE1rm: number | null
  bestVolume: { value: number; at: number } | null
  totalKg: number
  totalReps: number
  totalSeconds: number
  sessions: number
}

/** ¿La serie a es mejor marca que la b? */
export function isBetter(ex: Pick<Exercise, 'kind'>, a: SetEntry, b: SetEntry): boolean {
  if (ex.kind === 'time') return a.seconds !== b.seconds ? a.seconds > b.seconds : a.weight > b.weight
  return a.weight !== b.weight ? a.weight > b.weight : a.reps > b.reps
}

export function records(ex: Exercise, perfs: Perf[]): Records {
  const r: Records = { best: null, bestE1rm: null, bestVolume: null, totalKg: 0, totalReps: 0, totalSeconds: 0, sessions: perfs.length }
  for (const p of perfs) {
    let vol = 0
    for (const s of p.sets) {
      vol += setVolume(ex, s)
      r.totalReps += s.reps
      r.totalSeconds += s.seconds
      if (!r.best || isBetter(ex, s, r.best.set)) r.best = { set: s, at: p.at }
      const e = ex.kind === 'weight' ? e1rm(s) : null
      if (e !== null && (r.bestE1rm === null || e > r.bestE1rm)) r.bestE1rm = e
    }
    r.totalKg += vol
    if (vol > 0 && (!r.bestVolume || vol > r.bestVolume.value)) r.bestVolume = { value: vol, at: p.at }
  }
  return r
}

/** Récords que un entreno bate respecto a todo lo anterior. La primera vez no cuenta como récord. */
export function newRecords(ex: Exercise, before: Perf[], current: Perf): string[] {
  if (before.length === 0) return []
  const prev = records(ex, before)
  const now = records(ex, [current])
  const out: string[] = []
  if (now.best && prev.best && isBetter(ex, now.best.set, prev.best.set)) out.push('mejor serie')
  if (now.bestE1rm !== null && prev.bestE1rm !== null && now.bestE1rm > prev.bestE1rm + 0.05) out.push('1RM estimado')
  if (now.bestVolume && prev.bestVolume && now.bestVolume.value > prev.bestVolume.value) out.push('volumen')
  return out
}

export interface MuscleWeek {
  muscle: Muscle
  /** Días en que se trabajó como músculo principal. */
  sessions: number
  direct: number
  /** Series en las que solo ayudó, ya contadas a 0,5. */
  indirect: number
}

export const WEEK_MS = 7 * 86_400_000

/**
 * Trabajo por grupo muscular en los últimos 7 días. Las series indirectas valen media: es el recuento que mejor
 * explica el crecimiento muscular en Pelland et al. (metarregresión de 67 estudios, sin revisión por pares).
 */
export function muscleWeek(sets: SetEntry[], exercises: Map<string, Exercise>, now = Date.now()): MuscleWeek[] {
  const rows = new Map(MUSCLE_KEYS.map((m) => [m, { days: new Set<string>(), direct: 0, indirect: 0 }]))
  for (const s of sets) {
    if (s.at <= now - WEEK_MS || s.at > now) continue
    const ex = exercises.get(s.exerciseId)
    if (!ex) continue
    const main = rows.get(ex.muscle)!
    main.days.add(s.workoutId)
    main.direct++
    for (const m of ex.secondary) if (m !== ex.muscle) rows.get(m)!.indirect += 0.5
  }
  return [...rows].map(([muscle, r]) => ({ muscle, sessions: r.days.size, direct: r.direct, indirect: r.indirect }))
}

/** Comparaciones aproximadas, solo por diversión. */
const THINGS: [number, string, string][] = [
  [140_000, 'ballena azul', 'ballenas azules'],
  [12_000, 'autobús urbano', 'autobuses urbanos'],
  [6_000, 'elefante africano', 'elefantes africanos'],
  [1_200, 'coche', 'coches'],
  [450, 'piano de cola', 'pianos de cola'],
  [80, 'persona adulta', 'personas adultas'],
]

export function funEquivalent(kg: number): string | null {
  const t = THINGS.find(([w]) => kg >= w)
  if (!t) return null
  const n = Math.round((kg / t[0]) * 10) / 10
  const text = new Intl.NumberFormat('es-ES', { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n)
  return `más o menos ${text} ${n === 1 ? t[1] : t[2]}`
}
