// Seasonal decor + midnight-egg overlays (see src/lib/seasonal.ts).
//
// All original CSS/SVG flavour, pointer-events: none except the egg
// overlays' dismiss tap. Animations are CSS-only (no JS loops), pause
// while the app is hidden, and collapse to a static version under
// prefers-reduced-motion (see the seasonal section of index.css).

import { useEffect, type CSSProperties } from 'react'
import type { EggKind, SeasonalEventDef } from '../lib/seasonal'
import type { ThemeId } from '../lib/themes'

/* Deterministic flake/bulb/star layouts — no Math.random in render. */
const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  size: 3 + ((i * 7) % 5),
  delay: `${-((i * 1.37) % 12).toFixed(2)}s`,
  duration: `${9 + ((i * 13) % 7)}s`,
  drift: `${((i % 5) - 2) * 14}px`,
}))

const BULBS = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i / 17) * 100}%`,
  drop: 6 + Math.round(Math.sin((i / 17) * Math.PI * 3) ** 2 * 12),
  delay: `${((i % 6) * 0.28).toFixed(2)}s`,
  colour: ['#ff4d4d', '#ffd60a', '#4ade80', '#38bdf8', '#ff8fab'][i % 5],
}))

const STARS = Array.from({ length: 16 }, (_, i) => ({
  left: `${(i * 61 + 7) % 100}%`,
  top: `${4 + ((i * 29) % 26)}%`,
  delay: `${((i % 8) * 0.4).toFixed(2)}s`,
  size: 10 + ((i * 5) % 10),
}))

/** Pause CSS decor while the app is hidden (battery). */
function usePauseWhenHidden() {
  useEffect(() => {
    const sync = () => {
      document.documentElement.dataset.appHidden = document.visibilityState === 'hidden' ? 'true' : 'false'
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])
}

/**
 * Per-theme seasonal trim. Christmas: snow in Persona 3's moonlight,
 * fairy lights over Persona 4's TV frame, a wreath star in Persona 5.
 * New Year: gold twinkle stars in every theme. Renders nothing outside
 * a window or when seasonal touches are off (the App decides).
 */
export function SeasonalDecor({ event, themeId }: { event: SeasonalEventDef; themeId: ThemeId }) {
  usePauseWhenHidden()
  if (event.id === 'new-year') {
    return (
      <div className="seasonal-decor seasonal-decor--stars" aria-hidden="true">
        {STARS.map((s, i) => (
          <span
            key={i}
            className="seasonal-star"
            style={{ left: s.left, top: s.top, animationDelay: s.delay, fontSize: s.size } as CSSProperties}
          >
            ✦
          </span>
        ))}
      </div>
    )
  }
  if (themeId === 'persona-3') {
    return (
      <div className="seasonal-decor seasonal-decor--snow" aria-hidden="true">
        {FLAKES.map((f, i) => (
          <span
            key={i}
            className="snowflake"
            style={
              {
                left: f.left,
                width: f.size,
                height: f.size,
                animationDelay: f.delay,
                animationDuration: f.duration,
                '--drift': f.drift,
              } as CSSProperties
            }
          />
        ))}
      </div>
    )
  }
  if (themeId === 'persona-4') {
    return (
      <div className="seasonal-decor seasonal-decor--fairy" aria-hidden="true">
        <svg className="fairy-wire" viewBox="0 0 100 10" preserveAspectRatio="none" focusable="false">
          <path d="M0 1 Q 16.7 9 33.3 1 T 66.7 1 T 100 1" fill="none" stroke="rgba(20,20,20,0.55)" strokeWidth="0.7" />
        </svg>
        {BULBS.map((b, i) => (
          <span
            key={i}
            className="fairy-bulb"
            style={
              {
                left: b.left,
                top: b.drop,
                animationDelay: b.delay,
                background: b.colour,
                boxShadow: `0 0 8px 2px ${b.colour}`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    )
  }
  // Persona 5: a small wreath with a gold star, top corner.
  return (
    <div className="seasonal-decor seasonal-decor--wreath" aria-hidden="true">
      <svg viewBox="0 0 64 64" focusable="false">
        <circle cx="32" cy="32" r="22" fill="none" stroke="#1f7a3d" strokeWidth="9" strokeDasharray="4 3" />
        <circle cx="32" cy="32" r="22" fill="none" stroke="#14532d" strokeWidth="9" strokeDasharray="2 6" strokeDashoffset="3" />
        <circle cx="18" cy="20" r="3" fill="#c8102e" />
        <circle cx="47" cy="24" r="3" fill="#c8102e" />
        <circle cx="30" cy="52" r="3" fill="#c8102e" />
        <path
          d="M32 21l3.4 7.6 8.3.9-6.2 5.6 1.7 8.2L32 39.2l-7.2 4.1 1.7-8.2-6.2-5.6 8.3-.9Z"
          fill="#ffd400"
          stroke="#141414"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

/**
 * Midnight-egg overlay. Persona 4: the Midnight Channel flickers on —
 * TV static, a shadowy silhouette, gone in seconds. Persona 3: the
 * Dark Hour tints the whole app sickly green under a moon glow for
 * about a minute. Both dismiss on tap and never block for long; the
 * Persona 5 egg is a ticker line + toast, so it has no overlay.
 */
export function EggOverlay({ kind, onDismiss }: { kind: EggKind; onDismiss: () => void }) {
  useEffect(() => {
    const ms = kind === 'darkhour' ? 60_000 : 6_500
    const timer = window.setTimeout(onDismiss, ms)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
    }
  }, [kind, onDismiss])

  if (kind === 'midnight') {
    return (
      <button type="button" className="egg-overlay egg-midnight" onClick={onDismiss} aria-label="The Midnight Channel. Tap to dismiss.">
        <span className="egg-static" aria-hidden="true" />
        <svg className="egg-silhouette" viewBox="0 0 200 260" aria-hidden="true" focusable="false">
          <ellipse cx="100" cy="62" rx="34" ry="42" fill="rgba(10,10,14,0.92)" />
          <path d="M100 96c-38 0-58 26-62 74l-4 90h132l-4-90c-4-48-24-74-62-74Z" fill="rgba(10,10,14,0.92)" />
        </svg>
        <span className="egg-midnight-text">The Midnight Channel…</span>
        <span className="egg-hint">tap to tune out</span>
      </button>
    )
  }
  if (kind === 'darkhour') {
    return (
      <button type="button" className="egg-overlay egg-darkhour" onClick={onDismiss} aria-label="The Dark Hour has begun. Tap to dismiss.">
        <span className="egg-moon" aria-hidden="true" />
        <span className="egg-darkhour-text">The Dark Hour has begun</span>
        <span className="egg-hint">tap to let the hour pass</span>
      </button>
    )
  }
  return null
}
