import { ChevronLeft, Minus, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { MUSCLES, PHASES, type Muscle, type Phase } from '../db/types'
import { fmt, parseNum } from '../domain/format'
import { UiContext, type Ask, type Tone } from './context'

/* ---------- Avisos y confirmaciones ---------- */

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; text: string; tone: Tone }[]>([])
  const [ask, setAsk] = useState<(Ask & { done: (ok: boolean) => void }) | null>(null)
  const next = useRef(0)

  const toast = useCallback((text: string, tone: Tone = 'success') => {
    const id = next.current++
    setToasts([{ id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 5000 : 2200)
  }, [])
  const confirm = useCallback((a: Ask) => new Promise<boolean>((done) => setAsk({ ...a, done })), [])
  const answer = (ok: boolean) => {
    ask?.done(ok)
    setAsk(null)
  }

  return (
    <UiContext value={useMemo(() => ({ toast, confirm }), [toast, confirm])}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
      </div>
      {ask && (
        <Sheet title={ask.title} onClose={() => answer(false)}>
          <p>{ask.text}</p>
          <div className="stack">
            <button className={`btn block ${ask.danger ? 'primary' : 'solid'}`} onClick={() => answer(true)}>{ask.ok}</button>
            <button className="btn block" onClick={() => answer(false)}>Cancelar</button>
          </div>
        </Sheet>
      )}
    </UiContext>
  )
}

/** Panel inferior. Se cierra con Atrás, tocando fuera o con la X. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-head">
        <h2>{title}</h2>
        <button className="icon-btn" aria-label="Cerrar" onClick={onClose}><X /></button>
      </div>
      <div className="sheet-body">{children}</div>
      {footer && <div className="foot">{footer}</div>}
    </dialog>
  )
}

/* ---------- Piezas ---------- */

export function Head({ title, back, children }: { title: string; back?: string | true; children?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="head">
      {back && (
        <button className="icon-btn" aria-label="Volver" onClick={() => (back === true ? navigate(-1) : navigate(back))}>
          <ChevronLeft size={28} />
        </button>
      )}
      <h1 className="grow">{title}</h1>
      {children}
    </header>
  )
}

export const MuscleChip = ({ muscle }: { muscle: Muscle }) => <span className="chip">{MUSCLES[muscle]}</span>
export const PhaseChip = ({ phase }: { phase: Phase }) => <span className={`chip ${phase}`}>{PHASES[phase]}</span>

export function Segmented<T extends string>({ label, value, options, onChange, fit }: {
  label: string
  /** Reparte el ancho según el texto en lugar de a partes iguales. */
  fit?: boolean
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
}) {
  return (
    <div className={fit ? 'seg fit' : 'seg'} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}><span>{o.label}</span></button>
      ))}
    </div>
  )
}

export function PhasePicker({ value, onChange }: { value: Phase | null; onChange: (p: Phase) => void }) {
  return (
    <Segmented
      label="Fase"
      fit
      value={(value ?? '') as Phase}
      onChange={onChange}
      options={(Object.keys(PHASES) as Phase[]).map((p) => ({
        value: p,
        label: <><span className="dot" style={{ background: `var(--${p})` }} />{PHASES[p]}</>,
      }))}
    />
  )
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <span className="grow">
        <b>{label}</b>
        {hint && <span className="hint" style={{ display: 'block' }}>{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Campo de texto que guarda al escribir sin perder la posición del cursor. */
export function TextField({ label, initial, onSave, multiline, placeholder, maxLength = 120 }: {
  label: string
  initial: string
  onSave: (v: string) => void
  multiline?: boolean
  placeholder?: string
  maxLength?: number
}) {
  const [text, setText] = useState(initial)
  const props = {
    className: 'input',
    value: text,
    placeholder,
    onChange: (e: { target: { value: string } }) => {
      setText(e.target.value)
      onSave(e.target.value)
    },
  }
  return (
    <label className="label">
      {label}
      {multiline ? <textarea {...props} maxLength={2000} /> : <input {...props} maxLength={maxLength} />}
    </label>
  )
}

/** Número decimal con coma. Mientras se escribe se respeta lo tecleado. */
export function NumberInput({ value, onChange, decimals = 2, className = 'input', ...rest }: {
  value: number | null
  onChange: (v: number | null) => void
  decimals?: number
  className?: string
  placeholder?: string
  'aria-label'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      {...rest}
      className={className}
      inputMode={decimals ? 'decimal' : 'numeric'}
      autoComplete="off"
      maxLength={7}
      value={draft ?? (value === null ? '' : fmt(value, decimals).replaceAll('.', ''))}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setDraft(e.target.value)
        const n = parseNum(e.target.value)
        onChange(n === null ? null : decimals ? Math.round(n * 100) / 100 : Math.floor(n))
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

export function Stepper({ label, value, onChange, step = 1, min = 0, max = 999, decimals = 0 }: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
  step?: number
  min?: number
  max?: number
  decimals?: number
}) {
  const move = (dir: 1 | -1) => onChange(Math.min(max, Math.max(min, Math.round(((value ?? 0) + dir * step) * 100) / 100)))
  return (
    <div className="stepper">
      <button type="button" aria-label={`Menos ${label}`} onClick={() => move(-1)}><Minus /></button>
      <label>
        <NumberInput value={value} onChange={onChange} decimals={decimals} className="" placeholder="0" />
        {label}
      </label>
      <button type="button" aria-label={`Más ${label}`} onClick={() => move(1)}><Plus /></button>
    </div>
  )
}

export function RirPicker({ value, onChange, label = 'RIR' }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <div className="rir" role="group" aria-label="RIR: repeticiones que te quedaban">
      <span>{label}</span>
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}>{n === 5 ? '5+' : n}</button>
      ))}
    </div>
  )
}

/** Barra con un disco por serie: se carga a medida que las haces. */
export function Barbell({ done, total }: { done: number; total: number }) {
  const n = Math.min(Math.max(done, total), 9)
  const height = (i: number) => 54 - Math.floor(i / 2) * 7
  return (
    <svg className="barbell" viewBox="0 0 360 58" role="img" aria-label={`${done} de ${total} series hechas`}>
      <rect x="0" y="26" width="360" height="6" rx="3" fill="#fff" />
      {[1, -1].map((side) => (
        <g key={side} transform={side === 1 ? undefined : 'translate(360 0) scale(-1 1)'}>
          <rect x="126" y="20" width="8" height="18" rx="2" fill="#fff" />
          {Array.from({ length: n }, (_, i) => (
            <rect
              key={i}
              x={112 - i * 13} y={29 - height(i) / 2} width="10" height={height(i)} rx="3"
              fill={i < done ? '#fff' : 'var(--field-deep)'}
              stroke={i < done ? '#fff' : 'rgb(255 255 255 / 0.55)'} strokeWidth="1.5"
            />
          ))}
        </g>
      ))}
    </svg>
  )
}

/** Disco de 25 kg de la portada. */
export const Plate = () => (
  <svg className="plate" viewBox="-200 -200 400 400" aria-hidden="true">
    <circle r="198" fill="var(--field-deep)" />
    <circle r="186" fill="light-dark(#d62a3a, #bd2130)" />
    <circle r="150" fill="none" stroke="var(--field-deep)" strokeWidth="7" />
    <circle r="92" fill="var(--field-deep)" />
    <circle r="84" fill="#e9eaec" />
    <path d="M-84 0A84 84 0 0 1 84 0Z" fill="#fff" />
    <circle r="50" fill="none" stroke="#c3c5ca" strokeWidth="5" />
    <circle r="27" fill="#17181a" />
    {[340, 100, 220].map((a) => (
      <rect key={a} x="-34" y="-135" width="68" height="30" rx="15" fill="var(--field-deep)" transform={`rotate(${a})`} />
    ))}
    <g fill="#fff" fontWeight="800" fontSize="42" textAnchor="middle" style={{ fontStretch: '80%' }}>
      <text transform="rotate(-80) translate(0 -106)">25 KG</text>
    </g>
  </svg>
)
