// Weekly review + trophies cabinet, both living in Stats: Stats is
// already where progress is read (stat cards, XP chart), so the
// broadcast and the cabinet sit with the numbers they summarise
// instead of hiding in Settings. Pure aggregation lives in
// src/lib/review.ts; this file only renders it. Theming is CSS:
// base = Persona 5 report, [data-theme] overrides in index.css give
// Persona 3 its moonlit summary and Persona 4 the TV broadcast.

import { useMemo } from 'react'
import { formatMoney } from '../lib/logic'
import { TROPHIES, weeklyReview } from '../lib/review'
import { STATS, todayISO, type AppState } from '../lib/types'

function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

function delta(current: number, previous: number): string {
  if (previous === 0) return current === 0 ? 'same as last week' : 'new this week'
  const diff = current - previous
  if (diff === 0) return 'same as last week'
  return diff > 0 ? `▲ ${diff} on last week` : `▼ ${Math.abs(diff)} on last week`
}

export function WeeklyReviewCard({ state }: { state: AppState }) {
  const review = useMemo(() => weeklyReview(state, todayISO()), [state])
  const maxStatXp = Math.max(...Object.values(review.xpByStat), 1)

  return (
    <div className="review-card">
      <p className="review-kicker">▶ Weekly broadcast</p>
      <h3 className="review-title">This week on Take Your Day…</h3>
      <p className="hint review-range">
        {dayLabel(review.from)} – {dayLabel(review.to)}
      </p>
      {review.isEmpty ? (
        <p className="review-empty">
          Your first broadcast is coming. Finish a request or two and this
          screen will have a week to report — no rush, and rest days count
          as part of the story.
        </p>
      ) : (
        <>
          <div className="review-grid">
            <div className="review-stat">
              <strong>{review.tasksCompleted}</strong>
              <span>requests finished</span>
              <small>{delta(review.tasksCompleted, review.previousTasksCompleted)}</small>
            </div>
            <div className="review-stat">
              <strong>{review.xpTotal} XP</strong>
              <span>earned</span>
              <small>{delta(review.xpTotal, review.previousXpTotal)}</small>
            </div>
            <div className="review-stat">
              <strong>{review.activeDays} / 7</strong>
              <span>active days</span>
              <small>rest days are part of it</small>
            </div>
            <div className="review-stat">
              <strong>{review.confidantsSeen}</strong>
              <span>Confidants seen</span>
              <small>
                {review.confidantRankUps > 0
                  ? `${review.confidantRankUps} rank-up${review.confidantRankUps === 1 ? '' : 's'}`
                  : 'bonds kept warm'}
              </small>
            </div>
          </div>

          <div className="review-xp" aria-label="XP by stat this week">
            {STATS.map((s) => (
              <div key={s.key} className="review-xp-row">
                <span className="review-xp-label">{s.label}</span>
                <span className="review-xp-track">
                  <span
                    className="review-xp-fill"
                    style={{ width: `${Math.round((review.xpByStat[s.key] / maxStatXp) * 100)}%` }}
                  />
                </span>
                <span className="review-xp-value">+{review.xpByStat[s.key]}</span>
              </div>
            ))}
          </div>

          <ul className="review-lines">
            {review.bestDay && (
              <li>
                ★ Best day: <strong>{dayLabel(review.bestDay.date)}</strong> —{' '}
                {review.bestDay.xp} XP, {review.bestDay.tasks} request
                {review.bestDay.tasks === 1 ? '' : 's'} finished.
              </li>
            )}
            {(review.callingCardsSent > 0 || review.callingCardsCleared > 0) && (
              <li>
                ✉ Calling Cards: {review.callingCardsSent} sent,{' '}
                {review.callingCardsCleared} cleared.
              </li>
            )}
            {review.jobsWorked > 0 && (
              <li>
                ⚒ Work: {review.jobsWorked} shift{review.jobsWorked === 1 ? '' : 's'}
                {review.earnings.length > 0 &&
                  ` — earned ${review.earnings
                    .map((e) => formatMoney(e.amount, e.code, state.presets))
                    .join(' · ')}`}
                .
              </li>
            )}
            {review.allOutAttacks > 0 && (
              <li>
                ⚔ All-Out Attacks: {review.allOutAttacks} full-clear day
                {review.allOutAttacks === 1 ? '' : 's'}.
              </li>
            )}
            {review.fusions > 0 && (
              <li>
                ☾ Velvet Room: {review.fusions} fusion{review.fusions === 1 ? '' : 's'}.
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  )
}

export function TrophiesCabinet({ state }: { state: AppState }) {
  const earned = state.trophies ?? {}
  const earnedCount = TROPHIES.filter((t) => earned[t.id]).length
  return (
    <div className="trophies-card">
      <p className="review-kicker">♛ Trophies cabinet</p>
      <h3 className="review-title">
        {earnedCount} of {TROPHIES.length} trophies
      </h3>
      <p className="hint">
        Celebration only — nothing here can be lost, and locked trophies
        show exactly what earns them.
      </p>
      <div className="trophy-grid">
        {TROPHIES.map((trophy) => {
          const date = earned[trophy.id]
          return (
            <div key={trophy.id} className={`trophy ${date ? 'earned' : 'locked'}`}>
              <span className="trophy-icon" aria-hidden="true">
                {date ? trophy.icon : '☆'}
              </span>
              <strong>{trophy.name}</strong>
              <span className="trophy-condition">{trophy.condition}</span>
              <small>{date ? `Earned ${dayLabel(date)}` : 'Not yet — it will keep.'}</small>
            </div>
          )
        })}
      </div>
    </div>
  )
}
