// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useState } from 'react'
import {
  P5ArtImage,
} from '../components/P5Art'
import {
  ChipPicker,
  StepperPicker,
} from '../components/Pickers'
import {
  arcanaStat,
  confidantAbilities,
  daysSinceLastSeen,
  gateForRank,
  isConfidantStale,
  statRank,
  takenArcana,
} from '../lib/logic'
import {
  resolveArcanaArt,
  resolveUiArt,
} from '../lib/p5Art'
import {
  type ThemeId,
} from '../lib/themes'
import {
  type AppState,
  type Confidant,
  type StatGate,
  type StatKey,
} from '../lib/types'
import {
  ARCANAS,
  CONFIDANT_COLOURS,
  statLabel,
  statOptions,
} from './shared'

export function ConfidantsTab(props: {
  state: AppState
  themeId: ThemeId
  today: string
  onAdd: (i: { name: string; arcana: string; colour: string; note: string; gates?: StatGate[] }) => void
  onDelete: (c: Confidant) => void
  onSeen: (c: Confidant) => void
}) {
  const { state, themeId, today, onAdd, onDelete, onSeen } = props
  const emptyArt = resolveUiArt('empty', themeId)
  const [name, setName] = useState('')
  const [arcana, setArcana] = useState('Fool')
  const [colour, setColour] = useState(CONFIDANT_COLOURS[0])
  const [note, setNote] = useState('')
  const [gateStat, setGateStat] = useState('')
  const [gateRank, setGateRank] = useState('4')
  const [gateStatRank, setGateStatRank] = useState('3')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const gates = gateStat
      ? [{ rank: Number(gateRank), stat: gateStat as StatKey, statRank: Number(gateStatRank) }]
      : []
    onAdd({ name: name.trim(), arcana, colour, note: note.trim(), gates })
    setName('')
    setNote('')
    setGateStat('')
  }

  return (
    <section>
      <h2>Confidants</h2>
      <p className="hint">
        Real people in your life. Complete a task tagged with them to earn bond points — 3 points ranks them up, up
        to Rank 10. A task that trains their Arcana&apos;s stat earns a +1 affinity bonus.
      </p>
      {state.confidants.length === 0 && (
        <div className="p5-empty">
          <P5ArtImage src={emptyArt} className="p5-art-empty" alt="" />
          <p className="hint">No Confidants yet. Add your first below.</p>
        </div>
      )}
      <div className="confidant-grid">
        {state.confidants.map((c) => {
          const affinityStat = arcanaStat(c.arcana)
          const nextGate = gateForRank(c, c.rank + 1)
          const abilities = confidantAbilities(c)
          const memories = c.memories ?? []
          const stale = isConfidantStale(c, today)
          const daysSince = daysSinceLastSeen(c, today)
          const portrait = resolveArcanaArt(c.arcana, themeId)
          return (
            <div
              key={c.id}
              className={`confidant-card ${stale ? 'stale' : ''} ${portrait ? 'has-p5-art' : ''}`}
              style={{ borderTopColor: c.colour }}
              data-arcana={c.arcana}
            >
              <P5ArtImage src={portrait} className="p5-art-portrait" alt="" />
              <div className="confidant-head">
                <strong>{c.name}</strong>
                <span className="arcana-tag" style={{ background: c.colour }}>{c.arcana}</span>
              </div>
              <p className="rank-line">Rank {c.rank} · {c.points}/3 to next rank</p>
              <div className="xp-bar small">
                <div className="xp-fill" style={{ width: `${(c.points / 3) * 100}%` }} />
              </div>
              <p className="task-meta">Arcana {c.arcana} — affinity: {statLabel(affinityStat)}</p>
              {stale && (
                <p className="stale-note">
                  It&apos;s been a while — reach out? {daysSince !== null ? `${daysSince} days since you last saw them. ` : ''}
                  No rank lost, no punishment. Just a letter unsent.
                </p>
              )}
              {daysSince !== null && !stale && (
                <p className="task-meta">Last seen {daysSince === 0 ? 'today' : `${daysSince} day${daysSince === 1 ? '' : 's'} ago`}</p>
              )}
              {nextGate && (
                <p className="gate-note">
                  🔒 Rank {nextGate.rank} needs {statLabel(nextGate.stat)} Rank {nextGate.statRank}
                  {statRank(state.xp[nextGate.stat]) >= nextGate.statRank ? ' — met ✓' : ' — not yet'}
                </p>
              )}
              {abilities.length > 0 && (
                <ul className="ability-list">
                  {abilities.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
              {c.note && <p className="confidant-note">{c.note}</p>}
              {memories.map((m, i) => (
                <p key={i} className="confidant-note memory">“{m}”</p>
              ))}
              <div className="confidant-actions">
                <button className="btn-ghost btn-small" onClick={() => onSeen(c)}>
                  Seen them
                </button>
                <button
                  className="btn-ghost btn-small delete-btn"
                  onClick={() => onDelete(c)}
                  aria-label={`Delete ${c.name}`}
                  title={`Delete ${c.name}`}
                >
                  × Delete
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <form className="form-card" onSubmit={submit}>
        <h3>Add a Confidant</h3>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maya" required />
        </label>
        <ChipPicker
          label="Arcana"
          layout="grid"
          value={arcana}
          onChange={setArcana}
          hint={
            <p className="hint">
              ★ {arcana} — affinity: {statLabel(arcanaStat(arcana))}. Taken Arcana are marked, but you can
              still pick one.
            </p>
          }
          options={ARCANAS.map((a) => ({
            value: a,
            label: a,
            badge: takenArcana(state.confidants).includes(a) ? 'Taken' : undefined,
          }))}
        />
        <div>
          <label>
            Colour
            <span className="swatch-row" role="group" aria-label="Confidant colour">
              {CONFIDANT_COLOURS.map((col) => (
                <button
                  key={col}
                  type="button"
                  className={`swatch ${colour === col ? 'selected' : ''}`}
                  style={{ background: col }}
                  onClick={() => setColour(col)}
                  aria-label={`Colour ${col}`}
                  aria-pressed={colour === col}
                  title={colour === col ? 'Selected colour' : 'Pick this colour'}
                >
                  {colour === col ? '★' : ''}
                </button>
              ))}
              <input
                type="color"
                value={colour}
                onChange={(e) => setColour(e.target.value)}
                aria-label="Custom colour"
                title="Custom colour"
              />
            </span>
          </label>
        </div>
        <label>
          Note — what ranks them up?
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Gym together on Saturdays" />
        </label>
        <h3>Stat gate (optional)</h3>
        <p className="hint">Make a later rank need a stat first — shown on their card from day one, never a surprise.</p>
        {gateStat && (
          <p className="gate-preview">
            Rank {gateRank} will need {statLabel(gateStat as StatKey)} Rank {gateStatRank}
            {statRank(state.xp[gateStat as StatKey]) >= Number(gateStatRank) ? ' — already met ✓' : ' — not yet'}.
          </p>
        )}
        <ChipPicker
          label="Needs stat"
          value={gateStat}
          onChange={setGateStat}
          options={[
            { value: '', label: 'No gate', sub: 'Ranks up on bond points alone' },
            ...statOptions(),
          ]}
        />
        <div className="form-row">
          <StepperPicker
            label="Rank that needs it"
            value={Number(gateRank)}
            min={2}
            max={10}
            format={(r) => `Rank ${r}`}
            onChange={(r) => setGateRank(String(r))}
          />
          <StepperPicker
            label="At stat rank"
            value={Number(gateStatRank)}
            min={2}
            max={5}
            format={(r) => `Rank ${r}`}
            disabled={!gateStat}
            onChange={(r) => setGateStatRank(String(r))}
          />
        </div>
        <button className="btn-primary btn-block" type="submit">Add Confidant</button>
      </form>
    </section>
  )
}

/* ---------------- Calendar ---------------- */
