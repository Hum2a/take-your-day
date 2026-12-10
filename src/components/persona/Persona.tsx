// Persona UI pieces for Take Your Day — adapted from Humza's own playground
// specimens (original code, Persona-inspired, no Atlus assets).
// Specimens used:
//  - typographic-impact (P5-029): GiantWord — giant word + misregistered red ghost.
//  - comic-panel-wipe (P5-013): ComicWipe — five jagged panels, tab transitions.
//  - graphic-finisher-completion (P5-301): Finisher — panels → flash → giant word
//    → rings/shards → caption, used for the All-Out Attack takeover.
//  - persona-awakening-reveal: AwakeningShell — blue shell fractures away to
//    reveal the New Season card.
//  - confidant-rank-up (P5-145): RankUpBurst — flash + concentric rings + a
//    "RANK UP" banner that slams in and settles as a corner tag.
//  - calling-card-slam (P5-001): CallingCard — crooked paper card with offset
//    black backing and impact shards, used for cleared Calling Card targets.
//  - red-stamp-unlock (P5-009): FusionStamp — hand-struck red ring stamp.
//  - filter-slash (P5-233): FilterBlade — diagonal red blade sweep on filter.
// All motion is CSS-driven and animates on mount; base styles are the settled
// pose, so `prefers-reduced-motion` (handled in index.css) shows the final
// composition immediately. Decorative layers are aria-hidden; real content
// stays real text.

import type { ReactNode } from 'react'

/** Giant clipped headline word with a misregistered red ghost behind it
 *  (typographic-impact). Mounts fresh per tab via key, so it slams in on
 *  every tab switch. */
export function GiantWord({ word }: { word: string }) {
  return (
    <div className="giant-word" aria-hidden="true">
      <span className="giant-word__ghost">{word}</span>
      <span className="giant-word__main">{word}</span>
    </div>
  )
}

/** Five jagged comic panels for tab transitions (comic-panel-wipe).
 *  Parent swaps content while phase is 'enter' (covered), then flips to
 *  'exit' and unmounts after ~1050ms. */
export function ComicWipe({ label, phase }: { label: string; phase: 'enter' | 'exit' }) {
  return (
    <div className={`comic-wipe comic-wipe--${phase}`} aria-hidden="true">
      <div className="comic-wipe__panel comic-wipe__panel--1" />
      <div className="comic-wipe__panel comic-wipe__panel--2" />
      <div className="comic-wipe__panel comic-wipe__panel--3" />
      <div className="comic-wipe__panel comic-wipe__panel--4">
        <p className="comic-wipe__microtype">NEXT → NEXT → NEXT →</p>
      </div>
      <div className="comic-wipe__panel comic-wipe__panel--5">
        <p className="comic-wipe__impact">{label}</p>
      </div>
    </div>
  )
}

/** Concentric rings + angular shards (confidant-rank-up / graphic-finisher). */
export function Burst({ className = '' }: { className?: string }) {
  return (
    <span className={`burst ${className}`} aria-hidden="true">
      <span className="burst__ring burst__ring--1" />
      <span className="burst__ring burst__ring--2" />
      <span className="burst__ring burst__ring--3" />
      <span className="burst__shard burst__shard--1" />
      <span className="burst__shard burst__shard--2" />
      <span className="burst__shard burst__shard--3" />
      <span className="burst__shard burst__shard--4" />
      <span className="burst__shard burst__shard--5" />
      <span className="burst__shard burst__shard--6" />
    </span>
  )
}

/** Flash + rings + "RANK UP" banner for the stat rank-up overlay
 *  (confidant-rank-up). The banner slams across the card and settles as a
 *  permanent corner tag. */
export function RankUpBurst() {
  return (
    <div className="rankup-burst" aria-hidden="true">
      <span className="rankup-burst__flash" />
      <Burst className="rankup-burst__rings" />
      <span className="rankup-burst__banner">RANK UP</span>
    </div>
  )
}

/** Crooked paper calling card (calling-card-slam). The real content lives
 *  inside the paper as normal text; backing + shards are decorative. */
export function CallingCard({
  eyebrow,
  message,
  children,
}: {
  eyebrow: string
  message: string
  children: ReactNode
}) {
  return (
    <div className="calling-card">
      <div className="calling-card__backing" aria-hidden="true" />
      <div className="calling-card__paper">
        <p className="calling-card__eyebrow">{eyebrow}</p>
        <p className="calling-card__message">{message}</p>
        <div className="calling-card__body">{children}</div>
      </div>
      <span className="calling-card__impact calling-card__impact--1" aria-hidden="true" />
      <span className="calling-card__impact calling-card__impact--2" aria-hidden="true" />
      <span className="calling-card__impact calling-card__impact--3" aria-hidden="true" />
      <span className="calling-card__impact calling-card__impact--4" aria-hidden="true" />
    </div>
  )
}

/** Full-screen finisher takeover (graphic-finisher-completion): shutter
 *  panels, flash, giant word, rings/shards, caption — then the real card
 *  rises in last. `children` is the real, readable content. */
export function Finisher({
  word,
  subline,
  label,
  children,
}: {
  word: string
  subline: string
  label: string
  children: ReactNode
}) {
  return (
    <div className="overlay finisher-overlay" role="dialog" aria-label={label}>
      <div className="finisher" aria-hidden="true">
        <div className="finisher__backdrop" />
        <div className="finisher__panels">
          <span className="finisher__panel finisher__panel--1" />
          <span className="finisher__panel finisher__panel--2" />
          <span className="finisher__panel finisher__panel--3" />
        </div>
        <div className="finisher__flash" />
        <p className="finisher__word">{word}</p>
        <Burst className="finisher__burst" />
        <p className="finisher__subline">{subline}</p>
      </div>
      <div className="finisher-card">{children}</div>
    </div>
  )
}

/** Blue awakening shell (persona-awakening-reveal): five glass panels
 *  fracture and fly away on mount, revealing the card underneath. */
export function AwakeningShell() {
  return (
    <div className="awakening-shell" aria-hidden="true">
      <div className="awakening-shell__panel awakening-shell__panel--1" />
      <div className="awakening-shell__panel awakening-shell__panel--2" />
      <div className="awakening-shell__panel awakening-shell__panel--3" />
      <div className="awakening-shell__panel awakening-shell__panel--4" />
      <div className="awakening-shell__panel awakening-shell__panel--5" />
      <div className="awakening-shell__breach" />
      <span className="awakening-shell__streak awakening-shell__streak--1" />
      <span className="awakening-shell__streak awakening-shell__streak--2" />
      <span className="awakening-shell__streak awakening-shell__streak--3" />
      <span className="awakening-shell__streak awakening-shell__streak--4" />
      <span className="awakening-shell__streak awakening-shell__streak--5" />
    </div>
  )
}

/** Hand-struck red ring stamp (red-stamp-unlock). Slams on mount and
 *  settles crooked. */
export function FusionStamp({ children }: { children: ReactNode }) {
  return (
    <span className="fusion-stamp" aria-hidden="true">
      <span className="fusion-stamp__ring fusion-stamp__ring--outer" />
      <span className="fusion-stamp__ring fusion-stamp__ring--inner" />
      <span className="fusion-stamp__mark">{children}</span>
    </span>
  )
}

/** Diagonal red blade sweep (filter-slash). Mounts fresh (keyed by the
 *  active filter) and sweeps once across its positioned parent. */
export function FilterBlade() {
  return <div className="filter-blade" aria-hidden="true" />
}
