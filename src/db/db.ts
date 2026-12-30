import Dexie, { type EntityTable } from 'dexie'
import { CATALOG } from './catalog'
import {
  DEFAULT_PROFILE,
  type BodyWeight, type Exercise, type Goal, type Muscle, type Phase, type PhaseChange, type Profile,
  type Routine, type Session, type SetEntry, type Workout,
} from './types'

// La app se llamó GymCount: este nombre interno no se cambia, o quien ya la usa perdería sus datos.
export const db = new Dexie('gymcount') as Dexie & {
  exercises: EntityTable<Exercise, 'id'>
  routines: EntityTable<Routine, 'id'>
  sessions: EntityTable<Session, 'id'>
  workouts: EntityTable<Workout, 'id'>
  sets: EntityTable<SetEntry, 'id'>
  bodyWeights: EntityTable<BodyWeight, 'id'>
  phases: EntityTable<PhaseChange, 'id'>
  profile: EntityTable<Profile, 'id'>
}

// Si cambia el esquema, añadir otra version() con su upgrade(): nunca editar las anteriores, hay datos guardados con ellas.
db.version(1).stores({
  exercises: 'id, muscle',
  routines: 'id, createdAt',
  sessions: 'id, routineId',
  workouts: 'id, status, startedAt, sessionId, routineId',
  sets: 'id, workoutId, exerciseId, at',
  bodyWeights: 'id, at',
  phases: 'id, since',
  profile: 'id',
})

// El catálogo solo se carga al crear la base: los ejercicios que se incorporan después se añaden aquí.
db.version(2).stores({}).upgrade(async (tx) => {
  const added = CATALOG.find((e) => e.id === 'base-triceps-paralelas')!
  const exercises = tx.table<Exercise, string>('exercises')
  const same = await exercises.filter((e) => e.id === added.id || e.title.toLowerCase() === added.title.toLowerCase()).count()
  if (!same) await exercises.add(added)
})

db.on('populate', (tx) => {
  tx.table('exercises').bulkAdd(CATALOG)
  tx.table('profile').add(DEFAULT_PROFILE)
})

/** crypto.randomUUID solo existe en HTTPS o localhost; al abrir la app por la wifi (http) hace falta otra vía. */
export function uid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function getProfile(): Promise<Profile> {
  return { ...DEFAULT_PROFILE, ...(await db.profile.get('me')) }
}

export async function saveProfile(patch: Partial<Profile>): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    await db.profile.put({ ...(await getProfile()), ...patch })
  })
}

export async function setGoal(muscle: Muscle, patch: Partial<Goal>): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const { goals } = await getProfile()
    await saveProfile({ goals: { ...goals, [muscle]: { ...goals[muscle], ...patch } } })
  })
}

export async function currentPhase(): Promise<Phase> {
  return (await db.phases.orderBy('since').last())?.phase ?? 'mantenimiento'
}

export async function setPhase(phase: Phase): Promise<void> {
  if ((await db.phases.count()) > 0 && (await currentPhase()) === phase) return
  await db.phases.add({ id: uid(), since: Date.now(), phase })
}

export async function addBodyWeight(kg: number): Promise<void> {
  await db.bodyWeights.add({ id: uid(), at: Date.now(), kg })
}
