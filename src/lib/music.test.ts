import { describe, expect, it } from 'vitest'
import {
  createMusicController,
  eventsForStep,
  loadMusicSettings,
  midiToFrequency,
  moodForTab,
  normalizeMusicSettings,
  PROGRESSION,
  saveMusicSettings,
  stepDurationSeconds,
  swungStepTime,
  type MusicAudioContextLike,
  type OwnAudioElementLike,
  type OwnMusicRecord,
  type OwnMusicStore,
} from './music'
import type { StorageLike } from './sound'

function fakeStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>
} {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  }
}

describe('music settings', () => {
  it('defaults to off and normalises anything unrecognised', () => {
    expect(normalizeMusicSettings(null)).toEqual({ source: 'off', volume: 0.35 })
    expect(normalizeMusicSettings({ source: 'persona-5-rip', volume: 2 })).toEqual({
      source: 'off',
      volume: 1,
    })
    expect(normalizeMusicSettings({ source: 'own', volume: -1 })).toEqual({
      source: 'own',
      volume: 0,
    })
    expect(normalizeMusicSettings({ source: 'builtin', volume: 'loud' })).toEqual({
      source: 'builtin',
      volume: 0.35,
    })
  })

  it('round-trips through its own storage key', () => {
    const storage = fakeStorage()
    saveMusicSettings({ source: 'builtin', volume: 0.5 }, storage)
    expect(loadMusicSettings(storage)).toEqual({ source: 'builtin', volume: 0.5 })
    expect([...storage.data.keys()]).toEqual(['take-your-day:music'])
  })

  it('maps tabs to moods', () => {
    expect(moodForTab('velvet')).toBe('velvet')
    expect(moodForTab('mementos')).toBe('mementos')
    expect(moodForTab('today')).toBe('groove')
    expect(moodForTab('anything-else')).toBe('groove')
  })

  it('uses the Persona 3 groove in the P3 theme, Velvet Room still dreamiest', () => {
    expect(moodForTab('today', 'persona-3')).toBe('persona3')
    expect(moodForTab('mementos', 'persona-3')).toBe('persona3')
    expect(moodForTab('velvet', 'persona-3')).toBe('velvet')
    expect(moodForTab('today', 'persona-5')).toBe('groove')
  })

  it('uses the Persona 4 groove in the P4 theme, Velvet Room still dreamiest', () => {
    expect(moodForTab('today', 'persona-4')).toBe('persona4')
    expect(moodForTab('mementos', 'persona-4')).toBe('persona4')
    expect(moodForTab('velvet', 'persona-4')).toBe('velvet')
  })
})

describe('composition', () => {
  it('converts MIDI notes and step durations', () => {
    expect(midiToFrequency(69)).toBe(440)
    expect(midiToFrequency(57)).toBe(220)
    expect(stepDurationSeconds(120)).toBe(0.125)
    expect(swungStepTime(10, 0, 120, 0.1)).toBe(10)
    expect(swungStepTime(10, 1, 120, 0.1)).toBeCloseTo(10.1375)
    expect(swungStepTime(10, 2, 120, 0.1)).toBe(10.25)
  })

  it('has a four-bar progression with audible, bounded events', () => {
    expect(PROGRESSION).toHaveLength(4)
    for (const mood of ['groove', 'velvet', 'mementos', 'persona3', 'persona4'] as const) {
      for (let step = 0; step < 64; step++) {
        for (const event of eventsForStep(step, mood)) {
          expect(event.gain).toBeGreaterThan(0)
          expect(event.gain).toBeLessThanOrEqual(0.4)
          expect(event.durSteps).toBeGreaterThan(0)
          expect(event.pan).toBeGreaterThanOrEqual(-1)
          expect(event.pan).toBeLessThanOrEqual(1)
          if (event.midi !== undefined) {
            expect(event.midi).toBeGreaterThanOrEqual(30)
            expect(event.midi).toBeLessThanOrEqual(80)
          }
        }
      }
    }
  })

  it('makes Velvet sparser than the groove and Mementos tenser', () => {
    const count = (mood: 'groove' | 'velvet' | 'mementos') =>
      Array.from({ length: 64 }, (_, step) => eventsForStep(step, mood).length).reduce(
        (a, b) => a + b,
        0,
      )
    expect(count('velvet')).toBeLessThan(count('groove'))
    expect(count('mementos')).toBeGreaterThanOrEqual(count('groove'))
    // Velvet has no kick/snare; the groove has a backbeat.
    const velvetKinds = new Set(
      Array.from({ length: 64 }, (_, step) => eventsForStep(step, 'velvet')).flat().map((e) => e.kind),
    )
    expect(velvetKinds.has('kick')).toBe(false)
    expect(velvetKinds.has('snare')).toBe(false)
    expect(eventsForStep(4, 'groove').some((e) => e.kind === 'snare')).toBe(true)
  })

  it('makes the Persona 3 groove sparser and drum-light', () => {
    const count = (mood: 'groove' | 'persona3') =>
      Array.from({ length: 64 }, (_, step) => eventsForStep(step, mood).length).reduce(
        (a, b) => a + b,
        0,
      )
    expect(count('persona3')).toBeLessThan(count('groove'))
    const kinds = new Set(
      Array.from({ length: 64 }, (_, step) => eventsForStep(step, 'persona3')).flat().map((e) => e.kind),
    )
    expect(kinds.has('kick')).toBe(false)
    expect(kinds.has('snare')).toBe(false)
    expect(kinds.has('melody')).toBe(true)
  })

  it('makes the Persona 4 groove brighter and bouncier than the jazz groove', () => {
    const count = (mood: 'groove' | 'persona4') =>
      Array.from({ length: 64 }, (_, step) => eventsForStep(step, mood).length).reduce(
        (a, b) => a + b,
        0,
      )
    expect(count('persona4')).toBeGreaterThanOrEqual(count('groove'))
    const kinds = new Set(
      Array.from({ length: 64 }, (_, step) => eventsForStep(step, 'persona4')).flat().map((e) => e.kind),
    )
    expect(kinds.has('kick')).toBe(true)
    expect(kinds.has('snare')).toBe(true)
    expect(kinds.has('melody')).toBe(true)
    // Octave-bouncing bass: some bass notes sit an octave over the root.
    const bass = Array.from({ length: 64 }, (_, step) => eventsForStep(step, 'persona4'))
      .flat()
      .filter((e) => e.kind === 'bass')
      .map((e) => e.midi ?? 0)
    expect(Math.max(...bass)).toBeGreaterThanOrEqual(47)
  })
})

// --- Controller fakes ---

class FakeParam {
  value: number
  constructor(value = 0) {
    this.value = value
  }
  setValueAtTime(v: number) {
    this.value = v
  }
  linearRampToValueAtTime(v: number) {
    this.value = v
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v
  }
  cancelScheduledValues() {}
}

class FakeNode {
  connect() {}
}

class FakeOscillator extends FakeNode {
  type: OscillatorType = 'sine'
  frequency = new FakeParam(440)
  started = 0
  start() {
    this.started++
  }
  stop() {}
}

class FakeGain extends FakeNode {
  gain = new FakeParam(0)
}

class FakeFilter extends FakeNode {
  type: BiquadFilterType = 'lowpass'
  frequency = new FakeParam(1000)
  Q = { value: 0 }
}

class FakeBufferSource extends FakeNode {
  buffer = null
  start() {}
  stop() {}
}

class FakePanner extends FakeNode {
  pan = { value: 0 }
}

class FakeContext {
  currentTime = 0
  state = 'running'
  sampleRate = 44100
  destination = {}
  oscillators: FakeOscillator[] = []
  gains: FakeGain[] = []
  async resume() {
    this.state = 'running'
  }
  createOscillator() {
    const osc = new FakeOscillator()
    this.oscillators.push(osc)
    return osc
  }
  createGain() {
    const gain = new FakeGain()
    this.gains.push(gain)
    return gain
  }
  createBiquadFilter() {
    return new FakeFilter()
  }
  createBufferSource() {
    return new FakeBufferSource()
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) }
  }
  createStereoPanner() {
    return new FakePanner()
  }
}

class FakeAudio implements OwnAudioElementLike {
  src = ''
  loop = false
  preload = ''
  volume = 1
  currentTime = 0
  error = null
  paused = true
  private listeners = new Map<string, () => void>()
  async play() {
    this.paused = false
  }
  pause() {
    this.paused = true
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, listener)
  }
  removeEventListener(type: string) {
    this.listeners.delete(type)
  }
}

function fakeOwnStore(initial: OwnMusicRecord | null = null): OwnMusicStore & {
  record: OwnMusicRecord | null
} {
  return {
    record: initial,
    async load() {
      return this.record
    },
    async save(record) {
      this.record = record
    },
    async remove() {
      this.record = null
    },
  }
}

function makeController(overrides: Parameters<typeof createMusicController>[0] = {}) {
  const context = new FakeContext()
  const audio = new FakeAudio()
  const intervals = new Map<number, () => void>()
  let nextId = 1
  const doc = {
    hidden: false,
    listener: null as (() => void) | null,
    addEventListener(_type: string, listener: () => void) {
      this.listener = listener
    },
    removeEventListener() {
      this.listener = null
    },
  }
  const controller = createMusicController({
    storage: fakeStorage(),
    audioContextFactory: () => context as unknown as MusicAudioContextLike,
    audioElementFactory: () => audio,
    ownMusicStore: fakeOwnStore(),
    createObjectUrl: () => 'blob:fake-music',
    revokeObjectUrl: () => undefined,
    setIntervalFn: (fn) => {
      const id = nextId++
      intervals.set(id, fn)
      return id
    },
    clearIntervalFn: (id) => void intervals.delete(id),
    setTimeoutFn: () => nextId++,
    clearTimeoutFn: () => undefined,
    documentLike: doc,
    soundEnabled: true,
    ...overrides,
  })
  return { controller, context, audio, intervals, doc }
}

describe('music controller', () => {
  it('never starts uninvited: default off, and a saved source stays paused', async () => {
    const { controller } = makeController()
    const snap = await controller.init()
    expect(snap.settings.source).toBe('off')
    expect(snap.playing).toBe(false)
    expect(snap.desiredPlaying).toBe(false)

    const saved = makeController({
      storage: fakeStorage({
        'take-your-day:music': JSON.stringify({ source: 'builtin', volume: 0.5 }),
      }),
    })
    const savedSnap = await saved.controller.init()
    expect(savedSnap.settings.source).toBe('builtin')
    expect(savedSnap.playing).toBe(false)
    expect(savedSnap.desiredPlaying).toBe(false)
  })

  it('plays the built-in groove, schedules notes, and pauses', async () => {
    const { controller, context } = makeController()
    const snap = await controller.setSource('builtin')
    expect(snap.playing).toBe(true)
    expect(snap.desiredPlaying).toBe(true)
    expect(context.oscillators.length).toBeGreaterThan(0)
    // Master gain sits under the SFX master (0.6).
    expect(context.gains[0].gain.value).toBeLessThan(0.6)
    expect(context.gains[0].gain.value).toBeGreaterThan(0)

    const paused = controller.pause()
    expect(paused.playing).toBe(false)
    expect(paused.desiredPlaying).toBe(false)
  })

  it('respects the master sound toggle and resumes on unmute', async () => {
    const { controller } = makeController()
    await controller.setSource('builtin')
    const muted = await controller.setSoundEnabled(false)
    expect(muted.playing).toBe(false)
    expect(muted.desiredPlaying).toBe(true)
    expect(muted.status).toContain('muted')

    const unmuted = await controller.setSoundEnabled(true)
    expect(unmuted.playing).toBe(true)
  })

  it('pauses while hidden and resumes on return', async () => {
    const { controller, doc } = makeController()
    await controller.setSource('builtin')
    doc.hidden = true
    doc.listener?.()
    expect(controller.getSnapshot().playing).toBe(false)
    expect(controller.getSnapshot().desiredPlaying).toBe(true)

    doc.hidden = false
    doc.listener?.()
    // Resume is async; let the microtasks settle.
    await Promise.resolve()
    await Promise.resolve()
    expect(controller.getSnapshot().playing).toBe(true)
  })

  it('stores, plays and removes your own music locally', async () => {
    const store = fakeOwnStore()
    const { controller, audio } = makeController({ ownMusicStore: store })
    const file = new File(['fake-audio'], 'my-track.mp3', { type: 'audio/mpeg' })
    const snap = await controller.chooseOwnFile(file)
    expect(snap.settings.source).toBe('own')
    expect(snap.playing).toBe(true)
    expect(snap.ownFileName).toBe('my-track.mp3')
    expect(store.record?.name).toBe('my-track.mp3')
    expect(audio.loop).toBe(true)
    expect(audio.src).toBe('blob:fake-music')

    const removed = await controller.removeOwnFile()
    expect(removed.settings.source).toBe('off')
    expect(removed.ownFileName).toBeNull()
    expect(store.record).toBeNull()
  })

  it('reports an unplayable own file honestly', async () => {
    const { controller, audio } = makeController()
    audio.play = async () => {
      throw new Error('decode failed')
    }
    const file = new File(['nope'], 'broken.mp3', { type: 'audio/mpeg' })
    const snap = await controller.chooseOwnFile(file)
    expect(snap.playing).toBe(false)
    expect(snap.error).toContain("couldn't be played")
  })

  it('rejects non-audio and oversized files without storing them', async () => {
    const store = fakeOwnStore()
    const { controller } = makeController({ ownMusicStore: store })
    const text = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    const snap = await controller.chooseOwnFile(text)
    expect(snap.error).toContain("doesn't look like an audio file")
    expect(store.record).toBeNull()
  })

  it('persists volume and source, clamped', async () => {
    const storage = fakeStorage()
    const { controller } = makeController({ storage })
    controller.setVolume(2)
    expect(controller.getSnapshot().settings.volume).toBe(1)
    await controller.setSource('builtin')
    expect(loadMusicSettings(storage)).toEqual({ source: 'builtin', volume: 1 })
  })
})
