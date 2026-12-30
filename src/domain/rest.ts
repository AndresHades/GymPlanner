import type { Exercise } from '../db/types'

/**
 * Descanso recomendado, en segundos.
 *
 * Base: para hipertrofia hay un pequeño beneficio por encima de 60 s y ninguno claro a partir de 90 s
 * (Singer et al. 2024, doi 10.3389/fspor.2024.1429789); para fuerza, 3-5 min superan a 1 min. Por eso
 * nunca se baja de 90 s. El ajuste por RIR es un criterio práctico: acercarse al fallo fatiga más
 * (Refalo et al. 2023), pero ningún estudio lo traduce a minutos.
 */
export const REST_TABLE = [
  { label: '3 o más', minRir: 3, isolation: 90, compound: 150 },
  { label: '1-2', minRir: 1, isolation: 120, compound: 180 },
  { label: '0', minRir: 0, isolation: 150, compound: 210 },
] as const

export function restSeconds(ex: Pick<Exercise, 'compound' | 'restSec'>, rir: number | null): number {
  if (ex.restSec) return ex.restSec
  // Sin RIR (ejercicios de tiempo) se usa la fila central.
  const row = REST_TABLE.find((r) => (rir ?? 1) >= r.minRir) ?? REST_TABLE[1]
  return ex.compound ? row.compound : row.isolation
}
