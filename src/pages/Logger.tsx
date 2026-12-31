import { useRest, useUi } from '../components/context'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, History, Pencil, Play, Square, TrendingUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { RestBar, useWakeLock } from '../components/rest'
import { rirText, SetFields, SetSheet, setText, toSet, type SetValues } from '../components/SetSheet'
import { Barbell, MuscleChip } from '../components/ui'
import { activeWorkout, addSet, perfsOf } from '../db/actions'
import { db } from '../db/db'
import type { Exercise, Item, Profile, SetEntry } from '../db/types'
import { fmtAgo, fmtClock } from '../domain/format'
import type { Perf } from '../domain/metrics'
import { suggest, type Suggestion } from '../domain/progression'
import { restSeconds } from '../domain/rest'
import { targetText } from './Home'

/** Con qué rellenar la siguiente serie: lo de hoy manda; si no, la sugerencia; si no, la última vez. */
export function prefill(ex: Exercise, item: Item, done: SetEntry[], prev: Perf | undefined, tip: Suggestion | null): SetValues {
  const amount = (s: SetEntry) => (ex.kind === 'time' ? s.seconds : s.reps)
  const last = done.at(-1)
  if (last) {
    const same = prev?.sets[done.length]
    return { weight: last.weight, amount: same && same.weight === last.weight ? amount(same) : amount(last), rir: item.rir }
  }
  const first = prev?.sets[0]
  return {
    weight: tip?.weight ?? first?.weight ?? (ex.kind === 'weight' ? null : 0),
    amount: tip?.reps ?? (first ? amount(first) : item.repMin),
    rir: item.rir,
  }
}

function SetForm({ ex, initial, next, onSave }: { ex: Exercise; initial: SetValues; next: string; onSave: (s: Pick<SetEntry, 'weight' | 'reps' | 'seconds' | 'rir'>) => Promise<void> }) {
  const { toast } = useUi()
  const [v, setV] = useState(initial)
  const [since, setSince] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const busy = useRef(false)

  useEffect(() => {
    if (since === null) return
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [since])

  const save = async () => {
    const s = toSet(ex, v)
    if (typeof s === 'string') return toast(s, 'error')
    if (busy.current) return
    busy.current = true
    await onSave(s)
  }
  const elapsed = since === null ? 0 : Math.max(0, now - since) / 1000
  return (
    <div className="logger">
      <SetFields ex={ex} value={v} onChange={setV} />
      {ex.kind === 'time' && (since === null
        ? <button className="btn" onClick={() => { setNow(Date.now()); setSince(Date.now()) }}><Play size={20} />Cronometrar</button>
        : <button className="btn solid" onClick={() => { setV({ ...v, amount: Math.max(1, Math.round((Date.now() - since) / 1000)) }); setSince(null) }}><Square size={18} />Parar en {fmtClock(elapsed)}</button>)}
      <button className="btn primary big" onClick={() => void save()}>{next}</button>
    </div>
  )
}

export function Logger({ profile }: { profile: Profile }) {
  const { itemId } = useParams()
  const navigate = useNavigate()
  const rest = useRest()
  const [showPrev, setShowPrev] = useState(false)
  const [editing, setEditing] = useState<SetEntry | null>(null)
  useWakeLock(profile.keepAwake)

  const data = useLiveQuery(async () => {
    const workout = await activeWorkout()
    const item = workout?.items.find((i) => i.id === itemId)
    const ex = item && (await db.exercises.get(item.exerciseId))
    if (!workout || !item || !ex) return null
    const all = await db.sets.where('workoutId').equals(workout.id).sortBy('at')
    return { workout, item, ex, all, sets: all.filter((s) => s.exerciseId === ex.id), history: (await perfsOf(ex.id)).reverse() }
  }, [itemId])

  useEffect(() => {
    if (data === null) navigate('/entreno', { replace: true })
  }, [data, navigate])
  if (!data) return <main className="screen" />

  const { workout, item, ex, all, sets, history } = data
  const prev = history[0]
  const age = profile.birthYear ? new Date().getFullYear() - profile.birthYear : null
  const tip = profile.suggestions ? suggest(ex, item, history, age, profile.progressionSessions) : null
  const finished = sets.length >= item.sets
  const pending = workout.items.filter((i) => i.id !== item.id && all.filter((s) => s.exerciseId === i.exerciseId).length < i.sets)
  const after = pending.find((i) => workout.items.indexOf(i) > workout.items.indexOf(item)) ?? pending[0]

  const save = async (s: Pick<SetEntry, 'weight' | 'reps' | 'seconds' | 'rir'>) => {
    if (profile.restTimer) rest.start(restSeconds(ex, s.rir), `Descanso · ${ex.title}`)
    await addSet({ ...s, workoutId: workout.id, exerciseId: ex.id })
  }

  return (
    <>
      <main className="screen">
        <div className="field stack" style={{ paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))', paddingBottom: 14 }}>
          <div className="row" style={{ alignItems: 'flex-start', gap: 2 }}>
            <button className="icon-btn" style={{ marginLeft: -10 }} aria-label="Volver al entreno" onClick={() => navigate('/entreno')}><ChevronLeft size={28} /></button>
            <div className="grow" style={{ paddingTop: 6 }}>
              <h1 style={{ fontSize: 28 }}>{ex.title}</h1>
              <div className="row wrap" style={{ marginTop: 8 }}><MuscleChip muscle={ex.muscle} /><span>{targetText(item, ex)}</span></div>
            </div>
          </div>
          <Barbell done={sets.length} total={item.sets} />
        </div>

        <div className="body" style={{ gap: 14, paddingTop: 14, paddingBottom: 20 }}>
          {tip && sets.length === 0 && (
            <div className={`tip ${tip.kind}`}>
              <TrendingUp size={24} aria-hidden="true" />
              <div className="stack tight"><h3>{tip.title}</h3><p className="small">{tip.detail}</p></div>
            </div>
          )}

          {sets.length > 0 && (
            <table className="sets">
              <thead><tr><th>Serie</th><th>Hoy</th><th>Esfuerzo</th><th><span className="sr">Corregir</span></th></tr></thead>
              <tbody>
                {sets.map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td><td><b>{setText(ex, s)}</b></td><td className="muted">{rirText(s.rir)}</td>
                    <td><button className="icon-btn" aria-label={`Corregir serie ${i + 1}`} onClick={() => setEditing(s)}><Pencil size={19} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {prev && (
            <button className="btn ghost" aria-expanded={showPrev} onClick={() => setShowPrev(!showPrev)}>
              <History size={20} />{showPrev ? 'Ocultar la sesión anterior' : 'Ver la sesión anterior'}
            </button>
          )}
          {prev && showPrev && (
            <div className="panel">
              <table className="sets">
                <thead><tr><th>Serie</th><th>{fmtAgo(prev.at)}</th><th>Esfuerzo</th><th /></tr></thead>
                <tbody>{prev.sets.map((s, i) => <tr key={s.id}><td>{i + 1}</td><td><b>{setText(ex, s)}</b></td><td className="muted">{rirText(s.rir)}</td><td /></tr>)}</tbody>
              </table>
            </div>
          )}
          {sets.length === 0 && <p className="hint">Apunta solo las series de trabajo, no las de calentamiento.</p>}
          {ex.description && sets.length === 0 && <p className="muted small">{ex.description}</p>}
          {finished && (
            <button className="btn solid" onClick={() => navigate(after ? `/entreno/${after.id}` : '/entreno', { replace: true })}>
              {after ? 'Siguiente ejercicio' : 'Volver al entreno'}
            </button>
          )}
        </div>
      </main>
      <RestBar />
      <SetForm key={`${item.id}-${sets.length}`} ex={ex} initial={prefill(ex, item, sets, prev, tip)} onSave={save} next={finished ? 'Guardar serie extra' : `Guardar serie ${sets.length + 1}`} />
      {editing && <SetSheet ex={ex} set={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
