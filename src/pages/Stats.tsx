import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PhaseChart, type Point } from '../components/PhaseChart'
import { setText } from '../components/SetSheet'
import { Head, PhaseChip, Segmented } from '../components/ui'
import { perfsOf } from '../db/actions'
import { db, getProfile } from '../db/db'
import { MUSCLES, PHASES, type Exercise } from '../db/types'
import { fmt, fmtDate, fmtDay, fmtMass, fmtMonth, plural } from '../domain/format'
import { funEquivalent, metricsFor, muscleWeek, records, setVolume, WEEK_MS, type MetricKey, type Perf } from '../domain/metrics'

function Week() {
  const [by, setBy] = useState<'sets' | 'sessions'>('sets')
  const data = useLiveQuery(async () => {
    const now = Date.now()
    const [profile, sets, list] = await Promise.all([getProfile(), db.sets.where('at').above(now - WEEK_MS).toArray(), db.exercises.toArray()])
    const exercises = new Map(list.map((e) => [e.id, e]))
    const volume = sets.reduce((a, s) => {
      const ex = exercises.get(s.exerciseId)
      return a + (ex ? setVolume(ex, s) : 0)
    }, 0)
    return { profile, rows: muscleWeek(sets, exercises, now), workouts: new Set(sets.map((s) => s.workoutId)).size, sets: sets.length, volume }
  })
  if (!data) return null
  const { showGoals, goals, countIndirect } = data.profile
  const rows = data.rows.map((r) => {
    const main = by === 'sets' ? r.direct : r.sessions
    const extra = by === 'sets' && countIndirect ? r.indirect : 0
    const goal = showGoals ? goals[r.muscle][by] : 0
    return { muscle: r.muscle, main, extra, total: main + extra, goal, done: goal > 0 && main + extra >= goal }
  })
  const withGoal = rows.filter((r) => r.goal > 0)
  const split = by === 'sets' && countIndirect
  return (
    <>
      <section className="stack">
        <h2>Últimos 7 días</h2>
        <div className="tiles">
          <div><span>Entrenos</span><strong>{data.workouts}</strong></div>
          <div><span>Series</span><strong>{data.sets}</strong></div>
          <div><span>Volumen</span><strong>{fmtMass(data.volume)}</strong></div>
        </div>
      </section>
      <section className="stack">
        <h2>Por grupo muscular</h2>
        <Segmented label="Contar" value={by} onChange={setBy} options={[{ value: 'sets', label: 'Series' }, { value: 'sessions', label: 'Sesiones' }]} />
        {withGoal.length > 0 && <p>Objetivo cumplido en <b>{withGoal.filter((r) => r.done).length} de {withGoal.length}</b> grupos</p>}
        <ul className={showGoals ? 'bars' : 'bars totals'}>
          {rows.map((r) => {
            // Si se supera el objetivo, la barra llena representa el total.
            const scale = Math.max(r.total, r.goal)
            return (
              <li key={r.muscle} className={r.done ? 'done' : ''}>
                <span>{MUSCLES[r.muscle]}</span>
                {showGoals && (r.goal > 0
                  ? <span className="meter" aria-hidden="true">{r.main > 0 && <i style={{ width: `${(r.main / scale) * 100}%` }} />}{r.extra > 0 && <i className="extra" style={{ width: `${(r.extra / scale) * 100}%` }} />}</span>
                  : <span className="muted small">Sin objetivo</span>)}
                <span className="count">
                  {r.done && <Check size={16} strokeWidth={3} aria-label="Objetivo cumplido" />}
                  <span><b>{fmt(r.total, 1)}</b>{r.goal > 0 && ` de ${r.goal}`}</span>
                </span>
              </li>
            )
          })}
        </ul>
        {split && withGoal.length > 0 && <div className="legend"><span><i className="key" />Directas</span><span><i className="key extra" />Indirectas (0,5 cada una)</span></div>}
        <p className="hint">
          {by === 'sessions' ? 'Días en los que has trabajado cada grupo como músculo principal.'
            : countIndirect ? 'Si un músculo solo ayuda en un ejercicio, cada serie le suma 0,5.' : 'Solo cuentan las series en las que el músculo es el principal.'}
          {withGoal.length > 0 && ' Los objetivos son orientativos y se cambian en Opciones.'}
        </p>
        {split && (
          <details className="more">
            <summary>Ver como tabla</summary>
            <table className="plain">
              <thead><tr><th>Grupo</th><th>Directas</th><th>Indirectas</th><th>Total</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.muscle}><td>{MUSCLES[r.muscle]}</td><td>{fmt(r.main, 1)}</td><td>{fmt(r.extra, 1)}</td><td>{fmt(r.total, 1)}</td></tr>)}</tbody>
            </table>
          </details>
        )}
      </section>
    </>
  )
}

const RANGES = [{ value: '0', label: 'Todo' }, { value: '365', label: '1 año' }, { value: '180', label: '6 meses' }, { value: '90', label: '3 meses' }]

function ExerciseStats({ id }: { id: string | undefined }) {
  const navigate = useNavigate()
  const [metricKey, setMetricKey] = useState<MetricKey | null>(null)
  const [range, setRange] = useState('0')

  const list = useLiveQuery(async () => {
    const n = new Map<string, number>()
    await db.sets.each((s) => { n.set(s.exerciseId, (n.get(s.exerciseId) ?? 0) + 1) })
    const found = (await db.exercises.bulkGet([...n.keys()])).filter((e) => e !== undefined)
    return { top: [...n].sort((a, b) => b[1] - a[1])[0]?.[0], exercises: found.sort((a, b) => a.title.localeCompare(b.title, 'es')) }
  })
  const current = id ?? list?.top
  const data = useLiveQuery(async () => {
    const ex = current ? await db.exercises.get(current) : undefined
    return ex ? { ex, perfs: await perfsOf(ex.id) } : null
  }, [current])

  if (!list) return null
  if (list.exercises.length === 0) return <div className="empty"><h2>Aún no hay datos</h2><p className="muted">Termina tu primer entreno y aquí verás cómo evoluciona cada ejercicio.</p></div>
  return (
    <>
      <label className="label">
        Ejercicio
        <select className="input" value={current ?? ''} onChange={(e) => { setMetricKey(null); navigate(`/stats/ejercicio/${e.target.value}`, { replace: true }) }}>
          {list.exercises.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
      </label>
      {data && (data.perfs.length === 0
        ? <p className="muted">Verás los datos cuando termines el entreno.</p>
        : <ExerciseBody ex={data.ex} perfs={data.perfs} metricKey={metricKey} setMetricKey={setMetricKey} range={range} setRange={setRange} />)}
    </>
  )
}

function ExerciseBody({ ex, perfs, metricKey, setMetricKey, range, setRange }: {
  ex: Exercise; perfs: Perf[]; metricKey: MetricKey | null; setMetricKey: (k: MetricKey) => void; range: string; setRange: (r: string) => void
}) {
  const metrics = metricsFor(ex)
  const metric = metrics.find((m) => m.key === metricKey) ?? metrics[0]!
  const points = useMemo<Point[]>(() => {
    const from = range === '0' ? 0 : Date.now() - Number(range) * 86_400_000
    return perfs.flatMap((p) => {
      const value = p.at >= from ? metric.value(ex, p) : null
      const best = p.sets.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps + b.seconds > a.reps + a.seconds) ? b : a))
      return value === null ? [] : [{ at: p.at, value, phase: p.phase, note: `${plural(p.sets.length, 'serie', 'series')}, la mejor ${setText(ex, best)}` }]
    })
    // metric se recrea en cada render; su clave basta.
  }, [ex, perfs, metric.key, range])
  const r = records(ex, perfs)
  const fun = funEquivalent(r.totalKg)
  const change = points.length > 1 && points[0]!.value > 0 ? points.at(-1)!.value / points[0]!.value - 1 : null

  return (
    <>
      <section className="records">
        <div className="best">
          <span className="muted small">Récord</span>
          <strong>{r.best ? setText(ex, r.best.set) : '-'}</strong>
          {r.best && <span className="small">{fmtDate(r.best.at)}</span>}
          {r.bestE1rm !== null && <span className="small">1RM estimado: {fmt(r.bestE1rm, 1)} kg</span>}
        </div>
        <div>
          <span className="muted small">Acumulado</span>
          {ex.kind === 'weight' ? <strong>{fmtMass(r.totalKg)}</strong>
            : ex.kind === 'bodyweight' ? <strong>{fmt(r.totalReps, 0)} reps</strong>
            : <strong>{fmt(r.totalSeconds / 60, 0)} min</strong>}
          {ex.kind === 'bodyweight' && r.totalKg > 0 && <span className="small">{fmtMass(r.totalKg)} de lastre</span>}
          {ex.kind === 'weight' && fun && <span className="small">{fun}</span>}
          <span className="small muted">en {plural(r.sessions, 'entreno', 'entrenos')}</span>
        </div>
      </section>
      <section className="stack">
        <h2>Evolución</h2>
        <Segmented label="Medida" value={metric.key} onChange={setMetricKey} options={metrics.map((m) => ({ value: m.key, label: m.label }))} />
        <div className="scroll-x" role="group" aria-label="Periodo">
          {RANGES.map((o) => <button key={o.value} className="toggle" aria-pressed={range === o.value} onClick={() => setRange(o.value)}>{o.label}</button>)}
        </div>
        {points.length === 0 ? <p className="muted">No hay datos en este periodo.</p> : (
          <>
            <PhaseChart points={points} unit={metric.unit} zero={metric.zero} label={`${metric.label} de ${ex.title}`} />
            {change !== null && <p><b>{change > 0 ? '+' : ''}{fmt(change * 100, 0)} %</b> desde el {fmtDate(points[0]!.at)}</p>}
            <p className="hint">{metric.hint}</p>
            <details className="more">
              <summary>Ver como tabla</summary>
              <table className="plain">
                <thead><tr><th>Fecha</th><th>Fase</th><th>{metric.label}</th></tr></thead>
                <tbody>{points.toReversed().map((p) => <tr key={p.at}><td>{fmtDate(p.at)}</td><td>{PHASES[p.phase]}</td><td>{fmt(p.value, 1)} {metric.unit}</td></tr>)}</tbody>
              </table>
            </details>
          </>
        )}
      </section>
    </>
  )
}

function HistoryList() {
  const [limit, setLimit] = useState(40)
  const data = useLiveQuery(async () => {
    const workouts = await db.workouts.orderBy('startedAt').reverse().filter((w) => w.status === 'done').limit(limit + 1).toArray()
    const counts = await Promise.all(workouts.map((w) => db.sets.where('workoutId').equals(w.id).count()))
    return workouts.map((w, i) => ({ ...w, count: counts[i]! }))
  }, [limit])
  if (!data) return null
  if (data.length === 0) return <div className="empty"><h2>Sin entrenos todavía</h2><p className="muted">Cada entreno que termines quedará guardado aquí.</p></div>
  const months = Map.groupBy(data.slice(0, limit), (w) => fmtMonth(w.startedAt))
  return (
    <>
      {[...months].map(([m, list]) => (
        <section key={m} className="stack">
          <h2>{m}</h2>
          <ul className="list">
            {list.map((w) => (
              <li key={w.id}>
                <Link className="item" to={`/historial/${w.id}`}>
                  <span className="grow"><b>{w.title}</b><span className="muted small">{fmtDay(w.startedAt)} · {plural(w.count, 'serie', 'series')}</span></span>
                  <PhaseChip phase={w.phase} /><ChevronRight color="var(--ink-2)" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {data.length > limit && <button className="btn" onClick={() => setLimit(limit + 40)}>Ver más</button>}
    </>
  )
}

export function Stats({ tab }: { tab: 'semana' | 'ejercicio' | 'historial' }) {
  const { id } = useParams()
  const tabs = [['semana', '/stats', 'Semana'], ['ejercicio', '/stats/ejercicio', 'Ejercicios'], ['historial', '/stats/historial', 'Historial']] as const
  return (
    <main className="screen">
      <Head title="Estadísticas" />
      <div className="body" style={{ paddingTop: 10 }}>
        <div className="seg">{tabs.map(([key, to, label]) => <Link key={key} to={to} replace aria-current={tab === key ? 'page' : undefined}>{label}</Link>)}</div>
        {tab === 'semana' ? <Week /> : tab === 'ejercicio' ? <ExerciseStats id={id} /> : <HistoryList />}
      </div>
    </main>
  )
}
