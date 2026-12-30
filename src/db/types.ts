/** Modelo de datos. Todo se guarda en el móvil (IndexedDB); no hay servidor. */

export type Phase = 'volumen' | 'definicion' | 'mantenimiento'

export const PHASES: Record<Phase, string> = {
  volumen: 'Volumen',
  definicion: 'Definición',
  mantenimiento: 'Mantenimiento',
}

export type Muscle =
  | 'pecho' | 'espalda' | 'hombros' | 'biceps' | 'triceps' | 'antebrazo'
  | 'cuadriceps' | 'isquios' | 'gluteos' | 'gemelos' | 'core'

export const MUSCLES: Record<Muscle, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebrazo: 'Antebrazo',
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquios',
  gluteos: 'Glúteos',
  gemelos: 'Gemelos',
  core: 'Core',
}

export const MUSCLE_KEYS = Object.keys(MUSCLES) as Muscle[]
export const PHASE_KEYS = Object.keys(PHASES) as Phase[]

/**
 * weight: peso × repeticiones.
 * bodyweight: repeticiones; en el peso solo se anota el lastre añadido.
 * time: segundos (planchas); el peso también es lastre.
 */
export type Kind = 'weight' | 'bodyweight' | 'time'

export const KINDS: Record<Kind, string> = {
  weight: 'Peso y repeticiones',
  bodyweight: 'Peso corporal',
  time: 'Tiempo',
}

export interface Exercise {
  id: string
  title: string
  description: string
  muscle: Muscle
  /** Músculos que ayudan. Cuentan media serie en las estadísticas, salvo que se desactive en Opciones. */
  secondary: Muscle[]
  kind: Kind
  /** true = multiarticular, false = aislamiento. Decide el descanso y el salto de carga. */
  compound: boolean
  /** El peso anotado es el de una mancuerna: el volumen se duplica. */
  dumbbell: boolean
  /** Salto mínimo de peso disponible, en kg. */
  step: number
  /** Descanso fijo en segundos; null = según tipo y RIR. */
  restSec: number | null
  archived: boolean
  createdAt: number
}

/** Objetivo de un ejercicio dentro de una sesión. En los de tiempo, repMin/repMax son segundos. */
export interface Item {
  id: string
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  rir: number
}

export interface Routine {
  id: string
  title: string
  description: string
  createdAt: number
}

export interface Session {
  id: string
  routineId: string
  title: string
  description: string
  position: number
  items: Item[]
}

/** Un día de gimnasio. Copia título, objetivos y fase: editar la rutina no cambia el pasado. */
export interface Workout {
  id: string
  sessionId: string | null
  routineId: string | null
  title: string
  status: 'active' | 'done'
  startedAt: number
  finishedAt: number | null
  phase: Phase
  items: Item[]
}

export interface SetEntry {
  id: string
  workoutId: string
  exerciseId: string
  at: number
  weight: number
  reps: number
  seconds: number
  /** null en los ejercicios de tiempo. El 5 significa «5 o más». */
  rir: number | null
}

export interface BodyWeight {
  id: string
  at: number
  kg: number
}

export interface PhaseChange {
  id: string
  since: number
  phase: Phase
}

/** Objetivo semanal de un grupo muscular. 0 = sin objetivo. */
export interface Goal {
  sessions: number
  sets: number
}

/**
 * Referencia orientativa para ganar músculo: unas 10 series por grupo y semana (ACSM, 2026) y 2 sesiones.
 * No hay cifras fiables por músculo, edad o sexo; por eso es igual para todos y se puede cambiar.
 */
export const DEFAULT_GOAL: Goal = { sessions: 2, sets: 10 }
export const defaultGoals = () => Object.fromEntries(MUSCLE_KEYS.map((m) => [m, { ...DEFAULT_GOAL }])) as Record<Muscle, Goal>

export interface Profile {
  id: 'me'
  onboarded: boolean
  birthYear: number | null
  activeRoutineId: string | null
  suggestions: boolean
  /** Sesiones seguidas cumpliendo el objetivo antes de subir; null = automático según edad. */
  progressionSessions: number | null
  restTimer: boolean
  sound: boolean
  vibrate: boolean
  keepAwake: boolean
  /** Barras de progreso en la semana; si no, solo el total. */
  showGoals: boolean
  goals: Record<Muscle, Goal>
  /** Las series en las que un músculo solo ayuda cuentan media. */
  countIndirect: boolean
  lastBackupAt: number | null
}

export const DEFAULT_PROFILE: Profile = {
  id: 'me',
  onboarded: false,
  birthYear: null,
  activeRoutineId: null,
  suggestions: true,
  progressionSessions: null,
  restTimer: true,
  sound: true,
  vibrate: true,
  keepAwake: true,
  showGoals: true,
  goals: defaultGoals(),
  countIndirect: true,
  lastBackupAt: null,
}
