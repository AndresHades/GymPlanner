import { createContext, use } from 'react'

// Los contextos van en su propio fichero: así la recarga en caliente de los componentes no los duplica.

export type Tone = 'success' | 'error'
export interface Ask { title: string; text: string; ok: string; danger?: boolean }
export interface Ui {
  toast: (text: string, tone?: Tone) => void
  confirm: (ask: Ask) => Promise<boolean>
}
export const UiContext = createContext<Ui | null>(null)
export function useUi(): Ui {
  const ui = use(UiContext)
  if (!ui) throw new Error('Falta UiProvider')
  return ui
}

/** Se guarda la hora de fin, no la cuenta: el descanso sobrevive a recargas y a la app en segundo plano. */
export interface Rest { endAt: number; total: number; label: string }
export interface RestApi {
  start: (seconds: number, label: string) => void
  stop: () => void
}
export const RestContext = createContext<RestApi | null>(null)
export const RestState = createContext<{ rest: Rest | null; shift: (s: number) => void; stop: () => void } | null>(null)
export function useRest(): RestApi {
  const r = use(RestContext)
  if (!r) throw new Error('Falta RestProvider')
  return r
}
