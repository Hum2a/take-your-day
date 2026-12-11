// Shared Persona-styled pickers for Take Your Day.
//
// Every choice field in the app goes through this one system so a stat,
// a slot, a Confidant, a date and a filter all feel like the same game:
// slanted black/red chips and cards, a gold starburst marker on the
// selected option, hard offset shadows. Original code, Persona-inspired,
// no Atlus assets. Values are exactly what the old native <select>
// elements submitted — only the picking changed.
//
// Accessibility: each picker is a labelled group of real <button>s with
// aria-pressed, so keyboard and screen-reader users get the same
// choices. Targets stay 44px+. Motion is a small press shift only, and
// index.css already disables transitions under prefers-reduced-motion.

import type { CSSProperties, ReactNode } from 'react'
import { clampStep, dateQuickOptions } from '../lib/logic'
import { todayISO } from '../lib/types'

export interface PickerOption<T extends string> {
  value: T
  label: string
  /** Small second line: what this choice means. */
  sub?: string
  /** Leading glyph (weather icon, spot icon, stat mark…). */
  icon?: string
  /** Accent colour for the option's slash edge (stat / Confidant colour). */
  accent?: string
  /** Small tag shown on the option, e.g. "Taken" on an Arcana. */
  badge?: string
  disabled?: boolean
}

export type PickerLayout = 'chips' | 'cards' | 'grid'

/** The one picker: slanted chips, stacked cards, or a grid of chips. */
export function ChipPicker<T extends string>(props: {
  label: string
  value: T
  options: PickerOption<T>[]
  onChange: (value: T) => void
  layout?: PickerLayout
  /** Long card lists (requests, Confidants) scroll inside their field. */
  scrollable?: boolean
  disabled?: boolean
  /** Extra copy under the label, e.g. an empty-state pointer. */
  hint?: ReactNode
}) {
  const { label, value, options, onChange, layout = 'chips', scrollable, disabled, hint } = props
  return (
    <div className="picker-field">
      <span className="picker-label">{label}</span>
      {hint}
      <div className={`picker-options picker-options--${layout}${scrollable ? ' picker-options--scroll' : ''}`} role="group" aria-label={label}>
        {options.map((option, i) => {
          const selected = option.value === value
          const style = option.accent
            ? ({ '--picker-accent': option.accent } as CSSProperties)
            : undefined
          return (
            <button
              key={option.value || `empty-${i}`}
              type="button"
              className={`picker-option ${selected ? 'selected' : ''} ${option.accent ? 'has-accent' : ''}`}
              style={style}
              aria-pressed={selected}
              disabled={disabled || option.disabled}
              onClick={() => onChange(option.value)}
            >
              <span className="picker-star" aria-hidden="true">
                {selected ? '★' : '☆'}
              </span>
              <span className="picker-option-main">
                <span className="picker-option-label">
                  {option.icon ? `${option.icon} ` : ''}
                  {option.label}
                  {option.badge ? <span className="picker-badge">{option.badge}</span> : null}
                </span>
                {option.sub ? <span className="picker-option-sub">{option.sub}</span> : null}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A yes/no choice as one slanted toggle card (free action, sound…). */
export function TogglePicker(props: {
  label: string
  sub?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  const { label, sub, checked, onChange, disabled } = props
  return (
    <button
      type="button"
      className={`picker-toggle ${checked ? 'selected' : ''}`}
      aria-pressed={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="picker-star" aria-hidden="true">
        {checked ? '★' : '☆'}
      </span>
      <span className="picker-option-main">
        <span className="picker-option-label">{label}</span>
        {sub ? <span className="picker-option-sub">{sub}</span> : null}
      </span>
      <span className="picker-toggle-state" aria-hidden="true">
        {checked ? 'ON' : 'OFF'}
      </span>
    </button>
  )
}

/** A small rank/number choice: − value + , clamped to its bounds. */
export function StepperPicker(props: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  format?: (value: number) => string
  disabled?: boolean
}) {
  const { label, value, min, max, onChange, format, disabled } = props
  const shown = format ? format(value) : String(value)
  return (
    <div className="picker-field">
      <span className="picker-label">{label}</span>
      <div className="picker-stepper" role="group" aria-label={label}>
        <button
          type="button"
          className="picker-step-btn"
          aria-label={`Decrease ${label}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(clampStep(value, min, max, -1))}
        >
          −
        </button>
        <span className="picker-step-value" aria-live="polite">
          {shown}
        </span>
        <button
          type="button"
          className="picker-step-btn"
          aria-label={`Increase ${label}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(clampStep(value, min, max, 1))}
        >
          ＋
        </button>
      </div>
    </div>
  )
}

function chosenDateLabel(iso: string): string {
  if (!iso) return 'No date chosen'
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

/** Quick date chips (Today / Tomorrow / +3 / +7) with the native date
 *  input kept as the precise fallback. Same ISO value either way. */
export function DatePicker(props: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
}) {
  const { label, value, onChange, required } = props
  const quick = dateQuickOptions(todayISO())
  return (
    <div className="picker-field">
      <span className="picker-label">{label}</span>
      <div className="picker-options picker-options--chips" role="group" aria-label={`${label} quick choices`}>
        {quick.map((option) => {
          const selected = option.date === value
          return (
            <button
              key={option.key}
              type="button"
              className={`picker-option ${selected ? 'selected' : ''}`}
              aria-pressed={selected}
              onClick={() => onChange(option.date)}
            >
              <span className="picker-star" aria-hidden="true">
                {selected ? '★' : '☆'}
              </span>
              <span className="picker-option-main">
                <span className="picker-option-label">{option.label}</span>
              </span>
            </button>
          )
        })}
      </div>
      <label className="picker-date-exact">
        Exact date
        <input
          type="date"
          value={value}
          required={required}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label} exact date`}
        />
      </label>
      <p className="picker-chosen" aria-live="polite">
        ◆ {chosenDateLabel(value)}
      </p>
    </div>
  )
}
