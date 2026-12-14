// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useMemo, useState } from 'react'
import {
  DatePicker,
} from '../components/Pickers'
import {
  BlurFade,
  Highlighter,
} from '../components/effects'
import {
  ReminderPicker,
} from '../components/settings/SettingsSection'
import {
  NG_PLUS_HEAD_START_XP,
  seasonForDate,
  upcomingEvents,
} from '../lib/logic'
import {
  SEASON_INFO,
  daysUntil,
  todayISO,
  type AppState,
  type Deadline,
  type JobException,
  type PlannedEvent,
  type Task,
  type Weather,
} from '../lib/types'
import {
  WeatherPicker,
} from './TodayTab'
import {
  type ReminderUi,
  dayLabel,
} from './shared'

export function CalendarTab(props: {
  state: AppState
  selectedDay: string
  onSelect: (d: string) => void
  onWeather: (date: string, w: Weather) => void
  onAddDeadline: (d: { title: string; date: string; note?: string }) => void
  onAddEvent: (d: { title: string; date: string; note?: string }) => void
  onDeleteDeadline: (d: Deadline) => void
  onDeleteEvent: (e: PlannedEvent) => void
  onSetJobException: (jobId: string, date: string, exception: Omit<JobException, 'id' | 'date'> | null) => void
  onGoToStats: () => void
  reminders: ReminderUi
}) {
  const { state, selectedDay, onSelect, onWeather, onAddDeadline, onAddEvent, onDeleteDeadline, onDeleteEvent, onSetJobException, onGoToStats, reminders } = props
  const [view, setView] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [dlTitle, setDlTitle] = useState('')
  const [dlDate, setDlDate] = useState(todayISO())
  const [dlNote, setDlNote] = useState('')
  const [evTitle, setEvTitle] = useState('')
  const [evDate, setEvDate] = useState(todayISO())
  const [evNote, setEvNote] = useState('')
  const first = new Date(view.year, view.month, 1)
  const startOffset = (first.getDay() + 6) % 7 // Monday-first
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate()
  const cells: (string | null)[] = Array.from({ length: startOffset }, () => null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${view.year}-${String(view.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }
  const monthName = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const selected = state.days[selectedDay]
  const selectedWeather = selected?.weather ?? 'sunny'
  const selectedTasks = useMemo(
    () => (selected ? selected.completed.map((id) => state.tasks.find((t) => t.id === id)).filter((t): t is Task => !!t) : []),
    [selected, state.tasks],
  )
  // What was planned for this day but never done — the day detail used to
  // show only completions, hiding the plan.
  const plannedUndone = useMemo(() => {
    if (!selected) return []
    const slotted = Object.values(selected.slots)
      .map((id) => state.tasks.find((t) => t.id === id))
      .filter((t): t is Task => !!t)
    return slotted.filter((t) => !selected.completed.includes(t.id))
  }, [selected, state.tasks])
  const dayDeadlines = state.deadlines.filter((d) => d.date === selectedDay)
  const dayEvents = (state.events ?? []).filter((e) => e.date === selectedDay)
  const upcoming = state.deadlines
    .filter((d) => daysUntil(todayISO(), d.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const overdue = state.deadlines
    .filter((d) => daysUntil(todayISO(), d.date) < 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const upcomingEv = upcomingEvents(state.events ?? [], todayISO())
  const viewSeason = seasonForDate(`${view.year}-${String(view.month + 1).padStart(2, '0')}-15`)
  const viewSeasonInfo = SEASON_INFO[viewSeason]

  function shift(delta: number) {
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  function submitDeadline(e: React.FormEvent) {
    e.preventDefault()
    if (!dlTitle.trim()) return
    onAddDeadline({ title: dlTitle.trim(), date: dlDate, note: dlNote.trim() || undefined })
    setDlTitle('')
    setDlNote('')
  }

  function submitEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!evTitle.trim()) return
    onAddEvent({ title: evTitle.trim(), date: evDate, note: evNote.trim() || undefined })
    setEvTitle('')
    setEvNote('')
  }

  return (
    <section>
      <h2>Calendar</h2>
      <div className="season-banner">
        <strong>{viewSeasonInfo.label}</strong> — {viewSeasonInfo.blurb}
      </div>
      <div className="cal-head">
        <button className="btn-ghost" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <strong key={monthName} className="cal-month">{monthName}</strong>
        <button className="btn-ghost" onClick={() => shift(1)} aria-label="Next month">›</button>
      </div>
      <button
        className="btn-ghost btn-small cal-today-btn"
        onClick={() => {
          const now = new Date()
          setView({ year: now.getFullYear(), month: now.getMonth() })
          onSelect(todayISO())
        }}
      >
        Today
      </button>
      <div className="cal-grid" role="grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <div key={i} className="cal-dow">{d}</div>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <div key={i} className="cal-cell empty" />
          const log = state.days[iso]
          const completedCount = log?.completed.length ?? 0
          const slotted = Object.keys(log?.slots ?? {}).length
          const cleared = slotted > 0 && completedCount >= slotted && log!.completed.length > 0
          const isToday = iso === todayISO()
          const hasDeadline = state.deadlines.some((d) => d.date === iso)
          const hasEvent = (state.events ?? []).some((e) => e.date === iso)
          const isRainy = log?.weather === 'rainy'
          return (
            <button
              key={iso}
              className={`cal-cell ${selectedDay === iso ? 'selected' : ''} ${isToday ? 'today' : ''}`}
              aria-pressed={selectedDay === iso}
              aria-label={dayLabel(iso)}
              onClick={() => onSelect(iso)}
            >
              <span>{isToday ? <Highlighter type="circle">{Number(iso.slice(-2))}</Highlighter> : Number(iso.slice(-2))}</span>
              {completedCount > 0 && <span className="cal-dot" aria-label={`${completedCount} tasks done`}>●</span>}
              {cleared && <span className="cal-star" aria-label="All slots cleared">★</span>}
              {hasDeadline && <span className="cal-deadline" aria-label="Deadline">◆</span>}
              {hasEvent && <span className="cal-event" aria-label="Event">✦</span>}
              {isRainy && <span className="cal-rain" aria-label="Rainy day">☂</span>}
            </button>
          )
        })}
      </div>
      <p className="cal-legend" aria-label="Calendar legend">
        <span>● Done</span> <span>★ All slots cleared</span> <span>◆ Deadline</span> <span>✦ Event</span> <span>☂ Rainy</span>
      </p>
      <BlurFade key={selectedDay} className="day-detail">
        <h3>{dayLabel(selectedDay)}</h3>
        {selectedDay >= todayISO() ? (
          <WeatherPicker weather={selectedWeather} onPick={(w) => onWeather(selectedDay, w)} />
        ) : (
          <p className="hint">Weather is only set for today and the future — past days keep whatever they had.</p>
        )}
        {dayDeadlines.length > 0 && (
          <p className="deadline-line">◆ Deadline today: {dayDeadlines.map((d) => d.title).join(', ')}</p>
        )}
        {dayEvents.length > 0 && (
          <p className="event-line">✦ Event today: {dayEvents.map((e) => e.title).join(', ')}</p>
        )}
        {(state.jobs ?? [])
          .filter((j) => j.kind === 'full-time')
          .map((job) => {
            const exception = (job.exceptions ?? []).find((e) => e.date === selectedDay)
            return (
              <div key={job.id} className="job-exception-day">
                <p className="hint">
                  {job.role ?? job.title} at {job.workplace}:{' '}
                  {exception
                    ? exception.kind === 'annual-leave'
                      ? 'annual leave this day.'
                      : `half day (${exception.half === 'morning' ? 'morning' : 'afternoon'} worked).`
                    : 'normal workday if it falls on your workdays.'}
                </p>
                <div className="exception-actions">
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onSetJobException(job.id, selectedDay, { kind: 'annual-leave' })}
                  >
                    Annual leave
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onSetJobException(job.id, selectedDay, { kind: 'half-day', half: 'morning' })}
                  >
                    Half day — morning
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onSetJobException(job.id, selectedDay, { kind: 'half-day', half: 'afternoon' })}
                  >
                    Half day — afternoon
                  </button>
                  {exception && (
                    <button
                      type="button"
                      className="btn-ghost btn-small"
                      onClick={() => onSetJobException(job.id, selectedDay, null)}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        {plannedUndone.length > 0 && (
          <>
            <p className="hint">Planned but not done:</p>
            <ul>
              {plannedUndone.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ul>
          </>
        )}
        {!selected || selected.completed.length === 0 ? (
          <p className="hint">Nothing completed that day. Missed days just stay empty — no punishment.</p>
        ) : (
          <ul>
            {selectedTasks.map((t) => (
              <li key={t.id}>{t.title}</li>
            ))}
          </ul>
        )}
      </BlurFade>

      {overdue.length > 0 && (
        <>
          <h3>Overdue deadlines</h3>
          <p className="hint">These dates passed. Move them, or delete them — no punishment either way.</p>
          {overdue.map((d) => {
            const n = -daysUntil(todayISO(), d.date)
            return (
              <div key={d.id} className="deadline-card deadline-overdue">
                <strong>{d.title}</strong>
                <span className="target-date">{n} day{n === 1 ? '' : 's'} over</span>
                <span className="task-meta">{dayLabel(d.date)}{d.note ? ` — ${d.note}` : ''}</span>
                <button
                  className="btn-ghost btn-small delete-btn"
                  onClick={() => onDeleteDeadline(d)}
                  aria-label={`Delete deadline ${d.title}`}
                  title="Delete this deadline"
                >
                  × Delete
                </button>
                <ReminderPicker kind="deadline" id={d.id} title={d.title} reminders={reminders} />
              </div>
            )
          })}
        </>
      )}

      <h3>Deadlines — Palace dates</h3>
      {upcoming.length === 0 && <p className="hint">No deadlines coming up. Add one below — exams, launches, trips.</p>}
      {upcoming.map((d) => {
        const n = daysUntil(todayISO(), d.date)
        return (
          <div key={d.id} className={`deadline-card ${n <= 3 ? 'deadline-urgent' : ''}`}>
            <strong>{d.title}</strong>
            <span className="target-date">{n === 0 ? 'Today!' : `in ${n} day${n === 1 ? '' : 's'}`}</span>
            <span className="task-meta">{dayLabel(d.date)}{d.note ? ` — ${d.note}` : ''}</span>
            <button
              className="btn-ghost btn-small delete-btn"
              onClick={() => onDeleteDeadline(d)}
              aria-label={`Delete deadline ${d.title}`}
              title="Delete this deadline"
            >
              × Delete
            </button>
            <ReminderPicker kind="deadline" id={d.id} title={d.title} reminders={reminders} />
          </div>
        )
      })}
      <form className="form-card" onSubmit={submitDeadline}>
        <h3>Add a deadline</h3>
        <label>
          What is it?
          <input value={dlTitle} onChange={(e) => setDlTitle(e.target.value)} placeholder="e.g. Portfolio deadline" required />
        </label>
        <DatePicker label="Date" value={dlDate} onChange={setDlDate} required />
        <label>
          Note (optional)
          <input value={dlNote} onChange={(e) => setDlNote(e.target.value)} placeholder="e.g. Submit by 5pm" />
        </label>
        <button className="btn-primary btn-block" type="submit">Add deadline</button>
      </form>

      <h3>Events — days to look forward to</h3>
      <p className="hint">
        Not a deadline — a good day. A festival, a trip, a birthday. Plan for it like a school festival.
      </p>
      {upcomingEv.length === 0 && <p className="hint">No events coming up.</p>}
      {upcomingEv.map((e) => {
        const n = daysUntil(todayISO(), e.date)
        return (
          <div key={e.id} className="event-card">
            <strong>{e.title}</strong>
            <span className="target-date">{n === 0 ? 'Today!' : `in ${n} day${n === 1 ? '' : 's'}`}</span>
            <span className="task-meta">{dayLabel(e.date)}{e.note ? ` — ${e.note}` : ''}</span>
            <button
              className="btn-ghost btn-small delete-btn"
              onClick={() => onDeleteEvent(e)}
              aria-label={`Delete event ${e.title}`}
              title="Delete this event"
            >
              × Delete
            </button>
          </div>
        )
      })}
      <form className="form-card" onSubmit={submitEvent}>
        <h3>Add an event</h3>
        <label>
          What is it?
          <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="e.g. Summer festival" required />
        </label>
        <DatePicker label="Date" value={evDate} onChange={setEvDate} required />
        <label>
          Note (optional)
          <input value={evNote} onChange={(e) => setEvNote(e.target.value)} placeholder="e.g. With Maya" />
        </label>
        <button className="btn-primary btn-block" type="submit">Add event</button>
      </form>

      <h3>Seasons</h3>
      <p className="hint">
        Finished a season? New Game+ starts the next one from the Stats tab — every stat gets a +{NG_PLUS_HEAD_START_XP} XP
        head start, nothing is reset.
      </p>
      <button className="btn-ghost btn-block" onClick={onGoToStats}>
        Start a new season →
      </button>
    </section>
  )
}

/* ---------------- Velvet Room ---------------- */
