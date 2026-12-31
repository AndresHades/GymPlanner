import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { addSet, createFromTemplate, deleteWorkout, finishWorkout, nextSession, perfsOf, recentExercises, removeExercise, sessionsOf, startWorkout } from '../src/db/actions'
import { CATALOG } from '../src/db/catalog'
import { currentPhase, db, getProfile, saveProfile, setGoal, setPhase } from '../src/db/db'
import { exportBackup, exportRoutine, importRoutine, readBackup } from '../src/db/transfer'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const log = (workoutId: string, exerciseId: string, weight = 60) =>
  addSet({ workoutId, exerciseId, weight, reps: 10, seconds: 0, rir: 2 })

describe('base de datos', () => {
  it('arranca con el catálogo y el perfil', async () => {
    expect(await db.exercises.count()).toBe(CATALOG.length)
    expect(new Set(CATALOG.map((e) => e.id)).size).toBe(CATALOG.length)
    expect((await getProfile()).onboarded).toBe(false)
  })

  it('al actualizar añade el ejercicio nuevo sin tocar lo que había', async () => {
    await db.delete()
    const old = new Dexie('gymcount')
    old.version(1).stores({
      exercises: 'id, muscle', routines: 'id, createdAt', sessions: 'id, routineId', workouts: 'id, status, startedAt, sessionId, routineId',
      sets: 'id, workoutId, exerciseId, at', bodyWeights: 'id, at', phases: 'id, since', profile: 'id',
    })
    await old.table('exercises').add({ ...CATALOG[0]!, title: 'Mi press' })
    old.close()
    await db.open()
    expect(await db.exercises.count()).toBe(2)
    expect((await db.exercises.get(CATALOG[0]!.id))?.title).toBe('Mi press')
    expect(await db.exercises.get('base-triceps-paralelas')).toMatchObject({ kind: 'bodyweight', compound: false, muscle: 'triceps' })
  })

  it('las plantillas solo usan ejercicios del catálogo', async () => {
    for (const key of ['fullbody', 'torsopierna']) {
      const sessions = await sessionsOf(await createFromTemplate(key))
      expect(sessions.every((s) => s.items.length === 5)).toBe(true)
    }
  })

  it('propone la sesión siguiente y vuelve a empezar', async () => {
    const s = await sessionsOf(await createFromTemplate('fullbody'))
    const next = (...done: [day: number, at: number][]) => nextSession(s, new Map(done.map(([d, at]) => [s[d - 1]!.id, at])))?.title
    expect(next()).toBe('Día 1')
    expect(next([1, 10])).toBe('Día 2')
    expect(next([1, 10], [2, 20])).toBe('Día 3')
    expect(next([1, 10], [2, 20], [3, 30])).toBe('Día 1')
    expect(next([1, 40], [2, 20], [3, 30])).toBe('Día 2')
    // Saltarse una: vuelve a por ella, tanto si nunca se hizo como si es la más antigua.
    expect(next([1, 10], [3, 20])).toBe('Día 2')
    expect(next([1, 40], [2, 20], [3, 50])).toBe('Día 2')
    expect(nextSession([], new Map())).toBeUndefined()
  })

  it('lista los ejercicios recientes, sin repetir ni incluir los borrados', async () => {
    expect((await recentExercises()).size).toBe(0)
    const w = await startWorkout(null)
    for (const id of ['base-sentadilla', 'base-peso-muerto', 'base-hip-thrust', 'base-sentadilla']) {
      await log(w.id, id)
      await new Promise((r) => setTimeout(r, 3))
    }
    expect([...(await recentExercises()).keys()]).toEqual(['base-sentadilla', 'base-hip-thrust', 'base-peso-muerto'])
    expect([...(await recentExercises(2)).keys()]).toEqual(['base-sentadilla', 'base-hip-thrust'])
    await removeExercise('base-hip-thrust')
    expect([...(await recentExercises(2)).keys()]).toEqual(['base-sentadilla', 'base-peso-muerto'])
  })

  it('guarda la fase del momento y no se altera al cambiarla después', async () => {
    await setPhase('volumen')
    const w = await startWorkout(null)
    await log(w.id, 'base-sentadilla')
    await finishWorkout(w.id)
    await new Promise((r) => setTimeout(r, 5))
    await setPhase('definicion')
    expect(await currentPhase()).toBe('definicion')
    expect((await perfsOf('base-sentadilla'))[0]?.phase).toBe('volumen')
  })

  it('no abre dos entrenos a la vez y el activo no cuenta como historial', async () => {
    const a = await startWorkout(null)
    expect((await startWorkout(null)).id).toBe(a.id)
    await log(a.id, 'base-sentadilla')
    expect(await perfsOf('base-sentadilla')).toHaveLength(0)
    await deleteWorkout(a.id)
    expect(await db.sets.count()).toBe(0)
  })

  it('editar la rutina no cambia un entreno ya hecho', async () => {
    const [s] = await sessionsOf(await createFromTemplate('fullbody'))
    const w = await startWorkout(s!)
    await db.sessions.update(s!.id, { items: [], title: 'Otra cosa' })
    const saved = await db.workouts.get(w.id)
    expect(saved?.items).toHaveLength(5)
    expect(saved?.title).toBe('Día 1')
  })

  it('archiva los ejercicios con historial y borra los demás', async () => {
    const w = await startWorkout(null)
    await log(w.id, 'base-sentadilla')
    expect(await removeExercise('base-sentadilla')).toBe('archived')
    expect(await removeExercise('base-hack')).toBe('deleted')
    expect(await db.exercises.get('base-hack')).toBeUndefined()
  })
})

describe('copias y rutinas compartidas', () => {
  it('restaura exactamente lo que se exportó', async () => {
    const [s] = await sessionsOf(await createFromTemplate('fullbody'))
    const w = await startWorkout(s!)
    await log(w.id, 'base-sentadilla', 82.5)
    await finishWorkout(w.id)
    await saveProfile({ onboarded: true, birthYear: 1990 })
    const text = await exportBackup()
    const before = JSON.parse(text).data
    await db.delete()
    await db.open()
    const info = readBackup(text)
    expect(info).toMatchObject({ workouts: 1, sets: 1 })
    await info.restore()
    expect(JSON.parse(await exportBackup()).data).toEqual(before)
  })

  it('conserva los objetivos y acepta copias antiguas que no los traen', async () => {
    await Promise.all([setGoal('biceps', { sets: 14 }), setGoal('biceps', { sessions: 3 }), setGoal('antebrazo', { sets: 0 })])
    await saveProfile({ countIndirect: false, showGoals: false })
    const text = await exportBackup()
    const old = JSON.parse(text)
    for (const k of ['goals', 'showGoals', 'countIndirect']) delete old.data.profile[k]
    await readBackup(JSON.stringify(old)).restore()
    expect(await getProfile()).toMatchObject({ showGoals: true, countIndirect: true, goals: { biceps: { sessions: 2, sets: 10 } } })
    await readBackup(text).restore()
    expect(await getProfile()).toMatchObject({ showGoals: false, countIndirect: false, goals: { biceps: { sessions: 3, sets: 14 }, antebrazo: { sessions: 2, sets: 0 } } })
    old.data.profile.goals = { biceps: { sessions: -1, sets: 'x' } }
    expect(() => readBackup(JSON.stringify(old))).toThrow()
  })

  it('un perfil guardado por la versión anterior recibe los valores nuevos', async () => {
    const { goals: _g, showGoals: _s, countIndirect: _c, ...old } = await getProfile()
    await db.profile.put({ ...old, birthYear: 1985 } as never)
    expect(await getProfile()).toMatchObject({ birthYear: 1985, showGoals: true, countIndirect: true, goals: { pecho: { sessions: 2, sets: 10 } } })
  })

  it('una copia dañada se rechaza sin tocar los datos', async () => {
    await createFromTemplate('fullbody')
    const good = JSON.parse(await exportBackup())
    good.data.exercises[0].muscle = '__proto__'
    for (const bad of ['hola', '{}', '{"app":"otra"}', JSON.stringify(good), JSON.stringify({ ...good, version: 99 })]) {
      expect(() => readBackup(bad)).toThrow()
    }
    expect(await db.routines.count()).toBe(1)
  })

  it('comparte la rutina sin datos personales y reutiliza ejercicios', async () => {
    const id = await createFromTemplate('fullbody')
    const own = { ...CATALOG[0]!, id: 'mio-1', title: 'Curl araña' }
    await db.exercises.add(own)
    const [s] = await sessionsOf(id)
    await db.sessions.update(s!.id, { items: [...s!.items, { ...s!.items[0]!, id: 'x', exerciseId: 'mio-1' }] })
    const w = await startWorkout(s!)
    await log(w.id, 'base-sentadilla')
    const { text } = await exportRoutine(id)
    expect(Object.keys(JSON.parse(text).data).sort()).toEqual(['exercises', 'routine', 'sessions'])

    await db.delete()
    await db.open()
    const first = await importRoutine(text)
    expect(first.newExercises).toBe(1)
    expect((await sessionsOf(first.id))[0]?.items).toHaveLength(6)
    expect((await importRoutine(text)).newExercises).toBe(0)
    expect(await db.routines.count()).toBe(2)
    expect(await db.exercises.count()).toBe(CATALOG.length + 1)
  })

  it('no confunde una copia con una rutina', async () => {
    const id = await createFromTemplate('fullbody')
    await expect(importRoutine(await exportBackup())).rejects.toThrow('Opciones')
    const { text } = await exportRoutine(id)
    expect(() => readBackup(text)).toThrow('Rutinas')
  })
})
