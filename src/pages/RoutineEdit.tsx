import { useUi } from '../components/context'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, ChevronUp, Plus, Share2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ExercisePicker } from '../components/ExercisePicker'
import { share, slug } from '../components/files'
import { Head, RirPicker, Sheet, Stepper, TextField } from '../components/ui'
import { deleteRoutine, newItem, sessionsOf } from '../db/actions'
import { db, uid } from '../db/db'
import { exportRoutine } from '../db/transfer'
import type { Exercise, Item } from '../db/types'
import { plural } from '../domain/format'
import { targetText } from './Home'

function move<T>(list: T[], i: number, dir: 1 | -1): T[] {
  const out = [...list]
  const [x] = out.splice(i, 1)
  out.splice(i + dir, 0, x!)
  return out
}

function Order({ i, n, name, onMove }: { i: number; n: number; name: string; onMove: (dir: 1 | -1) => void }) {
  return (
    <>
      <button className="icon-btn" disabled={i === 0} aria-label={`Subir ${name}`} onClick={() => onMove(-1)}><ChevronUp /></button>
      <button className="icon-btn" disabled={i === n - 1} aria-label={`Bajar ${name}`} onClick={() => onMove(1)}><ChevronDown /></button>
    </>
  )
}

export function RoutineEdit() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { toast, confirm } = useUi()
  const data = useLiveQuery(async () => {
    const routine = await db.routines.get(id)
    return routine ? { routine, sessions: await sessionsOf(id) } : null
  }, [id])
  if (data === undefined) return <main className="screen" />
  if (data === null) return <main className="screen"><Head title="Rutina" back="/rutinas" /><div className="body"><p>Esta rutina ya no existe.</p></div></main>
  const { routine, sessions } = data

  const addSession = async () => {
    const sid = uid()
    await db.sessions.add({ id: sid, routineId: id, title: `Día ${sessions.length + 1}`, description: '', position: sessions.length, items: [] })
    navigate(`/rutinas/${id}/${sid}`)
  }
  const reorder = async (i: number, dir: 1 | -1) => {
    await db.transaction('rw', db.sessions, () => Promise.all(move(sessions, i, dir).map((s, position) => db.sessions.update(s.id, { position }))))
  }
  const send = async () => {
    const r = await exportRoutine(id)
    const how = await share(`gymplanner-${slug(r.title)}`, r.text, r.title)
    if (how === 'downloaded') toast('Rutina guardada en Descargas: envía ese fichero')
  }
  const remove = async () => {
    const ok = await confirm({ title: 'Borrar rutina', text: `Se borrará «${routine.title}» con sus sesiones. Los entrenos que ya hiciste se conservan.`, ok: 'Borrar rutina', danger: true })
    if (!ok) return
    navigate('/rutinas', { replace: true })
    await deleteRoutine(id)
    toast('Rutina borrada')
  }

  return (
    <main className="screen">
      <Head title="Rutina" back="/rutinas">
        <button className="icon-btn" aria-label="Compartir rutina" onClick={() => void send()}><Share2 /></button>
        <button className="icon-btn" aria-label="Borrar rutina" onClick={() => void remove()}><Trash2 /></button>
      </Head>
      <div className="body" style={{ paddingTop: 10 }}>
        <div className="stack">
          <TextField label="Título" initial={routine.title} onSave={(title) => void db.routines.update(id, { title: title.trim() || 'Rutina sin nombre' })} />
          <TextField label="Descripción" multiline initial={routine.description} onSave={(description) => void db.routines.update(id, { description })} />
        </div>
        <section className="stack">
          <h2>Sesiones</h2>
          {sessions.length === 0 && <p className="muted">Una sesión es un día de gimnasio: «Día piernas», «Entrenamiento lunes»...</p>}
          {sessions.length > 0 && (
            <ul className="list">
              {sessions.map((s, i) => (
                <li key={s.id}>
                  <Link className="item" to={`/rutinas/${id}/${s.id}`}><span className="grow"><b>{s.title}</b><span className="muted small">{plural(s.items.length, 'ejercicio', 'ejercicios')}</span></span></Link>
                  <Order i={i} n={sessions.length} name={s.title} onMove={(d) => void reorder(i, d)} />
                </li>
              ))}
            </ul>
          )}
          <button className="btn primary" onClick={() => void addSession()}><Plus size={20} />Añadir sesión</button>
        </section>
      </div>
    </main>
  )
}

function ItemSheet({ item, ex, onSave, onRemove, onClose }: { item: Item; ex: Exercise; onSave: (i: Item) => void; onRemove: () => void; onClose: () => void }) {
  const [v, setV] = useState(item)
  const time = ex.kind === 'time'
  const unit = time ? 'segundos' : 'reps'
  const step = time ? 5 : 1
  return (
    <Sheet title={ex.title} onClose={onClose}>
      <Stepper label="series" note="Sin contar el calentamiento." value={v.sets} min={1} max={20} onChange={(n) => setV({ ...v, sets: n || 1 })} />
      <div className="two">
        <Stepper label={`${unit}, mínimo`} value={v.repMin} step={step} min={1} max={600} onChange={(n) => setV({ ...v, repMin: n || 1, repMax: Math.max(v.repMax, n || 1) })} />
        <Stepper label={`${unit}, máximo`} value={v.repMax} step={step} min={1} max={600} onChange={(n) => setV({ ...v, repMax: n || 1 })} />
      </div>
      {!time && <RirPicker label="RIR" value={v.rir} onChange={(rir) => setV({ ...v, rir })} />}
      <p className="hint">
        {time ? 'Cuando llegues al máximo en todas las series, la app te propondrá añadir lastre.' : 'RIR son las repeticiones que te guardas. Cuando llegues al máximo en todas las series con el mismo peso, la app te propondrá subirlo.'}
      </p>
      <button className="btn primary big" onClick={() => { onSave({ ...v, repMin: Math.min(v.repMin, v.repMax) }); onClose() }}>Guardar objetivo</button>
      <button className="btn danger" onClick={() => { onRemove(); onClose() }}>Quitar de la sesión</button>
    </Sheet>
  )
}

export function SessionEdit() {
  const { id = '', sessionId = '' } = useParams()
  const navigate = useNavigate()
  const { toast, confirm } = useUi()
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(sessionId)
    if (!session) return null
    const list = (await db.exercises.bulkGet(session.items.map((i) => i.exerciseId))).filter((e) => e !== undefined)
    return { session, exercises: new Map(list.map((e) => [e.id, e])) }
  }, [sessionId])
  if (data === undefined) return <main className="screen" />
  if (data === null) return <main className="screen"><Head title="Sesión" back={`/rutinas/${id}`} /><div className="body"><p>Esta sesión ya no existe.</p></div></main>
  const { session, exercises } = data
  const save = (items: Item[]) => void db.sessions.update(sessionId, { items })
  const current = session.items.find((i) => i.id === editing)
  const currentEx = current && exercises.get(current.exerciseId)

  const remove = async () => {
    const ok = await confirm({ title: 'Borrar sesión', text: `Se borrará «${session.title}» de la rutina. Los entrenos que ya hiciste se conservan.`, ok: 'Borrar sesión', danger: true })
    if (!ok) return
    navigate(`/rutinas/${id}`, { replace: true })
    await db.sessions.delete(sessionId)
    toast('Sesión borrada')
  }

  return (
    <main className="screen">
      <Head title="Sesión" back={`/rutinas/${id}`}>
        <button className="icon-btn" aria-label="Borrar sesión" onClick={() => void remove()}><Trash2 /></button>
      </Head>
      <div className="body" style={{ paddingTop: 10 }}>
        <div className="stack">
          <TextField label="Título" initial={session.title} onSave={(title) => void db.sessions.update(sessionId, { title: title.trim() || 'Sesión sin nombre' })} />
          <TextField label="Descripción" multiline initial={session.description} onSave={(description) => void db.sessions.update(sessionId, { description })} />
        </div>
        <section className="stack">
          <h2>Ejercicios</h2>
          {session.items.length > 0 && (
            <ul className="list">
              {session.items.map((item, i) => {
                const ex = exercises.get(item.exerciseId)
                return (
                  <li key={item.id}>
                    <button className="item" onClick={() => setEditing(item.id)}><span className="grow"><b>{ex?.title ?? 'Ejercicio borrado'}</b><span className="muted small">{targetText(item, ex)}</span></span></button>
                    <Order i={i} n={session.items.length} name={ex?.title ?? 'ejercicio'} onMove={(d) => save(move(session.items, i, d))} />
                  </li>
                )
              })}
            </ul>
          )}
          {session.items.length > 0 && <p className="hint">Toca un ejercicio para cambiar series, repeticiones y RIR.</p>}
          <button className="btn primary" onClick={() => setPicking(true)}><Plus size={20} />Añadir ejercicios</button>
        </section>
      </div>
      {picking && (
        <ExercisePicker
          target={{ sesion: sessionId }}
          exclude={session.items.map((i) => i.exerciseId)}
          onPick={(l) => save([...session.items, ...l.map((e) => newItem(e.id, e.kind === 'time'))])}
          onClose={() => setPicking(false)}
        />
      )}
      {current && currentEx && (
        <ItemSheet
          item={current} ex={currentEx} onClose={() => setEditing(null)}
          onSave={(v) => save(session.items.map((i) => (i.id === v.id ? v : i)))}
          onRemove={() => save(session.items.filter((i) => i.id !== current.id))}
        />
      )}
    </main>
  )
}
