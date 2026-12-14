// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useRef, useState } from 'react'
import {
  P5ArtBackdrop,
} from '../components/P5Art'
import {
  ChipPicker,
  DatePicker,
} from '../components/Pickers'
import {
  AnimatedList,
  ComicText,
} from '../components/effects'
import {
  FilterBlade,
} from '../components/persona/Persona'
import {
  ADULT_TEMPLATES,
  FLOOR_BONUS_XP,
  TARGET_CLEAR_XP,
  isFutureAutoShift,
  tasksAtLocation,
  type AdultTemplate,
  withDefaultLocations,
} from '../lib/logic'
import {
  resolveUiArt,
} from '../lib/p5Art'
import {
  type ThemeId,
} from '../lib/themes'
import {
  DEFAULT_LOCATIONS,
  addDaysISO,
  daysUntil,
  todayISO,
  type AppState,
  type Difficulty,
  type Location,
  type Recurrence,
  type Slot,
  type StatKey,
  type Target,
  type TargetStep,
  type Task,
  type TaskSetting,
} from '../lib/types'
import {
  AddTaskForm,
  TaskRow,
} from './TaskRow'
import {
  type ReminderUi,
  statLabel,
  statOptions,
} from './shared'

export function MementosTab(props: {
  state: AppState
  themeId: ThemeId
  weeklyRecurring: number
  floorsThisWeek: number
  onComplete: (t: Task) => void
  onUndo: (t: Task) => void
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
  onAddTarget: (i: { title: string; date: string; rewardStat: StatKey; steps: string[] }) => void
  onToggleStep: (s: TargetStep) => void
  onAddLocation: (i: { name: string; icon: string; blurb: string }) => void
  onDeleteTask: (t: Task) => void
  onDeleteTarget: (t: Target) => void
  onShareTarget: (t: Target) => void
  onDeleteLocation: (l: Location) => void
  onSlotTask: (t: Task) => void
  onAddTemplate: (t: AdultTemplate) => void
  taskFormPreset?: { slot?: Slot; confidantId?: string } | null
  taskFormKey: number
  reminders: ReminderUi
}) {
  const { state, themeId, weeklyRecurring, floorsThisWeek, onComplete, onUndo, onAdd, onAddTarget, onToggleStep, onAddLocation, onDeleteTask, onDeleteTarget, onShareTarget, onDeleteLocation, onSlotTask, onAddTemplate, taskFormPreset, taskFormKey, reminders } = props
  const mementosArt = resolveUiArt('mementosBg', themeId)
  const [spotFilter, setSpotFilter] = useState<string | null>(null)
  const [newSpotName, setNewSpotName] = useState('')
  const [newSpotIcon, setNewSpotIcon] = useState('📍')
  // The filter blade is a reaction to a change, not an entrance: it only
  // sweeps when the filter actually changes, never on first entry.
  const bladeKey = useRef(0)
  const [bladeNonce, setBladeNonce] = useState(0)
  function changeSpotFilter(next: string | null) {
    if (next === spotFilter) return
    setSpotFilter(next)
    bladeKey.current += 1
    setBladeNonce(bladeKey.current)
  }
  const locations = withDefaultLocations(state.locations)
  const open = tasksAtLocation(state.tasks.filter((t) => !t.done && !isFutureAutoShift(t, todayISO())), spotFilter)
  const done = tasksAtLocation(state.tasks.filter((t) => t.done), spotFilter)
  const recurring = open.filter((t) => t.recurring && t.recurring !== 'none')
  const oneOff = open.filter((t) => !t.recurring || t.recurring === 'none')
  const weather = (state.days[todayISO()] ?? { weather: 'sunny' }).weather ?? 'sunny'
  return (
    <section className="mementos-theme">
      <P5ArtBackdrop src={mementosArt} opacity={0.18} />
      {bladeNonce > 0 && <FilterBlade key={bladeNonce} />}
      <h2>Mementos — requests</h2>
      <p className="hint">Every task is a request. Finish it, earn the XP, and the request is cleared.</p>

      <h3>Local spots</h3>
      <p className="hint">Tap a spot to see only the things you can do there.</p>
      <div className="spot-row" role="group" aria-label="Filter by spot">
        <button
          className={`spot-chip picker-filter-chip ${spotFilter === null ? 'active' : ''}`}
          aria-pressed={spotFilter === null}
          onClick={() => changeSpotFilter(null)}
        >
          <span aria-hidden="true">{spotFilter === null ? '★ ' : '☆ '}</span>All places
        </button>
        {locations.map((l) => {
          const isDefault = DEFAULT_LOCATIONS.some((d) => d.id === l.id)
          return (
            <span key={l.id} className="spot-chip-wrap">
              <button
                className={`spot-chip picker-filter-chip ${spotFilter === l.id ? 'active' : ''}`}
                aria-pressed={spotFilter === l.id}
                onClick={() => changeSpotFilter(spotFilter === l.id ? null : l.id)}
                title={l.blurb}
              >
                <span aria-hidden="true">{spotFilter === l.id ? '★ ' : '☆ '}</span>
                {l.icon} {l.name}
              </button>
              {!isDefault && (
                <button
                  className="spot-delete"
                  onClick={() => onDeleteLocation(l)}
                  aria-label={`Delete spot ${l.name}`}
                  title={`Delete spot ${l.name}`}
                >
                  ×
                </button>
              )}
            </span>
          )
        })}
      </div>
      {spotFilter && (
        <p className="hint">
          Showing requests at {locations.find((l) => l.id === spotFilter)?.name ?? 'this spot'} — tap it again to
          clear the filter.
        </p>
      )}
      <form
        className="spot-add"
        onSubmit={(e) => {
          e.preventDefault()
          if (!newSpotName.trim()) return
          onAddLocation({ name: newSpotName.trim(), icon: newSpotIcon, blurb: 'A place you go.' })
          setNewSpotName('')
        }}
      >
        <input
          value={newSpotName}
          onChange={(e) => setNewSpotName(e.target.value)}
          placeholder="Add a spot — e.g. Beach"
          aria-label="New spot name"
        />
        <ChipPicker
          label="Spot icon"
          layout="grid"
          value={newSpotIcon}
          onChange={setNewSpotIcon}
          options={['📍', '🏋', '📚', '☕', '🌳', '🏠', '🏖', '🏪', '🎵', '🚲'].map((i) => ({
            value: i,
            label: i,
          }))}
        />
        <button className="btn-ghost" type="submit">Add spot</button>
      </form>

      <div className="depth-card">
        <strong>Mementos depths — floor {floorsThisWeek + 1}</strong>
        <p className="hint">
          Recurring chores live down here and never stay done. {weeklyRecurring} done this week —{' '}
          {5 - (weeklyRecurring % 5)} more to clear floor {floorsThisWeek + 1} (+{FLOOR_BONUS_XP} Proficiency XP).
        </p>
        <div className="xp-bar">
          <div className="xp-fill" style={{ width: `${((weeklyRecurring % 5) / 5) * 100}%` }} />
        </div>
      </div>

      {state.lifeStage && (
        <>
          <h3>Adult-life admin</h3>
          <p className="hint">One tap adds an ordinary request with sensible defaults. Delete or change it any time.</p>
          <div className="template-grid">
            {ADULT_TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                className="template-btn"
                onClick={() => onAddTemplate(template)}
                title={template.blurb}
              >
                <strong>＋ {template.title}</strong>
                <span>
                  {template.stats.map(statLabel).join(' + ')}
                  {template.freeAction ? ' · free action' : template.recurring ? ` · ${template.recurring}` : ''}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      <h3>Calling Card targets</h3>
      {state.targets.length === 0 && (
        <p className="hint">No targets yet. A big, scary goal gets a Calling Card — set the date, break it into steps.</p>
      )}
      {state.targets.map((target) => {
        const steps = state.targetSteps.filter((s) => s.targetId === target.id)
        const doneCount = steps.filter((s) => s.done).length
        return (
          <div key={target.id} className={`target-card ${target.status === 'cleared' ? 'cleared' : ''}`}>
            <div className="target-head">
              <strong>{target.title}</strong>
              {target.status === 'cleared' ? (
                <span className="target-stamp"><ComicText>STOLEN!</ComicText></span>
              ) : (
                <span className="target-date">
                  {daysUntil(todayISO(), target.date) === 0
                    ? 'Today!'
                    : daysUntil(todayISO(), target.date) > 0
                      ? `${daysUntil(todayISO(), target.date)} days left`
                      : `${-daysUntil(todayISO(), target.date)} days over`}
                </span>
              )}
              <button
                className="btn-ghost btn-small delete-btn"
                onClick={() => onDeleteTarget(target)}
                aria-label={`Abandon ${target.title}`}
                title="Abandon this Calling Card"
              >
                ×
              </button>
            </div>
            <p className="task-meta">
              Reward: +{TARGET_CLEAR_XP} {statLabel(target.rewardStat)} XP · {doneCount}/{steps.length} steps
            </p>
            {steps.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`step-row picker-step-row ${s.done ? 'done' : ''}`}
                aria-pressed={s.done}
                onClick={() => onToggleStep(s)}
              >
                <span className="picker-star" aria-hidden="true">{s.done ? '★' : '☆'}</span>
                <span className={s.done ? 'step-done' : ''}>{s.title}</span>
              </button>
            ))}
            <div className="target-actions">
              <button
                type="button"
                className="btn-ghost btn-small"
                onClick={() => onShareTarget(target)}
                aria-label={`Share the Calling Card for ${target.title} as an image`}
              >
                Share card
              </button>
            </div>
          </div>
        )
      })}
      <AddTargetForm onAdd={onAddTarget} />

      <h3>Recurring — the depths</h3>
      {recurring.length === 0 && <p className="hint">No recurring requests. Mark a task daily or weekly when you add it.</p>}
      <AnimatedList items={recurring} getKey={(t) => t.id}>
        {(t) => <TaskRow task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} onSlot={onSlotTask} reminders={reminders} />}
      </AnimatedList>

      <h3>One-off requests</h3>
      {oneOff.length === 0 && <p className="hint">No open one-off requests.</p>}
      <AnimatedList items={oneOff} getKey={(t) => t.id}>
        {(t) => <TaskRow task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} onSlot={onSlotTask} reminders={reminders} />}
      </AnimatedList>
      {done.length > 0 && (
        <>
          <h3>Cleared</h3>
          <AnimatedList items={done} getKey={(t) => t.id}>
            {(t) => <TaskRow task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />}
          </AnimatedList>
        </>
      )}
      <AddTaskForm key={taskFormKey} state={state} onAdd={onAdd} preset={taskFormPreset} />
    </section>
  )
}

export function AddTargetForm(props: { onAdd: (i: { title: string; date: string; rewardStat: StatKey; steps: string[] }) => void }) {
  const { onAdd } = props
  const [title, setTitle] = useState('')
  // A Calling Card is a big goal — a week out is a saner default than today.
  const [date, setDate] = useState(() => addDaysISO(todayISO(), 7))
  const [rewardStat, setRewardStat] = useState<StatKey>('proficiency')
  const [stepsText, setStepsText] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const steps = stepsText.split('\n').map((s) => s.trim()).filter(Boolean)
    if (!title.trim() || steps.length === 0) return
    onAdd({ title: title.trim(), date, rewardStat, steps })
    setTitle('')
    setStepsText('')
    setDate(addDaysISO(todayISO(), 7))
  }

  return (
    <form className="form-card calling-card-form" onSubmit={submit}>
      <h3>Send a Calling Card</h3>
      <label>
        Target — the big goal
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Finish the portfolio" required />
      </label>
      <DatePicker label="Steal its heart by" value={date} onChange={setDate} required />
      <ChipPicker label="Reward stat" value={rewardStat} onChange={setRewardStat} options={statOptions()} />
      <label>
        Steps — one per line
        <textarea
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          placeholder={'Pick three pieces\nDraft the layout\nShip it'}
          rows={3}
          required
        />
      </label>
      <button className="btn-primary btn-block" type="submit">Send the card</button>
    </form>
  )
}
