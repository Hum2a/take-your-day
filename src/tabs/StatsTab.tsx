// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useMemo, useState } from 'react'
import {
  ChipPicker,
} from '../components/Pickers'
import {
  TrophiesCabinet,
  WeeklyReviewCard,
} from '../components/Review'
import {
  NumberTicker,
} from '../components/effects'
import {
  NG_PLUS_HEAD_START_XP,
  XP_PER_RANK,
  formatMoney,
  payBalances,
  seasonForDate,
  statRank,
  xpByDay,
  xpToNextRank,
} from '../lib/logic'
import {
  SEASON_INFO,
  STATS,
  STAT_UNLOCKS,
  todayISO,
  type AppState,
  type DowntimeItem,
  type DowntimeKind,
  type StatKey,
} from '../lib/types'
import {
  dayLabel,
  statLabel,
  statOptions,
} from './shared'

export function StatsTab(props: {
  state: AppState
  onAddDowntime: (i: { title: string; kind: DowntimeKind; stat: StatKey }) => void
  onCompleteDowntime: (d: DowntimeItem) => void
  onNewSeason: () => void
  onDeleteDowntime: (d: DowntimeItem) => void
}) {
  const { state, onAddDowntime, onCompleteDowntime, onNewSeason, onDeleteDowntime } = props
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<DowntimeKind>('book')
  const [stat, setStat] = useState<StatKey>('knowledge')
  const [confirmSeason, setConfirmSeason] = useState(false)
  // Last 14 days of XP, from the completion history. Empty bars are rest
  // days, not failures — tap a bar for that day's total.
  const chart = useMemo(() => xpByDay(state, 14, todayISO()), [state])
  const maxXp = Math.max(...chart.map((d) => d.xp), 1)
  const [selectedBar, setSelectedBar] = useState<string | null>(null)
  const selectedDay = chart.find((d) => d.date === selectedBar)
  const open = state.downtime.filter((d) => !d.done)
  const done = state.downtime.filter((d) => d.done)
  const seasonNumber = (state.seasonsCompleted ?? 0) + 1
  const balances = payBalances(state)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    onAddDowntime({ title: title.trim(), kind, stat })
    setTitle('')
  }

  return (
    <section>
      <h2>Social stats</h2>
      <p className="hint">10 XP per rank, up to Rank 5. Normal tasks give +1 XP, hard tasks +2. Rainy indoor tasks +1.</p>
      <div className="season-banner">
        <strong>Season {seasonNumber}</strong> — {SEASON_INFO[seasonForDate(todayISO())].blurb}
        {balances.map((b) => (
          <span key={b.code} className="yen-badge">
            {b.code === 'JPY' ? <NumberTicker value={b.amount} prefix="¥" /> : formatMoney(b.amount, b.code, state.presets)}
          </span>
        ))}
      </div>
      {STATS.map((s) => {
        const xp = state.xp[s.key]
        const rank = statRank(xp)
        const toNext = xpToNextRank(xp)
        const pct = Math.min(100, ((xp % XP_PER_RANK) / XP_PER_RANK) * 100)
        return (
          <div key={s.key} className="stat-card" data-rank={rank}>
            <div className="stat-head">
              <strong>{s.label}</strong>
              <span key={rank} className={`rank-badge ${rank >= 5 ? 'max' : ''}`}>Rank {rank}</span>
            </div>
            <p className="stat-blurb">{s.blurb}</p>
            <div className="xp-bar" aria-label={`${s.label} ${xp} XP`}>
              <div className="xp-fill" style={{ width: rank >= 5 ? '100%' : `${pct}%` }} />
            </div>
            <p className="stat-xp">
              <NumberTicker value={xp} suffix=" XP" />{rank < 5 ? ` · ${toNext} XP to Rank ${rank + 1}` : ' · MAX RANK'}
            </p>
            {rank < 5 && <p className="stat-xp">Next rank unlocks: {STAT_UNLOCKS[s.key][rank + 1]}</p>}
          </div>
        )
      })}

      <h3>Last 14 days</h3>
      <p className="hint">XP earned each day. Empty bars are rest days, not failures. Tap a bar for its total.</p>
      <div className="xp-chart" role="group" aria-label="XP earned in the last 14 days">
        {chart.map((d) => {
          const height = d.xp === 0 ? 6 : Math.max(12, Math.round((d.xp / maxXp) * 84))
          return (
            <button
              key={d.date}
              className={`chart-col ${selectedBar === d.date ? 'selected' : ''}`}
              aria-pressed={selectedBar === d.date}
              onClick={() => setSelectedBar(selectedBar === d.date ? null : d.date)}
              aria-label={`${dayLabel(d.date)} — ${d.xp} XP, ${d.tasks} task${d.tasks === 1 ? '' : 's'}`}
            >
              <span className="chart-xp">{d.xp > 0 ? d.xp : ''}</span>
              <span className={`chart-bar ${d.xp === 0 ? 'empty' : ''}`} style={{ height: `${height}px` }} />
              <span className="chart-day">{Number(d.date.slice(-2))}</span>
            </button>
          )
        })}
      </div>
      {selectedDay && (
        <p className="chart-detail">
          {dayLabel(selectedDay.date)} —{' '}
          {selectedDay.xp === 0
            ? 'no XP that day. A rest day, not a failure.'
            : <><NumberTicker value={selectedDay.xp} suffix=" XP" />{` · ${selectedDay.tasks} task${selectedDay.tasks === 1 ? '' : 's'} finished`}</>}
        </p>
      )}

      <h3>Weekly review</h3>
      <WeeklyReviewCard state={state} />
      <h3>Trophies</h3>
      <TrophiesCabinet state={state} />

      <h3>Downtime</h3>
      <p className="hint">
        Books, films and places — the quiet stuff that still trains a stat. Finish one for +1 XP.
      </p>
      {open.length === 0 && <p className="hint">Nothing on the downtime list.</p>}
      {open.map((d) => (
        <div key={d.id} className="task-row">
          <div className="task-main">
            <strong>{d.title}</strong>
            <span className="task-meta">
              {d.kind === 'book' ? '📖 Book' : d.kind === 'film' ? '🎬 Film' : '📍 Place'} · +1 {statLabel(d.stat)} XP
            </span>
          </div>
          <div className="task-actions">
            <button className="btn-primary btn-small" onClick={() => onCompleteDowntime(d)}>Done</button>
            <button
              className="btn-ghost btn-small delete-btn"
              onClick={() => onDeleteDowntime(d)}
              aria-label={`Delete ${d.title}`}
              title="Delete this Downtime item"
            >
              × Delete
            </button>
          </div>
        </div>
      ))}
      {done.length > 0 && (
        <>
          <h3>Finished downtime</h3>
          {done.map((d) => (
            <div key={d.id} className="task-row done">
              <div className="task-main">
                <strong>{d.title}</strong>
                <span className="task-meta">{statLabel(d.stat)} · +1 XP</span>
              </div>
              <button
                className="btn-ghost btn-small delete-btn"
                onClick={() => onDeleteDowntime(d)}
                aria-label={`Delete ${d.title}`}
                title="Delete this Downtime item"
              >
                × Delete
              </button>
            </div>
          ))}
        </>
      )}
      <form className="form-card" onSubmit={submit}>
        <h3>Add downtime</h3>
        <label>
          What is it?
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The Name of the Wind" required />
        </label>
        <ChipPicker
          label="Kind"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'book', label: 'Book', icon: '📖' },
            { value: 'film', label: 'Film / show', icon: '🎬' },
            { value: 'place', label: 'Place to go', icon: '📍' },
          ]}
        />
        <ChipPicker label="Trains" value={stat} onChange={setStat} options={statOptions()} />
        <button className="btn-primary btn-block" type="submit">Add downtime</button>
      </form>

      <h3>New Game+ — start a new season</h3>
      <p className="hint">
        Finished a season? Start the next one: every stat gets a +{NG_PLUS_HEAD_START_XP} XP head start, and the
        season counter goes up. Nothing is reset and nothing is lost — your Confidants, tasks and targets all stay.
        This is your choice, never automatic.
      </p>
      {confirmSeason ? (
        <div className="form-card">
          <p>
            <strong>Start Season {seasonNumber + 1}?</strong> Every stat gains +{NG_PLUS_HEAD_START_XP} XP (up to
            15 XP). Your ranks, Confidants and history stay exactly as they are.
          </p>
          <div className="form-row">
            <button
              className="btn-primary"
              onClick={() => {
                onNewSeason()
                setConfirmSeason(false)
              }}
            >
              Yes, new season
            </button>
            <button className="btn-ghost" onClick={() => setConfirmSeason(false)}>Not yet</button>
          </div>
        </div>
      ) : (
        <button className="btn-ghost btn-block" onClick={() => setConfirmSeason(true)}>
          Start Season {seasonNumber + 1}
        </button>
      )}
    </section>
  )
}

/* ---------------- Confidants ---------------- */
