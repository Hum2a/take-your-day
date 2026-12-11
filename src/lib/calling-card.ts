// Calling Card image export.
//
// Renders a shareable PNG of a Calling Card target on a canvas, in the
// active theme, entirely on-device: nothing is uploaded anywhere. The
// marks are original and drawn in code (P5 starburst, P3 crescent, P4
// TV screen) — no Atlus art goes into exported images.
//
// Layout/text decisions are pure helpers (wrapCardTitle, cardStatusLine,
// cardFileName) so they can be tested without a canvas; the drawing
// itself is guarded, so a canvas failure returns null and the caller
// toasts honestly instead of crashing.

import type { ThemeId } from './themes'

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1350

export interface CallingCardExportInput {
  title: string
  status: 'active' | 'cleared'
  /** ISO date the target is to be cleared by. */
  date: string
  /** ISO date it was cleared, when cleared. */
  clearedDate?: string
  /** ISO datetime the card was sent. */
  createdAt?: string
  /** e.g. "Guts" — the reward stat label, when known. */
  rewardStatLabel?: string
  stepsDone?: number
  stepsTotal?: number
}

/** "11 December 2026" from an ISO date/datetime; the raw value if unparsable. */
export function formatCardDate(iso: string | undefined): string {
  if (!iso) return ''
  const day = iso.slice(0, 10)
  const d = new Date(`${day}T12:00:00`)
  if (Number.isNaN(d.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** The status line printed on the card: sent (with the steal-by date) or cleared. */
export function cardStatusLine(input: CallingCardExportInput): string {
  if (input.status === 'cleared') {
    const when = formatCardDate(input.clearedDate ?? input.date)
    return when ? `Heart stolen · ${when}` : 'Heart stolen'
  }
  const sent = formatCardDate(input.createdAt)
  const by = formatCardDate(input.date)
  if (sent && by) return `Calling Card sent ${sent} · steal its heart by ${by}`
  if (by) return `Calling Card sent · steal its heart by ${by}`
  return 'Calling Card sent'
}

/** The small detail line: step progress and the reward, when known. */
export function cardDetailLine(input: CallingCardExportInput): string {
  const parts: string[] = []
  if (input.stepsTotal !== undefined && input.stepsTotal > 0) {
    parts.push(`${input.stepsDone ?? 0}/${input.stepsTotal} steps`)
  }
  if (input.rewardStatLabel) parts.push(`Reward: +3 ${input.rewardStatLabel} XP`)
  return parts.join(' · ')
}

export type MeasureText = (text: string) => number

/**
 * Wrap a title to at most `maxLines` lines of at most `maxWidth`
 * (measured with the caller's font metrics). Words longer than a line
 * are hard-split; anything past the last line is truncated with an
 * ellipsis rather than overflowing the card.
 */
export function wrapCardTitle(
  title: string,
  maxWidth: number,
  maxLines: number,
  measure: MeasureText,
): string[] {
  const clean = title.replace(/\s+/g, ' ').trim() || 'Untitled target'
  const words = clean.split(' ')
  const lines: string[] = []
  let line = ''

  const fits = (text: string) => measure(text) <= maxWidth

  function pushLine() {
    if (line) lines.push(line)
    line = ''
  }

  for (const word of words) {
    if (lines.length >= maxLines) break
    const candidate = line ? `${line} ${word}` : word
    if (fits(candidate)) {
      line = candidate
      continue
    }
    pushLine()
    if (lines.length >= maxLines) break
    if (fits(word)) {
      line = word
      continue
    }
    // One word wider than the card: hard-split it across lines.
    let rest = word
    while (rest && lines.length < maxLines) {
      let take = rest.length
      while (take > 1 && !fits(rest.slice(0, take))) take--
      const chunk = rest.slice(0, take)
      rest = rest.slice(take)
      if (rest) lines.push(chunk)
      else line = chunk
    }
  }
  pushLine()

  const wrapped = lines.slice(0, maxLines)
  // Did we drop anything? Compare what survived with the full title.
  const shown = wrapped.join(' ').replace(/ /g, '')
  if (shown.length < clean.replace(/ /g, '').length && wrapped.length > 0) {
    let last = wrapped[wrapped.length - 1]
    while (last.length > 1 && !fits(`${last}…`)) last = last.slice(0, -1).trimEnd()
    wrapped[wrapped.length - 1] = `${last}…`
  }
  return wrapped.length > 0 ? wrapped : ['Untitled target']
}

/** A filesystem-safe PNG name from the target title. */
export function cardFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '')
  return `calling-card-${slug || 'target'}.png`
}

// --- Drawing ---------------------------------------------------------------

interface CardPalette {
  bg: string
  card: string
  ink: string
  accent: string
  accentInk: string
  muted: string
  backing: string
  signature: string
}

const PALETTES: Record<ThemeId, CardPalette> = {
  'persona-5': {
    bg: '#0d0d0f',
    card: '#f4f1ea',
    ink: '#141414',
    accent: '#e60012',
    accentInk: '#ffffff',
    muted: '#5a564d',
    backing: '#e60012',
    signature: '#f4f1ea',
  },
  'persona-3': {
    bg: '#071426',
    card: '#0a2440',
    ink: '#f0f9ff',
    accent: '#38bdf8',
    accentInk: '#04101f',
    muted: '#9fc7e8',
    backing: '#0b3a5c',
    signature: '#bae6fd',
  },
  'persona-4': {
    bg: '#ffd60a',
    card: '#ffffff',
    ink: '#141414',
    accent: '#141414',
    accentInk: '#ffd60a',
    muted: '#5c4d00',
    backing: '#141414',
    signature: '#141414',
  },
}

const FONT_STACK = `'Arial Black', Arial, Helvetica, sans-serif`
const BODY_FONT = `Arial, Helvetica, sans-serif`

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Original starburst mark (P5). */
function drawStarburst(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string) {
  const spikes = 12
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i++) {
    const radius = i % 2 === 0 ? r : r * 0.45
    const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2
    const x = cx + Math.cos(angle) * radius
    const y = cy + Math.sin(angle) * radius
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

/** Original crescent-moon mark (P3): a disc with an offset bite. */
function drawCrescent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  bite: string,
) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.beginPath()
  ctx.arc(cx + r * 0.45, cy - r * 0.25, r * 0.82, 0, Math.PI * 2)
  ctx.fillStyle = bite
  ctx.fill()
}

/** Original TV-screen mark (P4): rounded screen, antennae, play glyph. */
function drawTv(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, ink: string, screen: string) {
  const h = w * 0.72
  ctx.strokeStyle = ink
  ctx.lineWidth = w * 0.045
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx, cy - h / 2)
  ctx.lineTo(cx - w * 0.34, cy - h / 2 - w * 0.3)
  ctx.moveTo(cx, cy - h / 2)
  ctx.lineTo(cx + w * 0.34, cy - h / 2 - w * 0.3)
  ctx.stroke()
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, w * 0.12)
  ctx.fillStyle = screen
  ctx.fill()
  ctx.lineWidth = w * 0.06
  ctx.stroke()
  // Play glyph.
  ctx.beginPath()
  ctx.moveTo(cx - w * 0.12, cy - h * 0.22)
  ctx.lineTo(cx - w * 0.12, cy + h * 0.22)
  ctx.lineTo(cx + w * 0.2, cy)
  ctx.closePath()
  ctx.fillStyle = ink
  ctx.fill()
}

function drawBackdrop(ctx: CanvasRenderingContext2D, themeId: ThemeId, p: CardPalette) {
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  if (themeId === 'persona-5') {
    // Halftone dots, fading towards the bottom.
    ctx.fillStyle = 'rgba(230, 0, 18, 0.35)'
    for (let row = 0; row < 14; row++) {
      for (let col = 0; col < 12; col++) {
        const r = 4 + row * 1.6
        ctx.beginPath()
        ctx.arc(60 + col * 92 + (row % 2) * 46, 60 + row * 92, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (themeId === 'persona-3') {
    // Moon glow + a scatter of silver stars (fixed positions, no RNG
    // surprises between renders).
    const glow = ctx.createRadialGradient(860, 210, 40, 860, 210, 420)
    glow.addColorStop(0, 'rgba(125, 211, 252, 0.5)')
    glow.addColorStop(1, 'rgba(125, 211, 252, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
    ctx.fillStyle = 'rgba(224, 242, 254, 0.85)'
    const stars: [number, number, number][] = [
      [120, 140, 5], [300, 90, 4], [520, 160, 5], [700, 80, 4], [180, 1180, 5],
      [420, 1240, 4], [760, 1190, 5], [950, 1260, 4], [90, 640, 4], [990, 700, 4],
    ]
    for (const [x, y, r] of stars) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    // Scanlines over the yellow.
    ctx.fillStyle = 'rgba(20, 20, 20, 0.07)'
    for (let y = 0; y < CARD_HEIGHT; y += 10) ctx.fillRect(0, y, CARD_WIDTH, 4)
  }
}

/**
 * Draw the card onto a canvas. Returns false if the canvas 2D context
 * is unavailable; never throws.
 */
export function drawCallingCard(
  canvas: HTMLCanvasElement,
  input: CallingCardExportInput,
  themeId: ThemeId,
): boolean {
  try {
    canvas.width = CARD_WIDTH
    canvas.height = CARD_HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) return false
    const p = PALETTES[themeId] ?? PALETTES['persona-5']

    drawBackdrop(ctx, themeId, p)

    // The card itself. P5 sits crooked like the in-app paper; P3/P4
    // are straight (P4 with the thick broadcast frame).
    const cardX = 110
    const cardY = 300
    const cardW = CARD_WIDTH - cardX * 2
    const cardH = 740
    const cx = CARD_WIDTH / 2
    const cy = cardY + cardH / 2

    ctx.save()
    ctx.translate(cx, cy)
    if (themeId === 'persona-5') ctx.rotate((-3 * Math.PI) / 180)
    ctx.translate(-cx, -cy)

    // Offset backing plate.
    ctx.fillStyle = p.backing
    if (themeId === 'persona-5') {
      ctx.fillRect(cardX + 26, cardY + 30, cardW, cardH)
    } else {
      roundRect(ctx, cardX + 22, cardY + 26, cardW, cardH, 36)
      ctx.fill()
    }

    // Paper.
    ctx.fillStyle = p.card
    if (themeId === 'persona-5') {
      ctx.fillRect(cardX, cardY, cardW, cardH)
      ctx.strokeStyle = p.ink
      ctx.lineWidth = 10
      ctx.strokeRect(cardX, cardY, cardW, cardH)
    } else {
      roundRect(ctx, cardX, cardY, cardW, cardH, 36)
      ctx.fill()
      ctx.strokeStyle = themeId === 'persona-4' ? p.ink : p.accent
      ctx.lineWidth = themeId === 'persona-4' ? 14 : 5
      ctx.stroke()
    }
    if (themeId === 'persona-4') {
      // Scanlines inside the TV screen.
      ctx.save()
      roundRect(ctx, cardX, cardY, cardW, cardH, 36)
      ctx.clip()
      ctx.fillStyle = 'rgba(20, 20, 20, 0.05)'
      for (let y = cardY; y < cardY + cardH; y += 10) ctx.fillRect(cardX, y, cardW, 4)
      ctx.restore()
    }

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    // Theme mark.
    const markY = cardY + 130
    if (themeId === 'persona-5') drawStarburst(ctx, cx, markY, 74, p.accent)
    else if (themeId === 'persona-3') drawCrescent(ctx, cx, markY, 62, '#e0f2fe', p.card)
    else drawTv(ctx, cx, markY + 16, 190, p.ink, '#ffd60a')

    // Eyebrow.
    ctx.fillStyle = themeId === 'persona-4' ? p.ink : p.accent
    ctx.font = `900 44px ${FONT_STACK}`
    ctx.fillText('C A L L I N G   C A R D', cx, cardY + 262)

    // Title, wrapped and shrunk to fit.
    const maxTitleWidth = cardW - 130
    let titleSize = 92
    let titleLines: string[] = []
    for (;;) {
      ctx.font = `900 ${titleSize}px ${FONT_STACK}`
      titleLines = wrapCardTitle(input.title, maxTitleWidth, 4, (t) => ctx.measureText(t).width)
      const widest = Math.max(...titleLines.map((l) => ctx.measureText(l).width))
      if ((titleLines.length <= 3 && widest <= maxTitleWidth) || titleSize <= 52) break
      titleSize -= 10
    }
    ctx.fillStyle = p.ink
    const lineHeight = titleSize * 1.12
    const titleTop = cardY + 330
    titleLines.forEach((line, i) => {
      ctx.fillText(line, cx, titleTop + lineHeight * (i + 0.5))
    })

    // Status stamp / line.
    const statusY = cardY + cardH - 150
    if (input.status === 'cleared') {
      ctx.save()
      ctx.translate(cx, statusY - 58)
      ctx.rotate((-6 * Math.PI) / 180)
      ctx.font = `900 54px ${FONT_STACK}`
      const stamp = 'HEART STOLEN!'
      const stampW = ctx.measureText(stamp).width + 64
      ctx.fillStyle = p.accent
      if (themeId === 'persona-5') ctx.fillRect(-stampW / 2, -46, stampW, 92)
      else {
        roundRect(ctx, -stampW / 2, -46, stampW, 92, 20)
        ctx.fill()
      }
      ctx.fillStyle = p.accentInk
      ctx.fillText(stamp, 0, 4)
      ctx.restore()
    }
    ctx.fillStyle = p.muted
    ctx.font = `700 36px ${BODY_FONT}`
    const statusLine = cardStatusLine(input)
    const statusLines = wrapCardTitle(statusLine, cardW - 120, 2, (t) => ctx.measureText(t).width)
    statusLines.forEach((line, i) => {
      ctx.fillText(line, cx, statusY + 24 + i * 46)
    })

    const detail = cardDetailLine(input)
    if (detail) {
      ctx.font = `700 34px ${BODY_FONT}`
      ctx.fillText(detail, cx, cardY + cardH - 52)
    }

    ctx.restore()

    // Signature under the card.
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = p.signature
    ctx.font = `900 52px ${FONT_STACK}`
    ctx.fillText('— Take Your Day', cx, cardY + cardH + 110)
    ctx.font = `700 32px ${BODY_FONT}`
    ctx.globalAlpha = 0.75
    ctx.fillText(
      themeId === 'persona-3'
        ? 'Persona 3 theme · moonlight'
        : themeId === 'persona-4'
          ? 'Persona 4 theme · Midnight Channel'
          : 'Persona 5 theme · Phantom Thieves',
      cx,
      cardY + cardH + 172,
    )
    ctx.globalAlpha = 1
    return true
  } catch {
    return false
  }
}

export type ShareCardResult = 'shared' | 'downloaded' | 'cancelled' | 'failed'

interface ShareNavigator {
  canShare?: (data: { files: File[] }) => boolean
  share?: (data: { files: File[]; title?: string; text?: string }) => Promise<void>
}

/**
 * Render the card and hand it to the OS share sheet (Web Share API
 * with a PNG file, which Android Chrome supports), falling back to a
 * plain download. A dismissed share sheet is 'cancelled', not a
 * failure. Never throws; never uploads anything.
 */
export async function shareCallingCard(
  input: CallingCardExportInput,
  themeId: ThemeId,
): Promise<ShareCardResult> {
  try {
    if (typeof document === 'undefined') return 'failed'
    const canvas = document.createElement('canvas')
    if (!drawCallingCard(canvas, input, themeId)) return 'failed'
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), 'image/png')
      } catch {
        resolve(null)
      }
    })
    if (!blob) return 'failed'

    const fileName = cardFileName(input.title)
    const nav = (typeof navigator !== 'undefined' ? navigator : undefined) as
      | (Navigator & ShareNavigator)
      | undefined
    if (nav?.share && nav.canShare) {
      const file = new File([blob], fileName, { type: 'image/png' })
      if (nav.canShare({ files: [file] })) {
        try {
          await nav.share({
            files: [file],
            title: 'Calling Card',
            text: `${input.title} — ${cardStatusLine(input)}`,
          })
          return 'shared'
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
          // Share failed for another reason: fall through to download.
        }
      }
    }

    const url = URL.createObjectURL(blob)
    try {
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      return 'downloaded'
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
    }
  } catch {
    return 'failed'
  }
}
