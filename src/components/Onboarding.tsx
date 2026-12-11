// First-run onboarding: three short steps that explain the loop, then a
// choice — try a sample day (seeds example tasks + one sample Confidant,
// all deletable) or start empty. Persona-styled, reusing the rank-up
// card. The "seen it" flag lives outside the synced state (see store.ts).
import { useState } from 'react'

const STEPS = [
  {
    title: 'Your day has three slots',
    body: 'Morning, Afternoon, Evening. One thing in each — that is the whole day. A quick call or a ten-minute tidy is a free action: it never uses a slot.',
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
  onSampleDay: () => void
  onStartEmpty: () => void
}) {
  const { onSampleDay, onStartEmpty } = props
  const [step, setStep] = useState(0)
  const last = step === STEPS.length - 1
  return (
    <div className="overlay" role="dialog" aria-label="Welcome to Take Your Day">
      <div className="rankup-card onboarding-card">
        <div className="starburst" aria-hidden="true">★</div>
        <p className="onboarding-kicker">Take Your Day — a quick tour</p>
        <h2 className="onboarding-title">{STEPS[step].title}</h2>
        <p>{STEPS[step].body}</p>
        <div className="onboarding-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={i === step ? 'active' : ''} />
          ))}
        </div>
        {last ? (
          <>
            <button className="btn-primary btn-block" onClick={onSampleDay}>
              Try a sample day
            </button>
            <button className="btn-ghost btn-block" onClick={onStartEmpty}>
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
