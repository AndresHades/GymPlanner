import { groupPerf, type Perf } from '../domain/metrics'
import { currentPhase, db, saveProfile, uid } from './db'
import type { Exercise, Item, Session, SetEntry, Workout } from './types'

/** Entrenos terminados de un ejercicio, del más antiguo al más reciente. */
export async function perfsOf(exerciseId: string): Promise<Perf[]> {
  const sets = await db.sets.where('exerciseId').equals(exerciseId).toArray()
  const ids = [...new Set(sets.map((s) => s.workoutId))]
  const workouts = (await db.workouts.bulkGet(ids)).filter((w) => w !== undefined)
  return groupPerf(sets, new Map(workouts.map((w) => [w.id, w])))
}

export const activeWorkout = () => db.workouts.where('status').equals('active').first()

export async function sessionsOf(routineId: string): Promise<Session[]> {
  return (await db.sessions.where('routineId').equals(routineId).toArray()).sort((a, b) => a.position - b.position)
}

/**
 * La sesión que toca: la que lleva más tiempo sin hacerse, con las nunca hechas primero. Si empatan, por orden.
 * @param lastOf cuándo se hizo cada sesión por última vez.
 */
export function nextSession(sessions: Session[], lastOf: ReadonlyMap<string | null, number>): Session | undefined {
  const at = (s: Session) => lastOf.get(s.id) ?? 0
  return sessions.reduce<Session | undefined>((best, s) => (best && at(best) <= at(s) ? best : s), undefined)
}

/** Últimos ejercicios con alguna serie apuntada, del más reciente al más antiguo, y cuándo se hicieron. */
export async function recentExercises(limit = 20): Promise<Map<string, number>> {
  const usable = new Set(await db.exercises.filter((e) => !e.archived).primaryKeys())
  const recent = new Map<string, number>()
  await db.sets.orderBy('at').reverse().until(() => recent.size >= limit).each((s) => {
    if (usable.has(s.exerciseId) && !recent.has(s.exerciseId)) recent.set(s.exerciseId, s.at)
  })
  return recent
}

export async function startWorkout(session: Session | null): Promise<Workout> {
  return db.transaction('rw', db.workouts, db.phases, db.profile, async () => {
    const running = await activeWorkout()
    if (running) return running
    const w: Workout = {
      id: uid(),
      sessionId: session?.id ?? null,
      routineId: session?.routineId ?? null,
      title: session?.title ?? 'Entreno libre',
      status: 'active',
      startedAt: Date.now(),
      finishedAt: null,
      phase: await currentPhase(),
      items: session?.items.map((i) => ({ ...i })) ?? [],
    }
    await db.workouts.add(w)
    if (session) await saveProfile({ activeRoutineId: session.routineId })
    return w
  })
}

export async function finishWorkout(id: string): Promise<void> {
  await db.workouts.update(id, { status: 'done', finishedAt: Date.now() })
}

export async function deleteWorkout(id: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.sets.where('workoutId').equals(id).delete()
    await db.workouts.delete(id)
  })
}

export const newItem = (exerciseId: string, time = false): Item => ({
  id: uid(),
  exerciseId,
  sets: 3,
  repMin: time ? 30 : 8,
  repMax: time ? 60 : 12,
  rir: 2,
})

/** Añade un ejercicio al final de una sesión o de un entreno. Devuelve false si ya no existe. */
export async function appendExercise(to: 'sesion' | 'entreno', id: string, ex: Pick<Exercise, 'id' | 'kind'>): Promise<boolean> {
  const push = (x: { items: Item[] }) => { x.items.push(newItem(ex.id, ex.kind === 'time')) }
  const n = to === 'sesion' ? await db.sessions.where('id').equals(id).modify(push) : await db.workouts.where('id').equals(id).modify(push)
  return n > 0
}

export async function addSet(s: Omit<SetEntry, 'id' | 'at'>): Promise<void> {
  await db.sets.add({ ...s, id: uid(), at: Date.now() })
}

export async function deleteRoutine(id: string): Promise<void> {
  await db.transaction('rw', db.routines, db.sessions, db.profile, async () => {
    await db.sessions.where('routineId').equals(id).delete()
    await db.routines.delete(id)
    const p = await db.profile.get('me')
    if (p?.activeRoutineId === id) await saveProfile({ activeRoutineId: null })
  })
}

/** Un ejercicio con historial se archiva para no perder las marcas; sin historial se borra. */
export async function removeExercise(id: string): Promise<'archived' | 'deleted'> {
  return db.transaction('rw', db.exercises, db.sets, db.sessions, db.workouts, async () => {
    await db.sessions.toCollection().modify((s) => {
      s.items = s.items.filter((i) => i.exerciseId !== id)
    })
    const inWorkout = await db.workouts.filter((w) => w.items.some((i) => i.exerciseId === id)).count()
    if (inWorkout > 0 || (await db.sets.where('exerciseId').equals(id).count()) > 0) {
      await db.exercises.update(id, { archived: true })
      return 'archived'
    }
    await db.exercises.delete(id)
    return 'deleted'
  })
}

type Plan = [exercise: string, sets: number, repMin: number, repMax: number, rir: number]

const TEMPLATES: Record<string, { title: string; description: string; sessions: [string, string, Plan[]][] }> = {
  fullbody: {
    title: 'Cuerpo entero 3 días',
    description: 'Todo el cuerpo en cada sesión. Buena para empezar.',
    sessions: [
      ['Día 1', 'Sentadilla y press', [['sentadilla', 3, 6, 10, 2], ['press-banca', 3, 6, 10, 2], ['remo-polea', 3, 8, 12, 2], ['elevaciones-laterales', 3, 12, 15, 1], ['plancha', 3, 30, 60, 2]]],
      ['Día 2', 'Bisagra y tirón', [['peso-muerto-rumano', 3, 8, 10, 2], ['dominadas', 3, 5, 10, 2], ['press-hombro-mancuernas', 3, 8, 12, 2], ['curl-biceps', 3, 8, 12, 1], ['triceps-polea', 3, 10, 15, 1]]],
      ['Día 3', 'Prensa y pecho', [['prensa', 3, 10, 15, 2], ['press-inclinado-mancuernas', 3, 8, 12, 2], ['jalon-pecho', 3, 8, 12, 2], ['curl-femoral-sentado', 3, 10, 15, 1], ['gemelo-pie', 3, 10, 15, 1]]],
    ],
  },
  torsopierna: {
    title: 'Torso y pierna 4 días',
    description: 'Dos días de torso y dos de pierna por semana.',
    sessions: [
      ['Torso A', 'Énfasis en press', [['press-banca', 4, 6, 10, 2], ['remo-barra', 4, 6, 10, 2], ['press-hombro-mancuernas', 3, 8, 12, 2], ['curl-biceps', 3, 8, 12, 1], ['triceps-polea', 3, 10, 15, 1]]],
      ['Pierna A', 'Énfasis en cuádriceps', [['sentadilla', 4, 6, 10, 2], ['peso-muerto-rumano', 3, 8, 12, 2], ['extension-cuadriceps', 3, 10, 15, 1], ['gemelo-pie', 4, 10, 15, 1], ['plancha', 3, 30, 60, 2]]],
      ['Torso B', 'Énfasis en tirón', [['dominadas', 4, 5, 10, 2], ['press-inclinado-mancuernas', 4, 8, 12, 2], ['remo-polea', 3, 8, 12, 2], ['elevaciones-laterales', 4, 12, 15, 1], ['curl-martillo', 3, 10, 15, 1]]],
      ['Pierna B', 'Énfasis en cadera', [['hip-thrust', 4, 8, 12, 2], ['prensa', 3, 10, 15, 2], ['curl-femoral-sentado', 3, 10, 15, 1], ['gemelo-sentado', 4, 10, 15, 1], ['elevacion-piernas', 3, 8, 15, 1]]],
    ],
  },
}

export const TEMPLATE_LIST = Object.entries(TEMPLATES).map(([key, t]) => ({ key, title: t.title, description: t.description }))

export async function createFromTemplate(key: string): Promise<string> {
  const t = TEMPLATES[key]
  if (!t) throw new Error(`Plantilla desconocida: ${key}`)
  const routineId = uid()
  await db.transaction('rw', db.routines, db.sessions, db.exercises, db.profile, async () => {
    const known = new Set(await db.exercises.toCollection().primaryKeys())
    await db.routines.add({ id: routineId, title: t.title, description: t.description, createdAt: Date.now() })
    await db.sessions.bulkAdd(t.sessions.map(([title, description, plan], position) => ({
      id: uid(), routineId, title, description, position,
      items: plan
        .map(([ex, sets, repMin, repMax, rir]) => ({ id: uid(), exerciseId: `base-${ex}`, sets, repMin, repMax, rir }))
        .filter((i) => known.has(i.exerciseId)),
    })))
    await saveProfile({ activeRoutineId: routineId })
  })
  return routineId
}
