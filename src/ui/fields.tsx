import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { PLAN_LIMITS } from '../planner/request'

const tidy = (n: number) => String(Math.round(n * 100) / 100)

interface NumberFieldProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  /** Explains the field underneath, and gives it a row of its own. */
  hint?: string
  onCommit: (value: number) => void
}

/**
 * A number that applies on Enter or when you leave the field, not while typing, so passing
 * through "1" on the way to "100" never squeezes the hall. Up and down arrows apply at once.
 */
export function NumberField({ label, value, min, max, step = 1, unit = 'ft', hint, onCommit }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)

  const apply = (text: string) => {
    setDraft(null)
    const number = Number(text)
    if (text.trim() === '' || !Number.isFinite(number)) return
    const next = Math.min(max, Math.max(min, number))
    if (Math.abs(next - value) > 0.001) onCommit(next)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && draft !== null) apply(draft)
    if (event.key === 'Escape') setDraft(null)
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      apply(String(Number(draft ?? value) + (event.key === 'ArrowUp' ? step : -step)))
    }
  }
  return (
    <label className={hint ? 'field wide' : 'field'}>
      <span>{label}</span>
      <span className="field-input">
        <input
          inputMode="decimal"
          value={draft ?? tidy(value)}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={() => draft !== null && apply(draft)}
          onKeyDown={onKeyDown}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function SittingsField({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  return (
    <NumberField
      label="Sittings (food rounds)"
      unit=""
      value={value}
      min={1}
      max={PLAN_LIMITS.sittings}
      hint="One sitting is one round of guests eating at the same seats."
      onCommit={(n) => onCommit(Math.round(n))}
    />
  )
}

/** Shows how sittings multiply the seats. */
export function Served({ seats, sittings }: { seats: number; sittings: number }) {
  const many = (n: number) => n.toLocaleString('en-US')
  return (
    <>
      {many(seats)} seats × {sittings} {sittings === 1 ? 'sitting' : 'sittings'} = <strong>{many(seats * sittings)}</strong> guests served
    </>
  )
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  wide = false,
  onChange,
}: {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  /** Gives the field a row of its own. */
  wide?: boolean
  onChange: (value: T) => void
}) {
  return (
    <label className={wide ? 'field wide' : 'field'}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export function FieldGrid({ children }: { children: ReactNode }) {
  return <div className="field-grid">{children}</div>
}
