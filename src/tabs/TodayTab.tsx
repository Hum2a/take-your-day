// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useState } from 'react'
import {
  ChipPicker,
  DatePicker,
} from '../components/Pickers'
import {
  OdometerCounter,
  PersonaIcon,
  StarBorder,
} from '../components/effects'
import {
  dayFraming,
  formatMoney,
  isWorkday,
  jobCurrency,
  nextShiftDate,
  normalizePresets,
  normalizeWorkdays,
  payBalances,
  seasonForDate,
  slotLabel,
} from '../lib/logic'
import {
  type SeasonalGreeting,
} from '../lib/seasonal'
import {
  SEASON_INFO,
  SLOTS,
  WEATHERS,
  daysUntil,
  todayISO,
  type AppState,
  type DayLog,
  type Difficulty,
  type Job,
  type JobException,
  type JobKind,
  type LifeStage,
  type Presets,
  type Recurrence,
  type Slot,
  type StatKey,
  type Task,
  type TaskSetting,
  type Weather,
} from '../lib/types'
import {
  AddTaskForm,
  TaskRow,
} from './TaskRow'
import {
  type ReminderUi,
  dayLabel,
  requestOptions,
  slotOptions,
  statLabel,
  statOptions,
} from './shared'

export function WeatherPicker(props: { weather: Weather; onPick: (w: Weather) => void }) {
  const { weather, onPick } = props
  return (
    <ChipPicker
      label="Weather"
      value={weather}
      onChange={onPick}
      hint={<p className="weather-blurb">{WEATHERS.find((w) => w.key === weather)?.blurb}</p>}
      options={WEATHERS.map((w) => ({ value: w.key, label: w.label, icon: w.icon }))}
    />
  )
}

/* ---------------- Sunday review prompt ---------------- */

/** Gentle Sunday nudge towards the weekly broadcast in Stats.
 *  Dismissal is remembered per Sunday in localStorage (device UI
 *  state, not synced) — it never nags twice in a day. */
export function SundayReviewPrompt({ onGoToStats }: { onGoToStats: () => void }) {
  const today = todayISO()
  const isSunday = new Date(`${today}T12:00:00`).getDay() === 0
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem('take-your-day:sunday-review') === today
    } catch {
      return false
    }
  })
  if (!isSunday || dismissed) return null
  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem('take-your-day:sunday-review', today)
    } catch {
      // Private mode: it just shows again next Sunday.
    }
  }
  return (
    <div className="sunday-prompt">
      <p>
        <strong>▶ Sunday broadcast:</strong> your week on Take Your Day is
        ready in Stats — requests, XP, bonds and best day.
      </p>
      <div className="sunday-prompt-actions">
        <button
          className="btn-primary"
          onClick={() => {
            dismiss()
            onGoToStats()
          }}
        >
          Watch the review
        </button>
        <button className="btn-ghost" onClick={dismiss}>
          Not today
        </button>
      </div>
    </div>
  )
}

/* ---------------- Today ---------------- */

export function TodayTab(props: {
  state: AppState
  tasks: Task[]
  log: DayLog
  tomorrowLog: DayLog
  tomorrow: string
  weather: Weather
  cleared: number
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
  onWeather: (w: Weather) => void
  onPlanTomorrow: (slot: Slot, taskId: string) => void
  onAddJob: (i: {
    title: string
    role: string
    workplace: string
    kind: JobKind
    currency: string
    yenPerShift: number
    stats: StatKey[]
    workdays?: number[]
    slot?: Slot
  }) => void
  onScheduleShift: (job: Job, slot: Slot) => void
  onSetJobException: (jobId: string, date: string, exception: Omit<JobException, 'id' | 'date'> | null) => void
  onRemoveJobException: (job: Job, exception: JobException) => void
  onSlotAdd: (slot: Slot) => void
  onDeleteTask: (t: Task) => void
  onDeleteJob: (j: Job) => void
  onFillMyDay: () => void
  onGoToDeadline: (date: string) => void
  taskFormPreset?: { slot?: Slot; confidantId?: string } | null
  taskFormKey: number
  reminders: ReminderUi
  seasonalGreeting?: SeasonalGreeting | null
  onGoToStats: () => void
}) {
  const { state, tasks, log, tomorrowLog, tomorrow, weather, cleared, onComplete, onUndo, onAdd, onWeather, onPlanTomorrow, onAddJob, onScheduleShift, onSetJobException, onRemoveJobException, onSlotAdd, onDeleteTask, onDeleteJob, onFillMyDay, onGoToDeadline, taskFormPreset, taskFormKey, reminders, seasonalGreeting: greeting, onGoToStats } = props
  const freeTasks = tasks.filter((t) => t.freeAction && !t.slot)
  const openTasks = state.tasks.filter((t) => !t.done && !t.autoJobShift)
  const season = seasonForDate(todayISO())
  const seasonInfo = SEASON_INFO[season]
  const jobs = state.jobs ?? []
  const balances = payBalances(state)
  const nineToFive = state.lifeStage === 'nine-to-five'
  const framing = dayFraming(state.lifeStage, todayISO(), state.workdays)
  const workToday = !!state.lifeStage && isWorkday(todayISO(), state.workdays)
  // Deadlines due within 3 days, plus overdue ones — compact chips that
  // jump to the deadline's day in the Calendar.
  const dueSoon = state.deadlines
    .filter((d) => {
      const n = daysUntil(todayISO(), d.date)
      return n >= 0 && n <= 3
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const overdue = state.deadlines
    .filter((d) => daysUntil(todayISO(), d.date) < 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  return (
    <section>
      <h2>Today&apos;s plan</h2>
      <div className="season-banner">
        <strong>{seasonInfo.label}</strong> — {seasonInfo.blurb}
        {balances.map((b) => (
          <span key={b.code} className="yen-badge">
            {nineToFive ? 'Pay ' : ''}
            {b.code === 'JPY' ? <OdometerCounter value={b.amount} prefix="¥" /> : formatMoney(b.amount, b.code, state.presets)}
          </span>
        ))}
      </div>
      {greeting && (
        <div className="seasonal-greeting">
          <strong>✦ {greeting.title}</strong>
          <p>{greeting.sub}</p>
        </div>
      )}
      <SundayReviewPrompt onGoToStats={onGoToStats} />
      {framing && (
        <p className="life-stage-banner">
          <strong>{workToday && state.lifeStage !== 'shift-work' && state.lifeStage !== 'freelance' ? '◆' : '✦'}</strong>{' '}
          {framing}
        </p>
      )}
      <WeatherPicker weather={weather} onPick={onWeather} />
      {(dueSoon.length > 0 || overdue.length > 0) && (
        <div className="deadline-chips" aria-label="Deadlines coming up">
          {overdue.map((d) => {
            const n = -daysUntil(todayISO(), d.date)
            return (
              <button key={d.id} className="deadline-chip overdue" onClick={() => onGoToDeadline(d.date)}>
                ◆ {d.title} — {n} day{n === 1 ? '' : 's'} overdue
              </button>
            )
          })}
          {dueSoon.map((d) => {
            const n = daysUntil(todayISO(), d.date)
            return (
              <button key={d.id} className="deadline-chip" onClick={() => onGoToDeadline(d.date)}>
                ◆ {d.title} — {n === 0 ? 'due today!' : `due in ${n} day${n === 1 ? '' : 's'}`}
              </button>
            )
          })}
        </div>
      )}
      <p className="hint">
        One activity per slot. {cleared} of 3 slots cleared
        {cleared === 3 ? ' — all slots done.' : '.'}
      </p>
      <StarBorder className="fill-day-wrap">
        <button className="btn-primary btn-block fill-day-btn" onClick={onFillMyDay}>
          ✦ Fill my day
        </button>
      </StarBorder>
      <p className="hint">
        {workToday && state.lifeStage && state.lifeStage !== 'shift-work' && state.lifeStage !== 'freelance'
          ? 'Workday shape: energising before work, light at lunch, home and admin after work. Nothing overwritten.'
          : 'Slots open requests into today’s empty slots — soonest first, stats spread out, nothing overwritten.'}
      </p>
      {SLOTS.map((slot) => {
        const taskId = log.slots[slot.key]
        const task = tasks.find((t) => t.id === taskId)
        return (
          <StarBorder key={slot.key} className="slot-card">
            <div className="slot-label">{slotLabel(slot.key, state.lifeStage)}</div>
            {task ? (
              <TaskRow task={task} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />
            ) : (
              <button className="slot-empty-btn" onClick={() => onSlotAdd(slot.key)}>
                <PersonaIcon name="plus" size={17} /> Add to {slotLabel(slot.key, state.lifeStage)}
              </button>
            )}
          </StarBorder>
        )
      })}

      <h3>Free actions</h3>
      <p className="hint">Quick things that don&apos;t use a time slot — a call, a 10-minute tidy.</p>
      {freeTasks.length === 0 && <p className="hint">No free actions for today.</p>}
      {freeTasks.map((t) => (
        <TaskRow key={t.id} task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />
      ))}

      <h3>Open requests</h3>
      <p className="hint">Requests with no slot yet — everything open, from any day.</p>
      {tasks.filter((t) => !t.slot && !t.freeAction).length === 0 && <p className="hint">No open requests.</p>}
      {tasks
        .filter((t) => !t.slot && !t.freeAction)
        .map((t) => (
          <TaskRow key={t.id} task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />
        ))}

      <h3>Plan tomorrow — {dayLabel(tomorrow)}</h3>
      <p className="hint">Decide tonight, so tomorrow starts decided. Pick an open request for each slot.</p>
      {SLOTS.map((slot) => {
        const taskId = tomorrowLog.slots[slot.key]
        const task = state.tasks.find((t) => t.id === taskId)
        return (
          <div key={slot.key} className="slot-card tomorrow-slot">
            <div className="slot-label">{slotLabel(slot.key, state.lifeStage)}</div>
            <ChipPicker
              label={`Tomorrow — ${slotLabel(slot.key, state.lifeStage)}`}
              layout="cards"
              scrollable
              value={taskId ?? ''}
              onChange={(value) => onPlanTomorrow(slot.key, value)}
              hint={
                openTasks.length === 0 ? (
                  <p className="picker-empty">No open requests to plan. Add one below and it will appear here.</p>
                ) : undefined
              }
              options={requestOptions(openTasks, 'Nothing planned')}
            />
            {task && <p className="slot-planned">★ Planned: {task.title}</p>}
          </div>
        )
      })}

      <h3>{nineToFive ? 'Work' : 'Jobs'}</h3>
      <p className="hint">
        Part-time shifts are scheduled by hand; a full-time job puts its workdays on your calendar for you
        (Monday–Friday, {slotLabel('afternoon', state.lifeStage)} by default), with annual leave and half days
        as exceptions. Pay is a score for now — it buys nothing yet, and balances stay in their own currency.
        {balances.length > 0
          ? ` You have ${balances.map((b) => formatMoney(b.amount, b.code, state.presets)).join(' · ')}.`
          : ''}
      </p>
      {jobs.length === 0 && (
        <p className="hint">
          {nineToFive ? 'No work set up yet. Add it below.' : 'No jobs yet. Add one below — the café, the shop, the library desk.'}
        </p>
      )}
      {jobs.map((job) => (
        <JobRow
          key={job.id}
          job={job}
          state={state}
          lifeStage={state.lifeStage}
          onScheduleShift={onScheduleShift}
          onSetException={onSetJobException}
          onRemoveException={onRemoveJobException}
          onDelete={onDeleteJob}
        />
      ))}
      <AddJobForm onAdd={onAddJob} lifeStage={state.lifeStage} presets={normalizePresets(state.presets)} />

      <AddTaskForm key={taskFormKey} state={state} onAdd={onAdd} preset={taskFormPreset} />
    </section>
  )
}

const WEEKDAYS: [number, string][] = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [7, 'Sun'],
]

function workdaysSummary(workdays?: number[]): string {
  const days = normalizeWorkdays(workdays)
  if (days.join(',') === '1,2,3,4,5') return 'Mon–Fri'
  if (days.length === 0) return 'No fixed days'
  return WEEKDAYS.filter(([day]) => days.includes(day)).map(([, label]) => label).join(' · ')
}

/** Pick a preset value, or type a new one via "Add new…" (which the
 *  parent saves into the presets on submit). With no presets yet the
 *  field is plain free text with a pointer to Settings → Presets. */
export function PresetPicker(props: {
  label: string
  values: string[]
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const { label, values, value, onChange, placeholder } = props
  const [adding, setAdding] = useState(values.length === 0)
  const selected = adding ? '__add_new__' : value
  return (
    <div>
      <ChipPicker
        label={label}
        layout="cards"
        scrollable={values.length > 4}
        value={selected}
        onChange={(next) => {
          if (next === '__add_new__') {
            setAdding(true)
            onChange('')
          } else {
            setAdding(false)
            onChange(next)
          }
        }}
        hint={
          values.length === 0 ? (
            <p className="picker-empty">
              No {label.toLowerCase()} presets yet — type one here and it is saved, or write your lists in
              Settings → Presets.
            </p>
          ) : undefined
        }
        options={[
          ...values.map((v) => ({ value: v, label: v })),
          { value: '__add_new__', label: '＋ Add new…', sub: 'Type it once — saved as a preset' },
        ]}
      />
      {adding && (
        <label>
          New {label.toLowerCase()}
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            required
          />
        </label>
      )}
    </div>
  )
}

export function JobRow(props: {
  job: Job
  state: AppState
  lifeStage?: LifeStage
  onScheduleShift: (job: Job, slot: Slot) => void
  onSetException: (jobId: string, date: string, exception: Omit<JobException, 'id' | 'date'> | null) => void
  onRemoveException: (job: Job, exception: JobException) => void
  onDelete?: (job: Job) => void
}) {
  const { job, state, lifeStage, onScheduleShift, onSetException, onRemoveException, onDelete } = props
  const nineToFive = lifeStage === 'nine-to-five'
  const fullTime = job.kind === 'full-time'
  const [slot, setSlot] = useState<Slot>('afternoon')
  const [exceptionDate, setExceptionDate] = useState(todayISO())
  const [exceptionKind, setExceptionKind] = useState<'annual-leave' | 'half-day'>('annual-leave')
  const [half, setHalf] = useState<'morning' | 'afternoon'>('morning')
  const exceptions = [...(job.exceptions ?? [])].sort((a, b) => a.date.localeCompare(b.date))
  const next = fullTime ? nextShiftDate(state, job.id, todayISO()) : null
  return (
    <div className="task-row job-row">
      <div className="task-main">
        <strong>
          {job.role ?? job.title}{' '}
          <span className="picker-badge">{fullTime ? 'Full-time' : 'Part-time'}</span>
        </strong>
        <span className="task-meta">
          {job.workplace} · {formatMoney(job.yenPerShift, jobCurrency(job), state.presets)}{' '}
          {fullTime ? 'pay per workday' : nineToFive ? 'pay per workday' : 'per shift'} ·{' '}
          {job.stats.map(statLabel).join(' + ')} +1 XP each
          {fullTime
            ? ` · ${workdaysSummary(job.workdays)} · ${slotLabel(job.slot ?? 'afternoon', lifeStage)}`
            : ''}
          {next ? ` · Next workday ${dayLabel(next)}` : ''}
        </span>
      </div>
      {!fullTime && (
        <>
          <ChipPicker
            label={`${nineToFive ? 'Workday' : 'Shift'} slot for ${job.title}`}
            value={slot}
            onChange={setSlot}
            options={slotOptions(lifeStage)}
          />
          <div className="task-actions">
            <button className="btn-primary btn-small" onClick={() => onScheduleShift(job, slot)}>
              {nineToFive ? 'Log workday' : 'Work a shift'}
            </button>
          </div>
        </>
      )}
      {fullTime && (
        <div className="job-exceptions">
          <p className="hint">
            Workdays are added for you. Book annual leave or a half day and that date adjusts itself —
            completed workdays are never touched.
          </p>
          {exceptions.map((exception) => (
            <div key={exception.id} className="exception-row">
              <span>
                ◆ {dayLabel(exception.date)} —{' '}
                {exception.kind === 'annual-leave'
                  ? 'Annual leave'
                  : `Half day (${exception.half === 'morning' ? 'morning' : 'afternoon'} worked)`}
              </span>
              <button
                type="button"
                className="btn-ghost btn-small delete-btn"
                onClick={() => onRemoveException(job, exception)}
                aria-label={`Remove exception on ${exception.date}`}
              >
                × Remove
              </button>
            </div>
          ))}
          <DatePicker label="Exception date" value={exceptionDate} onChange={setExceptionDate} required />
          <ChipPicker
            label="Exception"
            value={exceptionKind}
            onChange={setExceptionKind}
            options={[
              { value: 'annual-leave', label: 'Annual leave', sub: 'No workday that date' },
              { value: 'half-day', label: 'Half day', sub: 'Half the day, half the pay' },
            ]}
          />
          {exceptionKind === 'half-day' && (
            <ChipPicker
              label="Which half do you work?"
              value={half}
              onChange={setHalf}
              options={[
                { value: 'morning', label: slotLabel('morning', lifeStage) },
                { value: 'afternoon', label: slotLabel('afternoon', lifeStage) },
              ]}
            />
          )}
          <button
            type="button"
            className="btn-primary btn-small"
            onClick={() =>
              onSetException(job.id, exceptionDate, {
                kind: exceptionKind,
                half: exceptionKind === 'half-day' ? half : undefined,
              })
            }
          >
            Book {exceptionKind === 'annual-leave' ? 'annual leave' : 'half day'}
          </button>
        </div>
      )}
      {onDelete && (
        <div className="task-actions">
          <button
            className="btn-ghost btn-small delete-btn"
            onClick={() => onDelete(job)}
            aria-label={`Delete ${job.title}`}
            title={nineToFive ? 'Delete this work' : 'Delete this job'}
          >
            × Delete
          </button>
        </div>
      )}
    </div>
  )
}

export function AddJobForm(props: {
  onAdd: (i: {
    title: string
    role: string
    workplace: string
    kind: JobKind
    currency: string
    yenPerShift: number
    stats: StatKey[]
    workdays?: number[]
    slot?: Slot
  }) => void
  lifeStage?: LifeStage
  presets: Presets
}) {
  const { onAdd, lifeStage, presets } = props
  const nineToFive = lifeStage === 'nine-to-five'
  const [kind, setKind] = useState<JobKind>(nineToFive ? 'full-time' : 'part-time')
  const [role, setRole] = useState(presets.roles[0] ?? '')
  const [workplace, setWorkplace] = useState(presets.workplaces[0] ?? '')
  const currencyOptions =
    presets.currencies.length > 0 ? presets.currencies : [{ code: 'JPY', symbol: '¥' }]
  const [currency, setCurrency] = useState(
    currencyOptions.some((c) => c.code === 'GBP') ? 'GBP' : currencyOptions[0].code,
  )
  const [pay, setPay] = useState('500')
  const [stat, setStat] = useState<StatKey>('proficiency')
  const [workdays, setWorkdays] = useState<number[]>([1, 2, 3, 4, 5])
  const [slot, setSlot] = useState<Slot>('afternoon')
  const symbol = currencyOptions.find((c) => c.code === currency)?.symbol ?? currency

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!role.trim() || !workplace.trim()) return
    const payNum = Math.max(0, Math.floor(Number(pay) || 0))
    onAdd({
      title: role.trim(),
      role: role.trim(),
      workplace: workplace.trim(),
      kind,
      currency,
      yenPerShift: payNum,
      stats: [stat],
      workdays: kind === 'full-time' ? workdays : undefined,
      slot: kind === 'full-time' ? slot : undefined,
    })
    setRole('')
    setWorkplace('')
  }

  return (
    <form className="form-card" onSubmit={submit}>
      <h3>{nineToFive ? 'Add your work' : 'Add a job'}</h3>
      <ChipPicker
        label="Job type"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'full-time', label: 'Full-time', sub: 'Workdays added for you, Mon–Fri by default' },
          { value: 'part-time', label: 'Part-time', sub: 'Schedule each shift by hand' },
        ]}
      />
      <PresetPicker
        label="Role"
        values={presets.roles}
        value={role}
        onChange={setRole}
        placeholder={nineToFive ? 'e.g. Software engineer' : 'e.g. Barista'}
      />
      <PresetPicker
        label="Workplace"
        values={presets.workplaces}
        value={workplace}
        onChange={setWorkplace}
        placeholder={nineToFive ? 'e.g. The office / remote' : 'e.g. The café on the corner'}
      />
      <ChipPicker
        label="Currency"
        value={currency}
        onChange={setCurrency}
        options={currencyOptions.map((c) => ({ value: c.code, label: `${c.symbol} ${c.code}` }))}
        hint={
          presets.currencies.length === 0 ? (
            <p className="picker-empty">No currency presets yet — add them in Settings → Presets.</p>
          ) : undefined
        }
      />
      <ChipPicker
        label={kind === 'full-time' || nineToFive ? 'Pay per workday' : 'Pay per shift'}
        value={pay}
        onChange={setPay}
        options={(currency === 'JPY' ? ['0', '500', '1000', '2000', '5000'] : ['0', '50', '100', '200', '500']).map((amount) => ({
          value: amount,
          label: formatMoney(Number(amount), currency, presets),
        }))}
      />
      <label>
        Exact amount ({symbol})
        <input type="number" min="0" value={pay} onChange={(e) => setPay(e.target.value)} required />
      </label>
      {kind === 'full-time' && (
        <>
          <div className="picker-field">
            <span className="picker-label">Workdays</span>
            <div className="workday-row" role="group" aria-label="Full-time workdays">
              {WEEKDAYS.map(([day, label]) => (
                <button
                  key={day}
                  type="button"
                  className={`workday-btn picker-workday ${workdays.includes(day) ? 'active' : ''}`}
                  aria-pressed={workdays.includes(day)}
                  onClick={() =>
                    setWorkdays((current) =>
                      current.includes(day)
                        ? current.filter((d) => d !== day)
                        : [...current, day].sort(),
                    )
                  }
                >
                  <span aria-hidden="true">{workdays.includes(day) ? '★ ' : '☆ '}</span>
                  {label}
                </button>
              ))}
            </div>
            <p className="hint">
              Annual leave and half days are booked per date on the job card once it exists.
            </p>
          </div>
          <ChipPicker
            label="Workday slot"
            value={slot}
            onChange={setSlot}
            options={slotOptions(lifeStage)}
          />
        </>
      )}
      <ChipPicker label="Trains" value={stat} onChange={setStat} options={statOptions()} />
      <button className="btn-primary btn-block" type="submit">
        {kind === 'full-time' ? 'Add full-time job' : nineToFive ? 'Add work' : 'Add job'}
      </button>
    </form>
  )
}

/* ---------------- Mementos ---------------- */
