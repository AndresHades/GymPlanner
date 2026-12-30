import { db, saveProfile, uid } from './db'
import {
  defaultGoals, KINDS, MUSCLES, MUSCLE_KEYS, PHASES,
  type BodyWeight, type Exercise, type Item, type PhaseChange, type Profile,
  type Routine, type Session, type SetEntry, type Workout, DEFAULT_PROFILE,
} from './types'

/** Copia de seguridad (todo) y rutina compartida (sin datos personales). El fichero viene de fuera: se valida campo a campo. */

// Marca interna de los ficheros: se mantiene la original para que las copias antiguas sigan valiendo.
const APP = 'gymcount'
const VERSION = 1

export class FileError extends Error {}

type Raw = Record<string, unknown>

const fail = (what: string): never => {
  throw new FileError(`El fichero no es válido: ${what}.`)
}
const obj = (v: unknown, what: string): Raw => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : fail(what))
const list = (v: unknown, what: string): Raw[] => (Array.isArray(v) ? v.map((x) => obj(x, what)) : fail(what))
const str = (v: unknown, what: string, max = 2000): string => (typeof v === 'string' && v.length <= max ? v : fail(what))
const id = (v: unknown, what: string) => str(v, what, 100) || fail(what)
const num = (v: unknown, what: string, min = 0, max = 1e15): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fail(what)
const bool = (v: unknown, what: string): boolean => (typeof v === 'boolean' ? v : fail(what))
const oneOf = <T extends string>(v: unknown, options: Record<T, string>, what: string): T =>
  typeof v === 'string' && Object.hasOwn(options, v) ? (v as T) : fail(what)
const orNull = <T>(v: unknown, read: (v: unknown) => T): T | null => (v === null || v === undefined ? null : read(v))

const readExercise = (r: Raw): Exercise => ({
  id: id(r.id, 'ejercicio'),
  title: str(r.title, 'título de ejercicio', 120),
  description: str(r.description, 'descripción de ejercicio'),
  muscle: oneOf(r.muscle, MUSCLES, 'grupo muscular'),
  secondary: Array.isArray(r.secondary) ? r.secondary.map((m) => oneOf(m, MUSCLES, 'grupo muscular')) : fail('grupo muscular'),
  kind: oneOf(r.kind, KINDS, 'tipo de ejercicio'),
  compound: bool(r.compound, 'tipo de ejercicio'),
  dumbbell: bool(r.dumbbell, 'tipo de ejercicio'),
  step: num(r.step, 'salto de peso', 0.1, 100),
  restSec: orNull(r.restSec, (v) => num(v, 'descanso', 1, 3600)),
  archived: bool(r.archived, 'ejercicio'),
  createdAt: num(r.createdAt, 'fecha'),
})

const readItem = (r: Raw): Item => ({
  id: id(r.id, 'ejercicio de sesión'),
  exerciseId: id(r.exerciseId, 'ejercicio de sesión'),
  sets: num(r.sets, 'series', 1, 50),
  repMin: num(r.repMin, 'repeticiones', 1, 3600),
  repMax: num(r.repMax, 'repeticiones', 1, 3600),
  rir: num(r.rir, 'RIR', 0, 10),
})

const readRoutine = (r: Raw): Routine => ({
  id: id(r.id, 'rutina'),
  title: str(r.title, 'título de rutina', 120),
  description: str(r.description, 'descripción de rutina'),
  createdAt: num(r.createdAt, 'fecha'),
})

const readSession = (r: Raw): Session => ({
  id: id(r.id, 'sesión'),
  routineId: id(r.routineId, 'sesión'),
  title: str(r.title, 'título de sesión', 120),
  description: str(r.description, 'descripción de sesión'),
  position: num(r.position, 'orden de sesión'),
  items: list(r.items, 'ejercicios de sesión').map(readItem),
})

const readWorkout = (r: Raw): Workout => ({
  id: id(r.id, 'entreno'),
  sessionId: orNull(r.sessionId, (v) => id(v, 'entreno')),
  routineId: orNull(r.routineId, (v) => id(v, 'entreno')),
  title: str(r.title, 'título de entreno', 120),
  status: r.status === 'active' || r.status === 'done' ? r.status : fail('estado de entreno'),
  startedAt: num(r.startedAt, 'fecha de entreno'),
  finishedAt: orNull(r.finishedAt, (v) => num(v, 'fecha de entreno')),
  phase: oneOf(r.phase, PHASES, 'fase'),
  items: list(r.items, 'ejercicios de entreno').map(readItem),
})

const readSet = (r: Raw): SetEntry => ({
  id: id(r.id, 'serie'),
  workoutId: id(r.workoutId, 'serie'),
  exerciseId: id(r.exerciseId, 'serie'),
  at: num(r.at, 'fecha de serie'),
  weight: num(r.weight, 'peso', 0, 5000),
  reps: num(r.reps, 'repeticiones', 0, 10_000),
  seconds: num(r.seconds, 'segundos', 0, 86_400),
  rir: orNull(r.rir, (v) => num(v, 'RIR', 0, 10)),
})

const readBodyWeight = (r: Raw): BodyWeight => ({ id: id(r.id, 'peso corporal'), at: num(r.at, 'fecha'), kg: num(r.kg, 'peso corporal', 1, 500) })
const readPhase = (r: Raw): PhaseChange => ({ id: id(r.id, 'fase'), since: num(r.since, 'fecha'), phase: oneOf(r.phase, PHASES, 'fase') })

/** Las copias de versiones anteriores no traen objetivos: se quedan los de serie. */
const readGoals = (v: unknown): Profile['goals'] => {
  const goals = defaultGoals()
  if (v === undefined) return goals
  const all = obj(v, 'objetivos')
  for (const m of MUSCLE_KEYS) {
    if (!Object.hasOwn(all, m)) continue
    const g = obj(all[m], 'objetivos')
    goals[m] = { sessions: num(g.sessions, 'objetivos', 0, 100), sets: num(g.sets, 'objetivos', 0, 1000) }
  }
  return goals
}

const readProfile = (r: Raw): Profile => ({
  id: 'me',
  onboarded: true,
  birthYear: orNull(r.birthYear, (v) => num(v, 'año de nacimiento', 1900, 2200)),
  activeRoutineId: orNull(r.activeRoutineId, (v) => id(v, 'perfil')),
  suggestions: bool(r.suggestions, 'perfil'),
  progressionSessions: orNull(r.progressionSessions, (v) => num(v, 'perfil', 1, 10)),
  restTimer: bool(r.restTimer, 'perfil'),
  sound: bool(r.sound, 'perfil'),
  vibrate: bool(r.vibrate, 'perfil'),
  keepAwake: bool(r.keepAwake, 'perfil'),
  showGoals: r.showGoals === undefined ? true : bool(r.showGoals, 'perfil'),
  goals: readGoals(r.goals),
  countIndirect: r.countIndirect === undefined ? true : bool(r.countIndirect, 'perfil'),
  lastBackupAt: orNull(r.lastBackupAt, (v) => num(v, 'perfil')),
})

export async function exportBackup(): Promise<string> {
  const data = await db.transaction('r', db.tables, async () => ({
    exercises: await db.exercises.toArray(),
    routines: await db.routines.toArray(),
    sessions: await db.sessions.toArray(),
    workouts: await db.workouts.toArray(),
    sets: await db.sets.toArray(),
    bodyWeights: await db.bodyWeights.toArray(),
    phases: await db.phases.toArray(),
    profile: { ...DEFAULT_PROFILE, ...(await db.profile.get('me')) },
  }))
  return JSON.stringify({ app: APP, kind: 'backup', version: VERSION, exportedAt: Date.now(), data })
}

export async function exportRoutine(routineId: string): Promise<{ title: string; text: string }> {
  const routine = await db.routines.get(routineId)
  if (!routine) throw new FileError('La rutina ya no existe.')
  const sessions = await db.sessions.where('routineId').equals(routineId).toArray()
  const ids = [...new Set(sessions.flatMap((s) => s.items.map((i) => i.exerciseId)))]
  const exercises = (await db.exercises.bulkGet(ids)).filter((e) => e !== undefined)
  return { title: routine.title, text: JSON.stringify({ app: APP, kind: 'routine', version: VERSION, data: { routine, sessions, exercises } }) }
}

function parse(text: string): { kind: 'backup' | 'routine'; exportedAt: number | null; data: Raw } {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new FileError('Este fichero no es de GymPlanner.')
  }
  const r = obj(json, 'formato')
  if (r.app !== APP) throw new FileError('Este fichero no es de GymPlanner.')
  if (typeof r.version !== 'number' || r.version > VERSION) throw new FileError('El fichero es de una versión más nueva. Actualiza la app.')
  const kind = r.kind === 'backup' || r.kind === 'routine' ? r.kind : fail('tipo de fichero')
  return { kind, exportedAt: typeof r.exportedAt === 'number' ? r.exportedAt : null, data: obj(r.data, 'datos') }
}

export interface BackupInfo {
  exportedAt: number | null
  workouts: number
  sets: number
  restore: () => Promise<void>
}

/** Lee y valida la copia entera antes de tocar nada; restore() sustituye los datos en una sola transacción. */
export function readBackup(text: string): BackupInfo {
  const { kind, exportedAt, data } = parse(text)
  if (kind !== 'backup') throw new FileError('Es una rutina compartida, no una copia de seguridad. Impórtala desde Rutinas.')
  const exercises = list(data.exercises, 'ejercicios').map(readExercise)
  const routines = list(data.routines, 'rutinas').map(readRoutine)
  const sessions = list(data.sessions, 'sesiones').map(readSession)
  const workouts = list(data.workouts, 'entrenos').map(readWorkout)
  const sets = list(data.sets, 'series').map(readSet)
  const bodyWeights = list(data.bodyWeights, 'pesos corporales').map(readBodyWeight)
  const phases = list(data.phases, 'fases').map(readPhase)
  const profile = readProfile(obj(data.profile, 'perfil'))
  return {
    exportedAt,
    workouts: workouts.length,
    sets: sets.length,
    restore: () =>
      db.transaction('rw', db.tables, async () => {
        for (const t of db.tables) await t.clear()
        await db.exercises.bulkPut(exercises)
        await db.routines.bulkPut(routines)
        await db.sessions.bulkPut(sessions)
        await db.workouts.bulkPut(workouts)
        await db.sets.bulkPut(sets)
        await db.bodyWeights.bulkPut(bodyWeights)
        await db.phases.bulkPut(phases)
        await db.profile.put(profile)
      }),
  }
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/** Añade la rutina de otra persona. Reutiliza tus ejercicios si coinciden y no modifica ninguno de los tuyos. */
export async function importRoutine(text: string): Promise<{ id: string; title: string; newExercises: number }> {
  const { kind, data } = parse(text)
  if (kind !== 'routine') throw new FileError('Es una copia de seguridad, no una rutina. Restáurala desde Opciones.')
  const routine = readRoutine(obj(data.routine, 'rutina'))
  const sessions = list(data.sessions, 'sesiones').map(readSession)
  const incoming = list(data.exercises, 'ejercicios').map(readExercise)

  return db.transaction('rw', db.exercises, db.routines, db.sessions, db.profile, async () => {
    const mine = await db.exercises.toArray()
    const map = new Map<string, string>()
    let newExercises = 0
    for (const e of incoming) {
      const match = mine.find((m) => m.id === e.id && m.kind === e.kind)
        ?? mine.find((m) => norm(m.title) === norm(e.title) && m.kind === e.kind)
      if (match) {
        map.set(e.id, match.id)
        if (match.archived) await db.exercises.update(match.id, { archived: false })
        continue
      }
      const fresh: Exercise = { ...e, id: mine.some((m) => m.id === e.id) ? uid() : e.id, archived: false, createdAt: Date.now() }
      await db.exercises.add(fresh)
      mine.push(fresh)
      map.set(e.id, fresh.id)
      newExercises++
    }
    const routineId = uid()
    await db.routines.add({ ...routine, id: routineId, createdAt: Date.now() })
    await db.sessions.bulkAdd(sessions.map((s) => ({
      ...s,
      id: uid(),
      routineId,
      items: s.items.flatMap((i) => {
        const exerciseId = map.get(i.exerciseId)
        return exerciseId ? [{ ...i, id: uid(), exerciseId }] : []
      }),
    })))
    const p = await db.profile.get('me')
    if (!p?.activeRoutineId) await saveProfile({ activeRoutineId: routineId })
    return { id: routineId, title: routine.title, newExercises }
  })
}
