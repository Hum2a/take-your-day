import { describe, expect, it } from 'vitest'
import {
  createSoundEngine,
  loadSoundEnabled,
  saveSoundEnabled,
  soundDuration,
  soundEvents,
  SOUND_NAMES,
  SOUND_STORAGE_KEY,
  type AudioContextLike,
  type SoundName,
  type StorageLike,
} from './sound'

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

/** Minimal fake AudioContext that records what the engine schedules. */
class FakeAudioContext implements AudioContextLike {
  currentTime = 0
  state = 'running'
  sampleRate = 44100
  destination = {}
  oscillators = 0
  noiseSources = 0
  resumed = 0

  resume() {
    this.resumed++
  }

  createOscillator() {
    this.oscillators++
    return {
      type: 'sine' as OscillatorType,
      frequency: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
      connect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
    }
  }

  createGain() {
    return {
      gain: {
        value: 0,
        setValueAtTime: () => undefined,
        linearRampToValueAtTime: () => undefined,
        exponentialRampToValueAtTime: () => undefined,
      },
      connect: () => undefined,
    }
  }

  createBufferSource() {
    this.noiseSources++
    return { buffer: null, connect: () => undefined, start: () => undefined, stop: () => undefined }
  }

  createBuffer() {
    return { getChannelData: () => new Float32Array(44100) }
  }

  createBiquadFilter() {
    return { type: 'bandpass' as BiquadFilterType, frequency: { value: 0 }, connect: () => undefined }
  }
}

describe('soundEvents', () => {
  it('defines every sound, each under one second, with sane values', () => {
    expect(SOUND_NAMES).toHaveLength(8)
    for (const name of SOUND_NAMES as SoundName[]) {
      const events = soundEvents(name)
      expect(events.length).toBeGreaterThan(0)
      expect(soundDuration(name)).toBeLessThan(1)
      for (const e of events) {
        expect(e.at).toBeGreaterThanOrEqual(0)
        expect(e.dur).toBeGreaterThan(0)
        expect(e.gain).toBeGreaterThan(0)
        expect(e.gain).toBeLessThanOrEqual(0.3)
        if (e.kind === 'tone') {
          expect(e.freq).toBeGreaterThanOrEqual(40)
          expect(e.freq).toBeLessThanOrEqual(4000)
          if (e.freqEnd !== undefined) expect(e.freqEnd).toBeGreaterThan(0)
        } else {
          expect(e.filterFreq).toBeGreaterThan(0)
        }
      }
    }
  })

  it('gives each sound a distinct shape', () => {
    const shapes = new Set(SOUND_NAMES.map((n) => JSON.stringify(soundEvents(n))))
    expect(shapes.size).toBe(SOUND_NAMES.length)
  })
})

describe('sound enabled persistence', () => {
  it('defaults to on, and round-trips off and on', () => {
    const storage = memoryStorage()
    expect(loadSoundEnabled(storage)).toBe(true)
    saveSoundEnabled(false, storage)
    expect(storage.data.get(SOUND_STORAGE_KEY)).toBe('0')
    expect(loadSoundEnabled(storage)).toBe(false)
    saveSoundEnabled(true, storage)
    expect(storage.data.get(SOUND_STORAGE_KEY)).toBe('1')
    expect(loadSoundEnabled(storage)).toBe(true)
  })
})

describe('createSoundEngine', () => {
  it('schedules oscillators for a tone sound and noise for a slam', () => {
    const ctx = new FakeAudioContext()
    const engine = createSoundEngine({ audioContextFactory: () => ctx, storage: memoryStorage() })
    engine.play('complete')
    expect(ctx.oscillators).toBe(2)
    engine.play('callingCard')
    expect(ctx.noiseSources).toBe(1)
    expect(ctx.oscillators).toBe(4)
  })

  it('plays nothing while muted, and resumes when unmuted', () => {
    const ctx = new FakeAudioContext()
    const storage = memoryStorage()
    const engine = createSoundEngine({ audioContextFactory: () => ctx, storage })
    engine.setEnabled(false)
    engine.play('complete')
    expect(ctx.oscillators).toBe(0)
    expect(loadSoundEnabled(storage)).toBe(false)
    engine.setEnabled(true)
    engine.play('menuBlip')
    expect(ctx.oscillators).toBe(1)
  })

  it('does nothing when there is no AudioContext, instead of throwing', () => {
    const engine = createSoundEngine({ audioContextFactory: () => null, storage: memoryStorage() })
    expect(() => engine.play('rankUp')).not.toThrow()
    expect(() => engine.play('allOutAttack', 0.2)).not.toThrow()
  })

  it('resumes a suspended context on play', () => {
    const ctx = new FakeAudioContext()
    ctx.state = 'suspended'
    const engine = createSoundEngine({ audioContextFactory: () => ctx, storage: memoryStorage() })
    engine.play('fusion')
    expect(ctx.resumed).toBe(1)
  })
})
