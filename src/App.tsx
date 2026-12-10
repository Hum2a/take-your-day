// Take Your Day — MVP.
// Persona 5-inspired habit tracker: 3 time slots a day, 5 social stats,
// Confidants, Mementos tasks, calendar. All UI is original — no Atlus assets.
// State lives in localStorage; the Hono API (see server/) is an optional
// sync target, never a requirement. See README.md for the full picture.

import { useEffect, useMemo, useState } from 'react'
import {
  applyConfidantPoints,
  confidantPointsFor,
  rankUpsFromXp,
  statRank,
  taskXp,
  xpToNextRank,
  XP_PER_RANK,
} from './lib/logic'
import { checkApi, exportJSON, loadLocal, pullFromApi, pushToApi, saveLocal, type SyncStatus } from './lib/store'
import {
  emptyState,
  SLOTS,
  STATS,
  todayISO,
  uid,
  type AppState,
  type Confidant,
  type DayLog,
  type Difficulty,
  type Slot,
  type StatKey,
  type Task,
} from './lib/types'
import './index.css'

type Tab = 'today' | 'mementos' | 'stats' | 'confidants' | 'calendar'

const ARCANAS = [
  'Fool', 'Magician', 'Priestess', 'Empress', 'Emperor', 'Hierophant', 'Lovers',
  'Chariot', 'Strength', 'Hermit', 'Fortune', 'Justice', 'Hanged Man', 'Death',
  'Temperance', 'Devil', 'Tower', 'Star', 'Moon', 'Sun', 'Judgement', 'World',
]

const CONFIDANT_COLOURS = ['#e60012', '#ff7a00', '#ffd400', '#1fae5f', '#1f6fff', '#7a2fd6', '#ff4fa3', '#00b8c4']

function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadLocal())
  const [tab, setTab] = useState<Tab>('today')
  const [sync, setSync] = useState<SyncStatus>('local')
  const [rankUps, setRankUps] = useState<{ key: StatKey; rank: number }[]>([])
  const [confidantRankUp, setConfidantRankUp] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState<string>(todayISO())

  // Persist locally on every change; best-effort push to the API.
  useEffect(() => {
    saveLocal(state)
    if (sync === 'synced') void pushToApi(state)
  }, [state, sync])

  // On first load, check whether an API is configured and reachable.
  useEffect(() => {
    void checkApi().then(async (status) => {
      setSync(status)
      if (status === 'synced') {
        const remote = await pullFromApi()
        if (remote && remote.createdAt) {
          // Remote wins only if it is newer than the local copy.
          setState((cur) => (remote.createdAt >= cur.createdAt ? { ...emptyState(), ...remote } : cur))
        }
      }
    })
  }, [])

  const today = todayISO()
  const todaysTasks = state.tasks.filter((t) => !t.done || t.doneDate === today)
  const todaysLog = state.days[today] ?? { date: today, slots: {}, completed: [] }

  function completeTask(task: Task) {
    if (task.done) return
    const gains = taskXp(task)
    const ups = rankUpsFromXp(state.xp, gains)
    const nextXp = { ...state.xp }
    for (const [k, v] of Object.entries(gains)) nextXp[k as StatKey] += v ?? 0

    let nextConfidants = state.confidants
    let rankedConfidant: string | null = null
    const points = confidantPointsFor(task)
    if (task.confidantId && points > 0) {
      nextConfidants = state.confidants.map((c) => {
        if (c.id !== task.confidantId) return c
        const { confidant, rankedUp } = applyConfidantPoints(c, points)
        if (rankedUp) rankedConfidant = confidant.name
        return confidant
      })
    }

    const log = {
      ...todaysLog,
      completed: [...new Set([...todaysLog.completed, task.id])],
    }
    setState((s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, done: true, doneDate: today } : t)),
      xp: nextXp,
      confidants: nextConfidants,
      days: { ...s.days, [today]: log },
    }))
    if (ups.length > 0) setRankUps(ups)
    if (rankedConfidant) setConfidantRankUp(rankedConfidant)
  }

  function addTask(input: { title: string; stats: StatKey[]; confidantId?: string; difficulty: Difficulty; slot?: Slot }) {
    const task: Task = { id: uid(), done: false, date: today, ...input }
    setState((s) => {
      const days = { ...s.days }
      if (input.slot) {
        const log = days[today] ?? { date: today, slots: {}, completed: [] }
        days[today] = { ...log, slots: { ...log.slots, [input.slot]: task.id } }
      }
      return { ...s, tasks: [...s.tasks, task], days }
    })
  }

  function addConfidant(input: { name: string; arcana: string; colour: string; note: string }) {
    const c: Confidant = { id: uid(), rank: 1, points: 0, ...input }
    setState((s) => ({ ...s, confidants: [...s.confidants, c] }))
  }

  function uncompleteTask(task: Task) {
    // Undo is deliberately simple: it removes the completion, but does not
    // claw back XP — real life does not take back a workout. The plan says
    // missed days are not a failure state, and neither is an undo.
    setState((s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, done: false, doneDate: undefined } : t)),
      days: {
        ...s.days,
        [today]: { ...todaysLog, completed: todaysLog.completed.filter((id) => id !== task.id) },
      },
    }))
  }

  function doExport() {
    const blob = new Blob([exportJSON(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `take-your-day-${today}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const clearedToday = SLOTS.filter((s) => {
    const id = todaysLog.slots[s.key]
    return id && todaysLog.completed.includes(id)
  }).length

  const tabs: { key: Tab; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'mementos', label: 'Mementos' },
    { key: 'stats', label: 'Stats' },
    { key: 'confidants', label: 'Confidants' },
    { key: 'calendar', label: 'Calendar' },
  ]

  return (
    <div className="phone">
      <header className="app-header">
        <div className="logo-mark" aria-hidden="true">★</div>
        <div>
          <h1>Take Your Day</h1>
          <p className="date-line">{dayLabel(today)}</p>
        </div>
        <span className={`sync-badge sync-${sync}`} title="Sync status">
          {sync === 'synced' ? 'Synced' : sync === 'offline' ? 'Local mode — not synced' : 'Local mode'}
        </span>
      </header>

      {sync === 'offline' && (
        <p className="notice">
          The server is configured but unreachable right now, so everything is saved on this device only. It will keep
          working — nothing is lost.
        </p>
      )}

      <main>
        {tab === 'today' && (
          <TodayTab
            state={state}
            tasks={todaysTasks}
            log={todaysLog}
            cleared={clearedToday}
            onComplete={completeTask}
            onUndo={uncompleteTask}
            onAdd={addTask}
          />
        )}
        {tab === 'mementos' && (
          <MementosTab state={state} onComplete={completeTask} onUndo={uncompleteTask} onAdd={addTask} />
        )}
        {tab === 'stats' && <StatsTab state={state} />}
        {tab === 'confidants' && <ConfidantsTab state={state} onAdd={addConfidant} />}
        {tab === 'calendar' && <CalendarTab state={state} selectedDay={selectedDay} onSelect={setSelectedDay} />}
      </main>

      <footer className="app-footer">
        <button className="export-btn" onClick={doExport}>Export my data (JSON)</button>
      </footer>

      <nav className="tab-bar" aria-label="Sections">
        {tabs.map((t) => (
          <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      {rankUps.length > 0 && (
        <div className="overlay" role="dialog" aria-label="Rank up">
          <div className="rankup-card">
            <div className="starburst" aria-hidden="true">★</div>
            {rankUps.map((u) => {
              const stat = STATS.find((s) => s.key === u.key)!
              return (
                <p key={u.key}>
                  <strong>{stat.label}</strong> has increased to <strong>Rank {u.rank}</strong>!
                </p>
              )
            })}
            <p className="rankup-sub">The bonds you forge make you stronger. Keep going.</p>
            <button className="btn-primary" onClick={() => setRankUps([])}>Take it!</button>
          </div>
        </div>
      )}

      {confidantRankUp && (
        <div className="overlay" role="dialog" aria-label="Confidant rank up">
          <div className="rankup-card">
            <div className="starburst" aria-hidden="true">♥</div>
            <p>
              Your bond with <strong>{confidantRankUp}</strong> has grown stronger!
            </p>
            <p className="rankup-sub">Rank up! Spend time with them again to go even further.</p>
            <button className="btn-primary" onClick={() => setConfidantRankUp(null)}>Nice</button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------------- Today ---------------- */

function TodayTab(props: {
  state: AppState
  tasks: Task[]
  log: DayLog
  cleared: number
  onComplete: (t: Task) => void
  onUndo: (t: Task) => void
  onAdd: (i: { title: string; stats: StatKey[]; confidantId?: string; difficulty: Difficulty; slot?: Slot }) => void
}) {
  const { state, tasks, log, cleared, onComplete, onUndo, onAdd } = props
  return (
    <section>
      <h2>Today&apos;s plan</h2>
      <p className="hint">
        One activity per slot. {cleared} of 3 slots cleared
        {cleared === 3 ? ' — all-out attack! Every slot done.' : '.'}
      </p>
      {SLOTS.map((slot) => {
        const taskId = log.slots[slot.key]
        const task = tasks.find((t) => t.id === taskId)
        return (
          <div key={slot.key} className="slot-card">
            <div className="slot-label">{slot.label}</div>
            {task ? (
              <TaskRow task={task} state={state} onComplete={onComplete} onUndo={onUndo} />
            ) : (
              <p className="slot-empty">Nothing planned yet — add a task below and pick this slot.</p>
            )}
          </div>
        )
      })}
      <h3>Unslotted tasks for today</h3>
      {tasks.filter((t) => !t.slot).length === 0 && <p className="hint">No unslotted tasks.</p>}
      {tasks
        .filter((t) => !t.slot)
        .map((t) => (
          <TaskRow key={t.id} task={t} state={state} onComplete={onComplete} onUndo={onUndo} />
        ))}
      <AddTaskForm state={state} onAdd={onAdd} />
    </section>
  )
}

/* ---------------- Mementos ---------------- */

function MementosTab(props: {
  state: AppState
  onComplete: (t: Task) => void
  onUndo: (t: Task) => void
  onAdd: (i: { title: string; stats: StatKey[]; confidantId?: string; difficulty: Difficulty; slot?: Slot }) => void
}) {
  const { state, onComplete, onUndo, onAdd } = props
  const open = state.tasks.filter((t) => !t.done)
  const done = state.tasks.filter((t) => t.done)
  return (
    <section>
      <h2>Mementos — requests</h2>
      <p className="hint">Every task is a request. Finish it, earn the XP, and the request is cleared.</p>
      {open.length === 0 && <p className="hint">No open requests. Add one below.</p>}
      {open.map((t) => (
        <TaskRow key={t.id} task={t} state={state} onComplete={onComplete} onUndo={onUndo} />
      ))}
      {done.length > 0 && (
        <>
          <h3>Cleared</h3>
          {done.map((t) => (
            <TaskRow key={t.id} task={t} state={state} onComplete={onComplete} onUndo={onUndo} />
          ))}
        </>
      )}
      <AddTaskForm state={state} onAdd={onAdd} />
    </section>
  )
}

function TaskRow(props: { task: Task; state: AppState; onComplete: (t: Task) => void; onUndo: (t: Task) => void }) {
  const { task, state, onComplete, onUndo } = props
  const confidant = state.confidants.find((c) => c.id === task.confidantId)
  const statLabels = task.stats.map((k) => STATS.find((s) => s.key === k)?.label).join(' + ')
  const xp = task.difficulty === 'hard' ? 2 : 1
  return (
    <div className={`task-row ${task.done ? 'done' : ''}`}>
      <div className="task-main">
        <strong>{task.title}</strong>
        <span className="task-meta">
          {statLabels} · +{xp} XP{task.difficulty === 'hard' ? ' (hard)' : ''}
          {confidant ? ` · ♥ ${confidant.name}` : ''}
          {task.slot ? ` · ${SLOTS.find((s) => s.key === task.slot)?.label}` : ''}
        </span>
      </div>
      {task.done ? (
        <button className="btn-ghost" onClick={() => onUndo(task)}>Undo</button>
      ) : (
        <button className="btn-primary" onClick={() => onComplete(task)}>Complete</button>
      )}
    </div>
  )
}

/* ---------------- Add task ---------------- */

function AddTaskForm(props: {
  state: AppState
  onAdd: (i: { title: string; stats: StatKey[]; confidantId?: string; difficulty: Difficulty; slot?: Slot }) => void
}) {
  const { state, onAdd } = props
  const [title, setTitle] = useState('')
  const [stat, setStat] = useState<StatKey>('knowledge')
  const [confidantId, setConfidantId] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [slot, setSlot] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    onAdd({
      title: trimmed,
      stats: [stat],
      confidantId: confidantId || undefined,
      difficulty,
      slot: (slot as Slot) || undefined,
    })
    setTitle('')
    setSlot('')
  }

  return (
    <form className="form-card" onSubmit={submit}>
      <h3>Add a request</h3>
      <label>
        What needs doing?
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Go for a run" required />
      </label>
      <label>
        Trains
        <select value={stat} onChange={(e) => setStat(e.target.value as StatKey)}>
          {STATS.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
      </label>
      <div className="form-row">
        <label>
          Difficulty
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
            <option value="normal">Normal (+1 XP)</option>
            <option value="hard">Hard (+2 XP)</option>
          </select>
        </label>
        <label>
          Time slot
          <select value={slot} onChange={(e) => setSlot(e.target.value)}>
            <option value="">No slot</option>
            {SLOTS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        With a Confidant (optional)
        <select value={confidantId} onChange={(e) => setConfidantId(e.target.value)}>
          <option value="">No one</option>
          {state.confidants.map((c) => (
            <option key={c.id} value={c.id}>{c.name} — {c.arcana}</option>
          ))}
        </select>
      </label>
      <button className="btn-primary btn-block" type="submit">Add request</button>
    </form>
  )
}

/* ---------------- Stats ---------------- */

function StatsTab(props: { state: AppState }) {
  const { state } = props
  return (
    <section>
      <h2>Social stats</h2>
      <p className="hint">10 XP per rank, up to Rank 5. Normal tasks give +1 XP, hard tasks +2.</p>
      {STATS.map((s) => {
        const xp = state.xp[s.key]
        const rank = statRank(xp)
        const toNext = xpToNextRank(xp)
        const pct = Math.min(100, ((xp % XP_PER_RANK) / XP_PER_RANK) * 100)
        return (
          <div key={s.key} className="stat-card">
            <div className="stat-head">
              <strong>{s.label}</strong>
              <span className="rank-badge">Rank {rank}</span>
            </div>
            <p className="stat-blurb">{s.blurb}</p>
            <div className="xp-bar" aria-label={`${s.label} ${xp} XP`}>
              <div className="xp-fill" style={{ width: rank >= 5 ? '100%' : `${pct}%` }} />
            </div>
            <p className="stat-xp">
              {xp} XP{rank < 5 ? ` · ${toNext} XP to Rank ${rank + 1}` : ' · MAX RANK'}
            </p>
          </div>
        )
      })}
    </section>
  )
}

/* ---------------- Confidants ---------------- */

function ConfidantsTab(props: { state: AppState; onAdd: (i: { name: string; arcana: string; colour: string; note: string }) => void }) {
  const { state, onAdd } = props
  const [name, setName] = useState('')
  const [arcana, setArcana] = useState('Fool')
  const [colour, setColour] = useState(CONFIDANT_COLOURS[0])
  const [note, setNote] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    onAdd({ name: name.trim(), arcana, colour, note: note.trim() })
    setName('')
    setNote('')
  }

  return (
    <section>
      <h2>Confidants</h2>
      <p className="hint">
        Real people in your life. Complete a task tagged with them to earn bond points — 3 points ranks them up, up
        to Rank 10.
      </p>
      {state.confidants.length === 0 && <p className="hint">No Confidants yet. Add your first below.</p>}
      <div className="confidant-grid">
        {state.confidants.map((c) => (
          <div key={c.id} className="confidant-card" style={{ borderTopColor: c.colour }}>
            <div className="confidant-head">
              <strong>{c.name}</strong>
              <span className="arcana-tag" style={{ background: c.colour }}>{c.arcana}</span>
            </div>
            <p className="rank-line">Rank {c.rank} · {c.points}/3 to next rank</p>
            <div className="xp-bar small">
              <div className="xp-fill" style={{ width: `${(c.points / 3) * 100}%` }} />
            </div>
            {c.note && <p className="confidant-note">{c.note}</p>}
          </div>
        ))}
      </div>
      <form className="form-card" onSubmit={submit}>
        <h3>Add a Confidant</h3>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maya" required />
        </label>
        <div className="form-row">
          <label>
            Arcana
            <select value={arcana} onChange={(e) => setArcana(e.target.value)}>
              {ARCANAS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Colour
            <input type="color" value={colour} onChange={(e) => setColour(e.target.value)} />
          </label>
        </div>
        <label>
          Note — what ranks them up?
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Gym together on Saturdays" />
        </label>
        <button className="btn-primary btn-block" type="submit">Add Confidant</button>
      </form>
    </section>
  )
}

/* ---------------- Calendar ---------------- */

function CalendarTab(props: { state: AppState; selectedDay: string; onSelect: (d: string) => void }) {
  const { state, selectedDay, onSelect } = props
  const [view, setView] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const first = new Date(view.year, view.month, 1)
  const startOffset = (first.getDay() + 6) % 7 // Monday-first
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate()
  const cells: (string | null)[] = Array.from({ length: startOffset }, () => null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${view.year}-${String(view.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }
  const monthName = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const selected = state.days[selectedDay]
  const selectedTasks = useMemo(
    () => (selected ? selected.completed.map((id) => state.tasks.find((t) => t.id === id)).filter((t): t is Task => !!t) : []),
    [selected, state.tasks],
  )

  function shift(delta: number) {
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  return (
    <section>
      <h2>Calendar</h2>
      <div className="cal-head">
        <button className="btn-ghost" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <strong>{monthName}</strong>
        <button className="btn-ghost" onClick={() => shift(1)} aria-label="Next month">›</button>
      </div>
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
          return (
            <button
              key={iso}
              className={`cal-cell ${selectedDay === iso ? 'selected' : ''} ${isToday ? 'today' : ''}`}
              onClick={() => onSelect(iso)}
            >
              <span>{Number(iso.slice(-2))}</span>
              {completedCount > 0 && <span className="cal-dot" aria-label={`${completedCount} tasks done`}>●</span>}
              {cleared && <span className="cal-star" aria-label="All slots cleared">★</span>}
            </button>
          )
        })}
      </div>
      <div className="day-detail">
        <h3>{dayLabel(selectedDay)}</h3>
        {!selected || selected.completed.length === 0 ? (
          <p className="hint">Nothing completed that day. Missed days just stay empty — no punishment.</p>
        ) : (
          <ul>
            {selectedTasks.map((t) => (
              <li key={t.id}>{t.title}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
