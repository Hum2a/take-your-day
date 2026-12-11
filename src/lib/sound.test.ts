import { describe, expect, it } from 'vitest'
import {
  createSoundEngine,
  loadSoundEnabled,
  loadSoundPackChoice,
  normalizeSoundPackChoice,
  resolveSoundPack,
  saveSoundEnabled,
  saveSoundPackChoice,
  soundDuration,
  soundEvents,
  SOUND_NAMES,
  SOUND_PACK_OPTIONS,
  SOUND_PACK_STORAGE_KEY,
  SOUND_STORAGE_KEY,
  type AudioContextLike,
  type SoundName,
  type SoundPackId,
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
  oscillatorTypes: OscillatorType[] = []
  oscillatorFreqs: number[] = []

  resume() {
    this.resumed++
  }

  createOscillator() {
    this.oscillators++
    const types = this.oscillatorTypes
    const freqs = this.oscillatorFreqs
    const osc = {
      type: 'sine' as OscillatorType,
      frequency: {
        setValueAtTime: (v: number) => void freqs.push(v),
        exponentialRampToValueAtTime: () => undefined,
      },
      connect: () => undefined,
      start: () => void types.push(osc.type),
      stop: () => undefined,
    }
    return osc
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

describe('sound packs', () => {
  const packs: SoundPackId[] = ['persona-5', 'persona-3', 'persona-4']

  it('offers Auto plus the three packs in the picker options', () => {
    expect(SOUND_PACK_OPTIONS.map((o) => o.value)).toEqual([
      'auto',
      'persona-5',
      'persona-3',
      'persona-4',
    ])
  })

  it('keeps Persona 5 exactly as the reference voicing', () => {
    for (const name of SOUND_NAMES) {
      // The default and the explicit Persona 5 pack are the same data,
      // with the original snappy attack (no attack field) throughout.
      expect(soundEvents(name, 'persona-5')).toEqual(soundEvents(name))
      for (const e of soundEvents(name, 'persona-5')) expect(e.attack).toBeUndefined()
    }
    expect(soundEvents('menuBlip', 'persona-5')).toEqual([
      { kind: 'tone', at: 0, dur: 0.07, freq: 880, wave: 'triangle', gain: 0.12 },
    ])
  })

  it('voices every pack sanely: under a second, audible, quiet', () => {
    for (const pack of packs) {
      for (const name of SOUND_NAMES) {
        const events = soundEvents(name, pack)
        expect(events.length).toBeGreaterThan(0)
        expect(soundDuration(name, pack)).toBeLessThan(1)
        for (const e of events) {
          expect(e.at).toBeGreaterThanOrEqual(0)
          expect(e.dur).toBeGreaterThan(0)
          expect(e.gain).toBeGreaterThan(0)
          expect(e.gain).toBeLessThanOrEqual(0.3)
          if (e.attack !== undefined) {
            expect(e.attack).toBeGreaterThan(0)
            expect(e.attack).toBeLessThan(e.dur)
          }
          if (e.kind === 'tone') {
            expect(e.freq).toBeGreaterThanOrEqual(40)
            expect(e.freq).toBeLessThanOrEqual(4000)
          } else {
            expect(e.filterFreq).toBeGreaterThan(0)
          }
        }
      }
    }
  })

  it('makes Persona 3 softer, lower and rounder than Persona 5', () => {
    const p5 = soundEvents('complete', 'persona-5')
    const p3 = soundEvents('complete', 'persona-3')
    const p5Tones = p5.filter((e) => e.kind === 'tone')
    const p3Tones = p3.filter((e) => e.kind === 'tone')
    // Echo taps mean more events, all sine, all lower, gentler attack.
    expect(p3Tones.length).toBeGreaterThan(p5Tones.length)
    for (const e of p3Tones) {
      if (e.kind !== 'tone') continue
      expect(e.wave).toBe('sine')
      expect(e.attack).toBeGreaterThan(0.008)
    }
    expect(Math.max(...p3Tones.map((e) => (e.kind === 'tone' ? e.freq : 0)))).toBeLessThan(
      Math.max(...p5Tones.map((e) => (e.kind === 'tone' ? e.freq : 0))),
    )
    expect(soundDuration('complete', 'persona-3')).toBeGreaterThan(soundDuration('complete', 'persona-5'))
  })

  it('makes Persona 4 brighter, higher and snappier than Persona 5', () => {
    const p5 = soundEvents('complete', 'persona-5')
    const p4 = soundEvents('complete', 'persona-4')
    for (const e of p4) {
      if (e.kind !== 'tone') continue
      // Triangle chime becomes a square pop.
      expect(e.wave).toBe('square')
      expect(e.attack).toBeLessThan(0.008)
    }
    const top = (events: typeof p5) =>
      Math.max(...events.map((e) => (e.kind === 'tone' ? e.freq : 0)))
    expect(top(p4)).toBeGreaterThan(top(p5))
    expect(soundDuration('complete', 'persona-4')).toBeLessThan(soundDuration('complete', 'persona-5'))
  })
})

describe('sound pack choice', () => {
  it('normalises unknown values to Auto', () => {
    expect(normalizeSoundPackChoice('persona-3')).toBe('persona-3')
    expect(normalizeSoundPackChoice('auto')).toBe('auto')
    expect(normalizeSoundPackChoice('persona-2')).toBe('auto')
    expect(normalizeSoundPackChoice(null)).toBe('auto')
    expect(normalizeSoundPackChoice(42)).toBe('auto')
  })

  it('resolves Auto to the theme and keeps a fixed pack fixed', () => {
    expect(resolveSoundPack('auto', 'persona-3')).toBe('persona-3')
    expect(resolveSoundPack('auto', 'persona-4')).toBe('persona-4')
    expect(resolveSoundPack('persona-5', 'persona-3')).toBe('persona-5')
  })

  it('defaults to Auto and round-trips a fixed pack', () => {
    const storage = memoryStorage()
    expect(loadSoundPackChoice(storage)).toBe('auto')
    saveSoundPackChoice('persona-4', storage)
    expect(storage.data.get(SOUND_PACK_STORAGE_KEY)).toBe('persona-4')
    expect(loadSoundPackChoice(storage)).toBe('persona-4')
    saveSoundPackChoice('auto', storage)
    expect(loadSoundPackChoice(storage)).toBe('auto')
  })
})

describe('sound engine packs', () => {
  it('follows the theme on Auto and honours a fixed pack', () => {
    const ctx = new FakeAudioContext()
    const storage = memoryStorage()
    const engine = createSoundEngine({
      audioContextFactory: () => ctx,
      storage,
      themeId: 'persona-3',
    })
    expect(engine.packChoice).toBe('auto')
    expect(engine.pack).toBe('persona-3')
    engine.setThemeId('persona-4')
    expect(engine.pack).toBe('persona-4')
    engine.setPackChoice('persona-5')
    expect(engine.pack).toBe('persona-5')
    expect(loadSoundPackChoice(storage)).toBe('persona-5')
    engine.setThemeId('persona-3')
    expect(engine.pack).toBe('persona-5')
  })

  it('plays the resolved pack voicing, and a preview override voices one play', () => {
    const ctx = new FakeAudioContext()
    const engine = createSoundEngine({
      audioContextFactory: () => ctx,
      storage: memoryStorage(),
      themeId: 'persona-4',
    })
    engine.play('menuBlip')
    expect(ctx.oscillatorTypes).toEqual(['square'])
    expect(ctx.oscillatorFreqs[0]).toBeGreaterThan(880)
    // Previewing Persona 3 while on Persona 4: sine, lower (plus its
    // echo taps, so more than one oscillator).
    engine.play('menuBlip', 0, 'persona-3')
    expect(ctx.oscillatorTypes[1]).toBe('sine')
    expect(ctx.oscillatorFreqs[1]).toBeLessThan(880)
    expect(ctx.oscillatorTypes.length).toBeGreaterThan(2)
    // The override does not stick.
    engine.play('menuBlip')
    expect(ctx.oscillatorTypes[ctx.oscillatorTypes.length - 1]).toBe('square')
  })

  it('still respects the mute toggle for previews', () => {
    const ctx = new FakeAudioContext()
    const engine = createSoundEngine({ audioContextFactory: () => ctx, storage: memoryStorage() })
    engine.setEnabled(false)
    engine.play('rankUp', 0, 'persona-4')
    expect(ctx.oscillators).toBe(0)
  })
})
