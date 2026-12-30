import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { MuscleChip, Plate, Sheet } from '../components/ui'
import { activeWorkout, nextSession, sessionsOf, startWorkout } from '../db/actions'
import { db, saveProfile } from '../db/db'
import type { Exercise, Item, Muscle, Profile, Session } from '../db/types'
import { fmtAgo, plural } from '../domain/format'
import { CreateRoutine } from './Routines'

export const targetText = (i: Item, ex: Exercise | undefined) => {
  const range = i.repMin === i.repMax ? `${i.repMax}` : `${i.repMin}-${i.repMax}`
  return ex?.kind === 'time' ? `${i.sets} × ${range} s` : `${i.sets} × ${range} · RIR ${i.rir}`
}

export function Home({ profile }: { profile: Profile }) {
  const navigate = useNavigate()
  const [preview, setPreview] = useState<Session | null>(null)

  const data = useLiveQuery(async () => {
    const [active, routines, exercises] = await Promise.all([
      activeWorkout(), db.routines.orderBy('createdAt').toArray(), db.exercises.toArray(),
    ])
    const routine = routines.find((r) => r.id === profile.activeRoutineId) ?? routines[0]
    const sessions = routine ? await sessionsOf(routine.id) : []
    const done = routine ? await db.workouts.where('routineId').equals(routine.id).filter((w) => w.status === 'done').sortBy('startedAt') : []
    const lastOf = new Map(done.map((w) => [w.sessionId, w.startedAt]))
    const activeSets = active ? await db.sets.where('workoutId').equals(active.id).count() : 0
    const since = await db.workouts.where('startedAt').above(profile.lastBackupAt ?? 0).count()
    return {
      active, activeSets, routines, routine, sessions, lastOf, since,
      next: nextSession(sessions, done.at(-1)?.sessionId),
      exercises: new Map(exercises.map((e) => [e.id, e])),
    }
  }, [profile.activeRoutineId, profile.lastBackupAt])

  if (!data) return <main className="screen" />
  const { active, routine, routines, sessions, next, lastOf, exercises } = data

  const start = async (s: Session | null) => {
    await startWorkout(s)
    navigate('/entreno')
  }
  const muscles = (s: Session): Muscle[] => [...new Set(s.items.flatMap((i) => exercises.get(i.exerciseId)?.muscle ?? []))]
  const last = (s: Session) => {
    const t = lastOf.get(s.id)
    return t ? `La última vez, ${fmtAgo(t)}` : 'Aún no la has hecho'
  }
  const backupDue = data.since >= 8 && Date.now() - (profile.lastBackupAt ?? 0) > 30 * 86_400_000

  return (
    <main className="screen">
      <div className="field hero">
        <Plate />
        {active ? (
          <>
            <p>Entreno en marcha</p>
            <h1>{active.title}</h1>
            <p>{plural(data.activeSets, 'serie apuntada', 'series apuntadas')}</p>
            <button className="btn white big block" onClick={() => navigate('/entreno')}>Continuar</button>
          </>
        ) : next && routine ? (
          <>
            <p>Hoy te toca</p>
            <h1>{next.title}</h1>
            <div className="row wrap" style={{ gap: 6 }}>{muscles(next).map((m) => <MuscleChip key={m} muscle={m} />)}</div>
            <p>{last(next)}</p>
            <button className="btn white big block" onClick={() => void start(next)}>Empezar</button>
          </>
        ) : (
          <>
            <h1>{routine ? routine.title : 'Prepara tu rutina'}</h1>
            <p>{routine ? 'Esta rutina aún no tiene sesiones.' : 'Crea la tuya o parte de un ejemplo y cámbialo a tu gusto.'}</p>
            {routine && <button className="btn white big block" onClick={() => navigate(`/rutinas/${routine.id}`)}>Añadir sesiones</button>}
          </>
        )}
      </div>

      <div className="body">
        {backupDue && (
          <div className="tip">
            <div className="grow stack tight">
              <h3>Haz una copia de seguridad</h3>
              <p className="small">Tus datos solo están en este móvil.</p>
              <button className="link" onClick={() => navigate('/opciones')}>Ir a Opciones</button>
            </div>
          </div>
        )}

        {routines.length > 1 && (
          <div className="scroll-x" role="group" aria-label="Rutina">
            {routines.map((r) => (
              <button key={r.id} className="toggle" aria-pressed={r.id === routine?.id} onClick={() => void saveProfile({ activeRoutineId: r.id })}>{r.title}</button>
            ))}
          </div>
        )}

        {routine && sessions.length > 0 && (
          <section className="stack">
            <h2>{routine.title}</h2>
            <ul className="list">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button className="item" onClick={() => setPreview(s)}>
                    <span className="grow"><b>{s.title}</b><span className="muted small">{plural(s.items.length, 'ejercicio', 'ejercicios')} · {last(s).toLowerCase()}</span></span>
                    <ChevronRight color="var(--ink-2)" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!routine && <CreateRoutine />}
        {!active && <button className="btn ghost" onClick={() => void start(null)}>Entreno libre, sin sesión</button>}
      </div>

      {preview && (
        <Sheet
          title={preview.title}
          onClose={() => setPreview(null)}
          footer={
            <>
              <button className="btn" onClick={() => navigate(`/rutinas/${preview.routineId}/${preview.id}`)}>Editar</button>
              <button className="btn primary grow" disabled={!!active} onClick={() => void start(preview)}>{active ? 'Ya hay un entreno en marcha' : 'Empezar'}</button>
            </>
          }
        >
          {preview.description && <p>{preview.description}</p>}
          <ul className="list">
            {preview.items.map((i) => {
              const ex = exercises.get(i.exerciseId)
              return <li key={i.id}><span className="item"><span className="grow"><b>{ex?.title}</b><span className="muted small">{targetText(i, ex)}</span></span>{ex && <MuscleChip muscle={ex.muscle} />}</span></li>
            })}
          </ul>
          {preview.items.length === 0 && <p className="muted">Esta sesión aún no tiene ejercicios.</p>}
        </Sheet>
      )}
    </main>
  )
}
