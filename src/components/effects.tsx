/*
 * Persona-styled adaptations of component ideas from:
 * - Magic UI (MIT, Copyright (c) Magic UI): Comic Text, Sparkles Text,
 *   Highlighter, Confetti, Number Ticker, Noise Texture, Animated List,
 *   Marquee and Blur Fade.
 * - React Bits (MIT + Commons Clause): Click Spark, Shuffle, Counter,
 *   Star Border, CSS halftone in place of Dither, and Pixel Transition.
 * - Animate UI (MIT + Commons Clause, Copyright (c) 2025 Elliot Sutton):
 *   animated Lucide-style icons built on @animate-ui/react/icons.
 * The implementations below are restyled and rewritten for this app's
 * plain-CSS theme system (Persona 5 / Persona 3 / Persona 4); licence notices are
 * retained here.
 */

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { IconWrapper, getVariants, useAnimateIconContext, type IconProps } from '@animate-ui/react/icons'
import { animate, motion, useReducedMotion, type Variants } from 'motion/react'
import { formatTickerValue, odometerDigits, scrambleTextAt } from './effects-helpers'
import { normalizeThemeId, THEMES, type ThemeId } from '../lib/themes'
import { loadSeasonalEnabled, seasonalEventForDate, seasonPreviewFromSearch } from '../lib/seasonal'

/** The active theme, read from the `data-theme` attribute the App sets on
 *  <html>. Effects that draw with JS colours (confetti, highlighter)
 *  follow it; everything else follows CSS tokens. */
function activeThemeId(): ThemeId {
  if (typeof document === 'undefined') return 'persona-5'
  return normalizeThemeId(document.documentElement.dataset.theme)
}

/** Like activeThemeId, but re-renders when the theme changes so drawn
 *  strokes are recoloured live. */
function useActiveThemeId(): ThemeId {
  const [themeId, setThemeId] = useState<ThemeId>(activeThemeId)
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeId(activeThemeId()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  return themeId
}

function usePrefersReducedMotion(): boolean {
  return useReducedMotion() ?? false
}

/* ------------------------------------------------------------------ */
/* Animated icons (Animate UI core, Lucide-style paths)                */
/* ------------------------------------------------------------------ */

export type PersonaIconName =
  | 'today'
  | 'mementos'
  | 'stats'
  | 'confidants'
  | 'calendar'
  | 'velvet'
  | 'hideout'
  | 'settings'
  | 'volume'
  | 'volume-x'
  | 'plus'
  | 'check'

const ICON_PATHS: Record<PersonaIconName, string[]> = {
  today: [
    'M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  ],
  mementos: [
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
    'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
    'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  ],
  stats: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
  confidants: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    'M22 21v-2a4 4 0 0 0-3-3.87',
    'M16 3.13a4 4 0 0 1 0 7.75',
  ],
  calendar: ['M8 2v4', 'M16 2v4', 'M3 9h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'],
  velvet: [
    'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z',
    'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z',
    'M5 16l.6 1.7L7.3 18.3l-1.7.6L5 20.6l-.6-1.7-1.7-.6 1.7-.6L5 16Z',
  ],
  hideout: ['M3 10.5 12 3l9 7.5', 'M5 9.5V21h14V9.5', 'M9 21v-6h6v6'],
  settings: [
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v0a1.7 1.7 0 0 0 1.5 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
  ],
  volume: ['M11 5 6 9H3v6h3l5 4V5Z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M18.5 5.5a9 9 0 0 1 0 13'],
  'volume-x': ['M11 5 6 9H3v6h3l5 4V5Z', 'm16 9 6 6', 'm22 9-6 6'],
  plus: ['M12 5v14', 'M5 12h14'],
  check: ['m4 12.5 5 5L20 6.5'],
}

const iconAnimations = {
  default: {
    icon: {
      initial: { rotate: 0, scale: 1 },
      animate: {
        rotate: [0, -7, 5, 0],
        scale: [1, 1.18, 0.96, 1],
        transition: { duration: 0.45, ease: 'easeOut' },
      },
    },
    stroke: {
      initial: { pathLength: 1, opacity: 1 },
      animate: {
        pathLength: [0.25, 1],
        opacity: [0.65, 1],
        transition: { duration: 0.5, ease: 'easeInOut' },
      },
    },
  } satisfies Record<string, Variants>,
} as const

type PersonaIconProps = Omit<IconProps<keyof typeof iconAnimations>, 'name'> & {
  name: PersonaIconName
}

function PersonaIconComponent({ name, size = 20, ...props }: PersonaIconProps) {
  const { controls } = useAnimateIconContext()
  const variants = getVariants(iconAnimations)
  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      variants={variants.icon}
      initial="initial"
      animate={controls}
      {...props}
    >
      {ICON_PATHS[name].map((d) => (
        <motion.path key={d} d={d} variants={variants.stroke} initial="initial" animate={controls} />
      ))}
    </motion.svg>
  )
}

export function PersonaIcon({ name, size = 20, className = '' }: { name: PersonaIconName; size?: number; className?: string }) {
  const reduced = usePrefersReducedMotion()
  return (
    <span className={`persona-icon ${className}`} aria-hidden="true">
      <IconWrapper
        icon={(props: IconProps<keyof typeof iconAnimations>) => <PersonaIconComponent {...props} name={name} />}
        size={size}
        animateOnTap={!reduced}
        completeOnStop
      />
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Text effects                                                        */
/* ------------------------------------------------------------------ */

export function ComicText({ children, className = '' }: { children: string; className?: string }) {
  const reduced = usePrefersReducedMotion()
  return (
    <span className={`comic-text ${className}`} aria-label={children}>
      {[...children].map((letter, index) => (
        <motion.span
          key={`${letter}-${index}`}
          aria-hidden="true"
          initial={reduced ? false : { opacity: 0, y: 18, rotate: index % 2 ? 8 : -8, scale: 0.6 }}
          animate={{ opacity: 1, y: 0, rotate: index % 2 ? 2 : -2, scale: 1 }}
          transition={{ delay: reduced ? 0 : index * 0.025, type: 'spring', stiffness: 420, damping: 18 }}
        >
          {letter === ' ' ? '\u00a0' : letter}
        </motion.span>
      ))}
    </span>
  )
}

function ShuffleTextInner({ text, className = '' }: { text: string; className?: string }) {
  const reduced = usePrefersReducedMotion()
  const [frame, setFrame] = useState(reduced ? 18 : 0)

  useEffect(() => {
    if (reduced) return
    const timer = window.setInterval(() => {
      setFrame((current) => {
        if (current >= 18) {
          window.clearInterval(timer)
          return current
        }
        return current + 1
      })
    }, 34)
    return () => window.clearInterval(timer)
  }, [text, reduced])

  return (
    <span className={className} aria-label={text}>
      <span aria-hidden="true">{scrambleTextAt(text, reduced ? 18 : frame)}</span>
    </span>
  )
}


export function ShuffleText(props: { text: string; className?: string }) {
  return <ShuffleTextInner key={props.text} {...props} />
}

const SPARKLES = [
  { left: '2%', top: '-18%', delay: '0s', size: '0.75em' },
  { left: '24%', top: '-32%', delay: '0.35s', size: '0.55em' },
  { left: '52%', top: '-22%', delay: '0.7s', size: '0.85em' },
  { left: '78%', top: '-34%', delay: '0.15s', size: '0.6em' },
  { left: '96%', top: '-12%', delay: '0.55s', size: '0.72em' },
  { left: '38%', top: '72%', delay: '0.9s', size: '0.5em' },
  { left: '68%', top: '78%', delay: '0.45s', size: '0.58em' },
]

export function SparklesText({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduced = usePrefersReducedMotion()
  return (
    <span className={`sparkles-text ${className}`}>
      {!reduced &&
        SPARKLES.map((sparkle, index) => (
          <span
            key={index}
            className="sparkles-text__star"
            style={
              {
                left: sparkle.left,
                top: sparkle.top,
                animationDelay: sparkle.delay,
                fontSize: sparkle.size,
              } as CSSProperties
            }
            aria-hidden="true"
          >
            ✦
          </span>
        ))}
      {children}
    </span>
  )
}

export function Highlighter({
  children,
  type = 'crossed-off',
  className = '',
}: {
  children: ReactNode
  type?: 'crossed-off' | 'circle' | 'underline' | 'strike-through'
  className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = usePrefersReducedMotion()
  const themeId = useActiveThemeId()

  useEffect(() => {
    if (!ref.current) return
    let annotation: { show: () => void; remove: () => void } | undefined
    let cancelled = false
    void import('rough-notation').then(({ annotate }) => {
      if (cancelled || !ref.current) return
      annotation = annotate(ref.current, {
      type,
      color: THEMES[themeId].highlighterColor,
      strokeWidth: type === 'circle' ? 2.4 : 2.8,
      padding: type === 'circle' ? 5 : 2,
      iterations: 1,
        animate: !reduced,
        animationDuration: reduced ? 0 : 520,
      })
      annotation.show()
    })
    return () => {
      cancelled = true
      annotation?.remove()
    }
  }, [type, reduced, children, themeId])

  return (
    <span ref={ref} className={`persona-highlighter ${className}`}>
      {children}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Celebrations and tap feedback                                       */
/* ------------------------------------------------------------------ */

async function fireStarConfetti(): Promise<void> {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const { default: confetti } = await import('canvas-confetti')
  const star = confetti.shapeFromText({ text: '★', scalar: 1.35 })
  // Seasonal palette/variant inside a window (unless toggled off);
  // the ?season= preview counts too, so it can be tried out of season.
  const seasonal = loadSeasonalEnabled()
    ? (seasonPreviewFromSearch(window.location.search) ?? seasonalEventForDate(new Date()))
    : null
  const base = {
    particleCount: 42,
    spread: 78,
    startVelocity: 38,
    gravity: 0.92,
    scalar: 1.05,
    shapes: [star, 'square'] as confetti.Shape[],
    colors: seasonal ? seasonal.confettiColors : THEMES[activeThemeId()].confettiColors,
    disableForReducedMotion: true,
    zIndex: 120,
  }
  if (seasonal?.fireworks) {
    // New Year: high round bursts, like fireworks over the rooftops.
    const burst = { ...base, particleCount: 55, spread: 360, startVelocity: 30, gravity: 0.7, shapes: ['circle', star] as confetti.Shape[] }
    void confetti({ ...burst, origin: { x: 0.28, y: 0.32 } })
    window.setTimeout(() => void confetti({ ...burst, origin: { x: 0.72, y: 0.24 } }), 220)
    window.setTimeout(() => void confetti({ ...burst, particleCount: 40, origin: { x: 0.5, y: 0.42 } }), 440)
    return
  }
  void confetti({ ...base, origin: { x: 0.18, y: 0.72 }, angle: 62 })
  void confetti({ ...base, origin: { x: 0.82, y: 0.72 }, angle: 118 })
  void confetti({ ...base, particleCount: 30, origin: { x: 0.5, y: 0.58 }, angle: 90 })
}

export function CelebrationConfetti() {
  useEffect(() => {
    void fireStarConfetti()
  }, [])
  return null
}

type SparkBurst = { id: number; x: number; y: number }

export function ClickSpark() {
  const [bursts, setBursts] = useState<SparkBurst[]>([])
  const reduced = usePrefersReducedMotion()
  const themeId = useActiveThemeId()

  useEffect(() => {
    if (reduced) return
    let nextId = 0
    const timers = new Set<number>()
    const onPointerDown = (event: PointerEvent) => {
      const id = ++nextId
      setBursts((current) => [...current.slice(-5), { id, x: event.clientX, y: event.clientY }])
      const timer = window.setTimeout(() => {
        setBursts((current) => current.filter((burst) => burst.id !== id))
        timers.delete(timer)
      }, 560)
      timers.add(timer)
    }
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [reduced])

  if (reduced) return null
  return (
    <div className="click-spark-layer" aria-hidden="true">
      {bursts.map((burst) => (
        <span key={burst.id} className="click-spark" style={{ left: burst.x, top: burst.y }}>
          {Array.from({ length: 8 }, (_, index) => (
            <i key={index} style={{ '--spark-angle': `${index * 45}deg` } as CSSProperties} />
          ))}
          <b>{themeId === 'persona-3' ? '☾' : themeId === 'persona-4' ? '☀' : '★'}</b>
        </span>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Numbers                                                             */
/* ------------------------------------------------------------------ */

export function NumberTicker({
  value,
  prefix = '',
  suffix = '',
  className = '',
}: {
  value: number
  prefix?: string
  suffix?: string
  className?: string
}) {
  const reduced = usePrefersReducedMotion()
  const [display, setDisplay] = useState(reduced ? value : 0)
  const previous = useRef(reduced ? value : 0)

  useEffect(() => {
    if (reduced) {
      previous.current = value
      return
    }
    const controls = animate(previous.current, value, {
      duration: 0.75,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(latest),
      onComplete: () => {
        previous.current = value
      },
    })
    return () => controls.stop()
  }, [value, reduced])

  return (
    <span className={`number-ticker ${className}`} aria-label={formatTickerValue(value, prefix, suffix)}>
      <span aria-hidden="true">{formatTickerValue(reduced ? value : display, prefix, suffix)}</span>
    </span>
  )
}

export function OdometerCounter({
  value,
  prefix = '',
  suffix = '',
  className = '',
}: {
  value: number
  prefix?: string
  suffix?: string
  className?: string
}) {
  const reduced = usePrefersReducedMotion()
  const digits = odometerDigits(value)
  return (
    <span className={`odometer ${className}`} aria-label={formatTickerValue(value, prefix, suffix)}>
      {prefix && <span aria-hidden="true">{prefix}</span>}
      {digits.map((digit, index) =>
        /\d/.test(digit) ? (
          <span key={`${digits.length}-${index}`} className="odometer__digit" aria-hidden="true">
            <span
              className="odometer__reel"
              style={{
                transform: `translateY(-${Number(digit)}em)`,
                transitionDuration: reduced ? '0ms' : undefined,
              }}
            >
              {Array.from({ length: 10 }, (_, n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={`${digits.length}-${index}`} aria-hidden="true">
            {digit}
          </span>
        ),
      )}
      {suffix && <span aria-hidden="true">{suffix}</span>}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Textures, borders, lists and transitions                            */
/* ------------------------------------------------------------------ */

export function NoiseTexture() {
  return <div className="noise-texture" aria-hidden="true" />
}

export function HalftoneBackdrop({ className = '' }: { className?: string }) {
  return <div className={`halftone-backdrop ${className}`} aria-hidden="true" />
}

export function StarBorder({
  children,
  className = '',
  as: Tag = 'div',
}: {
  children: ReactNode
  className?: string
  as?: 'div' | 'span'
}) {
  const reduced = usePrefersReducedMotion()
  return (
    <Tag className={`star-border ${reduced ? 'star-border--still' : ''} ${className}`}>
      <span className="star-border__star" aria-hidden="true">
        ★
      </span>
      {children}
    </Tag>
  )
}

export function AnimatedList<T>({
  items,
  getKey,
  children,
  className = '',
}: {
  items: T[]
  getKey: (item: T) => string
  children: (item: T, index: number) => ReactNode
  className?: string
}) {
  const reduced = usePrefersReducedMotion()
  return (
    <div className={`animated-list ${className}`}>
      {items.map((item, index) => (
        <motion.div
          key={getKey(item)}
          className="animated-list__item"
          initial={reduced ? false : { opacity: 0, x: -18, rotate: -0.7 }}
          animate={{ opacity: 1, x: 0, rotate: 0 }}
          transition={{ delay: reduced ? 0 : Math.min(index, 8) * 0.045, duration: 0.32, ease: 'easeOut' }}
        >
          {children(item, index)}
        </motion.div>
      ))}
    </div>
  )
}

export function Marquee({ items, label }: { items: string[]; label: string }) {
  const reduced = usePrefersReducedMotion()
  const content = useMemo(() => items.filter(Boolean), [items])
  const sequence = [...content, ...content]
  return (
    <div className={`persona-marquee ${reduced ? 'persona-marquee--still' : ''}`} aria-label={label}>
      <div className="persona-marquee__track" aria-hidden="true">
        {[0, 1].map((copy) => (
          <span key={copy} className="persona-marquee__sequence">
            {sequence.map((item, index) => (
              <span key={`${copy}-${index}`}>
                {item} <b>★</b>{' '}
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  )
}

export function BlurFade({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduced = usePrefersReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, filter: 'blur(7px)', y: 8 }}
      animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
      transition={{ duration: reduced ? 0 : 0.34, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

function PixelRevealInner({
  children,
  triggerKey,
  className = '',
}: {
  children: ReactNode
  triggerKey: string | number
  className?: string
}) {
  const reduced = usePrefersReducedMotion()
  const [showPixels, setShowPixels] = useState(!reduced)

  useEffect(() => {
    if (reduced) return
    const timer = window.setTimeout(() => setShowPixels(false), 620)
    return () => window.clearTimeout(timer)
  }, [reduced])

  return (
    <div className={`pixel-reveal ${className}`}>
      {children}
      {showPixels && !reduced && (
        <div className="pixel-reveal__grid" aria-hidden="true">
          {Array.from({ length: 32 }, (_, index) => (
            <motion.span
              key={`${triggerKey}-${index}`}
              initial={{ opacity: 1, scale: 1 }}
              animate={{ opacity: 0, scale: 0.25 }}
              transition={{ delay: ((index * 7) % 13) * 0.025, duration: 0.28 }}
            />
          ))}
        </div>
      )}
    </div>
  )
}


export function PixelReveal(props: { children: ReactNode; triggerKey: string | number; className?: string }) {
  return <PixelRevealInner key={props.triggerKey} {...props} />
}
