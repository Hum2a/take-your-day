export const SCRAMBLE_CHARS = '★◆✦ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export function scrambleTextAt(text: string, frame: number, totalFrames = 18): string {
  if (frame >= totalFrames) return text
  const revealed = Math.floor((frame / totalFrames) * text.length)
  return [...text]
    .map((char, index) => {
      if (index < revealed || /[\s.,!?—'’-]/u.test(char)) return char
      const seed = Math.abs(Math.sin((index + 1) * 91.7 + frame * 47.3) * 10000)
      return SCRAMBLE_CHARS[Math.floor(seed) % SCRAMBLE_CHARS.length]
    })
    .join('')
}

export function formatTickerValue(value: number, prefix = '', suffix = ''): string {
  return `${prefix}${Math.round(value).toLocaleString('en-GB')}${suffix}`
}

export function odometerDigits(value: number): string[] {
  return Math.max(0, Math.floor(value)).toLocaleString('en-GB').split('')
}
