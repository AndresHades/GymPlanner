import { describe, expect, it } from 'vitest'
import type { Exercise, Phase, SetEntry } from '../src/db/types'
import { e1rm, funEquivalent, metricsFor, muscleWeek, newRecords, records, setVolume, WEEK_MS, type Perf } from '../src/domain/metrics'
import { bump, progressionPlan, suggest, workingWeight } from '../src/domain/progression'
import { restSeconds } from '../src/domain/rest'
import { fmt, fmtClock, fmtMass, parseNum } from '../src/domain/format'

const exercise = (o: Partial<Exercise> = {}): Exercise => ({
  id: 'e', title: 'Press banca', description: '', muscle: 'pecho', secondary: ['triceps'], kind: 'weight', compound: true,
  dumbbell: false, step: 2.5, restSec: null, archived: false, createdAt: 0, ...o,
})
let n = 0
const set = (weight: number, reps: number, rir: number | null = 2, o: Partial<SetEntry> = {}): SetEntry => ({
  id: `s${n++}`, workoutId: 'w', exerciseId: 'e', at: n, weight, reps, seconds: 0, rir, ...o,
})
const perf = (at: number, sets: SetEntry[], phase: Phase = 'volumen'): Perf => ({ workoutId: `w${at}`, at, phase, sets })
const target = { sets: 3, repMin: 8, repMax: 12, rir: 2 }
const top = (at: number, w = 60, reps = 12, rir = 2) => perf(at, [set(w, reps, rir), set(w, reps, rir), set(w, reps, rir)])

describe('formato', () => {
  it('usa coma decimal y miles', () => {
    expect(fmt(1250.5)).toBe('1.250,5')
    expect(fmtMass(850)).toBe('850 kg')
    expect(fmtMass(12_440)).toBe('12,4 t')
    expect(fmtClock(95)).toBe('1:35')
  })
  it('acepta coma o punto y rechaza lo que no es número', () => {
    expect(parseNum('22,5')).toBe(22.5)
    expect(parseNum('22.5')).toBe(22.5)
    expect(parseNum('22,')).toBe(22)
    for (const bad of ['', '-5', 'abc', '1,2,3', ',']) expect(parseNum(bad)).toBeNull()
  })
})

describe('descanso', () => {
  it('depende del tipo y del RIR', () => {
    expect([5, 3, 2, 1, 0].map((r) => restSeconds(exercise(), r))).toEqual([150, 150, 180, 180, 210])
    expect([3, 1, 0].map((r) => restSeconds(exercise({ compound: false }), r))).toEqual([90, 120, 150])
  })
  it('respeta el descanso fijo y funciona sin RIR', () => {
    expect(restSeconds(exercise({ restSec: 75 }), 0)).toBe(75)
    expect(restSeconds(exercise({ compound: false }), null)).toBe(120)
  })
})

describe('métricas', () => {
  it('calcula el volumen según el tipo', () => {
    expect(setVolume(exercise(), set(80, 10))).toBe(800)
    expect(setVolume(exercise({ dumbbell: true }), set(20, 10))).toBe(400)
    expect(setVolume(exercise({ kind: 'bodyweight' }), set(0, 10))).toBe(0)
    expect(setVolume(exercise({ kind: 'bodyweight' }), set(10, 8))).toBe(80)
    expect(setVolume(exercise({ kind: 'time' }), set(10, 0))).toBe(0)
  })
  it('estima el 1RM con el RIR', () => {
    expect(e1rm(set(100, 1, 0))).toBe(100)
    expect(e1rm(set(100, 8, 2))).toBeCloseTo(133.33, 1)
    expect(e1rm(set(100, 14, 2))).toBeNull()
    expect(e1rm(set(0, 8, 2))).toBeNull()
  })
  it('suma récords y acumulado', () => {
    const r = records(exercise(), [perf(1, [set(60, 10), set(60, 10)]), perf(2, [set(70, 5)])])
    expect(r.best?.set.weight).toBe(70)
    expect(r.totalKg).toBe(1550)
    expect(r.bestVolume).toEqual({ value: 1200, at: 1 })
    expect(r.sessions).toBe(2)
  })
  it('detecta récords nuevos, pero no el primer día', () => {
    expect(newRecords(exercise(), [], top(1))).toEqual([])
    expect(newRecords(exercise(), [top(1)], top(2))).toEqual([])
    expect(newRecords(exercise(), [top(1)], top(2, 62.5))).toEqual(['mejor serie', '1RM estimado', 'volumen'])
  })
  it('en peso corporal mira repeticiones y en planchas segundos', () => {
    expect(metricsFor({ kind: 'bodyweight' }).map((m) => m.key)).toEqual(['reps', 'bestReps', 'weight'])
    expect(metricsFor({ kind: 'time' })[0]!.value(exercise({ kind: 'time' }), perf(1, [set(0, 0, null, { seconds: 40 }), set(0, 0, null, { seconds: 35 })]))).toBe(75)
  })
  it('cuenta 7 días por músculo, con media serie para los secundarios', () => {
    const now = 100 * WEEK_MS
    const week = muscleWeek([
      set(60, 10, 2, { at: now - 1000, workoutId: 'a' }), set(60, 10, 2, { at: now - 900, workoutId: 'a' }),
      set(60, 10, 2, { at: now - 3 * 86_400_000, workoutId: 'b' }), set(60, 10, 2, { at: now - WEEK_MS - 1, workoutId: 'c' }),
    ], new Map([['e', exercise()]]), now)
    expect(week.find((m) => m.muscle === 'pecho')).toEqual({ muscle: 'pecho', sessions: 2, direct: 3, indirect: 0 })
    expect(week.find((m) => m.muscle === 'triceps')).toEqual({ muscle: 'triceps', sessions: 0, direct: 0, indirect: 1.5 })
  })
  it('compara el acumulado con cosas', () => {
    expect(funEquivalent(50)).toBeNull()
    expect(funEquivalent(6000)).toBe('más o menos 1 elefante africano')
    expect(funEquivalent(15_000)).toBe('más o menos 1,3 autobuses urbanos')
  })
})

describe('progresión', () => {
  it('elige la fila por edad y deja cambiarla', () => {
    expect([16, 17, 18, 64, 65, 80, null].map((a) => progressionPlan(a, null).sessions)).toEqual([3, 3, 2, 2, 3, 3, 2])
    expect(progressionPlan(40, 5).sessions).toBe(5)
  })
  it('redondea al salto disponible', () => {
    expect(bump(100, 0.05, 2.5)).toBe(105)
    expect(bump(20, 0.025, 2.5)).toBe(22.5)
    expect(workingWeight([set(60, 8), set(60, 8), set(50, 8)])).toBe(60)
  })
  it('primera vez: no propone peso', () => {
    const s = suggest(exercise(), target, [], 35, null)
    expect(s.kind).toBe('first')
    expect(s.weight).toBeUndefined()
  })
  it('sube el peso tras dos sesiones cumpliendo, no tras una', () => {
    expect(suggest(exercise(), target, [top(1)], 35, null).kind).toBe('hold')
    expect(suggest(exercise(), target, [top(2), top(1)], 35, null)).toMatchObject({ kind: 'load-up', weight: 62.5, reps: 8 })
  })
  it('a partir de 65 años pide tres sesiones', () => {
    expect(suggest(exercise(), target, [top(2), top(1)], 70, null).kind).toBe('hold')
    expect(suggest(exercise(), target, [top(3), top(2), top(1)], 70, null).kind).toBe('load-up')
  })
  it('no cuenta sesiones con otro peso, menos series o demasiado esfuerzo', () => {
    expect(suggest(exercise(), target, [top(2), top(1, 57.5)], 35, null).kind).toBe('hold')
    expect(suggest(exercise(), target, [perf(2, [set(60, 12), set(60, 12)]), top(1)], 35, null).kind).toBe('hold')
    expect(suggest(exercise(), target, [top(2, 60, 12, 0), top(1, 60, 12, 0)], 35, null).kind).toBe('hold')
  })
  it('explica por qué no cuenta una sesión en la que se llegó a las repeticiones', () => {
    const say = (sets: SetEntry[], o: Partial<Exercise> = {}) => { const s = suggest(exercise(o), target, [perf(1, sets)], 35, null); return `${s.title}. ${s.detail}` }
    expect(say([set(2, 12), set(3, 12), set(3, 12)])).toBe('Repite con 3 kg. Llegaste a 12 repeticiones, pero te faltó 1 serie con 3 kg para completar las 3 previstas.')
    expect(say([set(3, 12)])).toContain('te faltaron 2 series con 3 kg')
    expect(say([set(0, 12), set(0, 12)], { kind: 'bodyweight' })).toBe('Repite sin lastre. Llegaste a 12 repeticiones, pero te faltó 1 serie para completar las 3 previstas.')
    expect(say([set(3, 12, 0), set(3, 12, 0), set(3, 12, 1)])).toBe('Repite con 3 kg. Llegaste a 12 repeticiones, pero muy cerca del fallo. Repite dejando 2 en la recámara.')
    expect(say([set(2, 12), set(3, 9), set(3, 8)])).toContain('Suma una repetición con 3 kg')
  })
  it('si el salto supera el 10 % pide antes más repeticiones', () => {
    const ex = exercise({ dumbbell: true, compound: false, step: 2 })
    expect(suggest(ex, target, [top(2, 10), top(1, 10)], 35, null)).toMatchObject({ kind: 'reps-up', weight: 10, reps: 14 })
    expect(suggest(ex, target, [top(2, 10, 14), top(1, 10)], 35, null)).toMatchObject({ kind: 'load-up', weight: 12 })
  })
  it('baja el peso si dos sesiones se quedan por debajo del rango', () => {
    expect(suggest(exercise(), target, [top(2, 60, 6), top(1, 60, 6)], 35, null)).toMatchObject({ kind: 'load-down', weight: 57.5 })
    expect(suggest(exercise(), target, [top(2, 60, 6), top(1, 60, 9)], 35, null).kind).toBe('reps-up')
    const edge = (at: number) => perf(at, [set(60, 8), set(60, 7), set(60, 7)])
    expect(suggest(exercise(), target, [edge(2), edge(1)], 35, null).kind).toBe('reps-up')
  })
  it('en peso corporal propone empezar con lastre', () => {
    const ex = exercise({ kind: 'bodyweight' })
    expect(suggest(ex, target, [top(2, 0), top(1, 0)], 35, null)).toMatchObject({ kind: 'load-up', weight: 2.5 })
  })
  it('en planchas mira los segundos', () => {
    const ex = exercise({ kind: 'time', compound: false })
    const p = (at: number, s: number) => perf(at, [1, 2, 3].map(() => set(0, 0, null, { seconds: s })))
    const t = { sets: 3, repMin: 30, repMax: 60, rir: 2 }
    expect(suggest(ex, t, [p(2, 60), p(1, 60)], 35, null).kind).toBe('load-up')
    expect(suggest(ex, t, [p(2, 45)], 35, null).title).toContain('segundos')
  })
})
