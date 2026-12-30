import { useRest, useUi } from '../components/context'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { ExercisePicker } from '../components/ExercisePicker'
import { useWakeLock } from '../components/rest'
import { Barbell } from '../components/ui'
import { activeWorkout, deleteWorkout, finishWorkout, newItem } from '../db/actions'
import { db } from '../db/db'
import type { Exercise, Profile } from '../db/types'
import { fmtDuration, plural } from '../domain/format'
import { targetText } from './Home'

export function WorkoutPage({ profile }: { profile: Profile }) {
  const navigate = useNavigate()
  const { confirm, toast } = useUi()
  const rest = useRest()
  const [picking, setPicking] = useState(false)
  const [now, setNow] = useState(Date.now)
  useWakeLock(profile.keepAwake)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [])

  const data = useLiveQuery(async () => {
    const workout = await activeWorkout()
    if (!workout) return { workout: null }
    const [exercises, sets] = await Promise.all([
      db.exercises.bulkGet(workout.items.map((i) => i.exerciseId)), db.sets.where('workoutId').equals(workout.id).toArray(),
    ])
    return { workout, exercises, sets }
  })

  const gone = data?.workout === null
  useEffect(() => {
    if (gone) navigate('/', { replace: true })
  }, [gone, navigate])
  if (!data?.workout) return <main className="screen" />
  const { workout, exercises, sets } = data
  const count = (id: string) => sets.filter((s) => s.exerciseId === id).length
  const planned = workout.items.reduce((a, i) => a + i.sets, 0)
  const complete = workout.items.reduce((a, i) => a + Math.min(i.sets, count(i.exerciseId)), 0)

  const add = async (list: Exercise[]) => {
    await db.workouts.update(workout.id, { items: [...workout.items, ...list.map((e) => newItem(e.id, e.kind === 'time'))] })
  }
  const discard = async () => {
    const ok = await confirm({
      title: 'Descartar entreno',
      text: sets.length ? `Se borrarán ${plural(sets.length, 'serie apuntada', 'series apuntadas')}. No se puede deshacer.` : 'No has apuntado ninguna serie.',
      ok: 'Descartar', danger: true,
    })
    if (!ok) return
    rest.stop()
    await deleteWorkout(workout.id)
    toast('Entreno descartado')
  }
  const finish = async () => {
    if (sets.length === 0) return discard()
    if (complete < planned) {
      const ok = await confirm({ title: 'Terminar entreno', text: `Llevas ${complete} de ${planned} series previstas.`, ok: 'Terminar' })
      if (!ok) return
    }
    rest.stop()
    // Primero la navegación: al dejar de haber entreno activo, esta pantalla vuelve a la portada.
    navigate(`/historial/${workout.id}?fin`, { replace: true })
    await finishWorkout(workout.id)
  }

  return (
    <>
      <main className="screen">
        <div className="field stack">
          <div className="row between">
            <h1>{workout.title}</h1>
            <button className="icon-btn" aria-label="Descartar entreno" onClick={() => void discard()}><Trash2 /></button>
          </div>
          <p>{complete} de {planned} series · {fmtDuration(now - workout.startedAt)}</p>
          <Barbell done={workout.items.filter((i) => count(i.exerciseId) >= i.sets).length} total={workout.items.length} />
        </div>
        <div className="body">
          <ul className="list" style={{ borderTop: 0, marginTop: -12 }}>
            {workout.items.map((item, i) => {
              const ex = exercises[i]
              const n = count(item.exerciseId)
              return (
                <li key={item.id}>
                  <button className="item" onClick={() => navigate(`/entreno/${item.id}`)}>
                    <span className="grow"><b>{ex?.title ?? 'Ejercicio borrado'}</b><span className="muted small">{targetText(item, ex)}</span></span>
                    {n >= item.sets ? <span className="chip good"><Check size={15} strokeWidth={3} />Hecho</span> : n > 0 ? <span className="chip">{n} de {item.sets}</span> : null}
                    <ChevronRight color="var(--ink-2)" />
                  </button>
                </li>
              )
            })}
          </ul>
          {workout.items.length === 0 && <p>Añade el primer ejercicio para empezar a apuntar.</p>}
          <button className="btn ghost" onClick={() => setPicking(true)}><Plus size={20} />Añadir ejercicio</button>
        </div>
      </main>
      <div className="foot"><button className="btn primary big block" onClick={() => void finish()}>Terminar entreno</button></div>
      {picking && <ExercisePicker target={{ entreno: workout.id }} exclude={workout.items.map((i) => i.exerciseId)} onPick={(l) => void add(l)} onClose={() => setPicking(false)} />}
    </>
  )
}
