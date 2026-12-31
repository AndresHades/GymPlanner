import { useUi } from '../components/context'
import { ScienceNote } from '../components/ScienceNote'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Share2, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { download, share } from '../components/files'
import { PhaseChart } from '../components/PhaseChart'
import { Head, NumberInput, PhasePicker, Segmented, Switch } from '../components/ui'
import { useRestore } from '../components/useRestore'
import { addBodyWeight, db, saveProfile, setGoal, setPhase } from '../db/db'
import { exportBackup } from '../db/transfer'
import { DEFAULT_GOAL, defaultGoals, MUSCLES, MUSCLE_KEYS, PHASES, type Goal, type Muscle, type PhaseChange, type Profile } from '../db/types'
import { fmt, fmtAgo, fmtClock, fmtDate } from '../domain/format'
import { PROGRESSION_TABLE, progressionPlan } from '../domain/progression'
import { REST_TABLE } from '../domain/rest'
import { validYear } from './Onboarding'

function BodyWeightSection({ phases }: { phases: PhaseChange[] }) {
  const { toast } = useUi()
  const [kg, setKg] = useState<number | null>(null)
  const list = useLiveQuery(() => db.bodyWeights.orderBy('at').toArray())
  const points = useMemo(
    () => list?.map((b) => ({ at: b.at, value: b.kg, phase: phases.findLast((p) => p.since <= b.at)?.phase ?? phases[0]?.phase ?? 'mantenimiento' })) ?? [],
    [list, phases],
  )
  const last = list?.at(-1)
  const before = list?.at(-2)
  const save = async () => {
    if (kg === null || kg < 30 || kg > 300) return toast('Escribe un peso entre 30 y 300 kg.', 'error')
    await addBodyWeight(kg)
    setKg(null)
    toast('Peso guardado')
  }
  return (
    <section className="stack">
      <h2>Peso corporal</h2>
      {last ? (
        <p>
          <b style={{ fontSize: 27, fontStretch: '80%', fontWeight: 800 }}>{fmt(last.kg, 1)} kg</b> <span className="muted">{fmtAgo(last.at)}</span>
          {before && <span className="muted" style={{ display: 'block' }}>Antes: {fmt(before.kg, 1)} kg, {fmtAgo(before.at)} ({last.kg > before.kg ? '+' : ''}{fmt(last.kg - before.kg, 1)} kg)</span>}
        </p>
      ) : <p className="muted">Aún no has apuntado tu peso.</p>}
      <div className="row">
        <NumberInput value={kg} onChange={setKg} decimals={1} placeholder="Peso nuevo, en kg" aria-label="Peso nuevo, en kg" />
        <button className="btn primary" onClick={() => void save()}>Guardar</button>
      </div>
      {points.length > 1 && <PhaseChart points={points} unit="kg" zero={false} label="Peso corporal" />}
    </section>
  )
}

const ageOf = (p: Profile) => (p.birthYear ? new Date().getFullYear() - p.birthYear : null)
const save = (patch: Partial<Profile>) => void saveProfile(patch)

/** Objetivos semanales por grupo. Vacío o 0 = sin objetivo. */
function Goals({ goals }: { goals: Profile['goals'] }) {
  const { toast, confirm } = useUi()
  const reset = async () => {
    if (!(await confirm({ title: 'Restablecer objetivos', text: 'Se perderán los que hayas cambiado en todos los grupos.', ok: 'Restablecer', danger: true }))) return
    await saveProfile({ goals: defaultGoals() })
    toast('Objetivos restablecidos')
  }
  const cell = (m: Muscle, key: keyof Goal, max: number, name: string) => (
    <NumberInput
      value={goals[m][key] || null} decimals={0} placeholder="–" className="input goal"
      aria-label={`${name} por semana, ${MUSCLES[m]}`}
      onChange={(n) => void setGoal(m, { [key]: Math.min(max, n ?? 0) })}
    />
  )
  return (
    <details className="more" open>
      <summary>Objetivos por grupo muscular</summary>
      <div className="stack">
        <table className="goals">
          <thead><tr><th>Por semana</th><th>Sesiones</th><th>Series</th></tr></thead>
          <tbody>
            {MUSCLE_KEYS.map((m) => (
              <tr key={m}><th scope="row">{MUSCLES[m]}</th><td>{cell(m, 'sessions', 14, 'Sesiones')}</td><td>{cell(m, 'sets', 99, 'Series')}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="hint">Deja una casilla vacía si no quieres objetivo en ese grupo.</p>
        <button className="btn ghost" onClick={() => void reset()}>
          Volver a {DEFAULT_GOAL.sessions} sesiones y {DEFAULT_GOAL.sets} series
        </button>
      </div>
    </details>
  )
}

function Config({ profile }: { profile: Profile }) {
  const { toast } = useUi()
  const restore = useRestore()
  const auto = progressionPlan(ageOf(profile), null)

  const backup = async (how: 'save' | 'send') => {
    const now = new Date()
    const name = `gymplanner-copia-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const text = await exportBackup()
    if (how === 'save') download(name, text)
    else if ((await share(name, text, 'Copia de GymPlanner')) === 'cancelled') return
    await saveProfile({ lastBackupAt: Date.now() })
    toast(how === 'save' ? 'Copia guardada en Descargas' : 'Copia creada')
  }

  return (
    <>
        <section className="stack">
          <h2>Sobrecarga progresiva</h2>
          <Switch label="Sugerir antes de cada ejercicio" checked={profile.suggestions} onChange={(suggestions) => save({ suggestions })} />
          {profile.suggestions && (
            <div className="label">
              Sesiones seguidas cumpliendo para sugerir
              <Segmented
                label="Sesiones seguidas cumpliendo para sugerir" value={String(profile.progressionSessions ?? 'auto')}
                onChange={(v) => save({ progressionSessions: v === 'auto' ? null : Number(v) })}
                options={[{ value: 'auto', label: `Auto (${auto.sessions})` }, ...['2', '3', '4', '5'].map((v) => ({ value: v, label: v }))]}
              />
            </div>
          )}
          <ScienceNote title="Cómo se decide" sources={['acsm2009', 'plotkin']}>
            <p>Primero sumas repeticiones con el mismo peso. Cuando llegas arriba del rango en todas las series, varias sesiones seguidas, toca subir.</p>
            <table className="plain">
              <thead><tr><th>Edad</th><th>Sesiones seguidas</th><th>Multiarticular</th><th>Aislamiento</th></tr></thead>
              <tbody>{PROGRESSION_TABLE.map((r) => <tr key={r.label}><td>{r.label}</td><td>{r.sessions}</td><td>+{fmt(r.compound * 100, 1)} %</td><td>+{fmt(r.isolation * 100, 1)} %</td></tr>)}</tbody>
            </table>
            <p>La base es la guía de la ACSM (2009): subir entre un 2 y un 10 % tras superar el objetivo en dos sesiones seguidas, menos en músculos pequeños. Sumar repeticiones o peso da resultados parecidos (Plotkin, 2022).</p>
            <p>Ningún estudio fija un número de sesiones según la edad. Las filas de menores de 18 y de 65 o más son un margen de prudencia.</p>
          </ScienceNote>
        </section>

        <section className="stack">
          <h2>Descanso y pantalla</h2>
          <Switch label="Temporizador de descanso" hint="Arranca al guardar cada serie." checked={profile.restTimer} onChange={(restTimer) => save({ restTimer })} />
          <Switch label="Sonido al terminar" checked={profile.sound} onChange={(sound) => save({ sound })} />
          <Switch label="Vibración al terminar" checked={profile.vibrate} onChange={(vibrate) => save({ vibrate })} />
          <Switch label="Pantalla encendida al entrenar" hint="Con la pantalla apagada, el aviso puede no sonar." checked={profile.keepAwake} onChange={(keepAwake) => save({ keepAwake })} />
          <ScienceNote title="Tiempos de descanso" sources={['singer', 'salles']}>
            <table className="plain">
              <thead><tr><th>RIR de la serie</th><th>Multiarticular</th><th>Aislamiento</th></tr></thead>
              <tbody>{REST_TABLE.map((r) => <tr key={r.label}><td>{r.label}</td><td>{fmtClock(r.compound)}</td><td>{fmtClock(r.isolation)}</td></tr>)}</tbody>
            </table>
            <p>Para ganar músculo conviene descansar más de 60 segundos, sin mejora clara a partir de 90 (Singer, 2024). Para ganar fuerza, mejor de 3 a 5 minutos (De Salles, 2009). El ajuste por RIR es orientativo.</p>
            <p>Puedes fijar otro tiempo en cada ejercicio.</p>
          </ScienceNote>
        </section>

        <section className="stack">
          <h2>Estadísticas de la semana</h2>
          <Switch label="Mostrar barras de progreso" hint="Si lo quitas, verás solo el total." checked={profile.showGoals} onChange={(showGoals) => save({ showGoals })} />
          <Switch label="Contar las series indirectas" hint="Si un músculo solo ayuda en un ejercicio, cada serie le suma 0,5." checked={profile.countIndirect} onChange={(countIndirect) => save({ countIndirect })} />
          {profile.showGoals && <Goals goals={profile.goals} />}
          <ScienceNote title="De dónde salen estos números" sources={['acsm2026', 'acsmWeb', 'pelland', 'refalo', 'radaelli']}>
            <p>La guía de la ACSM (2026) propone unas 10 series por grupo muscular y semana para ganar músculo, y uno de sus autores aconseja trabajar cada grupo al menos dos veces. Es una referencia, no un mínimo obligatorio.</p>
            <p>No hay cifras fiables para cada músculo, ni motivos claros para cambiarlas según el sexo (Refalo, 2025). En personas mayores, menos series también dan resultado (Radaelli, 2025).</p>
            <p>Contar 0,5 por serie indirecta es lo que mejor encajó al comparar 67 estudios (Pelland, 2024, sin revisión por pares). Es una media: no todos los ejercicios ayudan igual.</p>
          </ScienceNote>
        </section>

        <section className="stack">
          <h2>Copia de seguridad</h2>
          <p className="muted">Tus datos solo están en este móvil. {profile.lastBackupAt ? `Última copia: ${fmtAgo(profile.lastBackupAt)}.` : 'Aún no has hecho ninguna copia.'}</p>
          <button className="btn solid" onClick={() => void backup('save')}><Download size={20} />Guardar copia</button>
          <button className="btn ghost" onClick={() => void backup('send')}><Share2 size={20} />Enviar copia a otro sitio</button>
          <button className="btn ghost" onClick={() => void restore()}><Upload size={20} />Restaurar una copia</button>
        </section>

        {import.meta.env.DEV && (
          <button className="link" onClick={() => void import('../dev/demo').then((m) => m.loadDemo()).then(() => toast('Datos de ejemplo cargados'))}>
            Cargar datos de ejemplo (solo en desarrollo, borra lo que haya)
          </button>
        )}
        <p className="muted small">GymPlanner 1.2</p>
    </>
  )
}

function Personal({ profile }: { profile: Profile }) {
  const { toast } = useUi()
  const [year, setYear] = useState(profile.birthYear)
  const phases = useLiveQuery(() => db.phases.orderBy('since').toArray())
  const current = phases?.at(-1)
  const age = ageOf(profile)
  return (
    <>
        <section className="stack">
          <h2>Fase actual</h2>
          <PhasePicker value={current?.phase ?? null} onChange={(p) => void setPhase(p).then(() => toast(`Fase: ${PHASES[p].toLowerCase()}`))} />
          <p className="hint">{current ? `Desde el ${fmtDate(current.since)}. ` : ''}Los próximos entrenos se guardarán con esta fase.</p>
        </section>

        {phases && <BodyWeightSection phases={phases} />}

        <label className="label">
          <h2>Edad</h2>
          <NumberInput
            value={year} decimals={0} placeholder="Año de nacimiento" aria-label="Año de nacimiento"
            onChange={(y) => { setYear(y); if (y === null || validYear(y)) save({ birthYear: y }) }}
          />
          <small>{age ? `Año de nacimiento. Tienes ${age} años o los cumples este año.` : 'Escribe tu año de nacimiento.'}</small>
        </label>
    </>
  )
}

export function Options({ tab, profile }: { tab: 'config' | 'perfil'; profile: Profile }) {
  return (
    <main className="screen">
      <Head title="Opciones" />
      <div className="body" style={{ paddingTop: 10, gap: 34 }}>
        <div className="seg">
          <Link to="/opciones" replace aria-current={tab === 'config' ? 'page' : undefined}>Configuración</Link>
          <Link to="/opciones/perfil" replace aria-current={tab === 'perfil' ? 'page' : undefined}>Perfil</Link>
        </div>
        {tab === 'config' ? <Config profile={profile} /> : <Personal profile={profile} />}
      </div>
    </main>
  )
}
