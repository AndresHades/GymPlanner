import type { Exercise, Item, SetEntry } from '../db/types'
import { fmt } from './format'
import type { Perf } from './metrics'

/**
 * Cuándo y cuánto subir.
 *
 * Regla base (ACSM 2009, doi 10.1249/MSS.0b013e3181915670): subir la carga un 2-10 % cuando se supera el
 * objetivo de repeticiones en dos sesiones seguidas; menos en músculos pequeños, más en los grandes.
 * Progresar en repeticiones o en peso da resultados parecidos (Plotkin et al. 2022, doi 10.7717/peerj.14142),
 * así que primero se suman repeticiones dentro del rango y al llegar arriba se sube el peso.
 *
 * Edad: no hay estudios que den un número de sesiones por edad. La ACSM aplica pautas similares a los
 * mayores, y en Buskard et al. 2019 (82 personas, unos 72 años) cuatro formas de progresar funcionaron igual.
 * Las filas de menores de 18 y de 65 o más son un margen de prudencia, no un dato científico.
 */
export const PROGRESSION_TABLE = [
  { label: 'Menos de 18', maxAge: 17, sessions: 3, compound: 0.025, isolation: 0.02 },
  { label: '18 a 64', maxAge: 64, sessions: 2, compound: 0.05, isolation: 0.025 },
  { label: '65 o más', maxAge: Infinity, sessions: 3, compound: 0.025, isolation: 0.02 },
] as const

export function progressionPlan(age: number | null, override: number | null) {
  const row = PROGRESSION_TABLE.find((r) => (age ?? 30) <= r.maxAge) ?? PROGRESSION_TABLE[1]
  return { ...row, sessions: override ?? row.sessions }
}

export type SuggestionKind = 'first' | 'load-up' | 'hold' | 'reps-up' | 'load-down'

export interface Suggestion {
  kind: SuggestionKind
  title: string
  detail: string
  /** Valores con los que rellenar la primera serie, si cambian respecto a la última vez. */
  weight?: number
  reps?: number
}

type Target = Pick<Item, 'sets' | 'repMin' | 'repMax' | 'rir'>

/** Peso de trabajo: el más repetido del día; si empatan, el mayor. */
export function workingWeight(sets: SetEntry[]): number {
  const n = new Map<number, number>()
  for (const s of sets) n.set(s.weight, (n.get(s.weight) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0
}

/** Siguiente peso disponible más cercano a la subida deseada; como mínimo, un salto. */
export function bump(weight: number, pct: number, step: number): number {
  const jumps = Math.max(1, Math.round((weight * pct) / step))
  return Math.round((weight + jumps * step) * 100) / 100
}

const amount = (ex: Pick<Exercise, 'kind'>, s: SetEntry) => (ex.kind === 'time' ? s.seconds : s.reps)

/** Cómo quedó el entreno frente al objetivo. Solo cuentan las series con el peso de trabajo o más. */
function outcome(ex: Exercise, t: Target, p: Perf, top = t.repMax) {
  const w = workingWeight(p.sets)
  const work = p.sets.filter((s) => s.weight >= w)
  const rirs = work.map((s) => s.rir).filter((r) => r !== null)
  return {
    reached: work.every((s) => amount(ex, s) >= top),
    missing: Math.max(0, t.sets - work.length),
    // Un punto de margen: al estimar el RIR es normal equivocarse en torno a una repetición.
    tooHard: rirs.length > 0 && rirs.reduce((a, b) => a + b, 0) / rirs.length < t.rir - 1,
  }
}

/** ¿Se llegó arriba del rango en todas las series previstas sin pasarse del esfuerzo objetivo? */
function metTop(ex: Exercise, t: Target, p: Perf, top = t.repMax): boolean {
  const o = outcome(ex, t, p, top)
  return o.reached && o.missing === 0 && !o.tooHard
}

/** @param history entrenos anteriores de este ejercicio, del más reciente al más antiguo. */
export function suggest(ex: Exercise, t: Target, history: Perf[], age: number | null, override: number | null): Suggestion {
  const plan = progressionPlan(age, override)
  const time = ex.kind === 'time'
  const unit = time ? 's' : 'repeticiones'
  const range = t.repMin === t.repMax ? `${t.repMax} ${unit}` : `${t.repMin}-${t.repMax} ${unit}`
  const last = history[0]

  if (!last) {
    return {
      kind: 'first',
      title: 'Primera vez con este ejercicio',
      detail: ex.kind === 'weight'
        ? `Busca un peso con el que hagas ${range} y te queden ${t.rir} en la recámara.`
        : `Objetivo: ${range} por serie. Añade lastre solo si te sobra.`,
    }
  }

  const w = workingWeight(last.sets)
  const withLoad = ex.kind === 'weight' ? `con ${fmt(w)} kg` : w > 0 ? `con ${fmt(w)} kg de lastre` : 'sin lastre'
  const done = last.sets.map((s) => fmt(amount(ex, s))).join(', ')

  let streak = 0
  for (const p of history) {
    if (workingWeight(p.sets) !== w || !metTop(ex, t, p)) break
    streak++
  }

  if (streak >= plan.sessions) {
    const next = bump(w, ex.compound ? plan.compound : plan.isolation, ex.step)
    const reached = `Llegaste a ${t.repMax} ${unit} en todas las series ${streak} sesiones seguidas.`
    const jump = w > 0 ? next / w - 1 : 0
    // El tope de la ACSM es un 10 %. Con mancuernas ligeras el salto suele ser mayor: antes, más repeticiones.
    const extra = t.repMax + 2
    if (jump > 0.1 && !metTop(ex, t, last, extra)) {
      return {
        kind: 'reps-up',
        title: `Sube a ${extra} ${unit} ${withLoad}`,
        detail: `${reached} El siguiente peso (${fmt(next)} kg) es un salto del ${fmt(jump * 100, 0)} %, demasiado de golpe.`,
        weight: w,
        reps: extra,
      }
    }
    return {
      kind: 'load-up',
      title: ex.kind === 'weight' ? `Sube a ${fmt(next)} kg` : `Prueba con ${fmt(next)} kg de lastre`,
      detail: `${reached} Vuelve a ${t.repMin} ${unit} y repite la progresión.`,
      weight: next,
      reps: t.repMin,
    }
  }

  if (streak > 0) {
    const left = plan.sessions - streak
    return {
      kind: 'hold',
      title: `Repite ${withLoad}`,
      detail: `Objetivo cumplido. Si lo consigues ${left === 1 ? 'una sesión más' : `${left} sesiones más`}, toca subir.`,
    }
  }

  // Llegó a las repeticiones, pero el entreno no cuenta como cumplido: hay que decir por qué.
  const o = outcome(ex, t, last)
  if (o.reached) {
    return {
      kind: 'hold',
      title: `Repite ${withLoad}`,
      detail: o.missing > 0
        ? `Llegaste a ${t.repMax} ${unit}, pero te ${o.missing === 1 ? 'faltó 1 serie' : `faltaron ${o.missing} series`}${w > 0 ? ` ${withLoad}` : ''} para completar las ${t.sets} previstas.`
        : `Llegaste a ${t.repMax} ${unit}, pero muy cerca del fallo. Repite dejando ${t.rir} en la recámara.`,
    }
  }

  // Solo si ninguna serie llega al mínimo: justo después de subir es normal quedarse en el borde.
  const failed = (p: Perf | undefined) => !!p && workingWeight(p.sets) === w && p.sets.every((s) => amount(ex, s) < t.repMin)
  if (w > 0 && failed(last) && failed(history[1])) {
    const lower = Math.max(0, Math.round((w - Math.max(1, Math.round((w * 0.05) / ex.step)) * ex.step) * 100) / 100)
    if (lower > 0 || ex.kind !== 'weight') {
      return {
        kind: 'load-down',
        title: ex.kind === 'weight' ? `Baja a ${fmt(lower)} kg` : lower > 0 ? `Baja a ${fmt(lower)} kg de lastre` : 'Quita el lastre',
        detail: `Dos sesiones seguidas por debajo de ${t.repMin} ${unit}. Vuelve al rango y sube desde ahí.`,
        weight: lower,
        reps: t.repMin,
      }
    }
  }

  return {
    kind: 'reps-up',
    title: `${time ? 'Suma unos segundos' : 'Suma una repetición'} ${withLoad}`,
    detail: `La última vez: ${done}. Cuando llegues a ${t.repMax} en todas las series, ${w > 0 ? 'subirás el peso' : 'añadirás lastre'}.`,
  }
}
