import { useState, type KeyboardEvent, type ReactNode } from 'react'

const tidy = (n: number) => String(Math.round(n * 100) / 100)

interface NumberFieldProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onCommit: (value: number) => void
}

/**
 * A number that applies on Enter or when you leave the field, not while typing, so passing
 * through "1" on the way to "100" never squeezes the hall. Up and down arrows apply at once.
 */
export function NumberField({ label, value, min, max, step = 1, unit = 'ft', onCommit }: NumberFieldProps) {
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
    <label className="field">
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
    </label>
  )
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (value: T) => void
}) {
  return (
    <label className="field">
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
