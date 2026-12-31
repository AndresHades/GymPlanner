import { useUi } from '../components/context'
import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Head, NumberInput, Segmented, Stepper, Switch } from '../components/ui'
import { appendExercise, removeExercise } from '../db/actions'
import { db, uid } from '../db/db'
import { KINDS, MUSCLES, MUSCLE_KEYS, type Exercise, type Kind, type Muscle } from '../db/types'
import { fmtClock } from '../domain/format'
import { REST_TABLE } from '../domain/rest'

const blank = (title: string): Exercise => ({
  id: uid(), title, description: '', muscle: 'pecho', secondary: [], kind: 'weight', compound: true,
  dumbbell: false, step: 2.5, restSec: null, archived: false, createdAt: Date.now(),
})

export function ExerciseEdit() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const fresh = id === 'nuevo'
  const found = useLiveQuery(async () => (fresh ? blank(params.get('titulo') ?? '') : (await db.exercises.get(id)) ?? null), [id])
  if (found === undefined) return <main className="screen" />
  if (found === null) return <main className="screen"><Head title="Ejercicio" back="/ejercicios" /><div className="body"><p>Este ejercicio ya no existe.</p></div></main>
  return <Form key={fresh ? 'nuevo' : found.id} initial={found} fresh={fresh} />
}

function Form({ initial, fresh }: { initial: Exercise; fresh: boolean }) {
  const navigate = useNavigate()
  const { toast, confirm } = useUi()
  const [params] = useSearchParams()
  const [ex, setEx] = useState(initial)
  const set = (patch: Partial<Exercise>) => setEx((e) => ({ ...e, ...patch }))

  const save = async () => {
    const title = ex.title.trim()
    if (!title) return toast('Ponle un título al ejercicio.', 'error')
    if (!ex.step) return toast('Indica el salto de peso.', 'error')
    const same = await db.exercises.filter((e) => e.id !== ex.id && !e.archived && e.title.toLowerCase() === title.toLowerCase()).first()
    if (same) return toast(`Ya tienes un ejercicio llamado «${same.title}».`, 'error')
    await db.exercises.put({ ...ex, title, dumbbell: ex.kind === 'weight' && ex.dumbbell, secondary: ex.secondary.filter((m) => m !== ex.muscle) })
    // Si se crea desde una sesión o un entreno, se añade allí directamente.
    const to = fresh ? (['sesion', 'entreno'] as const).find((k) => params.has(k)) : undefined
    const added = to && (await appendExercise(to, params.get(to)!, ex))
    toast(added ? `Ejercicio creado y añadido ${to === 'sesion' ? 'a la sesión' : 'al entreno'}` : fresh ? 'Ejercicio creado' : 'Ejercicio guardado')
    navigate(-1)
  }
  const remove = async () => {
    const ok = await confirm({ title: 'Borrar ejercicio', text: `«${initial.title}» se quitará de tus sesiones. Si ya lo has entrenado, su historial se conserva.`, ok: 'Borrar ejercicio', danger: true })
    if (!ok) return
    navigate('/ejercicios', { replace: true })
    await removeExercise(ex.id)
    toast('Ejercicio borrado')
  }

  return (
    <>
      <main className="screen">
        <Head title={fresh ? 'Ejercicio nuevo' : 'Ejercicio'} back>
          {!fresh && <button className="icon-btn" aria-label="Borrar ejercicio" onClick={() => void remove()}><Trash2 /></button>}
        </Head>
        <div className="body" style={{ paddingTop: 10 }}>
          <label className="label">Título<input className="input" maxLength={120} value={ex.title} onChange={(e) => set({ title: e.target.value })} placeholder="Por ejemplo, Curl de bíceps" /></label>
          <label className="label">Descripción<textarea className="input" maxLength={2000} value={ex.description} onChange={(e) => set({ description: e.target.value })} placeholder="Ajuste de la máquina, agarre..." /></label>
          <label className="label">
            Grupo muscular
            <select className="input" value={ex.muscle} onChange={(e) => set({ muscle: e.target.value as Muscle })}>
              {MUSCLE_KEYS.map((m) => <option key={m} value={m}>{MUSCLES[m]}</option>)}
            </select>
          </label>
          <div className="label">
            Tipo
            <Segmented label="Tipo" value={ex.compound ? 'multi' : 'iso'} onChange={(v) => set({ compound: v === 'multi' })} options={[{ value: 'multi', label: 'Multiarticular' }, { value: 'iso', label: 'Aislamiento' }]} />
            <small>Multiarticular: mueve más de una articulación, como la sentadilla. Decide el descanso.</small>
          </div>
          <div className="label">
            Qué se anota
            <Segmented label="Qué se anota" value={ex.kind} onChange={(kind: Kind) => set({ kind })} options={(Object.keys(KINDS) as Kind[]).map((k) => ({ value: k, label: k === 'time' ? <>{KINDS[k]} <small>(Isométrico)</small></> : KINDS[k] }))} />
            {ex.kind !== 'weight' && <small>En el peso anotarás solo los kilos de lastre que añadas.</small>}
          </div>
          {ex.kind === 'weight' && <Switch label="Con dos mancuernas" hint="Anotas el peso de una y el volumen se cuenta doble." checked={ex.dumbbell} onChange={(dumbbell) => set({ dumbbell })} />}
          <div className="label">
            Músculos que ayudan
            <div className="row wrap" style={{ gap: 8 }}>
              {MUSCLE_KEYS.filter((m) => m !== ex.muscle).map((m) => (
                <button key={m} type="button" className="toggle" aria-pressed={ex.secondary.includes(m)} onClick={() => set({ secondary: ex.secondary.includes(m) ? ex.secondary.filter((x) => x !== m) : [...ex.secondary, m] })}>{MUSCLES[m]}</button>
              ))}
            </div>
            <small>Cuentan media serie en las estadísticas, salvo que lo desactives en Opciones.</small>
          </div>
          <label className="label">
            Salto de peso (kg)
            <NumberInput value={ex.step || null} onChange={(n) => set({ step: n ?? 0 })} />
            <small>Lo mínimo que puedes añadir en tu gimnasio.</small>
          </label>
          <div className="label">
            Descanso entre series
            <Segmented label="Descanso" value={ex.restSec ? 'fixed' : 'auto'} onChange={(v) => set({ restSec: v === 'auto' ? null : 120 })} options={[{ value: 'auto', label: 'Automático' }, { value: 'fixed', label: 'Fijo' }]} />
            {ex.restSec
              ? <Stepper label="segundos" value={ex.restSec} step={15} min={15} max={900} onChange={(n) => set({ restSec: n || 15 })} />
              : <small>{REST_TABLE.map((r) => `RIR ${r.label}: ${fmtClock(ex.compound ? r.compound : r.isolation)}`).join(' · ')}</small>}
          </div>
        </div>
      </main>
      <div className="foot"><button className="btn primary big block" onClick={() => void save()}>Guardar ejercicio</button></div>
    </>
  )
}
