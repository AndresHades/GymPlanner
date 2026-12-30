import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { db } from '../db/db'
import { MUSCLES, MUSCLE_KEYS, type Exercise, type Muscle } from '../db/types'
import { Sheet } from './ui'

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** @param action botón a la derecha del buscador; recibe el texto escrito. */
export function useExerciseSearch(action?: (text: string) => ReactNode) {
  const [text, setText] = useState('')
  const [muscle, setMuscle] = useState<Muscle | null>(null)
  const all = useLiveQuery(() => db.exercises.filter((e) => !e.archived).toArray())
  const found = all
    ?.filter((e) => (!muscle || e.muscle === muscle || e.secondary.includes(muscle)) && norm(`${e.title} ${MUSCLES[e.muscle]}`).includes(norm(text.trim())))
    // Con un grupo elegido, primero los que lo trabajan como principal y después donde solo ayuda.
    .sort((a, b) => Number(b.muscle === muscle) - Number(a.muscle === muscle) || a.title.localeCompare(b.title, 'es'))
  const controls = (
    <div className="stack">
      <div className="row">
        <input className="input" type="search" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" value={text} onChange={(e) => setText(e.target.value)} />
        {action?.(text.trim())}
      </div>
      <div className="scroll-x">
        {MUSCLE_KEYS.map((m) => (
          <button key={m} type="button" className="toggle" aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>{MUSCLES[m]}</button>
        ))}
      </div>
    </div>
  )
  /** «Espalda», o «Espalda, ayuda Isquios» si sale por un músculo secundario. */
  const muscleText = (e: Exercise) => MUSCLES[e.muscle] + (muscle && e.muscle !== muscle ? `, ayuda ${MUSCLES[muscle]}` : '')
  return { found, controls, muscleText }
}

/**
 * Elegir uno o varios ejercicios del catálogo, o crear uno que no existe.
 * target dice a qué sesión o entreno se añade solo el ejercicio nuevo al guardarlo.
 */
export function ExercisePicker({ exclude, target, onPick, onClose }: { exclude: string[]; target: { sesion: string } | { entreno: string }; onPick: (list: Exercise[]) => void; onClose: () => void }) {
  const navigate = useNavigate()
  const [picked, setPicked] = useState<Exercise[]>([])
  const create = (titulo: string) => {
    // Lo que ya estuviera marcado no se pierde al ir a crear otro.
    if (picked.length) onPick(picked)
    navigate(`/ejercicios/nuevo?${new URLSearchParams({ ...target, titulo })}`)
  }
  const { found, controls, muscleText } = useExerciseSearch((text) => (
    <button type="button" className="btn primary square" aria-label="Crear ejercicio nuevo" title="Crear ejercicio nuevo" onClick={() => create(text)}><Plus /></button>
  ))
  const toggle = (e: Exercise) => setPicked((p) => (p.some((x) => x.id === e.id) ? p.filter((x) => x.id !== e.id) : [...p, e]))
  return (
    <Sheet
      title="Añadir ejercicios"
      onClose={onClose}
      footer={
        <button className="btn primary big block" disabled={picked.length === 0} onClick={() => { onPick(picked); onClose() }}>
          {picked.length === 0 ? 'Elige ejercicios' : `Añadir ${picked.length}`}
        </button>
      }
    >
      {controls}
      <ul className="list">
        {found?.map((e) => {
          const already = exclude.includes(e.id)
          const on = picked.some((x) => x.id === e.id)
          return (
            <li key={e.id}>
              <button className="item" disabled={already} aria-pressed={on} onClick={() => toggle(e)}>
                <span className="grow"><b>{e.title}</b><span className="muted small">{already ? `Ya está en ${'sesion' in target ? 'la sesión' : 'el entreno'}` : `${muscleText(e)} · ${e.compound ? 'Multiarticular' : 'Aislamiento'}`}</span></span>
                {already ? <Check /> : on ? <Check color="var(--good)" strokeWidth={3} /> : <Plus />}
              </button>
            </li>
          )
        })}
      </ul>
      {found?.length === 0 && <p className="muted">No hay ningún ejercicio así. Créalo con el botón + de arriba.</p>}
    </Sheet>
  )
}
