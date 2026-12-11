// Original background music for Take Your Day.
//
// The built-in groove is composed and generated here with WebAudio:
// a four-bar acid-jazz loop (walking bass, syncopated chord stabs,
// brushed drums and occasional melodic stabs) written for this app.
// It is Persona-inspired in spirit only — no Persona melody, bassline,
// arrangement, sample or audio file is used.
//
// "Your own music" is different by design: the user picks a file from
// their own device, it is stored in IndexedDB on that device only, and
// it is never uploaded, synced or committed anywhere.

import {
  loadSoundEnabled,
  sound,
  type AudioBufferLike,
  type AudioContextLike,
  type StorageLike,
} from './sound'

export type MusicSource = 'off' | 'builtin' | 'own'
export type MusicMood = 'groove' | 'velvet' | 'mementos' | 'persona3' | 'persona4'

export interface MusicSettings {
  source: MusicSource
  /** 0..1. Music is deliberately quieter than the sound effects. */
  volume: number
}

export const MUSIC_STORAGE_KEY = 'take-your-day:music'
export const DEFAULT_MUSIC_SETTINGS: MusicSettings = { source: 'off', volume: 0.35 }
export const MAX_OWN_MUSIC_BYTES = 100 * 1024 * 1024

const MUSIC_SOURCES: MusicSource[] = ['off', 'builtin', 'own']

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MUSIC_SETTINGS.volume
  return Math.min(1, Math.max(0, value))
}

/** Validate persisted settings; anything unrecognised becomes the safe default (off). */
export function normalizeMusicSettings(input: unknown): MusicSettings {
  if (!input || typeof input !== 'object') return { ...DEFAULT_MUSIC_SETTINGS }
  const raw = input as { source?: unknown; volume?: unknown }
  return {
    source: MUSIC_SOURCES.includes(raw.source as MusicSource)
      ? (raw.source as MusicSource)
      : 'off',
    volume:
      typeof raw.volume === 'number' ? clamp01(raw.volume) : DEFAULT_MUSIC_SETTINGS.volume,
  }
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // Private mode / no DOM.
  }
  return null
}

const memoryStorage = new Map<string, string>()

function storageOrMemory(explicit?: StorageLike | null): StorageLike {
  return (
    explicit ??
    defaultStorage() ?? {
      getItem: (k: string) => memoryStorage.get(k) ?? null,
      setItem: (k: string, v: string) => void memoryStorage.set(k, v),
    }
  )
}

export function loadMusicSettings(storage?: StorageLike | null): MusicSettings {
  try {
    const raw = storageOrMemory(storage).getItem(MUSIC_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_MUSIC_SETTINGS }
    return normalizeMusicSettings(JSON.parse(raw) as unknown)
  } catch {
    return { ...DEFAULT_MUSIC_SETTINGS }
  }
}

export function saveMusicSettings(
  settings: MusicSettings,
  storage?: StorageLike | null,
): void {
  try {
    storageOrMemory(storage).setItem(
      MUSIC_STORAGE_KEY,
      JSON.stringify(normalizeMusicSettings(settings)),
    )
  } catch {
    // The in-memory setting still applies for this session.
  }
}

/** Tab -> musical mood. Unknown tabs get the default groove. */
export function moodForTab(tab: string, themeId?: string): MusicMood {
  // The Velvet Room stays the dreamiest in every theme.
  if (tab === 'velvet') return 'velvet'
  // Persona 3 theme: a slower, piano-led groove everywhere else.
  if (themeId === 'persona-3') return 'persona3'
  // Persona 4 theme: a brighter, bouncier pop-funk groove.
  if (themeId === 'persona-4') return 'persona4'
  if (tab === 'mementos') return 'mementos'
  return 'groove'
}

// --- Composition (pure data, so it can be tested without a browser) ---

export interface MoodParams {
  bpm: number
  /** Extra delay applied to odd 16th notes, as a fraction of a step. */
  swing: number
  filterFreq: number
  /** Overall trim for this mood, before the user's volume. */
  gain: number
}

export const MOOD_PARAMS: Record<MusicMood, MoodParams> = {
  groove: { bpm: 92, swing: 0.08, filterFreq: 5200, gain: 1 },
  velvet: { bpm: 68, swing: 0.04, filterFreq: 2600, gain: 0.82 },
  mementos: { bpm: 104, swing: 0.06, filterFreq: 3800, gain: 0.94 },
  persona3: { bpm: 74, swing: 0.025, filterFreq: 3200, gain: 0.86 },
  persona4: { bpm: 112, swing: 0.03, filterFreq: 6500, gain: 0.95 },
}

export interface ChordVoicing {
  name: string
  /** Bass root as a MIDI note. */
  root: number
  /** Chord tones as MIDI notes, low to high. */
  tones: number[]
  /** A melodic colour note for occasional stabs. */
  colour: number
}

// An original four-bar loop: Fm9 -> Bb13 -> Ebmaj9 -> C7alt. The
// voice-leading is deliberately smooth so the loop can run under the
// app for a long time without grating.
export const PROGRESSION: ChordVoicing[] = [
  { name: 'Fm9', root: 41, tones: [53, 56, 60, 63], colour: 67 },
  { name: 'Bb13', root: 46, tones: [50, 56, 60, 65], colour: 69 },
  { name: 'Ebmaj9', root: 39, tones: [51, 55, 58, 62], colour: 65 },
  { name: 'C7alt', root: 36, tones: [52, 58, 63, 66], colour: 70 },
]

// Persona 3 groove: an original, slower minor-key loop
// (Am9 -> Fmaj9 -> Cmaj9 -> E7alt), piano-led and sparse.
export const PERSONA3_PROGRESSION: ChordVoicing[] = [
  { name: 'Am9', root: 33, tones: [52, 55, 59, 64], colour: 71 },
  { name: 'Fmaj9', root: 41, tones: [53, 57, 60, 64], colour: 67 },
  { name: 'Cmaj9', root: 36, tones: [52, 55, 59, 62], colour: 67 },
  { name: 'E7alt', root: 40, tones: [51, 56, 59, 62], colour: 68 },
]

// Persona 4 groove: an original, sunny major-key pop-funk loop
// (Dmaj9 -> Bm9 -> Gmaj9 -> A13), bouncy and bright.
export const PERSONA4_PROGRESSION: ChordVoicing[] = [
  { name: 'Dmaj9', root: 38, tones: [54, 57, 61, 64], colour: 69 },
  { name: 'Bm9', root: 35, tones: [50, 54, 57, 61], colour: 66 },
  { name: 'Gmaj9', root: 43, tones: [55, 59, 62, 66], colour: 71 },
  { name: 'A13', root: 45, tones: [52, 55, 61, 66], colour: 69 },
]

export function progressionForMood(mood: MusicMood): ChordVoicing[] {
  if (mood === 'persona3') return PERSONA3_PROGRESSION
  if (mood === 'persona4') return PERSONA4_PROGRESSION
  return PROGRESSION
}

export const STEPS_PER_BAR = 16
export const LOOP_STEPS = STEPS_PER_BAR * PROGRESSION.length

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** Seconds per 16th-note step at a tempo. */
export function stepDurationSeconds(bpm: number): number {
  return 60 / Math.max(1, bpm) / 4
}

/** Absolute time of a step, including swing on odd 16ths. */
export function swungStepTime(
  startTime: number,
  step: number,
  bpm: number,
  swing: number,
): number {
  const duration = stepDurationSeconds(bpm)
  return startTime + step * duration + (step % 2 === 1 ? duration * swing : 0)
}

export function chordForStep(step: number, mood: MusicMood = 'groove'): ChordVoicing {
  const bar = Math.floor((((step % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS) / STEPS_PER_BAR)
  return progressionForMood(mood)[bar]
}

export type MusicEventKind =
  | 'bass'
  | 'chord'
  | 'melody'
  | 'kick'
  | 'snare'
  | 'hat'
  | 'brush'

export interface MusicEvent {
  kind: MusicEventKind
  /** MIDI note for pitched events. */
  midi?: number
  /** Length in 16th-note steps. */
  durSteps: number
  gain: number
  /** -1 (left) .. 1 (right), where stereo panning is available. */
  pan: number
}

const BASS_STEPS = [0, 3, 6, 8, 11, 14]
const BASS_OFFSETS = [0, 7, 10, 12, 10, 7]
const CHORD_STAB_STEPS = [2, 7, 11]

/**
 * Every event that starts on one 16th-note step of the loop. Pure and
 * deterministic: the same step and mood always produce the same events.
 */
export function eventsForStep(step: number, mood: MusicMood): MusicEvent[] {
  const loopStep = ((step % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS
  const bar = Math.floor(loopStep / STEPS_PER_BAR)
  const stepInBar = loopStep % STEPS_PER_BAR
  const progression = progressionForMood(mood)
  const chord = progression[bar]
  const events: MusicEvent[] = []

  if (mood === 'velvet') {
    // Sparse and dreamy: long pads, a root/fifth bass, brushed time.
    if (stepInBar === 0) {
      for (const [i, midi] of chord.tones.entries()) {
        events.push({
          kind: 'chord',
          midi,
          durSteps: 14,
          gain: 0.055,
          pan: -0.35 + i * 0.23,
        })
      }
      events.push({ kind: 'bass', midi: chord.root, durSteps: 7, gain: 0.16, pan: 0 })
    }
    if (stepInBar === 8) {
      events.push({ kind: 'bass', midi: chord.root + 7, durSteps: 6, gain: 0.11, pan: 0 })
    }
    if (stepInBar === 10) {
      events.push({ kind: 'melody', midi: chord.colour, durSteps: 5, gain: 0.045, pan: 0.25 })
    }
    if (stepInBar % 4 === 0) {
      events.push({ kind: 'brush', durSteps: 3, gain: 0.035, pan: -0.15 })
    }
    return events
  }

  if (mood === 'persona3') {
    // Piano-led and sparse: arpeggiated chord tones, root/fifth bass,
    // brushed time, one high melodic answer. No kick or snare.
    const arpSteps = [0, 3, 6, 10]
    const arpIndex = arpSteps.indexOf(stepInBar)
    if (arpIndex >= 0) {
      events.push({
        kind: 'melody',
        midi: chord.tones[arpIndex % chord.tones.length] + 12,
        durSteps: 5,
        gain: 0.052,
        pan: -0.25 + arpIndex * 0.16,
      })
    }
    if (stepInBar === 0) {
      for (const [i, midi] of chord.tones.entries()) {
        events.push({ kind: 'chord', midi, durSteps: 13, gain: 0.032, pan: -0.3 + i * 0.2 })
      }
      events.push({ kind: 'bass', midi: chord.root, durSteps: 8, gain: 0.14, pan: 0 })
    }
    if (stepInBar === 8) {
      events.push({ kind: 'bass', midi: chord.root + 7, durSteps: 6, gain: 0.1, pan: 0 })
    }
    if (stepInBar === 12) {
      events.push({ kind: 'melody', midi: chord.colour, durSteps: 4, gain: 0.04, pan: 0.28 })
    }
    if (stepInBar === 0 || stepInBar === 8) {
      events.push({ kind: 'brush', durSteps: 4, gain: 0.028, pan: -0.12 })
    }
    return events
  }

  if (mood === 'persona4') {
    // Sunny pop-funk: driving kick, clap-like backbeat, offbeat open
    // hats, an octave-bouncing bassline and bright chord stabs.
    if ([0, 7, 8, 10].includes(stepInBar)) {
      events.push({ kind: 'kick', durSteps: 1.3, gain: 0.3, pan: 0 })
    }
    if (stepInBar === 4 || stepInBar === 12) {
      events.push({ kind: 'snare', durSteps: 1.1, gain: 0.19, pan: -0.08 })
    }
    if (stepInBar % 2 === 0) {
      events.push({
        kind: 'hat',
        durSteps: stepInBar % 4 === 2 ? 1.8 : 0.6,
        gain: stepInBar % 4 === 2 ? 0.08 : 0.042,
        pan: 0.22,
      })
    }
    if (stepInBar === 15) {
      events.push({ kind: 'hat', durSteps: 0.5, gain: 0.035, pan: 0.3 })
    }
    const bounceSteps = [0, 3, 6, 8, 11, 14]
    const bounceOffsets = [0, 12, 0, 7, 12, 10]
    const bounceIndex = bounceSteps.indexOf(stepInBar)
    if (bounceIndex >= 0) {
      events.push({
        kind: 'bass',
        midi: chord.root + bounceOffsets[bounceIndex],
        durSteps: 2.1,
        gain: 0.19,
        pan: 0,
      })
    }
    if ([2, 7, 11].includes(stepInBar)) {
      for (const [i, midi] of chord.tones.entries()) {
        events.push({
          kind: 'chord',
          midi: midi + 12,
          durSteps: stepInBar === 11 ? 2.8 : 1.5,
          gain: 0.05,
          pan: -0.4 + i * 0.27,
        })
      }
    }
    // Cheerful melodic answers, a little busier than the jazz groove.
    if ((bar === 0 && stepInBar === 14) || (bar === 2 && stepInBar === 6)) {
      events.push({ kind: 'melody', midi: chord.colour + 7, durSteps: 2.6, gain: 0.07, pan: 0.3 })
    }
    if (bar === 3 && stepInBar === 14) {
      events.push({ kind: 'melody', midi: chord.colour + 7, durSteps: 1.6, gain: 0.06, pan: -0.25 })
    }
    return events
  }

  const tense = mood === 'mementos'

  // Drums: a laid-back kick pattern, backbeat snare, swung hats.
  const kickSteps = tense ? [0, 6, 10] : [0, 7, 10]
  if (kickSteps.includes(stepInBar)) {
    events.push({ kind: 'kick', durSteps: 1.4, gain: tense ? 0.34 : 0.3, pan: 0 })
  }
  if (stepInBar === 4 || stepInBar === 12) {
    events.push({ kind: 'snare', durSteps: 1.2, gain: 0.16, pan: -0.08 })
  }
  if (stepInBar % 2 === 0) {
    events.push({
      kind: 'hat',
      durSteps: stepInBar % 4 === 2 ? 1.6 : 0.7,
      gain: stepInBar % 4 === 2 ? 0.075 : 0.045,
      pan: 0.22,
    })
  }
  if (tense && stepInBar === 15) {
    events.push({ kind: 'hat', durSteps: 0.6, gain: 0.04, pan: 0.3 })
  }

  // Walking / syncopated bass. The last note of each bar leans toward
  // the next chord so the loop keeps moving.
  const bassIndex = BASS_STEPS.indexOf(stepInBar)
  if (bassIndex >= 0) {
    const nextRoot = progression[(bar + 1) % progression.length].root
    const approach = stepInBar === 14 ? nextRoot - 1 : chord.root + BASS_OFFSETS[bassIndex]
    events.push({
      kind: 'bass',
      midi: approach,
      durSteps: stepInBar === 14 ? 1.8 : 2.4,
      gain: 0.2,
      pan: 0,
    })
  }

  // Syncopated chord stabs, voiced across the stereo field.
  if (CHORD_STAB_STEPS.includes(stepInBar)) {
    for (const [i, midi] of chord.tones.entries()) {
      events.push({
        kind: 'chord',
        midi,
        durSteps: stepInBar === 11 ? 3.2 : 1.7,
        gain: tense ? 0.052 : 0.06,
        pan: -0.4 + i * 0.27,
      })
    }
  }

  // Occasional melodic answers — deterministic, never busy.
  if ((bar === 1 && stepInBar === 14) || (bar === 3 && stepInBar === 6)) {
    events.push({ kind: 'melody', midi: chord.colour, durSteps: 3, gain: 0.075, pan: 0.3 })
  }
  if (tense && bar === 2 && stepInBar === 15) {
    events.push({ kind: 'melody', midi: chord.colour + 3, durSteps: 1.4, gain: 0.05, pan: -0.3 })
  }

  return events
}

// --- Your own music: IndexedDB, this device only ---

export interface OwnMusicRecord {
  blob: Blob
  name: string
  type: string
  size: number
  updatedAt: number
}

export interface OwnMusicStore {
  load(): Promise<OwnMusicRecord | null>
  save(record: OwnMusicRecord): Promise<void>
  remove(): Promise<void>
}

const OWN_DB_NAME = 'take-your-day-music'
const OWN_STORE_NAME = 'files'
const OWN_KEY = 'own-music'

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export function createIndexedDbOwnMusicStore(
  factory?: (() => IDBFactory | null) | null,
): OwnMusicStore {
  const getFactory =
    factory ??
    (() => {
      try {
        return typeof indexedDB !== 'undefined' ? indexedDB : null
      } catch {
        return null
      }
    })

  async function openDb(): Promise<IDBDatabase> {
    const idb = getFactory()
    if (!idb) throw new Error('Local music storage is not available in this browser.')
    const request = idb.open(OWN_DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(OWN_STORE_NAME)) {
        db.createObjectStore(OWN_STORE_NAME)
      }
    }
    return idbRequest(request)
  }

  async function withStore<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    const db = await openDb()
    try {
      const tx = db.transaction(OWN_STORE_NAME, mode)
      const result = await run(tx.objectStore(OWN_STORE_NAME))
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      })
      return result
    } finally {
      db.close()
    }
  }

  return {
    async load() {
      const value = await withStore('readonly', (store) =>
        idbRequest(store.get(OWN_KEY) as IDBRequest<OwnMusicRecord | undefined>),
      )
      return value ?? null
    },
    async save(record) {
      await withStore('readwrite', async (store) => {
        await idbRequest(store.put(record, OWN_KEY))
      })
    },
    async remove() {
      await withStore('readwrite', async (store) => {
        await idbRequest(store.delete(OWN_KEY))
      })
    },
  }
}

// --- Controller ---

interface MusicGainLike {
  gain: {
    value: number
    setValueAtTime(v: number, t: number): void
    linearRampToValueAtTime(v: number, t: number): void
    exponentialRampToValueAtTime(v: number, t: number): void
    setTargetAtTime?(v: number, t: number, timeConstant: number): void
    cancelScheduledValues?(t: number): void
  }
  connect(node: unknown): void
}

interface MusicFilterLike {
  type: BiquadFilterType
  frequency: {
    value: number
    setValueAtTime(v: number, t: number): void
    linearRampToValueAtTime(v: number, t: number): void
    cancelScheduledValues?(t: number): void
  }
  Q?: { value: number }
  connect(node: unknown): void
}

interface MusicOscillatorLike {
  type: OscillatorType
  frequency: {
    setValueAtTime(v: number, t: number): void
    exponentialRampToValueAtTime(v: number, t: number): void
  }
  connect(node: unknown): void
  start(when?: number): void
  stop(when?: number): void
}

interface MusicBufferSourceLike {
  buffer: AudioBufferLike | null
  connect(node: unknown): void
  start(when?: number): void
  stop(when?: number): void
}

interface MusicPannerLike {
  pan: { value: number }
  connect(node: unknown): void
}

export interface MusicAudioContextLike extends AudioContextLike {
  createGain(): MusicGainLike
  createBiquadFilter(): MusicFilterLike
  createOscillator(): MusicOscillatorLike
  createBufferSource(): MusicBufferSourceLike
  createStereoPanner?: () => MusicPannerLike
}

export interface OwnAudioElementLike {
  src: string
  loop: boolean
  preload: string
  volume: number
  currentTime: number
  error: { code: number } | null
  play(): Promise<void>
  pause(): void
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
}

export interface MusicSnapshot {
  settings: MusicSettings
  /** The user wants music playing (it may be suspended by mute/hidden). */
  desiredPlaying: boolean
  /** Audio is actually sounding right now. */
  playing: boolean
  soundEnabled: boolean
  mood: MusicMood
  ownFileName: string | null
  ownFileSize: number | null
  busy: boolean
  status: string
  error: string | null
}

export interface MusicControllerOptions {
  storage?: StorageLike | null
  audioContextFactory?: () => MusicAudioContextLike | null
  audioElementFactory?: () => OwnAudioElementLike | null
  ownMusicStore?: OwnMusicStore
  createObjectUrl?: (blob: Blob) => string
  revokeObjectUrl?: (url: string) => void
  setIntervalFn?: (fn: () => void, ms: number) => number
  clearIntervalFn?: (id: number) => void
  setTimeoutFn?: (fn: () => void, ms: number) => number
  clearTimeoutFn?: (id: number) => void
  documentLike?: {
    hidden: boolean
    addEventListener(type: string, listener: () => void): void
    removeEventListener(type: string, listener: () => void): void
  } | null
  soundEnabled?: boolean
}

export interface MusicController {
  getSnapshot(): MusicSnapshot
  subscribe(listener: (snapshot: MusicSnapshot) => void): () => void
  init(): Promise<MusicSnapshot>
  setSource(source: MusicSource): Promise<MusicSnapshot>
  play(): Promise<MusicSnapshot>
  pause(): MusicSnapshot
  toggle(): Promise<MusicSnapshot>
  setVolume(volume: number): MusicSnapshot
  setSoundEnabled(enabled: boolean): Promise<MusicSnapshot>
  setMood(mood: MusicMood): MusicSnapshot
  chooseOwnFile(file: File): Promise<MusicSnapshot>
  removeOwnFile(): Promise<MusicSnapshot>
  dispose(): void
}

const BUILTIN_MAX_GAIN = 0.2 // Under the SFX master gain (0.6).
const OWN_MAX_VOLUME = 0.8
const FADE_SECONDS = 0.45
const SCHEDULER_MS = 25
const SCHEDULE_AHEAD_SECONDS = 0.14

function defaultAudioElementFactory(): OwnAudioElementLike | null {
  try {
    if (typeof Audio === 'undefined') return null
    return new Audio() as unknown as OwnAudioElementLike
  } catch {
    return null
  }
}

function defaultDocument() {
  try {
    return typeof document !== 'undefined' ? document : null
  } catch {
    return null
  }
}

export function createMusicController(options: MusicControllerOptions = {}): MusicController {
  const storage = options.storage ?? null
  const ownStore = options.ownMusicStore ?? createIndexedDbOwnMusicStore()
  const contextFactory =
    options.audioContextFactory ??
    (() => sound.ensureContext() as MusicAudioContextLike | null)
  const audioFactory = options.audioElementFactory ?? defaultAudioElementFactory
  const createObjectUrl =
    options.createObjectUrl ??
    ((blob: Blob) => URL.createObjectURL(blob))
  const revokeObjectUrl =
    options.revokeObjectUrl ??
    ((url: string) => URL.revokeObjectURL(url))
  const setIntervalFn =
    options.setIntervalFn ??
    ((fn: () => void, ms: number) => window.setInterval(fn, ms))
  const clearIntervalFn =
    options.clearIntervalFn ?? ((id: number) => window.clearInterval(id))
  const setTimeoutFn =
    options.setTimeoutFn ??
    ((fn: () => void, ms: number) => window.setTimeout(fn, ms))
  const clearTimeoutFn =
    options.clearTimeoutFn ?? ((id: number) => window.clearTimeout(id))
  const doc = options.documentLike === undefined ? defaultDocument() : options.documentLike

  let settings = loadMusicSettings(storage)
  let desiredPlaying = false
  let playing = false
  let soundEnabled = options.soundEnabled ?? loadSoundEnabled(storage)
  let mood: MusicMood = 'groove'
  let ownRecord: OwnMusicRecord | null = null
  let ownLoaded = false
  let busy = false
  let status =
    settings.source === 'off'
      ? 'Music is off. Pick a source to start it.'
      : 'Music is paused. Press play when you want it.'
  let error: string | null = null

  let ctx: MusicAudioContextLike | null = null
  let master: MusicGainLike | null = null
  let filter: MusicFilterLike | null = null
  let noiseBuffer: AudioBufferLike | null = null
  let schedulerId: number | null = null
  let stopTimerId: number | null = null
  let nextStep = 0
  let nextStepTime = 0
  let audio: OwnAudioElementLike | null = null
  let ownObjectUrl: string | null = null
  let ownLoadedKey: string | null = null
  let ownFadeId: number | null = null
  let generation = 0
  let resumeOnVisible = false
  let disposed = false

  const listeners = new Set<(snapshot: MusicSnapshot) => void>()

  function snapshot(): MusicSnapshot {
    return {
      settings: { ...settings },
      desiredPlaying,
      playing,
      soundEnabled,
      mood,
      ownFileName: ownRecord?.name ?? null,
      ownFileSize: ownRecord?.size ?? null,
      busy,
      status,
      error,
    }
  }

  function emit(): MusicSnapshot {
    const snap = snapshot()
    for (const listener of listeners) {
      try {
        listener(snap)
      } catch {
        // A broken listener must not break playback.
      }
    }
    return snap
  }

  function persist() {
    saveMusicSettings(settings, storage)
  }

  function builtinTargetGain(): number {
    return BUILTIN_MAX_GAIN * settings.volume * MOOD_PARAMS[mood].gain
  }

  function ownTargetVolume(): number {
    return OWN_MAX_VOLUME * settings.volume
  }

  function ensureContext(): MusicAudioContextLike | null {
    if (ctx) return ctx
    try {
      ctx = contextFactory()
      if (!ctx) return null
      filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = MOOD_PARAMS[mood].filterFreq
      if (filter.Q) filter.Q.value = 0.4
      master = ctx.createGain()
      master.gain.value = 0
      master.connect(filter)
      filter.connect(ctx.destination)
      return ctx
    } catch {
      ctx = null
      master = null
      filter = null
      return null
    }
  }

  function rampMaster(target: number, seconds = FADE_SECONDS) {
    if (!ctx || !master) return
    try {
      const now = ctx.currentTime
      master.gain.cancelScheduledValues?.(now)
      master.gain.setValueAtTime(master.gain.value, now)
      master.gain.linearRampToValueAtTime(Math.max(0, target), now + seconds)
    } catch {
      master.gain.value = target
    }
  }

  function getNoiseBuffer(context: MusicAudioContextLike): AudioBufferLike | null {
    if (noiseBuffer) return noiseBuffer
    try {
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      noiseBuffer = buffer
      return buffer
    } catch {
      return null
    }
  }

  function outputNode(context: MusicAudioContextLike, pan: number): unknown {
    if (!master) return context.destination
    if (pan !== 0 && context.createStereoPanner) {
      try {
        const panner = context.createStereoPanner()
        panner.pan.value = Math.min(1, Math.max(-1, pan))
        panner.connect(master)
        return panner
      } catch {
        return master
      }
    }
    return master
  }

  function playTone(
    context: MusicAudioContextLike,
    event: MusicEvent,
    startAt: number,
    duration: number,
    wave: OscillatorType,
    freqEnd?: number,
  ) {
    if (event.midi === undefined && freqEnd === undefined) return
    const osc = context.createOscillator()
    osc.type = wave
    const freq = event.midi === undefined ? 150 : midiToFrequency(event.midi)
    osc.frequency.setValueAtTime(freq, startAt)
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), startAt + duration)
    }
    const gain = context.createGain()
    const attack = event.kind === 'chord' && (mood === 'velvet' || mood === 'persona3') ? 0.35 : 0.012
    gain.gain.setValueAtTime(0, startAt)
    gain.gain.linearRampToValueAtTime(event.gain, startAt + Math.min(attack, duration / 2))
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
    osc.connect(gain)
    gain.connect(outputNode(context, event.pan))
    osc.start(startAt)
    osc.stop(startAt + duration + 0.05)
  }

  function playNoise(
    context: MusicAudioContextLike,
    event: MusicEvent,
    startAt: number,
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
  ) {
    const buffer = getNoiseBuffer(context)
    if (!buffer) return
    const src = context.createBufferSource()
    src.buffer = buffer
    const noiseFilter = context.createBiquadFilter()
    noiseFilter.type = filterType
    noiseFilter.frequency.value = filterFreq
    const gain = context.createGain()
    gain.gain.setValueAtTime(0, startAt)
    gain.gain.linearRampToValueAtTime(event.gain, startAt + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
    src.connect(noiseFilter)
    noiseFilter.connect(gain)
    gain.connect(outputNode(context, event.pan))
    src.start(startAt)
    src.stop(startAt + duration + 0.05)
  }

  function scheduleEvent(
    context: MusicAudioContextLike,
    event: MusicEvent,
    startAt: number,
    stepSeconds: number,
  ) {
    const duration = Math.max(0.05, event.durSteps * stepSeconds)
    switch (event.kind) {
      case 'bass':
        playTone(context, event, startAt, duration, 'triangle')
        break
      case 'chord':
        playTone(context, event, startAt, duration, mood === 'velvet' || mood === 'persona3' ? 'sine' : 'triangle')
        break
      case 'melody':
        playTone(context, event, startAt, duration, 'sine')
        break
      case 'kick':
        playTone(context, { ...event, midi: 43 }, startAt, duration, 'sine', 48)
        break
      case 'snare':
        playNoise(context, event, startAt, duration, 'bandpass', 1800)
        playTone(context, { ...event, midi: 55, gain: event.gain * 0.35 }, startAt, 0.08, 'triangle')
        break
      case 'hat':
        playNoise(context, event, startAt, duration, 'highpass', 6500)
        break
      case 'brush':
        playNoise(context, event, startAt, duration, 'lowpass', 1800)
        break
    }
  }

  function schedulerTick() {
    if (!ctx || !playing || settings.source !== 'builtin') return
    try {
      while (nextStepTime < ctx.currentTime + SCHEDULE_AHEAD_SECONDS) {
        const params = MOOD_PARAMS[mood]
        const stepSeconds = stepDurationSeconds(params.bpm)
        const startAt =
          nextStepTime + (nextStep % 2 === 1 ? stepSeconds * params.swing : 0)
        for (const event of eventsForStep(nextStep, mood)) {
          scheduleEvent(ctx, event, startAt, stepSeconds)
        }
        nextStep = (nextStep + 1) % LOOP_STEPS
        nextStepTime += stepSeconds
      }
    } catch {
      // A scheduler failure silences the groove rather than crashing the app.
      stopBuiltin(false)
      playing = false
      error = 'The built-in groove stopped unexpectedly.'
      status = 'Music stopped.'
      emit()
    }
  }

  function clearStopTimer() {
    if (stopTimerId !== null) {
      clearTimeoutFn(stopTimerId)
      stopTimerId = null
    }
  }

  function stopBuiltin(fade = true) {
    clearStopTimer()
    if (fade && ctx && master && schedulerId !== null) {
      rampMaster(0)
      stopTimerId = setTimeoutFn(() => {
        if (schedulerId !== null) {
          clearIntervalFn(schedulerId)
          schedulerId = null
        }
        stopTimerId = null
      }, FADE_SECONDS * 1000 + 60)
    } else if (schedulerId !== null) {
      clearIntervalFn(schedulerId)
      schedulerId = null
      if (master) master.gain.value = 0
    }
  }

  async function startBuiltin(gen: number): Promise<boolean> {
    const context = ensureContext()
    if (!context || !master || !filter) {
      error = "Music isn't available in this browser."
      status = 'Music unavailable.'
      return false
    }
    try {
      if (context.state === 'suspended') await context.resume()
    } catch {
      error = 'Tap play again to start the music.'
      status = 'Music is paused.'
      return false
    }
    if (gen !== generation || disposed) return false
    clearStopTimer()
    try {
      const now = context.currentTime
      filter.frequency.cancelScheduledValues?.(now)
      filter.frequency.setValueAtTime(filter.frequency.value, now)
      filter.frequency.linearRampToValueAtTime(MOOD_PARAMS[mood].filterFreq, now + FADE_SECONDS)
    } catch {
      filter.frequency.value = MOOD_PARAMS[mood].filterFreq
    }
    if (schedulerId === null) {
      // Keep nextStep: pausing and resuming continues the loop where it
      // left off instead of jumping back to bar one.
      nextStepTime = context.currentTime + 0.06
      schedulerId = setIntervalFn(schedulerTick, SCHEDULER_MS)
    }
    playing = true
    schedulerTick()
    rampMaster(builtinTargetGain())
    status =
      mood === 'velvet'
        ? 'Playing the built-in groove — Velvet Room mood.'
        : mood === 'persona3'
          ? 'Playing the built-in groove — Persona 3 mood.'
        : mood === 'persona4'
          ? 'Playing the built-in groove — Persona 4 mood.'
          : mood === 'mementos'
            ? 'Playing the built-in groove — Mementos mood.'
            : 'Playing the built-in groove.'
    error = null
    return true
  }

  function ensureAudio(): OwnAudioElementLike | null {
    if (audio) return audio
    try {
      audio = audioFactory()
      if (!audio) return null
      audio.loop = true
      audio.preload = 'auto'
      audio.volume = 0
      audio.addEventListener('error', () => {
        if (settings.source !== 'own') return
        playing = false
        desiredPlaying = false
        error = "That file couldn't be played. Try another audio file."
        status = 'Your music stopped.'
        emit()
      })
      return audio
    } catch {
      audio = null
      return null
    }
  }

  function fadeOwnVolume(target: number, done?: () => void) {
    if (!audio) {
      done?.()
      return
    }
    if (ownFadeId !== null) clearIntervalFn(ownFadeId)
    const start = audio.volume
    const startedAt = Date.now()
    const durationMs = FADE_SECONDS * 1000
    ownFadeId = setIntervalFn(() => {
      if (!audio) return
      const t = Math.min(1, (Date.now() - startedAt) / durationMs)
      audio.volume = start + (target - start) * t
      if (t >= 1) {
        if (ownFadeId !== null) clearIntervalFn(ownFadeId)
        ownFadeId = null
        done?.()
      }
    }, 30)
  }

  function stopOwn(fade = true) {
    if (!audio) return
    if (fade && playing) {
      fadeOwnVolume(0, () => audio?.pause())
    } else {
      if (ownFadeId !== null) clearIntervalFn(ownFadeId)
      ownFadeId = null
      audio.pause()
      audio.volume = 0
    }
  }

  async function loadOwnRecord(): Promise<OwnMusicRecord | null> {
    if (ownLoaded) return ownRecord
    try {
      ownRecord = await ownStore.load()
    } catch {
      ownRecord = null
      error = "Your saved music couldn't be loaded from this device."
    }
    ownLoaded = true
    return ownRecord
  }

  async function startOwn(gen: number): Promise<boolean> {
    const record = ownRecord ?? (await loadOwnRecord())
    if (gen !== generation || disposed) return false
    if (!record) {
      error = null
      status = 'Choose an audio file from this device first.'
      return false
    }
    const element = ensureAudio()
    if (!element) {
      error = "Music isn't available in this browser."
      status = 'Music unavailable.'
      return false
    }
    try {
      const recordKey = `${record.name}:${record.size}:${record.updatedAt}`
      if (ownLoadedKey !== recordKey || !element.src) {
        if (ownObjectUrl) revokeObjectUrl(ownObjectUrl)
        ownObjectUrl = createObjectUrl(record.blob)
        element.src = ownObjectUrl
        ownLoadedKey = recordKey
        element.volume = 0
      }
      element.loop = true
      await element.play()
    } catch {
      if (gen !== generation) return false
      playing = false
      desiredPlaying = false
      error = "That file couldn't be played. Try another audio file."
      status = 'Your music is paused.'
      return false
    }
    if (gen !== generation || disposed) {
      element.pause()
      return false
    }
    playing = true
    fadeOwnVolume(ownTargetVolume())
    status = `Playing your music — ${record.name}.`
    error = null
    return true
  }

  async function startDesired(gen: number): Promise<MusicSnapshot> {
    if (!desiredPlaying || settings.source === 'off') {
      playing = false
      return emit()
    }
    if (!soundEnabled) {
      playing = false
      status = 'Music is ready, but sound is muted.'
      return emit()
    }
    if (doc?.hidden) {
      playing = false
      resumeOnVisible = true
      status = 'Music will resume when you come back.'
      return emit()
    }
    busy = true
    emit()
    const ok =
      settings.source === 'builtin' ? await startBuiltin(gen) : await startOwn(gen)
    busy = false
    if (!ok && settings.source === 'own' && !ownRecord) desiredPlaying = false
    return emit()
  }

  function stopActual(fade = true) {
    stopBuiltin(fade)
    stopOwn(fade)
    playing = false
  }

  async function onVisibilityChange() {
    if (!doc || disposed) return
    if (doc.hidden) {
      if (playing) {
        resumeOnVisible = desiredPlaying
        stopActual(true)
        status = 'Music paused while the app is hidden.'
        emit()
      }
    } else if (resumeOnVisible && desiredPlaying) {
      resumeOnVisible = false
      const gen = ++generation
      await startDesired(gen)
    }
  }

  if (doc) doc.addEventListener('visibilitychange', onVisibilityChange)

  const controller: MusicController = {
    getSnapshot: snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async init() {
      await loadOwnRecord()
      if (settings.source === 'own' && !ownRecord) {
        status = 'Choose an audio file from this device first.'
      } else if (settings.source !== 'off') {
        status = 'Music is paused. Press play when you want it.'
      }
      return emit()
    },
    async setSource(source) {
      const gen = ++generation
      settings = { ...settings, source }
      persist()
      stopActual(true)
      error = null
      if (source === 'off') {
        desiredPlaying = false
        status = 'Music is off. Pick a source to start it.'
        return emit()
      }
      desiredPlaying = true
      status = source === 'builtin' ? 'Starting the built-in groove…' : 'Starting your music…'
      emit()
      return startDesired(gen)
    },
    async play() {
      if (settings.source === 'off') {
        status = 'Pick a music source first.'
        return emit()
      }
      desiredPlaying = true
      const gen = ++generation
      return startDesired(gen)
    },
    pause() {
      generation++
      desiredPlaying = false
      resumeOnVisible = false
      stopActual(true)
      status = 'Music is paused.'
      return emit()
    },
    async toggle() {
      return desiredPlaying ? controller.pause() : controller.play()
    },
    setVolume(volume) {
      settings = { ...settings, volume: clamp01(volume) }
      persist()
      if (playing && settings.source === 'builtin') rampMaster(builtinTargetGain(), 0.12)
      if (playing && settings.source === 'own') fadeOwnVolume(ownTargetVolume())
      return emit()
    },
    async setSoundEnabled(enabled) {
      soundEnabled = enabled
      if (!enabled) {
        generation++
        resumeOnVisible = false
        stopActual(true)
        if (desiredPlaying && settings.source !== 'off') {
          status = 'Music is ready, but sound is muted.'
        }
        return emit()
      }
      if (desiredPlaying && settings.source !== 'off' && !playing) {
        const gen = ++generation
        return startDesired(gen)
      }
      return emit()
    },
    setMood(nextMood) {
      if (mood === nextMood) return snapshot()
      mood = nextMood
      if (playing && settings.source === 'builtin' && ctx && filter) {
        // Dip, retune the filter, and come back up — no hard cut. The
        // scheduler picks up the new tempo/density on the next steps.
        const target = builtinTargetGain()
        rampMaster(target * 0.35, 0.18)
        try {
          const now = ctx.currentTime
          filter.frequency.cancelScheduledValues?.(now)
          filter.frequency.setValueAtTime(filter.frequency.value, now)
          filter.frequency.linearRampToValueAtTime(
            MOOD_PARAMS[mood].filterFreq,
            now + FADE_SECONDS,
          )
        } catch {
          filter.frequency.value = MOOD_PARAMS[mood].filterFreq
        }
        setTimeoutFn(() => {
          if (playing && settings.source === 'builtin') rampMaster(builtinTargetGain())
        }, 190)
        status =
          mood === 'velvet'
            ? 'Playing the built-in groove — Velvet Room mood.'
            : mood === 'persona3'
              ? 'Playing the built-in groove — Persona 3 mood.'
            : mood === 'persona4'
              ? 'Playing the built-in groove — Persona 4 mood.'
              : mood === 'mementos'
                ? 'Playing the built-in groove — Mementos mood.'
                : 'Playing the built-in groove.'
      }
      return emit()
    },
    async chooseOwnFile(file) {
      const gen = ++generation
      error = null
      if (file.size > MAX_OWN_MUSIC_BYTES) {
        error = 'That file is too large to store on this device (100 MB max).'
        status = 'Choose a smaller audio file.'
        return emit()
      }
      if (file.type && !file.type.startsWith('audio/')) {
        error = "That doesn't look like an audio file."
        status = 'Choose an audio file from this device.'
        return emit()
      }
      busy = true
      status = 'Saving your music on this device…'
      emit()
      const record: OwnMusicRecord = {
        blob: file,
        name: file.name,
        type: file.type,
        size: file.size,
        updatedAt: Date.now(),
      }
      let stored = true
      try {
        await ownStore.save(record)
      } catch {
        stored = false
      }
      if (gen !== generation || disposed) {
        busy = false
        return emit()
      }
      ownRecord = record
      ownLoaded = true
      settings = { ...settings, source: 'own' }
      persist()
      stopActual(true)
      desiredPlaying = true
      busy = false
      const snap = await startDesired(gen)
      if (!stored && snap.playing) {
        error =
          "Playing now, but this device couldn't store the file for next time (storage may be full)."
        status = `Playing your music — ${record.name}.`
        return emit()
      }
      if (!stored && !snap.playing && !error) {
        error = "This device couldn't store that file (storage may be full)."
        return emit()
      }
      return snap
    },
    async removeOwnFile() {
      generation++
      busy = true
      emit()
      stopOwn(true)
      if (ownObjectUrl) {
        revokeObjectUrl(ownObjectUrl)
        ownObjectUrl = null
      }
      if (audio) audio.src = ''
      ownLoadedKey = null
      try {
        await ownStore.remove()
      } catch {
        error = "Your saved music couldn't be removed from this device."
      }
      ownRecord = null
      ownLoaded = true
      if (settings.source === 'own') {
        settings = { ...settings, source: 'off' }
        persist()
        desiredPlaying = false
        playing = false
        status = 'Your music was removed. Music is off.'
      } else if (!playing) {
        status = 'Your saved music was removed from this device.'
      }
      busy = false
      return emit()
    },
    dispose() {
      disposed = true
      generation++
      if (doc) doc.removeEventListener('visibilitychange', onVisibilityChange)
      stopActual(false)
      if (ownObjectUrl) revokeObjectUrl(ownObjectUrl)
      listeners.clear()
    },
  }

  return controller
}

// The app-wide singleton. Import this in App.tsx; tests should use
// createMusicController with fakes instead. Constructing it reads only
// the persisted settings — no AudioContext exists until the user
// presses play or picks a source.
export const music: MusicController = createMusicController()
