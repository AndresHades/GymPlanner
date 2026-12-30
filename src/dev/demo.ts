import { createFromTemplate, sessionsOf } from '../db/actions'
import { db, saveProfile, uid } from '../db/db'
import type { Phase, SetEntry, Workout } from '../db/types'
import { bump } from '../domain/progression'

/** Solo desarrollo: medio año de entrenos inventados para poder ver las gráficas. No entra en la versión publicada. */

const DAY = 86_400_000
const START: Record<string, number> = {
  'press-banca': 60, 'remo-barra': 50, 'press-hombro-mancuernas': 16, 'curl-biceps': 25, 'triceps-polea': 20,
  sentadilla: 75, 'peso-muerto-rumano': 65, 'extension-cuadriceps': 40, 'gemelo-pie': 60, dominadas: 0,
  'press-inclinado-mancuernas': 20, 'remo-polea': 45, 'elevaciones-laterales': 7, 'curl-martillo': 10,
  'hip-thrust': 80, prensa: 120, 'curl-femoral-sentado': 35, 'gemelo-sentado': 35, 'elevacion-piernas': 0, plancha: 0,
}

export async function loadDemo(): Promise<void> {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

  const now = Date.now()
  await db.transaction('rw', db.tables, async () => {
    for (const t of [db.routines, db.sessions, db.workouts, db.sets, db.bodyWeights, db.phases]) await t.clear()
  })
  const routineId = await createFromTemplate('torsopierna')
  const sessions = await sessionsOf(routineId)
  const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))

  const phases: [number, Phase][] = [[182, 'definicion'], [118, 'mantenimiento'], [84, 'volumen']]
  const phaseAt = (daysAgo: number) => phases.findLast(([d]) => daysAgo <= d)?.[1] ?? 'mantenimiento'
  await db.phases.bulkAdd(phases.map(([d, phase]) => ({ id: uid(), since: now - d * DAY, phase })))
  const kilos = [81.5, 80.6, 79.4, 78.3, 77.9, 78.1, 78.8, 79.6, 80.3]
  await db.bodyWeights.bulkAdd(kilos.map((kg, i) => ({ id: uid(), at: now - (180 - i * 22) * DAY, kg })))

  const state = new Map(Object.entries(START).map(([k, w]) => [`base-${k}`, { w, reps: 0, met: 0 }]))
  const workouts: Workout[] = []
  const sets: SetEntry[] = []
  let n = 0
  for (let d = 180; d >= 1; d--) {
    const weekDay = (180 - d) % 7
    if (![0, 1, 3, 4].includes(weekDay) || rnd() < 0.08) continue
    const session = sessions[n++ % sessions.length]!
    const phase = phaseAt(d)
    const startedAt = new Date(now - d * DAY).setHours(18, Math.floor(rnd() * 40), 0, 0)
    const id = uid()
    let at = startedAt + 5 * 60_000
    for (const item of session.items) {
      const ex = exercises.get(item.exerciseId)
      const st = state.get(item.exerciseId)
      if (!ex || !st) continue
      const span = item.repMax - item.repMin
      const base = Math.round(item.repMin + Math.min(span, st.reps))
      for (let i = 0; i < item.sets; i++) {
        const drop = Math.min(base - 1, Math.round(i * (ex.kind === 'time' ? 4 : 0.5) * (st.reps >= span ? 0 : 1)))
        const amount = base - drop
        sets.push({
          id: uid(), workoutId: id, exerciseId: ex.id, at, weight: st.w,
          reps: ex.kind === 'time' ? 0 : amount, seconds: ex.kind === 'time' ? amount : 0,
          rir: ex.kind === 'time' ? null : Math.max(0, item.rir - (i === item.sets - 1 && rnd() < 0.4 ? 1 : 0)),
        })
        at += (ex.compound ? 220 : 160) * 1000
      }
      // En definición se progresa menos que en volumen.
      const gain = phase === 'volumen' ? 1.3 : phase === 'mantenimiento' ? 0.8 : 0.45
      if (st.reps >= span) st.met++
      else st.reps += rnd() * gain * (ex.kind === 'time' ? 6 : 1.6)
      if (st.met >= 2) {
        st.w = bump(st.w, ex.compound ? 0.05 : 0.025, ex.step)
        st.reps = 0
        st.met = 0
      }
    }
    workouts.push({ id, sessionId: session.id, routineId, title: session.title, status: 'done', startedAt, finishedAt: at, phase, items: session.items })
  }
  await db.workouts.bulkAdd(workouts)
  await db.sets.bulkAdd(sets)
  await saveProfile({ onboarded: true, birthYear: new Date().getFullYear() - 35 })
}
