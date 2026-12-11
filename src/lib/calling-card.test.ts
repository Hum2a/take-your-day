import { describe, expect, it } from 'vitest'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  cardDetailLine,
  cardFileName,
  cardStatusLine,
  drawCallingCard,
  formatCardDate,
  wrapCardTitle,
  type CallingCardExportInput,
} from './calling-card'
import type { ThemeId } from './themes'

/** Monospace-ish fake metrics: 10 units per character. */
const measure = (text: string) => text.length * 10

describe('card layout constants', () => {
  it('renders a crisp portrait card', () => {
    expect(CARD_WIDTH).toBe(1080)
    expect(CARD_HEIGHT).toBe(1350)
  })
})

describe('wrapCardTitle', () => {
  it('keeps a short title on one line', () => {
    expect(wrapCardTitle('Finish the portfolio', 400, 4, measure)).toEqual([
      'Finish the portfolio',
    ])
  })

  it('wraps on word boundaries within the width', () => {
    const lines = wrapCardTitle('Steal the heart of the big scary deadline', 150, 4, measure)
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(150)
    expect(lines.join(' ')).toBe('Steal the heart of the big scary deadline')
  })

  it('truncates with an ellipsis past the last line instead of overflowing', () => {
    const long = 'word '.repeat(60).trim()
    const lines = wrapCardTitle(long, 100, 3, measure)
    expect(lines).toHaveLength(3)
    expect(lines[2].endsWith('…')).toBe(true)
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(100)
  })

  it('hard-splits a single word wider than the card', () => {
    const lines = wrapCardTitle('Supercalifragilisticexpialidocious', 100, 4, measure)
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(100)
    expect(lines.join('')).toBe('Supercalifragilisticexpialidocious')
  })

  it('collapses whitespace and falls back for an empty title', () => {
    expect(wrapCardTitle('  lots   of\n space ', 400, 4, measure)).toEqual(['lots of space'])
    expect(wrapCardTitle('   ', 400, 4, measure)).toEqual(['Untitled target'])
  })
})

describe('cardStatusLine', () => {
  it('names the sent date and the steal-by date for an active target', () => {
    expect(
      cardStatusLine({
        title: 'Portfolio',
        status: 'active',
        date: '2026-12-20',
        createdAt: '2026-12-11T10:00:00.000Z',
      }),
    ).toBe('Calling Card sent 11 December 2026 · steal its heart by 20 December 2026')
  })

  it('still works when the sent date is unknown', () => {
    expect(cardStatusLine({ title: 'Portfolio', status: 'active', date: '2026-12-20' })).toBe(
      'Calling Card sent · steal its heart by 20 December 2026',
    )
  })

  it('celebrates a cleared target with the cleared date', () => {
    expect(
      cardStatusLine({
        title: 'Portfolio',
        status: 'cleared',
        date: '2026-12-20',
        clearedDate: '2026-12-18',
      }),
    ).toBe('Heart stolen · 18 December 2026')
  })
})

describe('cardDetailLine', () => {
  it('shows step progress and the reward', () => {
    expect(
      cardDetailLine({
        title: 'Portfolio',
        status: 'active',
        date: '2026-12-20',
        stepsDone: 2,
        stepsTotal: 3,
        rewardStatLabel: 'Guts',
      }),
    ).toBe('2/3 steps · Reward: +3 Guts XP')
  })

  it('is empty when nothing is known', () => {
    expect(cardDetailLine({ title: 'x', status: 'active', date: '2026-12-20' })).toBe('')
  })
})

describe('formatCardDate', () => {
  it('formats ISO dates and datetimes, passes junk through', () => {
    expect(formatCardDate('2026-12-11')).toBe('11 December 2026')
    expect(formatCardDate('2026-12-11T23:59:00.000Z')).toBe('11 December 2026')
    expect(formatCardDate('')).toBe('')
    expect(formatCardDate(undefined)).toBe('')
    expect(formatCardDate('someday')).toBe('someday')
  })
})

describe('cardFileName', () => {
  it('slugifies the title', () => {
    expect(cardFileName('Finish the Portfolio!')).toBe('calling-card-finish-the-portfolio.png')
    expect(cardFileName('  ---  ')).toBe('calling-card-target.png')
    expect(cardFileName('a'.repeat(80)).length).toBeLessThanOrEqual('calling-card-'.length + 48 + 4)
  })
})

describe('drawCallingCard', () => {
  /** A recording 2D-context stub: every draw call is a no-op. */
  function fakeCanvas(withContext = true) {
    const texts: string[] = []
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: '',
      font: '',
      textAlign: '',
      textBaseline: '',
      globalAlpha: 1,
      fillRect: () => undefined,
      strokeRect: () => undefined,
      beginPath: () => undefined,
      closePath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      arc: () => undefined,
      arcTo: () => undefined,
      fill: () => undefined,
      stroke: () => undefined,
      save: () => undefined,
      restore: () => undefined,
      translate: () => undefined,
      rotate: () => undefined,
      clip: () => undefined,
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      measureText: (t: string) => ({ width: t.length * 30 }),
      fillText: (t: string) => void texts.push(t),
    }
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => (withContext ? ctx : null),
    }
    return { canvas: canvas as unknown as HTMLCanvasElement, texts }
  }

  const input: CallingCardExportInput = {
    title: 'Finish the portfolio and ship it to the world',
    status: 'cleared',
    date: '2026-12-20',
    clearedDate: '2026-12-18',
    createdAt: '2026-12-11T10:00:00.000Z',
    rewardStatLabel: 'Guts',
    stepsDone: 3,
    stepsTotal: 3,
  }

  it('draws in every theme without throwing, signature included', () => {
    for (const themeId of ['persona-5', 'persona-3', 'persona-4'] as ThemeId[]) {
      const { canvas, texts } = fakeCanvas()
      expect(drawCallingCard(canvas, input, themeId)).toBe(true)
      expect(canvas.width).toBe(CARD_WIDTH)
      expect(canvas.height).toBe(CARD_HEIGHT)
      expect(texts).toContain('— Take Your Day')
      expect(texts).toContain('HEART STOLEN!')
    }
  })

  it('draws an active (sent) card without the stamp', () => {
    const { canvas, texts } = fakeCanvas()
    expect(drawCallingCard(canvas, { ...input, status: 'active' }, 'persona-5')).toBe(true)
    expect(texts).not.toContain('HEART STOLEN!')
  })

  it('returns false instead of throwing when there is no 2D context', () => {
    const { canvas } = fakeCanvas(false)
    expect(drawCallingCard(canvas, input, 'persona-5')).toBe(false)
  })
})
