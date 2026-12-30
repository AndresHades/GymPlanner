import { useUi } from '../components/context'
import { useState } from 'react'
import { NumberInput, PhasePicker, Plate } from '../components/ui'
import { useRestore } from '../components/useRestore'
import { addBodyWeight, saveProfile, setPhase } from '../db/db'
import type { Phase } from '../db/types'

export const validYear = (y: number | null) => y !== null && y >= 1920 && y <= new Date().getFullYear() - 10

export function Onboarding() {
  const { toast } = useUi()
  const restore = useRestore()
  const [kg, setKg] = useState<number | null>(null)
  const [year, setYear] = useState<number | null>(null)
  const [phase, setPhaseValue] = useState<Phase>('mantenimiento')

  const start = async () => {
    if (kg !== null && (kg < 30 || kg > 300)) return toast('Revisa el peso: debe estar entre 30 y 300 kg.', 'error')
    if (year !== null && !validYear(year)) return toast('Revisa el año de nacimiento.', 'error')
    // Pide al navegador que no borre los datos si falta espacio.
    void navigator.storage?.persist?.()
    if (kg !== null) await addBodyWeight(kg)
    await setPhase(phase)
    await saveProfile({ onboarded: true, birthYear: year })
  }

  return (
    <main className="screen">
      <div className="field hero" style={{ minHeight: 250 }}>
        <Plate />
        <h1>GymPlanner</h1>
        <p style={{ maxWidth: '22em' }}>Apunta tus series y comprueba si progresas. Todo se guarda en este móvil.</p>
      </div>
      <div className="body">
        <label className="label">
          Tu peso (kg)
          <NumberInput value={kg} onChange={setKg} decimals={1} placeholder="Por ejemplo, 78,5" />
        </label>
        <label className="label">
          Año de nacimiento
          <NumberInput value={year} onChange={setYear} decimals={0} placeholder="Por ejemplo, 1990" />
          <small>La edad ajusta las sugerencias para subir de peso.</small>
        </label>
        <div className="label">
          ¿En qué fase estás?
          <PhasePicker value={phase} onChange={setPhaseValue} />
          <small>Colorea tus gráficas. Podrás cambiarla en Opciones, pestaña Perfil.</small>
        </div>
        <button className="btn primary big" onClick={() => void start()}>Empezar</button>
        <button className="link" onClick={() => void restore()}>Ya la usaba: restaurar una copia</button>
      </div>
    </main>
  )
}
