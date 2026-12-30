import { useUi } from './context'
import { useState } from 'react'
import { db } from '../db/db'
import type { Exercise, SetEntry } from '../db/types'
import { fmt } from '../domain/format'
import { RirPicker, Sheet, Stepper } from './ui'

/** «80 kg × 10», «+10 kg × 8», «45 s»... */
export function setText(ex: Pick<Exercise, 'kind'>, s: Pick<SetEntry, 'weight' | 'reps' | 'seconds'>): string {
  const extra = s.weight > 0 ? `+${fmt(s.weight)} kg` : ''
  if (ex.kind === 'time') return [`${s.seconds} s`, extra].filter(Boolean).join(' ')
  if (ex.kind === 'bodyweight') return extra ? `${extra} × ${s.reps}` : `${s.reps} reps`
  return `${fmt(s.weight)} kg × ${s.reps}`
}

export const rirText = (rir: number | null) => (rir === null ? '' : `RIR ${rir === 5 ? '5+' : rir}`)

export interface SetValues { weight: number | null; amount: number | null; rir: number }

export const weightLabel = (ex: Exercise) =>
  ex.kind !== 'weight' ? 'kg de lastre' : ex.dumbbell ? 'kg por mancuerna' : 'kg'

export function SetFields({ ex, value, onChange }: { ex: Exercise; value: SetValues; onChange: (v: SetValues) => void }) {
  const time = ex.kind === 'time'
  return (
    <>
      <div className="two">
        <Stepper label={weightLabel(ex)} value={value.weight} step={ex.step} decimals={2} max={1000} onChange={(weight) => onChange({ ...value, weight })} />
        <Stepper label={time ? 'segundos' : 'repeticiones'} value={value.amount} step={time ? 5 : 1} max={time ? 3600 : 200} onChange={(amount) => onChange({ ...value, amount })} />
      </div>
      {!time && <RirPicker value={value.rir} onChange={(rir) => onChange({ ...value, rir })} />}
    </>
  )
}

/** Convierte lo escrito en una serie válida, o explica qué falta. */
export function toSet(ex: Exercise, v: SetValues): Pick<SetEntry, 'weight' | 'reps' | 'seconds' | 'rir'> | string {
  const time = ex.kind === 'time'
  if (!v.amount) return time ? 'Indica los segundos.' : 'Indica las repeticiones.'
  if (ex.kind === 'weight' && !v.weight) return 'Indica el peso.'
  return { weight: v.weight ?? 0, reps: time ? 0 : v.amount, seconds: time ? v.amount : 0, rir: time ? null : v.rir }
}

export function SetSheet({ ex, set, onClose }: { ex: Exercise; set: SetEntry; onClose: () => void }) {
  const { toast } = useUi()
  const [v, setV] = useState<SetValues>({ weight: set.weight, amount: ex.kind === 'time' ? set.seconds : set.reps, rir: set.rir ?? 2 })
  const save = async () => {
    const s = toSet(ex, v)
    if (typeof s === 'string') return toast(s, 'error')
    await db.sets.update(set.id, s)
    toast('Serie corregida')
    onClose()
  }
  const remove = async () => {
    await db.sets.delete(set.id)
    toast('Serie borrada')
    onClose()
  }
  return (
    <Sheet title="Corregir serie" onClose={onClose}>
      <SetFields ex={ex} value={v} onChange={setV} />
      <button className="btn primary big" onClick={() => void save()}>Guardar cambios</button>
      <button className="btn danger" onClick={() => void remove()}>Borrar serie</button>
    </Sheet>
  )
}
