// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useMemo, useState } from 'react'
import {
  P5ArtBackdrop,
  P5ArtImage,
} from '../components/P5Art'
import {
  ChipPicker,
} from '../components/Pickers'
import {
  AnimatedList,
  HalftoneBackdrop,
  PixelReveal,
  ShuffleText,
} from '../components/effects'
import {
  FusionStamp,
} from '../components/persona/Persona'
import {
  buildCompendium,
  type CompendiumEntry,
} from '../lib/logic'
import {
  resolveUiArt,
} from '../lib/p5Art'
import {
  type ThemeId,
} from '../lib/themes'
import {
  todayISO,
  type AppState,
  type Difficulty,
  type Recurrence,
  type Slot,
  type StatKey,
  type TaskSetting,
} from '../lib/types'
import {
  VELVET_TIPS,
  requestOptions,
  statLabel,
} from './shared'

export function VelvetTab(props: {
  state: AppState
  themeId: ThemeId
  onFuse: (i: {
    title: string
    stats: StatKey[]
    confidantId?: string
    difficulty: Difficulty
    slot?: Slot
    freeAction?: boolean
    setting?: TaskSetting
    recurring?: Recurrence
    fusedFrom?: string[]
    jobId?: string
    yen?: number
    location?: string
  }) => void
  onSummon: (entry: CompendiumEntry) => void
}) {
  const { state, themeId, onFuse, onSummon } = props
  const velvetBg = resolveUiArt('velvetBg', themeId)
  const attendant = resolveUiArt('velvetAttendant', themeId)
  const [firstId, setFirstId] = useState('')
  const [secondId, setSecondId] = useState('')
  const [fusedName, setFusedName] = useState('')
  const tip = useMemo(() => {
    const day = Number(todayISO().slice(-2))
    return VELVET_TIPS[day % VELVET_TIPS.length]
  }, [])
  const fuseable = state.tasks.filter((t) => !t.done && !t.autoJobShift)
  const first = fuseable.find((t) => t.id === firstId)
  const second = fuseable.find((t) => t.id === secondId)
  const suggestedName =
    first && second ? `${first.title} + ${second.title}` : ''
  const fused = state.tasks.filter((t) => t.fusedFrom && t.fusedFrom.length > 0)
  const compendium = useMemo(() => buildCompendium(state.tasks, state.days), [state.tasks, state.days])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!first || !second || first.id === second.id) return
    const stats = [...new Set([...first.stats, ...second.stats])] as StatKey[]
    onFuse({
      title: (fusedName.trim() || suggestedName).slice(0, 80),
      stats,
      difficulty: first.difficulty === 'hard' || second.difficulty === 'hard' ? 'hard' : 'normal',
      recurring: 'daily',
      fusedFrom: [first.id, second.id],
    })
    setFirstId('')
    setSecondId('')
    setFusedName('')
  }

  return (
    <section className="velvet-theme halftone-host">
      <HalftoneBackdrop />
      <P5ArtBackdrop src={velvetBg} opacity={0.28} />
      <h2>The Velvet Room</h2>
      <div className={`velvet-card ${attendant ? 'has-p5-art' : ''}`}>
        <P5ArtImage src={attendant} className="p5-art-portrait p5-art-portrait--velvet" alt="" />
        <p className="velvet-quote">“<ShuffleText text={tip} />”</p>
        <p className="task-meta">— the attendant, probably. (These words are ours, not Atlus&apos;s.)</p>
      </div>

      <h3>Fuse two routines</h3>
      <p className="hint">
        Pick two requests and fuse them into one daily routine — a run plus a podcast becomes one habit.
        Fusion is just a shortcut for making a combined recurring task. Nothing else changes.
      </p>
      {fuseable.length < 2 && <p className="hint">You need at least two open requests to fuse.</p>}
      <form className="form-card" onSubmit={submit}>
        <ChipPicker
          label="First routine"
          layout="cards"
          scrollable
          value={firstId}
          onChange={setFirstId}
          options={requestOptions(fuseable, 'Pick one…')}
        />
        <ChipPicker
          label="Second routine"
          layout="cards"
          scrollable
          value={secondId}
          onChange={setSecondId}
          options={requestOptions(fuseable, 'Pick one…')}
        />
        {(first || second) && (
          <p className="picker-pair" aria-live="polite">
            {first ? first.title : '…'} <span className="picker-pair-plus">＋</span>{' '}
            {second ? second.title : '…'}
            {first && second && first.id !== second.id
              ? ` → daily routine · ${[...new Set([...first.stats, ...second.stats])].map(statLabel).join(' + ')}`
              : ''}
          </p>
        )}
        <label>
          Name the fusion (optional)
          <input
            value={fusedName}
            onChange={(e) => setFusedName(e.target.value)}
            placeholder={suggestedName || 'e.g. Run + podcast'}
          />
        </label>
        <button className="btn-primary btn-block" type="submit" disabled={!first || !second || first.id === second.id}>
          Fuse them
        </button>
        {(!first || !second || first.id === second.id) && (
          <p className="hint">Pick two different requests to fuse.</p>
        )}
      </form>
      <p className="hint">
        The two originals stay open after fusing — the fusion is a new routine, not a replacement.
      </p>
      {fused.length > 0 && (
        <>
          <div className="fused-head">
            <h3>Fused routines</h3>
            <FusionStamp key={fused.length}>FUSED!</FusionStamp>
          </div>
          <PixelReveal triggerKey={fused.length}>
            <AnimatedList items={fused} getKey={(t) => t.id}>
              {(t) => <p className="task-meta">✦ {t.title} — daily, {t.stats.map(statLabel).join(' + ')}</p>}
            </AnimatedList>
          </PixelReveal>
        </>
      )}

      <h3>The Compendium</h3>
      <p className="hint">
        Every routine you have ever made, with how many times you finished it. Summon one again instead of
        rebuilding it — it comes back as a fresh open request.
      </p>
      {compendium.length === 0 && <p className="hint">Nothing in the Compendium yet. Finish a request and it will be recorded here.</p>}
      <AnimatedList items={compendium} getKey={(entry) => entry.key}>
        {(entry) => (
        <div className="task-row">
          <div className="task-main">
            <strong>{entry.title}</strong>
            <span className="task-meta">
              {entry.stats.map(statLabel).join(' + ')} · {entry.difficulty === 'hard' ? 'Hard' : 'Normal'}
              {entry.recurring && entry.recurring !== 'none' ? ` · ${entry.recurring}` : ''}
              {entry.completions > 0
                ? ` · Finished ${entry.completions} time${entry.completions === 1 ? '' : 's'}`
                : ' · Not finished yet'}
            </span>
          </div>
          <button className="btn-primary btn-small" onClick={() => onSummon(entry)}>
            Summon
          </button>
        </div>
        )}
      </AnimatedList>
      <p className="hint">
        The Compendium grows on its own. You never add to it by hand — finishing things is what fills it.
      </p>
    </section>
  )
}

