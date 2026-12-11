import { describe, expect, it } from 'vitest'
import { formatTickerValue, odometerDigits, scrambleTextAt } from './effects-helpers'

describe('component effect helpers', () => {
  it('scrambles deterministically and resolves to the exact text', () => {
    const text = 'Take your day!'
    expect(scrambleTextAt(text, 0)).toHaveLength(text.length)
    expect(scrambleTextAt(text, 0)).toBe(scrambleTextAt(text, 0))
    expect(scrambleTextAt(text, 9).startsWith('Take yo')).toBe(true)
    expect(scrambleTextAt(text, 18)).toBe(text)
    expect(scrambleTextAt(text, 99)).toBe(text)
  })

  it('formats ticker values with en-GB grouping and affixes', () => {
    expect(formatTickerValue(1234.6, '¥')).toBe('¥1,235')
    expect(formatTickerValue(42, '', ' XP')).toBe('42 XP')
  })

  it('splits odometer values into grouped digits and clamps negatives', () => {
    expect(odometerDigits(12034)).toEqual(['1', '2', ',', '0', '3', '4'])
    expect(odometerDigits(-20)).toEqual(['0'])
  })
})
