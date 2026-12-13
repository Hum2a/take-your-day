// First-run onboarding: three short steps that explain the loop, a
// life-stage choice so the day can be framed around real adult life,
// then a choice — try a sample day (seeds example tasks + one sample
// Confidant, all deletable) or start empty. Persona-styled, reusing the
// rank-up card. The "seen it" flag lives outside the synced state (see
// store.ts); the life stage itself is saved in AppState.
import { useState } from 'react'
import { LIFE_STAGES, type LifeStage } from '../lib/types'
import { ChipPicker } from './Pickers'
import { P5ArtImage } from './P5Art'

const STEPS = [
  {
    title: 'Your day has three slots',
    body: 'Morning, Afternoon, Evening — or, if you work a 9–5, Before work, Work + lunch, After work. One thing in each is the whole day. A quick call or a ten-minute tidy is a free action: it never uses a slot.',
  },
  {
    title: 'Finish things, earn XP',
    body: 'Every finished request trains a stat — Knowledge, Guts, Charm, Kindness, Proficiency. Ten XP ranks a stat up. Tasks tagged with a real person grow your bond with them instead.',
  },
  {
    title: 'Mementos is your board',
    body: 'Requests live in Mementos. Big goals get a Calling Card with steps. The Velvet Room fuses two routines into one. Nothing here punishes a missed day.',
  },
]

export function Onboarding(props: {
  initialLifeStage?: LifeStage
  /** Optional licensed splash art (Persona 5 theme only when pulled). */
  splashSrc?: string | null
  onSampleDay: (lifeStage: LifeStage) => void
  onStartEmpty: (lifeStage: LifeStage) => void
}) {
  const { initialLifeStage, splashSrc, onSampleDay, onStartEmpty } = props
  const [step, setStep] = useState(0)
  const [lifeStage, setLifeStage] = useState<LifeStage>(initialLifeStage ?? 'nine-to-five')
  const choosingStage = step === STEPS.length
  const last = step === STEPS.length + 1
  const totalSteps = STEPS.length + 2

  return (
    <div className="overlay" role="dialog" aria-label="Welcome to Take Your Day">
      <div className="rankup-card onboarding-card">
        <P5ArtImage src={splashSrc} className="p5-art-banner p5-art-banner--onboarding" alt="" />
        <div className="starburst" aria-hidden="true">★</div>
        <p className="onboarding-kicker">Take Your Day — a quick tour</p>
        {choosingStage ? (
          <>
            <h2 className="onboarding-title">What does your week look like?</h2>
            <p>
              This only changes the framing — slot names, sample tasks and how Fill my day shapes a
              workday. You can change it any time in Settings.
            </p>
            <ChipPicker
              label="Life stage"
              layout="cards"
              value={lifeStage}
              onChange={setLifeStage}
              options={LIFE_STAGES.map((stage) => ({
                value: stage.key,
                label: stage.label,
                sub: stage.blurb,
              }))}
            />
          </>
        ) : last ? (
          <>
            <h2 className="onboarding-title">Start with a sample day?</h2>
            <p>
              We can seed three example requests shaped for a{' '}
              {LIFE_STAGES.find((s) => s.key === lifeStage)?.label.toLowerCase()} day, plus one sample
              Confidant. Or start with a clean board.
            </p>
          </>
        ) : (
          <>
            <h2 className="onboarding-title">{STEPS[step].title}</h2>
            <p>{STEPS[step].body}</p>
          </>
        )}
        <div className="onboarding-dots" aria-hidden="true">
          {Array.from({ length: totalSteps }, (_, i) => (
            <span key={i} className={i === step ? 'active' : ''} />
          ))}
        </div>
        {last ? (
          <>
            <button className="btn-primary btn-block" onClick={() => onSampleDay(lifeStage)}>
              Try a sample day
            </button>
            <button className="btn-ghost btn-block" onClick={() => onStartEmpty(lifeStage)}>
              Start empty
            </button>
            <p className="rankup-sub">
              The sample day adds three example requests and one sample Confidant. Delete anything you don&apos;t
              want — everything can be deleted.
            </p>
          </>
        ) : (
          <button className="btn-primary btn-block" onClick={() => setStep(step + 1)}>
            Next
          </button>
        )}
      </div>
    </div>
  )
}
