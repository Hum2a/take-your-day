// Original synthesized sounds for Take Your Day.
// Every sound here is generated in code with WebAudio — oscillators and
// filtered noise, no audio files, no samples, no Atlus audio. The motifs
// are ours: short, bright, Persona-inspired in spirit, but none of them
// copies a Persona 5 melody. Keep it that way.
//
// Design: each sound is pure data (soundEvents) so it can be tested
// without a real AudioContext, and the engine (createSoundEngine) is the
// only part that touches the browser. The engine is fully guarded: a
// missing or blocked AudioContext makes play() a no-op, never a crash.
// The AudioContext is created lazily on the first play call, which is
// always inside a user gesture, so autoplay policy is satisfied.
//
// Sound packs: the same eight motifs, voiced per theme. Persona 5 is
// the reference voicing and is byte-for-byte the original definitions;
// Persona 3 is softer/rounder (sine-led, gentler attack, lower, a faint
// echo tail); Persona 4 is brighter/poppier (square/triangle pops,
// higher, snappier). The picker choice (Auto = follow theme) persists
// in its own localStorage key, never in the synced AppState.

import { loadThemeId, normalizeThemeId, type ThemeId } from './themes'

export type SoundName =
  | 'menuBlip'
  | 'complete'
  | 'rankUp'
  | 'callingCard'
  | 'allOutAttack'
  | 'fusion'
  | 'back'
  | 'error'

export const SOUND_NAMES: SoundName[] = [
  'menuBlip',
  'complete',
  'rankUp',
  'callingCard',
  'allOutAttack',
  'fusion',
  'back',
  'error',
]

/** A sound pack is one theme's voicing of the eight motifs. */
export type SoundPackId = ThemeId

/** What the user picked: a fixed pack, or Auto (follow the theme). */
export type SoundPackChoice = 'auto' | SoundPackId

export const SOUND_PACK_OPTIONS: { value: SoundPackChoice; label: string; sub: string; icon: string }[] = [
  { value: 'auto', label: 'Auto — follow theme', sub: 'The sounds change with your theme', icon: '♪' },
  { value: 'persona-5', label: 'Persona 5', sub: 'Bright ticks, punchy slams — the original', icon: '★' },
  { value: 'persona-3', label: 'Persona 3', sub: 'Soft, round and moonlit, with a faint echo', icon: '☾' },
  { value: 'persona-4', label: 'Persona 4', sub: 'Bright pops and sunny chirps', icon: '☀' },
]

/** One scheduled element of a sound. `at`/`dur` are seconds from the sound's start. */
export type SoundEvent =
  | {
      kind: 'tone'
      at: number
      dur: number
      freq: number
      freqEnd?: number
      wave: OscillatorType
      gain: number
      /** Seconds to ramp up to `gain`. Absent = the snappy 8ms default. */
      attack?: number
    }
  | { kind: 'noise'; at: number; dur: number; gain: number; filterFreq: number; attack?: number }

/**
 * The pure definition of every sound — the Persona 5 reference voicing.
 * All sounds are under one second long, all frequencies are in the
 * audible range, all gains are (0, 1]. The other packs are pure
 * transforms of these definitions (see `voiceEvents`).
 */
function baseSoundEvents(name: SoundName): SoundEvent[] {
  switch (name) {
    case 'menuBlip':
      // One short bright tick for taps and tab switches.
      return [{ kind: 'tone', at: 0, dur: 0.07, freq: 880, wave: 'triangle', gain: 0.12 }]
    case 'complete':
      // A two-note chime: a task is done, something small is won.
      return [
        { kind: 'tone', at: 0, dur: 0.12, freq: 660, wave: 'triangle', gain: 0.16 },
        { kind: 'tone', at: 0.09, dur: 0.2, freq: 990, wave: 'triangle', gain: 0.16 },
      ]
    case 'rankUp':
      // Rising four-note fanfare for a stat or Confidant rank-up.
      return [
        { kind: 'tone', at: 0, dur: 0.14, freq: 523, wave: 'triangle', gain: 0.18 },
        { kind: 'tone', at: 0.09, dur: 0.14, freq: 659, wave: 'triangle', gain: 0.18 },
        { kind: 'tone', at: 0.18, dur: 0.14, freq: 784, wave: 'triangle', gain: 0.18 },
        { kind: 'tone', at: 0.27, dur: 0.3, freq: 1047, wave: 'triangle', gain: 0.2 },
        { kind: 'tone', at: 0.27, dur: 0.3, freq: 1319, wave: 'sine', gain: 0.08 },
      ]
    case 'callingCard':
      // A dramatic slam: low pitch-drop thump plus a burst of noise.
      return [
        { kind: 'tone', at: 0, dur: 0.28, freq: 160, freqEnd: 55, wave: 'sine', gain: 0.28 },
        { kind: 'tone', at: 0.02, dur: 0.08, freq: 220, wave: 'square', gain: 0.08 },
        { kind: 'noise', at: 0, dur: 0.16, gain: 0.2, filterFreq: 900 },
      ]
    case 'allOutAttack':
      // Three punchy hits in quick succession, then a bright top note.
      return [
        { kind: 'tone', at: 0, dur: 0.12, freq: 180, freqEnd: 90, wave: 'sine', gain: 0.24 },
        { kind: 'noise', at: 0, dur: 0.07, gain: 0.16, filterFreq: 1200 },
        { kind: 'tone', at: 0.09, dur: 0.12, freq: 180, freqEnd: 90, wave: 'sine', gain: 0.24 },
        { kind: 'noise', at: 0.09, dur: 0.07, gain: 0.16, filterFreq: 1200 },
        { kind: 'tone', at: 0.18, dur: 0.16, freq: 180, freqEnd: 70, wave: 'sine', gain: 0.26 },
        { kind: 'noise', at: 0.18, dur: 0.09, gain: 0.18, filterFreq: 1200 },
        { kind: 'tone', at: 0.18, dur: 0.3, freq: 1047, wave: 'triangle', gain: 0.1 },
      ]
    case 'fusion':
      // A slow shimmer: staggered high sines that bloom and fade.
      return [
        { kind: 'tone', at: 0, dur: 0.5, freq: 880, wave: 'sine', gain: 0.12 },
        { kind: 'tone', at: 0.12, dur: 0.5, freq: 1175, wave: 'sine', gain: 0.12 },
        { kind: 'tone', at: 0.24, dur: 0.5, freq: 1568, wave: 'sine', gain: 0.1 },
        { kind: 'tone', at: 0.36, dur: 0.4, freq: 2093, wave: 'sine', gain: 0.07 },
      ]
    case 'back':
      // A soft low blip for going back or undoing.
      return [{ kind: 'tone', at: 0, dur: 0.09, freq: 330, freqEnd: 220, wave: 'triangle', gain: 0.1 }]
    case 'error':
      // A low, flat buzz for a blocked action — quiet, not alarming.
      return [
        { kind: 'tone', at: 0, dur: 0.12, freq: 160, wave: 'square', gain: 0.07 },
        { kind: 'tone', at: 0.1, dur: 0.12, freq: 140, wave: 'square', gain: 0.07 },
      ]
  }
}

/**
 * How a pack re-voices the reference motifs. Persona 5 is the identity
 * (every factor 1, no wave remap, no echo) so its sounds are exactly
 * the originals. Persona 3 drops about three semitones, rounds the
 * waves off to sine/triangle, softens the attack, stretches the decay
 * and adds faint echo taps. Persona 4 rises about three semitones,
 * swaps in square/triangle pops (quieter, squares are loud), tightens
 * the attack and shortens everything.
 */
interface Voicing {
  freqScale: number
  timeScale: number
  durScale: number
  gainScale: number
  attack: number
  waveMap: Partial<Record<OscillatorType, OscillatorType>>
  /** Extra gain factor for tones whose wave the map changed. */
  remappedGainScale: number
  noiseFilterScale: number
  noiseGainScale: number
  /** Faint repeat taps for tones: delay seconds + gain factor. */
  echo: { delay: number; gainScale: number }[]
}

const VOICINGS: Record<SoundPackId, Voicing> = {
  'persona-5': {
    freqScale: 1,
    timeScale: 1,
    durScale: 1,
    gainScale: 1,
    attack: 0.008,
    waveMap: {},
    remappedGainScale: 1,
    noiseFilterScale: 1,
    noiseGainScale: 1,
    echo: [],
  },
  'persona-3': {
    freqScale: 0.841, // ~3 semitones down
    timeScale: 1.12,
    durScale: 1.3,
    gainScale: 0.85,
    attack: 0.03,
    waveMap: { triangle: 'sine', square: 'triangle' },
    remappedGainScale: 1,
    noiseFilterScale: 0.55,
    noiseGainScale: 0.55,
    echo: [
      { delay: 0.09, gainScale: 0.32 },
      { delay: 0.18, gainScale: 0.14 },
    ],
  },
  'persona-4': {
    freqScale: 1.189, // ~3 semitones up
    timeScale: 0.9,
    durScale: 0.82,
    gainScale: 0.95,
    attack: 0.004,
    waveMap: { triangle: 'square', sine: 'triangle' },
    remappedGainScale: 0.55,
    noiseFilterScale: 1.5,
    noiseGainScale: 0.9,
    echo: [],
  },
}

function voiceEvents(events: SoundEvent[], pack: SoundPackId): SoundEvent[] {
  if (pack === 'persona-5') return events
  const v = VOICINGS[pack]
  const out: SoundEvent[] = []
  for (const e of events) {
    const at = e.at * v.timeScale
    const dur = e.dur * v.durScale
    const attack = Math.min(v.attack, dur / 2)
    if (e.kind === 'noise') {
      out.push({
        kind: 'noise',
        at,
        dur,
        gain: e.gain * v.noiseGainScale,
        filterFreq: e.filterFreq * v.noiseFilterScale,
        attack,
      })
      continue
    }
    const wave = v.waveMap[e.wave] ?? e.wave
    const gain = e.gain * v.gainScale * (wave !== e.wave ? v.remappedGainScale : 1)
    const tone: SoundEvent = {
      kind: 'tone',
      at,
      dur,
      freq: e.freq * v.freqScale,
      ...(e.freqEnd !== undefined ? { freqEnd: e.freqEnd * v.freqScale } : {}),
      wave,
      gain,
      attack,
    }
    out.push(tone)
    // Echo taps only where they still land inside the one-second
    // envelope every sound keeps.
    for (const tap of v.echo) {
      if (at + tap.delay + dur * 0.8 > 0.98) continue
      out.push({ ...tone, at: at + tap.delay, dur: dur * 0.8, gain: gain * tap.gainScale })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** Every sound, voiced for a pack. Defaults to the Persona 5 reference. */
export function soundEvents(name: SoundName, pack: SoundPackId = 'persona-5'): SoundEvent[] {
  return voiceEvents(baseSoundEvents(name), pack)
}

/** Total length of a sound in seconds (last event end). */
export function soundDuration(name: SoundName, pack: SoundPackId = 'persona-5'): number {
  return soundEvents(name, pack).reduce((max, e) => Math.max(max, e.at + e.dur), 0)
}

// --- Persistence (separate localStorage key, never in the synced AppState) ---

export const SOUND_STORAGE_KEY = 'take-your-day:sound'

/** Minimal storage surface, so tests can pass a fake and node has no DOM. */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // Private mode / no DOM: fall through to the in-memory store.
  }
  return null
}

const memoryStorage = new Map<string, string>()

function storageOrMemory(explicit?: StorageLike | null): StorageLike {
  return explicit ?? defaultStorage() ?? {
    getItem: (k: string) => memoryStorage.get(k) ?? null,
    setItem: (k: string, v: string) => void memoryStorage.set(k, v),
  }
}

/** Sound is on by default; only an explicit '0' turns it off. */
export function loadSoundEnabled(storage?: StorageLike | null): boolean {
  try {
    return storageOrMemory(storage).getItem(SOUND_STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

export function saveSoundEnabled(enabled: boolean, storage?: StorageLike | null): void {
  try {
    storageOrMemory(storage).setItem(SOUND_STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    // Storage unavailable: the in-memory setting still applies this session.
  }
}

export const SOUND_PACK_STORAGE_KEY = 'take-your-day:sound-pack'

/** Validate a persisted / foreign pack choice; anything unknown is Auto. */
export function normalizeSoundPackChoice(input: unknown): SoundPackChoice {
  return input === 'persona-5' || input === 'persona-3' || input === 'persona-4' ? input : 'auto'
}

/** The pack that actually plays: Auto follows the active theme. */
export function resolveSoundPack(choice: SoundPackChoice, themeId: ThemeId): SoundPackId {
  return choice === 'auto' ? normalizeThemeId(themeId) : choice
}

/** The saved pack choice, or Auto when nothing (valid) is saved. */
export function loadSoundPackChoice(storage?: StorageLike | null): SoundPackChoice {
  try {
    return normalizeSoundPackChoice(storageOrMemory(storage).getItem(SOUND_PACK_STORAGE_KEY))
  } catch {
    return 'auto'
  }
}

export function saveSoundPackChoice(choice: SoundPackChoice, storage?: StorageLike | null): void {
  try {
    storageOrMemory(storage).setItem(SOUND_PACK_STORAGE_KEY, normalizeSoundPackChoice(choice))
  } catch {
    // The in-memory choice still applies for this session.
  }
}

// --- Engine ---

/** The small slice of the Web Audio API the engine uses (structural, so tests can fake it). */
export interface AudioContextLike {
  readonly currentTime: number
  readonly state: string
  readonly sampleRate: number
  resume(): Promise<void> | void
  createOscillator(): OscillatorLike
  createGain(): GainLike
  createBufferSource(): BufferSourceLike
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferLike
  createBiquadFilter(): BiquadFilterLike
  readonly destination: unknown
}

export interface OscillatorLike {
  type: OscillatorType
  frequency: { setValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void }
  connect(node: unknown): void
  start(when?: number): void
  stop(when?: number): void
}

export interface GainLike {
  gain: {
    value: number
    setValueAtTime(v: number, t: number): void
    linearRampToValueAtTime(v: number, t: number): void
    exponentialRampToValueAtTime(v: number, t: number): void
  }
  connect(node: unknown): void
}

export interface BufferSourceLike {
  buffer: AudioBufferLike | null
  connect(node: unknown): void
  start(when?: number): void
  stop(when?: number): void
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array
}

export interface BiquadFilterLike {
  type: BiquadFilterType
  frequency: { value: number }
  connect(node: unknown): void
}

export interface SoundEngineOptions {
  audioContextFactory?: () => AudioContextLike | null
  storage?: StorageLike | null
  /** Starting pack choice; defaults to the saved one (Auto if none). */
  packChoice?: SoundPackChoice
  /** Starting theme for Auto; the App keeps this in sync. */
  themeId?: ThemeId
}

function defaultAudioContextFactory(): AudioContextLike | null {
  try {
    const AC =
      typeof window !== 'undefined'
        ? (window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined
    if (!AC) return null
    return new AC() as unknown as AudioContextLike
  } catch {
    return null
  }
}

const MASTER_GAIN = 0.6

export interface SoundEngine {
  readonly enabled: boolean
  setEnabled(enabled: boolean): void
  /** The picked pack choice (Auto or a fixed pack). */
  readonly packChoice: SoundPackChoice
  /** The pack that will actually play right now. */
  readonly pack: SoundPackId
  setPackChoice(choice: SoundPackChoice): void
  /** Tell the engine the active theme, so Auto can follow it. */
  setThemeId(themeId: ThemeId): void
  /**
   * Play a sound in the active pack. `packOverride` voices this one
   * play in a specific pack instead (the Settings preview taps); the
   * mute toggle still applies either way.
   */
  play(name: SoundName, delaySeconds?: number, packOverride?: SoundPackId): void
  /**
   * The shared AudioContext, created lazily. Background music
   * (src/lib/music.ts) connects its own quieter master gain to this
   * context so effects and music coexist on one context. Only call
   * this from a user gesture.
   */
  ensureContext(): AudioContextLike | null
}

export function createSoundEngine(options: SoundEngineOptions = {}): SoundEngine {
  const storage = options.storage ?? null
  const factory = options.audioContextFactory ?? defaultAudioContextFactory
  let enabled = loadSoundEnabled(storage)
  let packChoice = normalizeSoundPackChoice(options.packChoice ?? loadSoundPackChoice(storage))
  let themeId = normalizeThemeId(options.themeId ?? 'persona-5')
  let ctx: AudioContextLike | null = null
  let master: GainLike | null = null
  let noiseBuffer: AudioBufferLike | null = null

  function ensureContext(): AudioContextLike | null {
    if (ctx) return ctx
    try {
      ctx = factory()
      if (!ctx) return null
      master = ctx.createGain()
      master.gain.value = MASTER_GAIN
      master.connect(ctx.destination)
      return ctx
    } catch {
      ctx = null
      return null
    }
  }

  function getNoiseBuffer(context: AudioContextLike): AudioBufferLike | null {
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

  function playTone(context: AudioContextLike, event: Extract<SoundEvent, { kind: 'tone' }>, startAt: number) {
    const osc = context.createOscillator()
    osc.type = event.wave
    osc.frequency.setValueAtTime(event.freq, startAt)
    if (event.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, event.freqEnd), startAt + event.dur)
    }
    const gain = context.createGain()
    gain.gain.setValueAtTime(0, startAt)
    gain.gain.linearRampToValueAtTime(event.gain, startAt + (event.attack ?? 0.008))
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + event.dur)
    osc.connect(gain)
    gain.connect(master ?? context.destination)
    osc.start(startAt)
    osc.stop(startAt + event.dur + 0.05)
  }

  function playNoise(context: AudioContextLike, event: Extract<SoundEvent, { kind: 'noise' }>, startAt: number) {
    const buffer = getNoiseBuffer(context)
    if (!buffer) return
    const src = context.createBufferSource()
    src.buffer = buffer
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = event.filterFreq
    const gain = context.createGain()
    gain.gain.setValueAtTime(0, startAt)
    gain.gain.linearRampToValueAtTime(event.gain, startAt + (event.attack ?? 0.008))
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + event.dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(master ?? context.destination)
    src.start(startAt)
    src.stop(startAt + event.dur + 0.05)
  }

  return {
    get enabled() {
      return enabled
    },
    setEnabled(next: boolean) {
      enabled = next
      saveSoundEnabled(next, storage)
    },
    get packChoice() {
      return packChoice
    },
    get pack() {
      return resolveSoundPack(packChoice, themeId)
    },
    setPackChoice(next: SoundPackChoice) {
      packChoice = normalizeSoundPackChoice(next)
      saveSoundPackChoice(packChoice, storage)
    },
    setThemeId(next: ThemeId) {
      themeId = normalizeThemeId(next)
    },
    ensureContext() {
      return ensureContext()
    },
    play(name: SoundName, delaySeconds = 0, packOverride?: SoundPackId) {
      if (!enabled) return
      try {
        const context = ensureContext()
        if (!context) return
        if (context.state === 'suspended') {
          try {
            void Promise.resolve(context.resume()).catch(() => undefined)
          } catch {
            // Resume failed; sounds just won't play this time.
          }
        }
        const base = context.currentTime + Math.max(0, delaySeconds)
        const pack = packOverride ? normalizeThemeId(packOverride) : resolveSoundPack(packChoice, themeId)
        for (const event of soundEvents(name, pack)) {
          const startAt = base + event.at
          if (event.kind === 'tone') playTone(context, event, startAt)
          else playNoise(context, event, startAt)
        }
      } catch {
        // Sound must never break the app: a failed play is silent.
      }
    },
  }
}

// The app-wide singleton. Import this in App.tsx; tests should use
// createSoundEngine with a fake factory instead. It starts on the
// saved theme so Auto is right before the App's first sync effect.
export const sound: SoundEngine = createSoundEngine({ themeId: loadThemeId() })

/** Convenience wrapper over the singleton, for call sites that only play. */
export function playSound(name: SoundName, delaySeconds = 0, packOverride?: SoundPackId): void {
  sound.play(name, delaySeconds, packOverride)
}
