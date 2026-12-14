// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import {
  AnimatedList,
  OdometerCounter,
} from '../components/effects'
import {
  CONFIDANT_POINTS_PER_RANK,
  MAX_CONFIDANT_RANK,
  daysSinceLastSeen,
  formatMoney,
  isConfidantStale,
  payBalances,
} from '../lib/logic'
import {
  type AppState,
  type Confidant,
} from '../lib/types'

export function HideoutTab(props: {
  state: AppState
  today: string
  onAddTaskWith: (c: Confidant) => void
  onSeen: (c: Confidant) => void
}) {
  const { state, today, onAddTaskWith, onSeen } = props
  const balances = payBalances(state)
  const rows = state.confidants
    .map((c) => {
      const days = daysSinceLastSeen(c, today)
      const stale = isConfidantStale(c, today)
      const close = c.points >= CONFIDANT_POINTS_PER_RANK - 1 && c.rank < MAX_CONFIDANT_RANK
      return { c, days, stale, close }
    })
    .sort((a, b) => {
      if (a.stale !== b.stale) return a.stale ? -1 : 1
      if (a.close !== b.close) return a.close ? -1 : 1
      return (b.days ?? -1) - (a.days ?? -1)
    })
  const totalRanks = state.confidants.reduce((sum, c) => sum + c.rank, 0)
  const needsAttention = rows.filter((r) => r.stale).length
  const closeToRank = rows.filter((r) => r.close && !r.stale).length
  const suggestion = rows[0]

  return (
    <section>
      <h2>The Hideout</h2>
      <p className="hint">Your crew, at a glance. No messages, no feed — just who matters, and who needs you.</p>

      <div className="depth-card">
        <strong>
          {state.confidants.length} Confidant{state.confidants.length === 1 ? '' : 's'} · {totalRanks} ranks
          between you
        </strong>
        <p className="hint">
          {needsAttention > 0
            ? `${needsAttention} ${needsAttention === 1 ? 'person needs' : 'people need'} a reach-out. `
            : 'Nobody is waiting on you. '}
          {closeToRank > 0 ? `${closeToRank} close to ranking up.` : ''}
          {balances.length > 0 ? (
            <>
              {' '}
              {balances.map((b, i) => (
                <span key={b.code}>
                  {i > 0 ? ' · ' : ''}
                  {b.code === 'JPY' ? <OdometerCounter value={b.amount} prefix="¥" /> : formatMoney(b.amount, b.code, state.presets)}
                </span>
              ))}{' '}
              in the pocket.
            </>
          ) : (
            ''
          )}
        </p>
        {suggestion && (
          <p className="hint">
            {suggestion.stale
              ? `Start here: ${suggestion.c.name} — it has been ${suggestion.days ?? '?'} days. A short message is enough.`
              : suggestion.close
                ? `Start here: ${suggestion.c.name} — one more task with them and they rank up.`
                : `Start here: ${suggestion.c.name} — Rank ${suggestion.c.rank}, ${suggestion.c.arcana}.`}
          </p>
        )}
      </div>

      {rows.length === 0 && <p className="hint">No crew yet. Add a Confidant and they will gather here.</p>}
      <AnimatedList items={rows} getKey={({ c }) => c.id}>
        {({ c, days, stale, close }) => (
        <div className={`task-row ${stale ? 'stale-row' : ''}`}>
          <div className="task-main">
            <strong>{c.name}</strong>
            <span className="task-meta">
              {c.arcana} · Rank {c.rank} · {c.points}/3 to next
              {days === null ? ' · New — not seen yet' : days === 0 ? ' · Seen today' : ` · Seen ${days} day${days === 1 ? '' : 's'} ago`}
            </span>
            {stale && <span className="stale-note">It&apos;s been a while — reach out?</span>}
            {close && !stale && <span className="gate-note">One task away from Rank {c.rank + 1}.</span>}
          </div>
          <div className="task-actions">
            <button className="btn-ghost btn-small" onClick={() => onAddTaskWith(c)}>
              Add a task with them
            </button>
            <button className="btn-ghost btn-small" onClick={() => onSeen(c)}>
              Seen them
            </button>
          </div>
        </div>
        )}
      </AnimatedList>
    </section>
  )
}
