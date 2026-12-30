import { useUi } from '../components/context'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Plus, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useExerciseSearch } from '../components/ExercisePicker'
import { pickFile } from '../components/files'
import { Head } from '../components/ui'
import { createFromTemplate, TEMPLATE_LIST } from '../db/actions'
import { db, saveProfile, uid } from '../db/db'
import { FileError, importRoutine } from '../db/transfer'
import { plural } from '../domain/format'

/** Las tres maneras de tener una rutina: de cero, desde un ejemplo o de un amigo. */
export function CreateRoutine() {
  const navigate = useNavigate()
  const { toast } = useUi()
  const blank = async () => {
    const id = uid()
    await db.routines.add({ id, title: 'Rutina nueva', description: '', createdAt: Date.now() })
    await saveProfile({ activeRoutineId: id })
    navigate(`/rutinas/${id}`)
  }
  const template = async (key: string, title: string) => {
    await createFromTemplate(key)
    toast(`Rutina «${title}» creada`)
  }
  const fromFriend = async () => {
    const text = await pickFile()
    if (text === null) return
    try {
      const r = await importRoutine(text)
      toast(r.newExercises ? `«${r.title}» añadida, con ${plural(r.newExercises, 'ejercicio nuevo', 'ejercicios nuevos')}` : `«${r.title}» añadida`)
    } catch (e) {
      toast(e instanceof FileError ? e.message : 'No se ha podido leer el fichero.', 'error')
    }
  }
  return (
    <section className="stack">
      <button className="btn primary big" onClick={() => void blank()}><Plus size={22} />Crear rutina</button>
      <button className="btn ghost" onClick={() => void fromFriend()}><Upload size={20} />Añadir la de un amigo</button>
      <h3 style={{ marginTop: 12 }}>O parte de un ejemplo</h3>
      <ul className="list">
        {TEMPLATE_LIST.map((t) => (
          <li key={t.key}>
            <button className="item" onClick={() => void template(t.key, t.title)}>
              <span className="grow"><b>{t.title}</b><span className="muted small">{t.description}</span></span><Plus />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function RoutineList() {
  const data = useLiveQuery(async () => {
    const [routines, sessions] = await Promise.all([db.routines.orderBy('createdAt').toArray(), db.sessions.toArray()])
    return routines.map((r) => ({ ...r, count: sessions.filter((s) => s.routineId === r.id).length }))
  })
  if (!data) return null
  return (
    <>
      {data.length > 0 && (
        <ul className="list">
          {data.map((r) => (
            <li key={r.id}>
              <Link className="item" to={`/rutinas/${r.id}`}>
                <span className="grow"><b>{r.title}</b><span className="muted small">{[plural(r.count, 'sesión', 'sesiones'), r.description].filter(Boolean).join(' · ')}</span></span>
                <ChevronRight color="var(--ink-2)" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <CreateRoutine />
    </>
  )
}

function ExerciseList() {
  const { found, controls, muscleText } = useExerciseSearch()
  return (
    <>
      <Link className="btn primary big" to="/ejercicios/nuevo"><Plus size={22} />Crear ejercicio</Link>
      {controls}
      <ul className="list">
        {found?.map((e) => (
          <li key={e.id}>
            <Link className="item" to={`/ejercicios/${e.id}`}>
              <span className="grow"><b>{e.title}</b><span className="muted small">{muscleText(e)} · {e.compound ? 'Multiarticular' : 'Aislamiento'}</span></span>
              <ChevronRight color="var(--ink-2)" />
            </Link>
          </li>
        ))}
      </ul>
      {found?.length === 0 && <p className="muted">No hay ningún ejercicio así.</p>}
    </>
  )
}

export function Routines({ tab }: { tab: 'rutinas' | 'ejercicios' }) {
  return (
    <main className="screen">
      <Head title={tab === 'rutinas' ? 'Rutinas' : 'Ejercicios'} />
      <div className="body" style={{ paddingTop: 10, gap: 18 }}>
        <div className="seg">
          <Link to="/rutinas" replace aria-current={tab === 'rutinas' ? 'page' : undefined}>Rutinas</Link>
          <Link to="/ejercicios" replace aria-current={tab === 'ejercicios' ? 'page' : undefined}>Ejercicios</Link>
        </div>
        {tab === 'rutinas' ? <RoutineList /> : <ExerciseList />}
      </div>
    </main>
  )
}
