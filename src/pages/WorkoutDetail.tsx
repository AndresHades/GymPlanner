import { useUi } from '../components/context'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { rirText, SetSheet, setText } from '../components/SetSheet'
import { Head, PhaseChip } from '../components/ui'
import { deleteWorkout, perfsOf } from '../db/actions'
import { db } from '../db/db'
import type { Exercise, SetEntry } from '../db/types'
import { fmtDay, fmtDuration, fmtMass } from '../domain/format'
import { newRecords, setVolume } from '../domain/metrics'

/** Resumen al terminar y detalle desde el historial: es la misma pantalla. */
export function WorkoutDetail() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const just = params.has('fin')
  const navigate = useNavigate()
  const { confirm, toast } = useUi()
  const [editing, setEditing] = useState<{ ex: Exercise; set: SetEntry } | null>(null)

  const data = useLiveQuery(async () => {
    const w = await db.workouts.get(id)
    if (!w) return null
    const sets = await db.sets.where('workoutId').equals(id).sortBy('at')
    const ids = [...new Set(sets.map((s) => s.exerciseId))]
    const blocks = await Promise.all(ids.map(async (exId) => {
      const ex = await db.exercises.get(exId)
      if (!ex) return null
      const perfs = await perfsOf(exId)
      const i = perfs.findIndex((p) => p.workoutId === id)
      return { ex, sets: sets.filter((s) => s.exerciseId === exId), prs: i > 0 ? newRecords(ex, perfs.slice(0, i), perfs[i]!) : [] }
    }))
    return { w, sets, blocks: blocks.filter((b) => b !== null) }
  }, [id])

  if (data === undefined) return <main className="screen" />
  if (data === null) return <main className="screen"><Head title="Entreno" back="/stats/historial" /><div className="body"><p>Este entreno ya no existe.</p></div></main>
  const { w, sets, blocks } = data
  const volume = blocks.reduce((a, b) => a + b.sets.reduce((x, s) => x + setVolume(b.ex, s), 0), 0)
  const prs = blocks.filter((b) => b.prs.length > 0)

  const remove = async () => {
    const ok = await confirm({ title: 'Borrar entreno', text: 'Desaparecerá también de las gráficas y los récords. No se puede deshacer.', ok: 'Borrar entreno', danger: true })
    if (!ok) return
    navigate('/stats/historial', { replace: true })
    await deleteWorkout(id)
    toast('Entreno borrado')
  }

  return (
    <main className="screen">
      <Head title={just ? 'Entreno terminado' : w.title} back={just ? '/' : true}>
        <button className="icon-btn" aria-label="Borrar entreno" onClick={() => void remove()}><Trash2 /></button>
      </Head>
      <div className="body" style={{ paddingTop: 10 }}>
        <div className="row wrap">{just && <b>{w.title}</b>}<span className="muted">{fmtDay(w.startedAt)}</span><PhaseChip phase={w.phase} /></div>
        <div className="tiles">
          <div><span>Duración</span><strong>{fmtDuration((w.finishedAt ?? Date.now()) - w.startedAt)}</strong></div>
          <div><span>Series</span><strong>{sets.length}</strong></div>
          <div><span>Volumen</span><strong>{fmtMass(volume)}</strong></div>
        </div>
        {prs.length > 0 && (
          <div className="tip load-up">
            <Trophy size={24} aria-hidden="true" />
            <div className="stack tight">
              <h3>{prs.length === 1 ? 'Has batido un récord' : `Récords en ${prs.length} ejercicios`}</h3>
              {prs.map((b) => <p key={b.ex.id} className="small"><b>{b.ex.title}:</b> {b.prs.join(', ')}</p>)}
            </div>
          </div>
        )}
        {blocks.map(({ ex, sets: list }) => (
          <section key={ex.id}>
            <h3 style={{ marginBottom: 6 }}>{ex.title}</h3>
            <table className="sets">
              <tbody>
                {list.map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td><td><b>{setText(ex, s)}</b></td><td className="muted">{rirText(s.rir)}</td>
                    <td><button className="icon-btn" aria-label={`Corregir serie ${i + 1} de ${ex.title}`} onClick={() => setEditing({ ex, set: s })}><Pencil size={19} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        {just && <button className="btn primary big" onClick={() => navigate('/', { replace: true })}>Listo</button>}
      </div>
      {editing && <SetSheet ex={editing.ex} set={editing.set} onClose={() => setEditing(null)} />}
    </main>
  )
}
