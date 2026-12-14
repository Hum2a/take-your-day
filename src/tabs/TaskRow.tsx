// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useState } from 'react'
import {
  ChipPicker,
  TogglePicker,
} from '../components/Pickers'
import {
  Highlighter,
  PersonaIcon,
} from '../components/effects'
import {
  ReminderPicker,
} from '../components/settings/SettingsSection'
import {
  formatMoney,
  hasRainBonus,
  isOutdoorBlocked,
  slotLabel,
  withDefaultLocations,
} from '../lib/logic'
import {
  STATS,
  type AppState,
  type Difficulty,
  type Recurrence,
  type Slot,
  type StatKey,
  type Task,
  type TaskSetting,
  type Weather,
} from '../lib/types'
import {
  type ReminderUi,
  confidantOptions,
  locationOptions,
  slotOptions,
  statOptions,
} from './shared'

export function TaskRow(props: {
  task: Task
  state: AppState
  weather: Weather
  onComplete: (t: Task) => void
  onUndo: (t: Task) => void
  onDelete?: (t: Task) => void
  onSlot?: (t: Task) => void
  reminders?: ReminderUi
}) {
  const { task, state, weather, onComplete, onUndo, onDelete, onSlot, reminders } = props
  const confidant = state.confidants.find((c) => c.id === task.confidantId)
  const statLabels = task.stats.map((k) => STATS.find((s) => s.key === k)?.label).join(' + ')
  const xp = task.difficulty === 'hard' ? 2 : 1
  const blocked = !task.done && isOutdoorBlocked(task, weather)
  const rainBonus = !task.done && hasRainBonus(task, weather)
  const locationName = task.location
    ? state.locations?.find((l) => l.id === task.location)?.name ?? task.location
    : undefined
  return (
    <div className={`task-row ${task.done ? 'done' : ''} ${blocked ? 'blocked' : ''}`} id={`task-${task.id}`}>
      <div className="task-main">
        <strong>{task.done ? <Highlighter>{task.title}</Highlighter> : task.title}</strong>
        <span className="task-meta">
          {statLabels} · +{xp} XP{rainBonus ? ' +1 rain' : ''}{task.difficulty === 'hard' ? ' (hard)' : ''}
          {confidant ? ` · ♥ ${confidant.name}` : ''}
          {task.slot ? ` · ${slotLabel(task.slot, state.lifeStage)}` : ''}
          {task.freeAction ? ' · Free action' : ''}
          {task.recurring && task.recurring !== 'none' ? ` · ${task.recurring}` : ''}
          {task.setting === 'outdoor' ? ' · Outdoors' : task.setting === 'indoor' ? ' · Indoors' : ''}
          {task.fusedFrom ? ' · Fused' : ''}
          {task.yen ? ` · ${state.lifeStage === 'nine-to-five' ? 'pay ' : ''}${formatMoney(task.yen, task.currency ?? 'JPY', state.presets)}` : ''}
          {locationName ? ` · 📍 ${locationName}` : ''}
        </span>
        {blocked && <span className="blocked-note">☂ Blocked today — it is raining. Indoor tasks earn +1 XP instead.</span>}
      </div>
      <div className="task-actions">
        {task.done ? (
          <button className="btn-ghost btn-small" onClick={() => onUndo(task)}>Undo</button>
        ) : (
          <button className="btn-primary btn-small" disabled={blocked} onClick={() => onComplete(task)}>
            {blocked ? 'Rained off' : <><PersonaIcon name="check" size={16} /> Complete</>}
          </button>
        )}
        {!task.done && onSlot && (
          <button
            className="btn-ghost btn-small"
            onClick={() => onSlot(task)}
            title="Put this in today's first free slot"
          >
            <PersonaIcon name="plus" size={15} /> Slot
          </button>
        )}
        {onDelete && (
          <button
            className="btn-ghost btn-small delete-btn"
            onClick={() => onDelete(task)}
            aria-label={`Delete ${task.title}`}
            title="Delete this request"
          >
            × Delete
          </button>
        )}
      </div>
      {reminders && !task.autoJobShift && (
        <ReminderPicker kind="task" id={task.id} title={task.title} done={task.done} reminders={reminders} />
      )}
    </div>
  )
}

/* ---------------- Add task ---------------- */

export function AddTaskForm(props: {
  state: AppState
  onAdd: (i: {
    title: string
    stats: StatKey[]
    confidantId?: string
    difficulty: Difficulty
    slot?: Slot
    freeAction?: boolean
    setting?: TaskSetting
    recurring?: Recurrence
    jobId?: string
    yen?: number
    location?: string
  }) => void
  preset?: { slot?: Slot; confidantId?: string } | null
}) {
  const { state, onAdd, preset } = props
  const [title, setTitle] = useState('')
  const [stat, setStat] = useState<StatKey>('knowledge')
  const [confidantId, setConfidantId] = useState(preset?.confidantId ?? '')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [slot, setSlot] = useState(preset?.slot ?? '')
  const [freeAction, setFreeAction] = useState(false)
  const [setting, setSetting] = useState<TaskSetting>('any')
  const [recurring, setRecurring] = useState<Recurrence>('none')
  const [location, setLocation] = useState('')
  // Quick-add first: title + stat. The full form is one tap away, and a
  // per-slot add or "add a task with them" opens it expanded, pre-filled
  // (the form remounts on a new preset — see taskFormKey in App).
  const [expanded, setExpanded] = useState(!!preset)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    onAdd({
      title: trimmed,
      stats: [stat],
      confidantId: confidantId || undefined,
      difficulty,
      slot: freeAction ? undefined : (slot as Slot) || undefined,
      freeAction: freeAction || undefined,
      setting: setting === 'any' ? undefined : setting,
      recurring: recurring === 'none' ? undefined : recurring,
      location: location || undefined,
    })
    setTitle('')
    setSlot('')
    setFreeAction(false)
  }

  return (
    <form className="form-card" id="add-task-form" onSubmit={submit}>
      <h3>Add a request</h3>
      <label>
        What needs doing?
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Go for a run" required />
      </label>
      <ChipPicker label="Trains" value={stat} onChange={setStat} options={statOptions()} />
      {expanded ? (
        <>
          <ChipPicker
            label="Difficulty"
            value={difficulty}
            onChange={setDifficulty}
            options={[
              { value: 'normal', label: 'Normal', sub: '+1 XP' },
              { value: 'hard', label: 'Hard', sub: '+2 XP — the scary one' },
            ]}
          />
          <ChipPicker
            label="Where?"
            value={setting}
            onChange={setSetting}
            options={[
              { value: 'any', label: 'Anywhere' },
              { value: 'indoor', label: 'Indoors', sub: '+1 XP in the rain' },
              { value: 'outdoor', label: 'Outdoors', sub: 'Rained off in the rain' },
            ]}
          />
          <ChipPicker
            label="Time slot"
            layout="cards"
            value={slot}
            onChange={setSlot}
            disabled={freeAction}
            hint={freeAction ? <p className="hint">Free actions never use a slot.</p> : undefined}
            options={[
              { value: '', label: 'No slot', sub: 'Sits in Open requests until you slot it' },
              ...slotOptions(state.lifeStage),
            ]}
          />
          <ChipPicker
            label="Repeats"
            value={recurring}
            onChange={setRecurring}
            options={[
              { value: 'none', label: 'One-off' },
              { value: 'daily', label: 'Daily', sub: 'Mementos depths' },
              { value: 'weekly', label: 'Weekly', sub: 'Mementos depths' },
            ]}
          />
          <TogglePicker
            label="Free action"
            sub="Quick — doesn’t use a time slot"
            checked={freeAction}
            onChange={setFreeAction}
          />
          <ChipPicker
            label="With a Confidant (optional)"
            layout="cards"
            scrollable
            value={confidantId}
            onChange={setConfidantId}
            hint={
              state.confidants.length === 0 ? (
                <p className="picker-empty">
                  No Confidants yet — add one in the Confidants tab and they will appear here as a card.
                </p>
              ) : undefined
            }
            options={confidantOptions(state.confidants)}
          />
          <ChipPicker
            label="Where? (local spot, optional)"
            layout="cards"
            scrollable
            value={location}
            onChange={setLocation}
            options={locationOptions(withDefaultLocations(state.locations))}
          />
          <button className="btn-primary btn-block" type="submit">Add request</button>
          <button className="btn-ghost btn-block" type="button" onClick={() => setExpanded(false)}>
            Fewer options
          </button>
        </>
      ) : (
        <div className="quick-add-row">
          <button className="btn-primary" type="submit">Add request</button>
          <button className="btn-ghost" type="button" onClick={() => setExpanded(true)}>
            More options
          </button>
        </div>
      )}
    </form>
  )
}

/* ---------------- Stats + Downtime ---------------- */
