// Take Your Day — later tier.
// Persona 5-inspired habit tracker: 3 time slots a day, 5 social stats,
// Confidants with Arcana affinity + abilities + stat gates, Mementos tasks
// (incl. recurring depths), Calling Card targets, Velvet Room, Downtime,
// weather + deadlines on the calendar, Tomorrow planner, free actions,
// plus the later tier: part-time jobs (yen), seasons & events, Confidant
// dimming, Compendium, Hideout, All-Out Attack, local spots, New Game+.
// UI is original by default. With P5_ASSETS_KEY at build time, a curated
// set of licensed official Persona 5 art is pulled into gitignored
// public/p5/ (see scripts/p5-assets.mjs) and used on the Persona 5 theme
// only. Sounds and the built-in music groove are original WebAudio synth
// (src/lib/sound.ts, src/lib/music.ts) — no game audio files. Your own
// music stays on this device. State lives in localStorage; the Hono API
// (see server/) is an optional sync target, never a requirement.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ADULT_TEMPLATES,
  addPresetValue,
  creditPay,
  ensureFullTimeShifts,
  formatMoney,
  isFutureAutoShift,
  jobCurrency,
  nextShiftDate,
  normalizePresets,
  payBalances,
  applyConfidantPointsWithGates,
  arcanaStat,
  buildCompendium,
  captureConfidantDelete,
  captureTargetDelete,
  captureTaskDelete,
  type CompendiumEntry,
  confidantAbilities,
  confidantPointsFor,
  CONFIDANT_POINTS_PER_RANK,
  dayFraming,
  daysSinceLastSeen,
  deleteConfidantFromState,
  deleteDeadlineFromState,
  deleteDowntimeFromState,
  deleteEventFromState,
  deleteJobFromState,
  deleteLocationFromState,
  deleteTargetFromState,
  deleteTaskFromState,
  fillMyDay as computeFillMyDay,
  FLOOR_BONUS_XP,
  floorsCleared,
  gateForRank,
  hasRainBonus,
  isAllOutAttack,
  isConfidantStale,
  isOutdoorBlocked,
  isWorkday,
  MAX_CONFIDANT_RANK,
  newGamePlusXp,
  normalizeWorkdays,
  NG_PLUS_HEAD_START_XP,
  rankUpsFromXp,
  restoreConfidantFromState,
  restoreDeadlineFromState,
  restoreTargetFromState,
  restoreTaskFromState,
  rolloverRecurring,
  sampleDay,
  seasonForDate,
  slotLabel,
  takenArcana,
  statRank,
  TARGET_CLEAR_XP,
  targetIsComplete,
  taskInputFromTemplate,
  type AdultTemplate,
  tasksAtLocation,
  taskXp,
  upcomingEvents,
  weeklyRecurringCompletions,
  withDefaultLocations,
  xpByDay,
  xpToNextRank,
  XP_PER_RANK,
} from './lib/logic'
import {
  checkApi,
  exportJSON,
  fetchAuthConfig,
  fetchNotificationSettings,
  fetchReminders,
  fetchSession,
  hasUserData,
  isOnboarded,
  loadLocal,
  markOnboarded,
  normalizeState,
  pullFromApi,
  pushToApi,
  requestMagicLink,
  sameState,
  sendTestReminder,
  setItemReminder,
  saveLocal,
  signOutAccount,
  startGoogleSignIn,
  updateNotificationSettings,
  validateImport,
  type AuthUser,
  type SyncStatus,
} from './lib/store'
import {
  loadSoundEnabled,
  loadSoundPackChoice,
  playSound,
  resolveSoundPack,
  saveSoundEnabled,
  sound,
  SOUND_PACK_OPTIONS,
  type SoundPackChoice,
  type SoundPackId,
} from './lib/sound'
import { shareCallingCard } from './lib/calling-card'
import {
  loadSeenVersion,
  saveSeenVersion,
  shouldShowWhatsNew,
  versionLabel,
  WHATS_NEW_FEATURES,
} from './lib/release'
import { moodForTab, music, type MusicSnapshot, type MusicSource } from './lib/music'
import {
  REMINDER_OPTIONS,
  reminderKey,
  reminderSavedLabel,
  reminderStatusLabel,
  type NotificationSettings,
  type ReminderChoice,
  type ReminderKind,
  type ReminderLoadState,
} from './lib/reminders'
import {
  APP_VERSION,
  loadThemeId,
  PLANNED_THEMES,
  saveThemeId,
  THEME_OPTIONS,
  themeForId,
  type ThemeId,
} from './lib/themes'
import {
  eggForTheme,
  eggPreviewFromSearch,
  isMidnightWindow,
  loadEggLastShown,
  loadSeasonalEnabled,
  PHANTOM_MIDNIGHT_LINE,
  saveEggShown,
  saveSeasonalEnabled,
  seasonalEventForDate,
  seasonalGreeting,
  seasonPreviewFromSearch,
  shouldShowEgg,
  type EggKind,
  type SeasonalGreeting,
} from './lib/seasonal'
import { EggOverlay, SeasonalDecor } from './components/Seasonal'
import { TrophiesCabinet, WeeklyReviewCard } from './components/Review'
import { earnedTrophies, TROPHIES, withMoment } from './lib/review'
import {
  addDaysISO,
  daysUntil,
  DEFAULT_LOCATIONS,
  LIFE_STAGES,
  SEASON_INFO,
  SLOTS,
  STATS,
  STAT_UNLOCKS,
  todayISO,
  uid,
  WEATHERS,
  weekStartISO,
  type AppState,
  type Confidant,
  type DayLog,
  type Deadline,
  type Difficulty,
  type DowntimeItem,
  type DowntimeKind,
  type Job,
  type JobException,
  type JobKind,
  type LifeStage,
  type Location,
  type PlannedEvent,
  type Presets,
  type Recurrence,
  type Slot,
  type StatGate,
  type StatKey,
  type Target,
  type TargetStep,
  type Task,
  type TaskSetting,
  type Weather,
} from './lib/types'
import './index.css'
import { Onboarding } from './components/Onboarding'
import { P5ArtBackdrop, P5ArtImage } from './components/P5Art'
import { resolveArcanaArt, resolveUiArt } from './lib/p5Art'
import {
  AwakeningShell,
  CallingCard,
  ComicWipe,
  FilterBlade,
  Finisher,
  FusionStamp,
  GiantWord,
  RankUpBurst,
} from './components/persona/Persona'
import { ToastStack, type Toast } from './components/Toast'
import { ChipPicker, DatePicker, StepperPicker, TogglePicker, type PickerOption } from './components/Pickers'
import {
  AnimatedList,
  BlurFade,
  CelebrationConfetti,
  ClickSpark,
  ComicText,
  HalftoneBackdrop,
  Highlighter,
  Marquee,
  NoiseTexture,
  NumberTicker,
  OdometerCounter,
  PersonaIcon,
  PixelReveal,
  ShuffleText,
  SparklesText,
  StarBorder,
  type PersonaIconName,
} from './components/effects'

type Tab = 'today' | 'mementos' | 'stats' | 'confidants' | 'calendar' | 'velvet' | 'hideout'

/** Everything a reminder picker needs, threaded from App to the cards. */
interface ReminderUi {
  loadState: ReminderLoadState
  settings: NotificationSettings | null
  choices: Record<string, ReminderChoice>
  dueDates: Record<string, string | null>
  busyKey: string | null
  onChange: (kind: ReminderKind, id: string, choice: ReminderChoice) => void
}

const TAB_WORDS: Record<Tab, string> = {
  today: 'TODAY',
  mementos: 'MEMENTOS',
  stats: 'STATS',
  confidants: 'CONFIDANTS',
  calendar: 'CALENDAR',
  velvet: 'VELVET',
  hideout: 'HIDEOUT',
}

const ARCANAS = [
  'Fool', 'Magician', 'Priestess', 'Empress', 'Emperor', 'Hierophant', 'Lovers',
  'Chariot', 'Strength', 'Hermit', 'Fortune', 'Justice', 'Hanged Man', 'Death',
  'Temperance', 'Devil', 'Tower', 'Star', 'Moon', 'Sun', 'Judgement', 'World',
]

const CONFIDANT_COLOURS = ['#e60012', '#ff7a00', '#ffd400', '#1fae5f', '#1f6fff', '#7a2fd6', '#ff4fa3', '#00b8c4']

const VELVET_TIPS = [
  'A habit is a Persona you summon every day. Summon it on purpose.',
  'The bonds you forge will carry you further than any single task.',
  'Even a small request, finished, is a victory worth marking.',
  'The Velvet Room is quiet because the work is yours. That is the point.',
  'Fuse two routines and you do not lose either — you gain a third.',
  'A day has three slots. A life has many days. Choose well, and forgive the rest.',
  'A Confidant ignored is not a Confidant lost. It is only a letter unsent.',
]

function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

function statLabel(key: StatKey): string {
  return STATS.find((s) => s.key === key)?.label ?? key
}

/* Picker option builders — every choice field draws from these so the
 * same stat / slot / Confidant / spot looks identical wherever it is
 * picked. Values are unchanged from the old native dropdowns. */
const STAT_ACCENTS: Record<StatKey, string> = {
  knowledge: '#1f6fff',
  guts: '#e60012',
  charm: '#ff4fa3',
  kindness: '#1fae5f',
  proficiency: '#ff7a00',
}

function statOptions(withBlurb = false): PickerOption<StatKey>[] {
  return STATS.map((s) => ({
    value: s.key,
    label: s.label,
    sub: withBlurb ? s.blurb : undefined,
    accent: STAT_ACCENTS[s.key],
  }))
}

function slotOptions(lifeStage?: LifeStage): PickerOption<Slot>[] {
  return SLOTS.map((s) => ({ value: s.key, label: slotLabel(s.key, lifeStage) }))
}

function confidantOptions(confidants: Confidant[]): PickerOption<string>[] {
  return [
    { value: '', label: 'No one', sub: 'Solo request — no bond points' },
    ...confidants.map((c) => ({
      value: c.id,
      label: c.name,
      sub: `${c.arcana} · Rank ${c.rank} · ${c.points}/3 to next`,
      accent: c.colour,
    })),
  ]
}

function locationOptions(locations: Location[]): PickerOption<string>[] {
  return [
    { value: '', label: 'Anywhere', sub: 'No particular spot' },
    ...locations.map((l) => ({ value: l.id, label: l.name, icon: l.icon, sub: l.blurb })),
  ]
}

function requestOptions(tasks: Task[], emptyLabel: string): PickerOption<string>[] {
  return [
    { value: '', label: emptyLabel },
    ...tasks.map((t) => ({
      value: t.id,
      label: t.title,
      sub: `${t.stats.map(statLabel).join(' + ')}${t.difficulty === 'hard' ? ' · Hard' : ''}${
        t.recurring && t.recurring !== 'none' ? ` · ${t.recurring}` : ''
      }`,
    })),
  ]
}

export default function App() {
  const [state, setState] = useState<AppState>(() => {
    // Load local state, then roll recurring tasks forward so yesterday's
    // daily chores are open again. Old saves without the v1 fields get
    // them from emptyState() via loadLocal's merge.
    const loaded = loadLocal()
    const today = todayISO()
    return ensureFullTimeShifts({
      ...loaded,
      presets: normalizePresets(loaded.presets),
      balances: loaded.balances ?? {},
      tasks: rolloverRecurring(loaded.tasks, today, weekStartISO(today)),
      deadlines: loaded.deadlines ?? [],
      targets: loaded.targets ?? [],
      targetSteps: loaded.targetSteps ?? [],
      downtime: loaded.downtime ?? [],
      mementosFloors: loaded.mementosFloors ?? 0,
      floorPaid: loaded.floorPaid ?? {},
      // Later tier: old saves predate these fields, so default them here.
      jobs: loaded.jobs ?? [],
      yen: loaded.yen ?? 0,
      events: loaded.events ?? [],
      locations: withDefaultLocations(loaded.locations),
      seasonsCompleted: loaded.seasonsCompleted ?? 0,
      lastSeasonStart: loaded.lastSeasonStart ?? loaded.createdAt.slice(0, 10),
      lifeStage: loaded.lifeStage,
      workdays: normalizeWorkdays(loaded.workdays),
      // Absent trophies stays absent: silent backfill on first load.
      trophies: loaded.trophies,
      moments: loaded.moments ?? [],
    }, today)
  })
  const [tab, setTab] = useState<Tab>('today')
  // Theme (Persona 5 default / Persona 3 / Persona 4): persisted in its own
  // localStorage key, never in the synced AppState, and applied as
  // data-theme on <html> so the CSS token sets scope per theme.
  const [themeId, setThemeId] = useState<ThemeId>(() => loadThemeId())
  const activeTheme = themeForId(themeId)

  useEffect(() => {
    document.documentElement.dataset.theme = themeId
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', themeForId(themeId).chromeColor)
    // The Auto sound pack follows the theme.
    sound.setThemeId(themeId)
  }, [themeId])

  // Seasonal events + midnight eggs (src/lib/seasonal.ts): flavour only,
  // derived from the local date, never in the synced state. The toggle
  // is device-local (default on); outside a window nothing renders and
  // every theme looks exactly as it does the rest of the year.
  const [seasonalOn, setSeasonalOn] = useState<boolean>(() => loadSeasonalEnabled())
  const [now, setNow] = useState<Date>(() => new Date())
  const seasonPreview = useMemo(
    () => (typeof window !== 'undefined' ? seasonPreviewFromSearch(window.location.search) : null),
    [],
  )
  const eggPreview = useMemo(
    () => (typeof window !== 'undefined' ? eggPreviewFromSearch(window.location.search) : null),
    [],
  )
  const seasonalEvent = seasonalOn ? (seasonPreview ?? seasonalEventForDate(now)) : null
  const greeting = seasonalGreeting(now, seasonalEvent)
  const [egg, setEgg] = useState<EggKind | null>(null)
  const eggShownThisSession = useRef<Set<string>>(new Set())
  const dismissEgg = useCallback(() => setEgg(null), [])

  useEffect(() => {
    if (seasonalEvent) document.documentElement.dataset.seasonal = seasonalEvent.id
    else delete document.documentElement.dataset.seasonal
  }, [seasonalEvent])

  // A gentle 20s clock so an app left open crosses into a seasonal
  // window / the midnight minute without a reload. Skips hidden ticks.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') setNow(new Date())
    }
    const timer = window.setInterval(tick, 20_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  // Midnight eggs: first minute after local midnight, once per night
  // per egg (persisted + in-session guard). Persona 5's is the quiet
  // one — a toast plus the ticker line below, no overlay. The
  // ?egg=midnight|darkhour|phantom preview bypasses the clock and the
  // once-per-night mark, so it can be tried any time.
  useEffect(() => {
    if (!eggPreview) return
    const timer = window.setTimeout(() => {
      if (eggPreview === 'phantom') pushToast(PHANTOM_MIDNIGHT_LINE)
      else setEgg(eggPreview)
    }, 600)
    return () => window.clearTimeout(timer)
    // pushToast is a stable-enough fire-and-forget helper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eggPreview])

  useEffect(() => {
    const kind = eggForTheme(themeId)
    if (!shouldShowEgg(now, loadEggLastShown(kind))) return
    const key = `${kind}:${now.toDateString()}`
    if (eggShownThisSession.current.has(key)) return
    eggShownThisSession.current.add(key)
    saveEggShown(kind, now)
    setState((s) => ({ ...s, moments: withMoment(s, 'midnight-egg', todayISO(now)) }))
    if (kind === 'phantom') pushToast(PHANTOM_MIDNIGHT_LINE)
    else window.setTimeout(() => setEgg(kind), 0)
    // pushToast is a stable-enough fire-and-forget helper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, themeId])

  const phantomLine =
    eggPreview === 'phantom' || (themeId === 'persona-5' && isMidnightWindow(now))
      ? PHANTOM_MIDNIGHT_LINE
      : null

  function toggleSeasonal() {
    const next = !seasonalOn
    setSeasonalOn(next)
    saveSeasonalEnabled(next)
    playSound('menuBlip')
    pushToast(next ? 'Seasonal touches on' : 'Seasonal touches off')
  }

  function chooseTheme(next: ThemeId) {
    setThemeId(next)
    saveThemeId(next)
    // Sync the engine first so even this blip speaks in the new
    // theme's pack (when the pack choice is Auto).
    sound.setThemeId(next)
    playSound('menuBlip')
    pushToast(`${themeForId(next).label} on`)
  }
  // Comic-panel-wipe tab transition (comic-panel-wipe specimen): the
  // rendered tab only swaps while the panels cover the screen. The full
  // wipe plays once per session; after that it is a quick flash, and a
  // tap made mid-wipe is queued, never dropped.
  const [displayTab, setDisplayTab] = useState<Tab>('today')
  const [wipe, setWipe] = useState<{ label: string; phase: 'enter' | 'exit' } | null>(null)
  const wipeTimers = useRef<number[]>([])
  const navigations = useRef(0)
  const pendingTab = useRef<Tab | null>(null)

  useEffect(() => {
    const timers = wipeTimers.current
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [])

  function requestTab(next: Tab, opts?: { keepPreset?: boolean }) {
    if (next === tab) return
    // Leaving a tab discards any pending add-task form preset (a slot tap is
    // for the form on Today, not for later).
    if (!opts?.keepPreset) setTaskFormPreset(null)
    // A tap mid-wipe queues the next tab instead of being ignored.
    if (wipe) {
      pendingTab.current = next
      return
    }
    // One blip per actual tab change — queued taps play when they execute.
    playSound('menuBlip')
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTab(next)
      setDisplayTab(next)
      navigations.current++
      return
    }
    const first = navigations.current === 0
    navigations.current++
    // Persona 3 gets the calmer slide/fade variant (see index.css) with
    // slightly longer, gentler timings; Persona 4 gets a snappy
    // channel-change static burst; Persona 5 keeps the comic wipe.
    const calm = themeId === 'persona-3'
    const channel = themeId === 'persona-4'
    const swapMs = calm ? (first ? 520 : 300) : channel ? (first ? 400 : 210) : first ? 450 : 220
    const exitMs = calm ? (first ? 720 : 440) : channel ? (first ? 540 : 320) : first ? 560 : 320
    const clearMs = calm ? (first ? 1280 : 820) : channel ? (first ? 1020 : 600) : first ? 1120 : 620
    setWipe({
      label: calm ? TAB_WORDS[next] : channel ? `▶ ${TAB_WORDS[next]}` : `${TAB_WORDS[next]}!`,
      phase: 'enter',
    })
    wipeTimers.current.push(
      window.setTimeout(() => {
        setTab(next)
        setDisplayTab(next)
      }, swapMs),
      window.setTimeout(() => setWipe((w) => (w ? { ...w, phase: 'exit' } : w)), exitMs),
      window.setTimeout(() => {
        setWipe(null)
        const queued = pendingTab.current
        pendingTab.current = null
        if (queued) requestTab(queued)
      }, clearMs),
    )
  }
  const [sync, setSync] = useState<SyncStatus>('local')
  const [apiUp, setApiUp] = useState(false)
  const [session, setSession] = useState<AuthUser | null>(null)
  const [googleOn, setGoogleOn] = useState(false)
  const [magicLinkOn, setMagicLinkOn] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [accountPrompt, setAccountPrompt] = useState<null | 'upload' | 'conflict'>(null)
  const [signInEmail, setSignInEmail] = useState('')
  const [signInNote, setSignInNote] = useState('')
  const [signInBusy, setSignInBusy] = useState(false)
  // Email reminders: choices/settings live server-side (item_reminders),
  // never in the AppState blob. Loaded once a session exists.
  const [reminderLoad, setReminderLoad] = useState<ReminderLoadState>('idle')
  const [reminderSettings, setReminderSettings] = useState<NotificationSettings | null>(null)
  const [reminderChoices, setReminderChoices] = useState<Record<string, ReminderChoice>>({})
  const [reminderDueDates, setReminderDueDates] = useState<Record<string, string | null>>({})
  const [reminderBusyKey, setReminderBusyKey] = useState<string | null>(null)
  const [reminderSettingsBusy, setReminderSettingsBusy] = useState(false)
  const pendingRemote = useRef<AppState | null>(null)
  // The badge must reflect the last push, not just the health check:
  // null = no push attempted yet, true = last push worked, false = it
  // failed (badge becomes a retry button).
  const [lastPushOk, setLastPushOk] = useState<boolean | null>(null)
  // Toasts: fire-and-forget feedback ("Added to Morning", "+1 XP").
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastTimers = useRef<number[]>([])
  // First-run onboarding (flag lives outside the synced state, see store).
  const [showOnboarding, setShowOnboarding] = useState(() => !isOnboarded())
  // One-time what's-new celebration (src/lib/release.ts): shown on first
  // open after an update, once per device, never stacked on onboarding.
  const [showWhatsNew, setShowWhatsNew] = useState(() =>
    shouldShowWhatsNew(loadSeenVersion(), APP_VERSION, isOnboarded()),
  )

  useEffect(() => {
    if (!showWhatsNew) return
    // Fanfare to go with the confetti. Guarded by the sound engine (and
    // the master mute); autoplay policy may keep this first one silent.
    const timer = window.setTimeout(() => playSound('rankUp'), 350)
    return () => window.clearTimeout(timer)
  }, [showWhatsNew])

  function dismissWhatsNew() {
    saveSeenVersion()
    setShowWhatsNew(false)
    playSound('complete')
  }
  // Settings is a full section (overlay), not an eighth tab — the tab bar
  // stays at seven, per the mobile-PWA rules. Opened from the footer.
  const [showSettings, setShowSettings] = useState(false)
  // Preset for the add-task form: per-slot add / "add a task with them".
  // The form reads it as initial state and remounts on a new preset
  // (taskFormKey), so no effect is needed to apply it.
  const [taskFormPreset, setTaskFormPreset] = useState<{ slot?: Slot; confidantId?: string } | null>(null)
  const [taskFormKey, setTaskFormKey] = useState(0)
  // Generic delete confirmation overlay.
  const [confirmDelete, setConfirmDelete] = useState<{
    title: string
    message: string
    onConfirm: () => void
  } | null>(null)
  // Scroll the newest task into view after adding it.
  const [lastAddedTaskId, setLastAddedTaskId] = useState<string | null>(null)
  const stateRef = useRef(state)
  const pushEnabledRef = useRef(false)
  const lastPushOkRef = useRef<boolean | null>(null)
  const bootEpoch = useRef(0)
  pushEnabledRef.current = pushEnabled
  lastPushOkRef.current = lastPushOk
  useEffect(() => {
    stateRef.current = state
  })

  function pushToast(
    message: string,
    opts?: { actionLabel?: string; onAction?: () => void; durationMs?: number },
  ) {
    const id = uid()
    const duration = opts?.durationMs ?? 3600
    setToasts((t) => [...t, { id, message, actionLabel: opts?.actionLabel, onAction: opts?.onAction }])
    toastTimers.current.push(
      window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), duration),
    )
  }

  useEffect(() => {
    const timers = toastTimers.current
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [])

  // Trophies: derived from state on every change. A save that predates
  // trophies (trophies === undefined) backfills silently from existing
  // progress; after that, each newly earned trophy celebrates once —
  // toast, star confetti, fanfare — and is recorded in synced state.
  const [trophyBurst, setTrophyBurst] = useState(0)
  useEffect(() => {
    // Deferred a tick so the celebration lands after the action's own
    // feedback (XP toast, rank-up overlay) rather than inside it.
    const timer = window.setTimeout(() => {
    const eggDates = (['midnight', 'darkhour', 'phantom'] as EggKind[])
      .map((kind) => loadEggLastShown(kind))
      .filter((d): d is string => !!d)
      .sort()
    const earned = earnedTrophies(state, todayISO(), {
      eggWitnessedDate: eggDates[0] ?? null,
    })
    if (state.trophies === undefined) {
      setState((s) => (s.trophies === undefined ? { ...s, trophies: earned } : s))
      return
    }
    const fresh = Object.entries(earned).filter(([id]) => !state.trophies?.[id])
    if (fresh.length === 0) return
    setState((s) => ({
      ...s,
      trophies: { ...(s.trophies ?? {}), ...Object.fromEntries(fresh) },
    }))
    for (const [id] of fresh.slice(0, 3)) {
      const trophy = TROPHIES.find((t) => t.id === id)
      if (trophy) pushToast(`♛ Trophy earned: ${trophy.name} — ${trophy.condition}`, { durationMs: 5200 })
    }
    if (fresh.length > 3) pushToast(`♛ +${fresh.length - 3} more trophies in Stats`)
    setTrophyBurst((n) => n + 1)
    playSound('rankUp', 0.35)
    }, 450)
    return () => window.clearTimeout(timer)
    // pushToast is a stable-enough fire-and-forget helper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  useEffect(() => {
    if (!lastAddedTaskId) return
    const el = document.getElementById(`task-${lastAddedTaskId}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [lastAddedTaskId])

  // Original synthesized sounds (src/lib/sound.ts): on by default, kept in
  // its own localStorage key so the toggle never touches the synced state.
  const [soundOn, setSoundOn] = useState<boolean>(() => loadSoundEnabled())
  // Background music (src/lib/music.ts): off by default, never starts
  // uninvited. The controller owns playback; React mirrors its snapshot.
  const [musicState, setMusicState] = useState<MusicSnapshot>(() => music.getSnapshot())

  useEffect(() => {
    const unsubscribe = music.subscribe(setMusicState)
    void music.init()
    return unsubscribe
  }, [])

  useEffect(() => {
    music.setMood(moodForTab(displayTab, themeId))
  }, [displayTab, themeId])

  function toggleSound() {
    const next = !soundOn
    setSoundOn(next)
    sound.setEnabled(next)
    saveSoundEnabled(next)
    void music.setSoundEnabled(next)
    if (next) playSound('menuBlip')
  }

  // Sound packs (src/lib/sound.ts): the same eight motifs voiced per
  // theme. Auto follows the theme; a fixed pack stays put. Persisted
  // in its own localStorage key, outside the synced state.
  const [soundPackChoice, setSoundPackChoice] = useState<SoundPackChoice>(() => loadSoundPackChoice())

  function chooseSoundPack(next: SoundPackChoice) {
    setSoundPackChoice(next)
    sound.setPackChoice(next)
    // Answer in the newly chosen voice.
    playSound('complete')
    const label = SOUND_PACK_OPTIONS.find((o) => o.value === next)?.label ?? next
    pushToast(`Sound pack: ${label}`)
  }

  function previewSoundPack(pack: SoundPackId) {
    if (!soundOn) {
      pushToast('Sound is muted — turn it on to hear the packs')
      return
    }
    // A little three-note tour of the pack's voice.
    playSound('menuBlip', 0, pack)
    playSound('complete', 0.16, pack)
    playSound('rankUp', 0.48, pack)
  }
  const [rankUps, setRankUps] = useState<{ key: StatKey; rank: number }[]>([])
  const [confidantRankUp, setConfidantRankUp] = useState<Confidant | null>(null)
  const [memoryText, setMemoryText] = useState('')
  const [gateBlocked, setGateBlocked] = useState<{ name: string; gate: StatGate } | null>(null)
  const [clearedTarget, setClearedTarget] = useState<Target | null>(null)
  const [floorCleared, setFloorCleared] = useState<number | null>(null)
  const [selectedDay, setSelectedDay] = useState<string>(todayISO())
  // Later tier overlays: All-Out Attack (once per day) and New Game+.
  const [allOutAttack, setAllOutAttack] = useState<{
    gains: Partial<Record<StatKey, number>>
    yen: number
    tasks: Task[]
  } | null>(null)
  const [aoaShownDates, setAoaShownDates] = useState<string[]>([])
  const [newSeason, setNewSeason] = useState<number | null>(null)

  // Overlays: Escape closes the topmost one, and focus moves to its
  // primary button when it opens. (Onboarding is excluded: it needs a
  // choice, not a dismissal.)
  const overlayOpen =
    showWhatsNew ||
    rankUps.length > 0 ||
    confidantRankUp !== null ||
    gateBlocked !== null ||
    clearedTarget !== null ||
    floorCleared !== null ||
    allOutAttack !== null ||
    newSeason !== null ||
    confirmDelete !== null ||
    accountPrompt !== null ||
    showSettings

  useEffect(() => {
    if (!overlayOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTopOverlay()
    }
    document.addEventListener('keydown', onKey)
    const btn = document.querySelector('.overlay .btn-primary') as HTMLElement | null
    btn?.focus()
    return () => document.removeEventListener('keydown', onKey)
    // closeTopOverlay is defined below; it only closes overlays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlayOpen])

  function closeTopOverlay() {
    if (showWhatsNew) return dismissWhatsNew()
    if (showSettings) return setShowSettings(false)
    if (accountPrompt) return setAccountPrompt(null)
    if (newSeason !== null) return setNewSeason(null)
    if (allOutAttack) return setAllOutAttack(null)
    if (floorCleared !== null) return setFloorCleared(null)
    if (clearedTarget) return setClearedTarget(null)
    if (gateBlocked) return setGateBlocked(null)
    if (confidantRankUp) return setConfidantRankUp(null)
    if (rankUps.length > 0) return setRankUps([])
    if (confirmDelete) return setConfirmDelete(null)
  }

  // Persist locally on every change. Push only after sign-in reconciliation.
  // The push result is recorded — the badge shows it, it is not ignored.
  useEffect(() => {
    saveLocal(state)
    if (pushEnabled) {
      void pushToApi(state).then((ok) => setLastPushOk(ok))
    }
  }, [state, pushEnabled])

  // Health, then session. Signed out stays on localStorage and does not upload.
  // A newer boot or a sign-out invalidates an in-flight reconciliation.
  async function reconcileAccount() {
    const epoch = ++bootEpoch.current
    const stale = () => bootEpoch.current !== epoch
    const status = await checkApi()
    if (stale()) return
    if (status !== 'synced') {
      setApiUp(false)
      setSync(status)
      setSession(null)
      setPushEnabled(false)
      pushEnabledRef.current = false
      return
    }
    setApiUp(true)
    const [who, config] = await Promise.all([fetchSession(), fetchAuthConfig()])
    if (stale()) return
    setMagicLinkOn(config.magicLink)
    setGoogleOn(config.google)
    setSession(who)
    if (!who) {
      setSync('local')
      setPushEnabled(false)
      pushEnabledRef.current = false
      return
    }
    const remote = await pullFromApi()
    if (stale()) return
    const local = stateRef.current
    if (remote.kind === 'unavailable') {
      setSync('offline')
      setPushEnabled(false)
      pushEnabledRef.current = false
      return
    }
    if (remote.kind === 'ok') {
      if (hasUserData(local) && !sameState(local, remote.state)) {
        pendingRemote.current = remote.state
        setAccountPrompt('conflict')
        setSync('synced')
        setPushEnabled(false)
        pushEnabledRef.current = false
        return
      }
      setState(ensureFullTimeShifts(normalizeState(remote.state), todayISO()))
      setPushEnabled(true)
      pushEnabledRef.current = true
      setSync('synced')
      return
    }
    if (hasUserData(local)) {
      setAccountPrompt('upload')
      setSync('synced')
      setPushEnabled(false)
      pushEnabledRef.current = false
      return
    }
    setPushEnabled(true)
    pushEnabledRef.current = true
    setSync('synced')
  }

  // Coming back to the tab retries a failed push; it does not overwrite state.
  useEffect(() => {
    let cancelled = false
    void reconcileAccount()
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void (async () => {
        const status = await checkApi()
        if (cancelled) return
        if (status !== 'synced') {
          setApiUp(false)
          setSync(status)
          return
        }
        setApiUp(true)
        if (!pushEnabledRef.current) return
        setSync('synced')
        if (lastPushOkRef.current === false) {
          const ok = await pushToApi(stateRef.current)
          if (!cancelled) setLastPushOk(ok)
        }
      })()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      bootEpoch.current += 1
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  /** Manual sync retry, from the badge or the offline notice. */
  async function retrySync() {
    const status = await checkApi()
    if (status !== 'synced') {
      setApiUp(false)
      setSync(status === 'local' ? 'local' : 'offline')
      pushToast('Still offline — saved on this device')
      return
    }
    setApiUp(true)
    if (!session) {
      setSync('local')
      pushToast('Server is back. Sign in to save to an account.')
      return
    }
    if (!pushEnabled) {
      await reconcileAccount()
      return
    }
    const ok = await pushToApi(stateRef.current)
    setLastPushOk(ok)
    setSync('synced')
    pushToast(ok ? 'Synced' : 'Still offline — saved on this device')
  }

  /** Onboarding choices. The life stage is saved either way; the sample
   *  day is seeded to match it. */
  function dismissOnboarding(lifeStage: LifeStage) {
    setState((s) => ({ ...s, lifeStage, workdays: normalizeWorkdays(s.workdays) }))
    markOnboarded()
    // New users get onboarding, not the what's-new celebration.
    saveSeenVersion()
    setShowOnboarding(false)
  }

  function handleSampleDay(lifeStage: LifeStage) {
    const sample = sampleDay(today, lifeStage)
    setState((s) => ({
      ...s,
      lifeStage,
      workdays: normalizeWorkdays(s.workdays),
      tasks: [...s.tasks, ...sample.tasks],
      confidants: [...s.confidants, ...sample.confidants],
    }))
    markOnboarded()
    saveSeenVersion()
    setShowOnboarding(false)
    pushToast('Sample day added — delete anything you don’t want')
  }

  function setLifeStage(lifeStage: LifeStage) {
    setState((s) => ({ ...s, lifeStage }))
    pushToast(`Life stage set to ${LIFE_STAGES.find((x) => x.key === lifeStage)?.label}`)
  }

  function toggleWorkday(day: number) {
    setState((s) => {
      const current = normalizeWorkdays(s.workdays)
      return {
        ...s,
        workdays: current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort(),
      }
    })
  }

  function addTemplate(template: AdultTemplate) {
    if (state.tasks.some((t) => !t.done && t.title === template.title)) {
      pushToast(`“${template.title}” is already an open request`)
      return
    }
    addTask(taskInputFromTemplate(template), `${template.title} added to Mementos`)
  }

  const today = todayISO()
  const tomorrow = addDaysISO(today, 1)
  const weekStart = weekStartISO(today)
  const todaysTasks = state.tasks.filter((t) => (!t.done || t.doneDate === today) && !isFutureAutoShift(t, today))
  const todaysLog = state.days[today] ?? { date: today, slots: {}, completed: [] }
  const weather = todaysLog.weather ?? 'sunny'
  const tomorrowLog = state.days[tomorrow] ?? { date: tomorrow, slots: {}, completed: [] }
  const weeklyRecurring = weeklyRecurringCompletions(state.days, state.tasks, weekStart)
  const floorsThisWeek = floorsCleared(weeklyRecurring)

  function applyXpGains(gains: Partial<Record<StatKey, number>>) {
    const ups = rankUpsFromXp(state.xp, gains)
    const nextXp = { ...state.xp }
    for (const [k, v] of Object.entries(gains)) nextXp[k as StatKey] += v ?? 0
    return { nextXp, ups }
  }

  /** XP gained between two XP snapshots, per stat (only positive gains). */
  function xpDiff(after: Record<StatKey, number>, before: Record<StatKey, number>) {
    const out: Partial<Record<StatKey, number>> = {}
    for (const key of STATS.map((s) => s.key)) {
      const diff = after[key] - before[key]
      if (diff > 0) out[key] = diff
    }
    return out
  }

  function completeTask(task: Task) {
    if (task.done) return
    if (isOutdoorBlocked(task, weather)) return // UI also disables the button.
    const confidant = state.confidants.find((c) => c.id === task.confidantId)
    const gains = taskXp(task, { weather, confidant })
    const { nextXp, ups } = applyXpGains(gains)

    let nextConfidants = state.confidants
    let rankedConfidant: Confidant | null = null
    let blocked: { name: string; gate: StatGate } | null = null
    const points = confidantPointsFor(task, confidant)
    if (confidant && points > 0) {
      const statRanks = Object.fromEntries(
        STATS.map((s) => [s.key, statRank(nextXp[s.key])]),
      ) as Record<StatKey, number>
      nextConfidants = state.confidants.map((c) => {
        if (c.id !== confidant.id) return c
        const res = applyConfidantPointsWithGates(c, points, statRanks)
        if (res.rankedUp) rankedConfidant = res.confidant
        if (res.blockedByGate) blocked = { name: c.name, gate: res.blockedByGate }
        return { ...res.confidant, lastSeenDate: today }
      })
    }

    const log = {
      ...todaysLog,
      completed: [...new Set([...todaysLog.completed, task.id])],
    }
    const nextDays = { ...state.days, [today]: log }

    // Mementos depths: every 5 recurring completions in a week clears a
    // floor and grants +2 Proficiency XP, once per floor.
    let finalXp = nextXp
    let finalFloors = state.mementosFloors
    let finalFloorPaid = state.floorPaid
    let floorJustCleared: number | null = null
    if (task.recurring && task.recurring !== 'none') {
      const cleared = floorsCleared(weeklyRecurringCompletions(nextDays, state.tasks, weekStart))
      const paid = state.floorPaid[weekStart] ?? 0
      if (cleared > paid) {
        const bonus = (cleared - paid) * FLOOR_BONUS_XP
        finalXp = { ...nextXp, proficiency: nextXp.proficiency + bonus }
        finalFloors = state.mementosFloors + (cleared - paid)
        finalFloorPaid = { ...state.floorPaid, [weekStart]: cleared }
        floorJustCleared = cleared
      }
    }

    // Job shifts pay into their currency's balance (yen unless the job
    // says otherwise). Balances are never converted or summed together.
    const payEarned = task.yen ?? 0
    const payCurrency = task.currency ?? 'JPY'

    // All-Out Attack: all three slots filled and completed today. Show
    // the celebration once per day — a party, not a mechanic.
    let aoa: { gains: Partial<Record<StatKey, number>>; yen: number; tasks: Task[] } | null = null
    if (isAllOutAttack(log) && !aoaShownDates.includes(today)) {
      // log.completed already includes this task, so the day's tasks are
      // exactly the tasks in the log.
      const tasksDone = state.tasks.filter((t) => log.completed.includes(t.id))
      const yenToday = tasksDone.filter((t) => (t.currency ?? 'JPY') === 'JPY').reduce((sum, t) => sum + (t.yen ?? 0), 0)
      aoa = { gains: xpDiff(finalXp, state.xp), yen: yenToday, tasks: tasksDone }
    }

    setState((s) => {
      let moments = s.moments ?? []
      if (rankedConfidant) moments = withMoment({ ...s, moments }, 'confidant-rank-up', today)
      if (aoa) moments = withMoment({ ...s, moments }, 'all-out-attack', today)
      return {
      ...s,
      moments,
      tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, done: true, doneDate: today } : t)),
      xp: finalXp,
      confidants: nextConfidants,
      days: nextDays,
      mementosFloors: finalFloors,
      floorPaid: finalFloorPaid,
      ...creditPay(s, payEarned, payCurrency),
      }
    })
    if (ups.length > 0) setRankUps(ups)
    if (rankedConfidant) {
      setConfidantRankUp(rankedConfidant)
      setMemoryText('')
    }
    if (blocked) setGateBlocked(blocked)
    if (floorJustCleared !== null) setFloorCleared(floorJustCleared)
    if (aoa) {
      setAllOutAttack(aoa)
      setAoaShownDates((d) => [...d, today])
    }
    // Show the XP gain in the moment — it used to happen silently.
    const xpText = Object.entries(gains)
      .map(([k, v]) => `+${v} ${statLabel(k as StatKey)} XP`)
      .join(' · ')
    const payText = payEarned > 0 ? `+${formatMoney(payEarned, payCurrency, state.presets)}` : ''
    if (xpText || payText) pushToast([xpText, payText].filter(Boolean).join(' · '))
    // Sounds: the completion chime first, then the fanfare if anything
    // ranked up, the slam if the day is an All-Out Attack, or a low buzz
    // if a Confidant is gate-blocked. One sting per moment — restrained.
    playSound('complete')
    if (ups.length > 0 || rankedConfidant || floorJustCleared !== null) playSound('rankUp', 0.2)
    if (blocked) playSound('error', 0.2)
    if (aoa) playSound('allOutAttack', 0.45)
  }

  function addTask(
    input: {
      title: string
      stats: StatKey[]
      confidantId?: string
      difficulty: Difficulty
      slot?: Slot
      freeAction?: boolean
      setting?: TaskSetting
      recurring?: Recurrence
      fusedFrom?: string[]
      jobId?: string
      yen?: number
      currency?: string
      location?: string
    },
    toastOverride?: string | null,
  ) {
    const task: Task = { id: uid(), done: false, date: today, ...input }
    if (toastOverride === undefined) {
      pushToast(
        task.slot
          ? `Added to ${slotLabel(task.slot, state.lifeStage)}`
          : task.freeAction
            ? 'Free action added — it uses no slot'
            : 'Added to Mementos',
      )
    } else if (toastOverride) {
      pushToast(toastOverride)
    }
    setState((s) => {
      const days = { ...s.days }
      if (input.slot) {
        const log = days[today] ?? { date: today, slots: {}, completed: [] }
        days[today] = { ...log, slots: { ...log.slots, [input.slot]: task.id } }
      }
      return { ...s, tasks: [...s.tasks, task], days }
    })
    setLastAddedTaskId(task.id)
  }

  /** Add a job (part-time, or full-time with auto-created shifts).
   *  A workplace/role typed via "Add new…" is saved into the presets. */
  function addJob(input: {
    title: string
    role: string
    workplace: string
    kind: JobKind
    currency: string
    yenPerShift: number
    stats: StatKey[]
    workdays?: number[]
    slot?: Slot
  }) {
    const job: Job = { id: uid(), createdAt: new Date().toISOString(), exceptions: [], ...input }
    setState((s) => {
      const presets = normalizePresets(s.presets)
      const next: AppState = {
        ...s,
        jobs: [...(s.jobs ?? []), job],
        presets: {
          ...presets,
          workplaces: addPresetValue(presets.workplaces, input.workplace),
          roles: addPresetValue(presets.roles, input.role),
        },
      }
      return ensureFullTimeShifts(next, today)
    })
    pushToast(
      input.kind === 'full-time'
        ? 'Full-time work added — workdays are on your calendar'
        : state.lifeStage === 'nine-to-five'
          ? 'Work added — log a workday from Today'
          : 'Job added — schedule a shift from Today',
    )
  }

  function updatePresets(presets: Presets) {
    setState((s) => ({ ...s, presets: normalizePresets(presets) }))
  }

  /** Mark one date on a full-time job as annual leave / a half day
   *  (or clear it with null). Completed shifts are never touched. */
  function setJobException(jobId: string, date: string, exception: Omit<JobException, 'id' | 'date'> | null) {
    setState((s) => {
      const next: AppState = {
        ...s,
        jobs: (s.jobs ?? []).map((j) => {
          if (j.id !== jobId) return j
          const kept = (j.exceptions ?? []).filter((e) => e.date !== date)
          return { ...j, exceptions: exception ? [...kept, { id: uid(), date, ...exception }] : kept }
        }),
      }
      return ensureFullTimeShifts(next, today)
    })
    pushToast(
      exception === null
        ? 'Exception cleared — normal workday again'
        : exception.kind === 'annual-leave'
          ? `Annual leave booked for ${dayLabel(date)}`
          : `Half day booked for ${dayLabel(date)}`,
    )
  }

  function removeJobException(job: Job, exception: JobException) {
    setJobException(job.id, exception.date, null)
    pushToast('Exception removed', {
      actionLabel: 'Undo',
      durationMs: 5000,
      onAction: () =>
        setJobException(job.id, exception.date, { kind: exception.kind, half: exception.half }),
    })
  }

  /** Later tier: schedule one shift of a job into a time slot today. The
   *  shift is a normal task (with jobId + yen), so slots, weather and XP
   *  all work exactly as they do for any other task. */
  function scheduleShift(job: Job, slot: Slot) {
    addTask({
      title: state.lifeStage === 'nine-to-five' ? `${job.title} workday` : `${job.title} shift`,
      stats: job.stats,
      difficulty: 'normal',
      slot,
      jobId: job.id,
      yen: job.yenPerShift,
      currency: jobCurrency(job),
    })
  }

  /** Later tier: add a planned big event day. */
  function addEvent(input: { title: string; date: string; note?: string }) {
    const e: PlannedEvent = { id: uid(), createdAt: new Date().toISOString(), ...input }
    setState((s) => ({ ...s, events: [...(s.events ?? []), e].sort((a, b) => a.date.localeCompare(b.date)) }))
    pushToast('Event added to the calendar')
  }

  /** Later tier: add a custom local spot. */
  function addLocation(input: { name: string; icon: string; blurb: string }) {
    const loc: Location = { id: uid(), ...input }
    setState((s) => ({ ...s, locations: [...withDefaultLocations(s.locations), loc] }))
    pushToast('Spot added')
  }

  /** Later tier: summon a routine from the Compendium — a fresh open copy
   *  of a routine you have made before, instead of rebuilding it. */
  function summonRoutine(entry: CompendiumEntry) {
    if (state.tasks.some((t) => !t.done && t.title === entry.title)) {
      pushToast(`“${entry.title}” is already an open request`)
      return
    }
    addTask(
      {
        title: entry.title,
        stats: entry.stats,
        difficulty: entry.difficulty,
        setting: entry.setting,
        recurring: entry.recurring,
        location: entry.location,
      },
      'Summoned to Mementos',
    )
  }

  /** Later tier: New Game+ — start a new season. Explicit only, never
   *  automatic: +5 XP head start to every stat (never a loss), season
   *  counter goes up, nothing is reset. */
  function startNewSeason() {
    const { xp } = newGamePlusXp(state.xp)
    const nextSeason = (state.seasonsCompleted ?? 0) + 1
    setState((s) => ({
      ...s,
      xp,
      seasonsCompleted: nextSeason,
      lastSeasonStart: today,
    }))
    setNewSeason(nextSeason)
    playSound('rankUp')
  }

  function addConfidant(input: { name: string; arcana: string; colour: string; note: string; gates?: StatGate[] }) {
    const c: Confidant = { id: uid(), rank: 1, points: 0, memories: [], gates: input.gates ?? [], ...input }
    setState((s) => ({ ...s, confidants: [...s.confidants, c] }))
    pushToast(`${c.name} joined your crew`)
  }

  function saveMemory(confidantId: string, text: string) {
    const trimmed = text.trim()
    if (!trimmed) return
    setState((s) => ({
      ...s,
      confidants: s.confidants.map((c) =>
        c.id === confidantId ? { ...c, memories: [...(c.memories ?? []), trimmed] } : c,
      ),
    }))
  }

  function setWeather(date: string, w: Weather) {
    setState((s) => {
      const log = s.days[date] ?? { date, slots: {}, completed: [] }
      return { ...s, days: { ...s.days, [date]: { ...log, weather: w } } }
    })
  }

  function addDeadline(input: { title: string; date: string; note?: string }) {
    const d: Deadline = { id: uid(), ...input }
    setState((s) => ({ ...s, deadlines: [...s.deadlines, d].sort((a, b) => a.date.localeCompare(b.date)) }))
    pushToast('Deadline added')
  }

  function planTomorrow(slot: Slot, taskId: string) {
    setState((s) => {
      const log = s.days[tomorrow] ?? { date: tomorrow, slots: {}, completed: [] }
      const slots = { ...log.slots }
      if (taskId) {
        // One task, one slot: pull it out of any other slot first, so a
        // request can never be double-booked for tomorrow.
        for (const k of Object.keys(slots) as Slot[]) {
          if (k !== slot && slots[k] === taskId) delete slots[k]
        }
        slots[slot] = taskId
      } else delete slots[slot]
      return { ...s, days: { ...s.days, [tomorrow]: { ...log, slots } } }
    })
  }

  function addTarget(input: { title: string; date: string; rewardStat: StatKey; steps: string[] }) {
    const target: Target = {
      id: uid(),
      title: input.title,
      date: input.date,
      rewardStat: input.rewardStat,
      status: 'active',
      createdAt: new Date().toISOString(),
    }
    const steps: TargetStep[] = input.steps.map((title) => ({ id: uid(), targetId: target.id, title, done: false }))
    setState((s) => ({
      ...s,
      targets: [...s.targets, target],
      targetSteps: [...s.targetSteps, ...steps],
      moments: withMoment(s, 'calling-card-sent', today),
    }))
    pushToast('Calling Card sent — Palace awaits')
  }

  function toggleTargetStep(step: TargetStep) {
    const nextSteps = state.targetSteps.map((s) =>
      s.id === step.id ? { ...s, done: !s.done, doneDate: !s.done ? today : undefined } : s,
    )
    const target = state.targets.find((t) => t.id === step.targetId)
    const targetSteps = nextSteps.filter((s) => s.targetId === step.targetId)
    let nextTargets = state.targets
    let cleared: Target | null = null
    let nextXp = state.xp
    if (target && target.status === 'active' && targetIsComplete(targetSteps)) {
      nextTargets = state.targets.map((t) =>
        t.id === target.id ? { ...t, status: 'cleared', clearedDate: today } : t,
      )
      nextXp = { ...state.xp, [target.rewardStat]: state.xp[target.rewardStat] + TARGET_CLEAR_XP }
      cleared = { ...target, status: 'cleared', clearedDate: today }
    }
    setState((s) => ({ ...s, targetSteps: nextSteps, targets: nextTargets, xp: nextXp }))
    if (cleared) {
      setClearedTarget(cleared)
      playSound('callingCard')
    }
  }

  function addDowntime(input: { title: string; kind: DowntimeKind; stat: StatKey }) {
    const item: DowntimeItem = { id: uid(), done: false, ...input }
    setState((s) => ({ ...s, downtime: [...s.downtime, item] }))
    pushToast('Added to Downtime')
  }

  function completeDowntime(item: DowntimeItem) {
    if (item.done) return
    const gains: Partial<Record<StatKey, number>> = { [item.stat]: 1 }
    const { nextXp, ups } = applyXpGains(gains)
    setState((s) => ({
      ...s,
      xp: nextXp,
      downtime: s.downtime.map((d) => (d.id === item.id ? { ...d, done: true, doneDate: today } : d)),
    }))
    if (ups.length > 0) setRankUps(ups)
    if (ups.length > 0) setRankUps(ups)
    pushToast(`+1 ${statLabel(item.stat)} XP`)
    playSound('complete')
    if (ups.length > 0) playSound('rankUp', 0.2)
  }

  function uncompleteTask(task: Task) {
    // Undo is deliberately simple: it removes the completion, but does not
    // claw back XP — real life does not take back a workout. The plan says
    // missed days are not a failure state, and neither is an undo.
    setState((s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, done: false, doneDate: undefined } : t)),
      days: {
        ...s.days,
        [today]: { ...todaysLog, completed: todaysLog.completed.filter((id) => id !== task.id) },
      },
    }))
    playSound('back')
  }

  async function submitMagicLink(event: { preventDefault(): void }) {
    event.preventDefault()
    const email = signInEmail.trim()
    if (!email || signInBusy) return
    setSignInBusy(true)
    setSignInNote('')
    const ok = await requestMagicLink(email)
    setSignInBusy(false)
    setSignInNote(ok ? 'Check your email for a sign-in link.' : 'Could not send the sign-in email.')
  }

  async function signOut() {
    bootEpoch.current += 1
    pushEnabledRef.current = false
    setPushEnabled(false)
    setAccountPrompt(null)
    setSession(null)
    setLastPushOk(null)
    setSync('local')
    setSignInNote('')
    setReminderLoad('signed-out')
    setReminderSettings(null)
    setReminderChoices({})
    setReminderDueDates({})
    await signOutAccount()
  }

  // --- Email reminders -------------------------------------------------
  // Choices and settings are server-side only (see AGENTS.md). Every
  // failure is surfaced; a choice is only shown once the API confirms it.
  async function loadReminders() {
    setReminderLoad('loading')
    const [settingsRes, itemsRes] = await Promise.all([fetchNotificationSettings(), fetchReminders()])
    if (settingsRes.kind === 'unauthorized' || itemsRes.kind === 'unauthorized') {
      setReminderLoad('signed-out')
      setReminderSettings(null)
      return
    }
    if (settingsRes.kind !== 'ok' || itemsRes.kind !== 'ok') {
      setReminderLoad('error')
      return
    }
    setReminderSettings(settingsRes.value)
    setReminderChoices(itemsRes.value.choices)
    setReminderDueDates(itemsRes.value.dueDates)
    setReminderLoad('ready')
  }

  const sessionId = session?.id ?? null
  useEffect(() => {
    if (!sessionId) {
      // Session is external state (cookie); clearing reminder state when
      // it goes away is synchronising with that system.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReminderLoad('signed-out')
      setReminderSettings(null)
      setReminderChoices({})
      setReminderDueDates({})
      return
    }
    void loadReminders()
    // loadReminders only reads the session cookie, not component state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  /** The reminder routes validate the item against the server-side
   *  state, so push first — a just-added task must exist there. */
  async function pushStateForReminders(): Promise<boolean> {
    if (!pushEnabledRef.current) return false
    const ok = await pushToApi(stateRef.current)
    setLastPushOk(ok)
    return ok
  }

  async function changeReminder(kind: ReminderKind, id: string, choice: ReminderChoice) {
    const key = reminderKey(kind, id)
    if (!session) {
      pushToast('Reminders need an account — sign in first')
      return
    }
    if (accountPrompt) {
      pushToast('Finish account sync first, then set reminders')
      return
    }
    setReminderBusyKey(key)
    const pushed = await pushStateForReminders()
    if (!pushed) {
      setReminderBusyKey(null)
      pushToast('Could not sync this item yet — reminder not saved')
      return
    }
    const res = await setItemReminder(kind, id, choice)
    setReminderBusyKey(null)
    if (res.kind === 'ok') {
      setReminderChoices((c) => ({ ...c, [key]: res.value }))
      pushToast(reminderSavedLabel(res.value))
      // Due day may have moved with the push; refresh the truth quietly.
      const items = await fetchReminders()
      if (items.kind === 'ok') {
        setReminderChoices(items.value.choices)
        setReminderDueDates(items.value.dueDates)
      }
      return
    }
    if (res.kind === 'unauthorized') {
      setReminderLoad('signed-out')
      pushToast('Signed out — reminder not saved')
      return
    }
    pushToast(
      res.status === 404
        ? 'That item is not in your account yet — reminder not saved'
        : 'Could not save that reminder — try again',
    )
  }

  async function saveReminderSettings(
    patch: Parameters<typeof updateNotificationSettings>[0],
    successMessage: string,
  ): Promise<boolean> {
    if (!session) {
      pushToast('Reminders need an account — sign in first')
      return false
    }
    setReminderSettingsBusy(true)
    const res = await updateNotificationSettings(patch)
    setReminderSettingsBusy(false)
    if (res.kind === 'ok') {
      setReminderSettings(res.value)
      setReminderLoad('ready')
      pushToast(successMessage)
      return true
    }
    if (res.kind === 'unauthorized') {
      setReminderLoad('signed-out')
      pushToast('Signed out — reminder settings not saved')
      return false
    }
    pushToast(
      res.status === 400
        ? 'Check the email, timezone and times — settings not saved'
        : 'Could not save reminder settings — try again',
    )
    return false
  }

  function toggleEmailReminders(on: boolean) {
    // Contract: the client sends its detected timezone on first save, or
    // the cron skips everyone but the owner.
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
    void saveReminderSettings(
      { emailEnabled: on, ...(reminderSettings?.timezone ? {} : { timezone: detected }) },
      on ? 'Email reminders on' : 'Email reminders off',
    )
  }

  async function sendTest() {
    if (!session) {
      pushToast('Reminders need an account — sign in first')
      return
    }
    const task = stateRef.current.tasks.find((t) => !t.done)
    const deadline = stateRef.current.deadlines[0]
    const item = task
      ? { kind: 'task' as const, id: task.id, title: task.title }
      : deadline
        ? { kind: 'deadline' as const, id: deadline.id, title: deadline.title }
        : null
    if (!item) {
      pushToast('Add a task or deadline first — the test uses a real item')
      return
    }
    if (accountPrompt) {
      pushToast('Finish account sync first, then send a test')
      return
    }
    setReminderSettingsBusy(true)
    const pushed = await pushStateForReminders()
    if (!pushed) {
      setReminderSettingsBusy(false)
      pushToast('Could not sync yet — test not sent')
      return
    }
    const res = await sendTestReminder(item.kind, item.id)
    setReminderSettingsBusy(false)
    if (res.kind === 'ok') {
      pushToast(`Test reminder sent to ${reminderSettings?.accountEmail ?? session.email}`)
      return
    }
    if (res.kind === 'unauthorized') {
      setReminderLoad('signed-out')
      pushToast('Signed out — test not sent')
      return
    }
    pushToast(
      res.status === 429
        ? 'Wait a minute before another test'
        : res.status === 404
          ? 'That item is not in your account yet — test not sent'
          : res.status === 503
            ? 'Email is not configured on the server — test not sent'
            : 'Test reminder failed — try again',
    )
  }

  const reminderUi: ReminderUi = {
    loadState: reminderLoad,
    settings: reminderSettings,
    choices: reminderChoices,
    dueDates: reminderDueDates,
    busyKey: reminderBusyKey,
    onChange: (kind, id, choice) => void changeReminder(kind, id, choice),
  }

  // --- Deletes: two taps (delete button, then confirm), never silent.
  // Deleting never claws back XP or yen — see logic.ts.
  function askDelete(title: string, message: string, onConfirm: () => void) {
    setConfirmDelete({ title, message, onConfirm })
  }

  function deleteTask(id: string, title: string) {
    // Capture what the delete will remove *before* the confirm — the
    // overlay blocks everything else, so the capture stays true.
    const capture = captureTaskDelete(state, id)
    if (!capture) return
    askDelete('Delete this request?', `“${title}” will be gone. Any XP it already earned stays.`, () => {
      setState((s) => deleteTaskFromState(s, id))
      pushToast('Request deleted', {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => {
          setState((s) => restoreTaskFromState(s, capture))
          pushToast('Request restored')
        },
      })
    })
  }

  function deleteConfidant(id: string, name: string) {
    const capture = captureConfidantDelete(state, id)
    if (!capture) return
    askDelete('Delete this Confidant?', `${name} leaves your crew. Tasks tagged with them stay, untagged.`, () => {
      setState((s) => deleteConfidantFromState(s, id))
      pushToast(`${name} removed`, {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => {
          setState((s) => restoreConfidantFromState(s, capture))
          pushToast(`${name} is back in your crew`)
        },
      })
    })
  }

  function deleteDeadline(id: string, title: string) {
    const deadline = state.deadlines.find((d) => d.id === id)
    if (!deadline) return
    askDelete('Delete this deadline?', `“${title}” will be gone.`, () => {
      setState((s) => deleteDeadlineFromState(s, id))
      pushToast('Deadline deleted', {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => {
          setState((s) => restoreDeadlineFromState(s, deadline))
          pushToast('Deadline restored')
        },
      })
    })
  }

  function deleteEvent(id: string, title: string) {
    askDelete('Delete this event?', `“${title}” will be gone from the calendar.`, () => {
      setState((s) => deleteEventFromState(s, id))
      pushToast('Event deleted')
    })
  }

  function deleteDowntime(id: string, title: string) {
    askDelete('Delete this Downtime item?', `“${title}” will be gone.`, () => {
      setState((s) => deleteDowntimeFromState(s, id))
      pushToast('Downtime item deleted')
    })
  }

  function deleteJob(id: string, title: string) {
    const nineToFive = state.lifeStage === 'nine-to-five'
    askDelete(
      nineToFive ? 'Delete this work?' : 'Delete this job?',
      nineToFive
        ? `“${title}” goes, along with any workdays not yet logged. Completed workdays stay in your history, and their pay stays earned.`
        : `“${title}” goes, along with any shifts not yet worked. Completed shifts stay in your history, and their yen stays earned.`,
      () => {
        setState((s) => deleteJobFromState(s, id))
        pushToast(nineToFive ? 'Work deleted' : 'Job deleted')
      },
    )
  }

  function deleteTarget(id: string, title: string) {
    const capture = captureTargetDelete(state, id)
    if (!capture) return
    askDelete('Abandon this Calling Card?', `“${title}” and its steps will be gone.`, () => {
      setState((s) => deleteTargetFromState(s, id))
      pushToast('Calling Card abandoned', {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => {
          setState((s) => restoreTargetFromState(s, capture))
          pushToast('Calling Card restored')
        },
      })
    })
  }

  // Calling Card image export (src/lib/calling-card.ts): rendered on a
  // canvas in the active theme, handed to the OS share sheet or saved
  // as a PNG. Generated on-device; nothing is uploaded.
  async function shareTarget(target: Target) {
    const steps = state.targetSteps.filter((s) => s.targetId === target.id)
    const result = await shareCallingCard(
      {
        title: target.title,
        status: target.status,
        date: target.date,
        clearedDate: target.clearedDate,
        createdAt: target.createdAt,
        rewardStatLabel: statLabel(target.rewardStat),
        stepsDone: steps.filter((s) => s.done).length,
        stepsTotal: steps.length,
      },
      themeId,
    )
    if (result === 'shared') pushToast('Calling Card shared')
    else if (result === 'downloaded') pushToast('Calling Card image saved')
    else if (result === 'failed') pushToast('That card could not be made into an image here')
    // 'cancelled' is the user closing the share sheet — no toast.
  }

  function deleteLocation(id: string, name: string) {
    askDelete('Delete this spot?', `“${name}” will be gone. Tasks tagged with it stay, untagged.`, () => {
      setState((s) => deleteLocationFromState(s, id))
      pushToast('Spot deleted')
    })
  }

  /** Mark a Confidant as seen today — the dimming is about real life, not
   *  about tasks, so seeing them counts even without a tagged task. */
  function markSeen(confidantId: string) {
    setState((s) => ({
      ...s,
      confidants: s.confidants.map((c) => (c.id === confidantId ? { ...c, lastSeenDate: today } : c)),
    }))
    pushToast('Noted — good to see them')
  }

  /** Slot an open request from Mementos into today's first free slot. */
  function slotTask(task: Task) {
    const free = SLOTS.find((s) => !todaysLog.slots[s.key])
    if (!free) {
      pushToast('All 3 slots are full today')
      return
    }
    setState((s) => {
      const log = s.days[today] ?? { date: today, slots: {}, completed: [] }
      return {
        ...s,
        tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, slot: free.key } : t)),
        days: { ...s.days, [today]: { ...log, slots: { ...log.slots, [free.key]: task.id } } },
      }
    })
    pushToast(`Slotted into ${slotLabel(free.key, state.lifeStage)}`)
  }

  /** Fill my day: slot open requests into today's empty slots — soonest
   *  first, stats spread out, nothing overwritten, nothing gate-blocked
   *  (see fillMyDay in logic.ts). One tap, one toast saying what filled. */
  function fillMyDay() {
    const result = computeFillMyDay(state, today, weather, { lifeStage: state.lifeStage, workdays: state.workdays })
    if (result.filled.length === 0) {
      const anyEmpty = SLOTS.some((s) => !todaysLog.slots[s.key])
      pushToast(anyEmpty ? 'Nothing to fill with — no open requests fit today' : 'All 3 slots are full today')
      return
    }
    setState((s) => {
      const log = s.days[today] ?? { date: today, slots: {}, completed: [] }
      const days = { ...s.days, [today]: { ...log, slots: { ...log.slots, ...result.slots } } }
      const tasks = s.tasks.map((t) => {
        const entry = Object.entries(result.slots).find(([, id]) => id === t.id)
        return entry ? { ...t, slot: entry[0] as Slot } : t
      })
      return { ...s, tasks, days }
    })
    const labels = result.filled.map((k) => slotLabel(k, state.lifeStage)).join(' + ')
    pushToast(`Filled ${labels}`)
    playSound('menuBlip')
  }

  /** Jump to a deadline in the Calendar — the countdown chips on Today
   *  land on the deadline's day, with the calendar showing it. */
  function goToDeadline(date: string) {
    setSelectedDay(date)
    requestTab('calendar')
  }

  /** Per-slot add: open the form with that slot pre-selected and scroll
   *  to it. Same from Hideout, with a Confidant pre-selected instead. */
  function openTaskForm(preset: { slot?: Slot; confidantId?: string }) {
    setTaskFormPreset(preset)
    setTaskFormKey((k) => k + 1)
    if (tab !== 'today') requestTab('today', { keepPreset: true })
    window.setTimeout(() => {
      document.getElementById('add-task-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      const first = document.querySelector('#add-task-form input') as HTMLElement | null
      first?.focus()
    }, 650)
  }

  /** Import a previously exported JSON file. Validated before anything
   *  is replaced, and confirmed — this overwrites the current data. */
  function handleImport(file: File) {
    file
      .text()
      .then((text) => {
        let parsed: unknown
        try {
          parsed = JSON.parse(text)
        } catch {
          pushToast('That file isn’t valid JSON')
          return
        }
        const imported = validateImport(parsed)
        if (!imported) {
          pushToast('That file doesn’t look like Take Your Day data')
          return
        }
        if (window.confirm('Replace your current data with the imported file? This can’t be undone.')) {
          setState(ensureFullTimeShifts(imported, todayISO()))
          pushToast('Data imported')
        }
      })
      .catch(() => pushToast('Couldn’t read that file'))
  }

  function doExport() {
    const blob = new Blob([exportJSON(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `take-your-day-${today}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const clearedToday = SLOTS.filter((s) => {
    const id = todaysLog.slots[s.key]
    return id && todaysLog.completed.includes(id)
  }).length

  const tabs: { key: Tab; label: string; icon: PersonaIconName }[] = [
    { key: 'today', label: 'Today', icon: 'today' },
    { key: 'mementos', label: 'Mementos', icon: 'mementos' },
    { key: 'stats', label: 'Stats', icon: 'stats' },
    { key: 'confidants', label: 'Confidants', icon: 'confidants' },
    { key: 'calendar', label: 'Calendar', icon: 'calendar' },
    { key: 'velvet', label: 'Velvet', icon: 'velvet' },
    { key: 'hideout', label: 'Hideout', icon: 'hideout' },
  ]
  const tickerSeason = SEASON_INFO[seasonForDate(today)]

  return (
    <div className="phone">
      <NoiseTexture />
      <ClickSpark />
      {seasonalEvent && <SeasonalDecor event={seasonalEvent} themeId={themeId} />}
      <header className="app-header">
        {themeId === 'persona-3' ? (
          <svg className="moon-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <path
              d="M33.5 5.5a19 19 0 1 0 9 27.5A15.5 15.5 0 0 1 33.5 5.5Z"
              fill="currentColor"
            />
            <circle cx="38" cy="10" r="2.2" fill="currentColor" opacity="0.75" />
            <circle cx="43" cy="18" r="1.4" fill="currentColor" opacity="0.55" />
          </svg>
        ) : themeId === 'persona-4' ? (
          <svg className="tv-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <path d="M24 13 12 3M24 13 36 3" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <circle cx="12" cy="3" r="2.4" fill="currentColor" />
            <circle cx="36" cy="3" r="2.4" fill="currentColor" />
            <rect x="4" y="13" width="40" height="30" rx="7" fill="currentColor" />
            <rect x="9" y="18" width="30" height="20" rx="4" fill="#ffd60a" />
            <path d="M21 23.5v9l8-4.5Z" fill="#141414" />
            <circle cx="14" cy="22" r="1.3" fill="#141414" opacity="0.55" />
            <circle cx="34" cy="33" r="1.3" fill="#141414" opacity="0.55" />
            <circle cx="15" cy="34" r="1" fill="#141414" opacity="0.4" />
          </svg>
        ) : (
          <img className="logo-svg" src="/icons/logo.svg" alt="" aria-hidden="true" />
        )}
        <div>
          <h1>Take Your Day</h1>
          <p className="date-line">
            {dayLabel(today)}
            {themeId === 'persona-3' && (
              <span className="moon-phases" aria-hidden="true">
                ○ ◐ ● ◑ ○
              </span>
            )}
            {themeId === 'persona-4' && (
              <span className="forecast-glyphs" aria-hidden="true">
                ☀ ☁ ☂
              </span>
            )}
          </p>
        </div>
        <button
          className="help-btn"
          onClick={() => setShowOnboarding(true)}
          aria-label="How Take Your Day works"
          title="How Take Your Day works"
        >
          ?
        </button>
        <button
          className="sound-btn"
          onClick={toggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
          title={soundOn ? 'Sound on — tap to mute' : 'Sound off — tap to unmute'}
        >
          <PersonaIcon name={soundOn ? 'volume' : 'volume-x'} size={16} />
          {soundOn ? 'Sound' : 'Muted'}
        </button>
        {session && pushEnabled && lastPushOk === false ? (
          <button
            className="sync-badge sync-push-failed"
            onClick={() => void retrySync()}
            title="The last save didn’t reach the server — tap to retry"
          >
            Saved here — tap to retry sync
          </button>
        ) : (
          <span className={`sync-badge sync-${session && pushEnabled ? 'synced' : sync}`} title="Sync status">
            {session && pushEnabled
              ? 'Synced'
              : sync === 'offline'
                ? 'Local mode — not synced'
                : session
                  ? 'Signed in'
                  : 'Local only'}
          </span>
        )}
      </header>
      <Marquee
        label={`${dayLabel(today)}. ${tickerSeason.label}. Weather ${weather}. Take your day.`}
        items={[
          dayLabel(today),
          tickerSeason.label,
          themeId === 'persona-4' ? `Forecast: ${weather}` : `Weather: ${weather}`,
          state.lifeStage === 'nine-to-five' ? 'Before work · Work + lunch · After work' : 'Morning · Afternoon · Evening',
          ...(seasonalEvent ? [seasonalEvent.tickerLine] : []),
          ...(phantomLine ? [phantomLine] : []),
          'Take your day',
        ]}
      />

      {!session && <p className="notice">Local only, not saved to an account</p>}

      {sync === 'offline' && (
        <p className="notice">
          The server is configured but unreachable right now, so everything is saved on this device only. It will keep
          working — nothing is lost.{' '}
          <button className="btn-ghost btn-inline" onClick={() => void retrySync()}>
            Retry sync
          </button>
        </p>
      )}

      {session && (
        <p className="account-line">
          <span>Signed in as {session.email}</span>
          <button type="button" className="btn-ghost" onClick={() => void signOut()}>
            Sign out
          </button>
        </p>
      )}

      {!session && apiUp && (magicLinkOn || googleOn) && (
        <form className="form-card auth-card" onSubmit={(event) => void submitMagicLink(event)}>
          <h2>Sign in</h2>
          {magicLinkOn && (
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                value={signInEmail}
                onChange={(event) => setSignInEmail(event.target.value)}
                required
              />
            </label>
          )}
          <div className="auth-actions">
            {magicLinkOn && (
              <button type="submit" className="btn-primary" disabled={signInBusy}>
                Email me a sign-in link
              </button>
            )}
            {googleOn && (
              <button
                type="button"
                className="btn-ghost"
                disabled={signInBusy}
                onClick={() => void startGoogleSignIn()}
              >
                Continue with Google
              </button>
            )}
          </div>
          {signInNote && <p className="hint">{signInNote}</p>}
        </form>
      )}

      <main>
        <GiantWord key={displayTab} word={TAB_WORDS[displayTab]} />
        <BlurFade key={displayTab}>
        {displayTab === 'today' && (
          <TodayTab
            state={state}
            tasks={todaysTasks}
            log={todaysLog}
            tomorrowLog={tomorrowLog}
            tomorrow={tomorrow}
            weather={weather}
            cleared={clearedToday}
            onComplete={completeTask}
            onUndo={uncompleteTask}
            onAdd={addTask}
            onWeather={(w) => setWeather(today, w)}
            onPlanTomorrow={planTomorrow}
            onAddJob={addJob}
            onScheduleShift={scheduleShift}
            onSetJobException={setJobException}
            onRemoveJobException={removeJobException}
            onSlotAdd={(slot) => openTaskForm({ slot })}
            onDeleteTask={(t) => deleteTask(t.id, t.title)}
            onDeleteJob={(j) => deleteJob(j.id, j.title)}
            onFillMyDay={fillMyDay}
            onGoToDeadline={goToDeadline}
            taskFormPreset={taskFormPreset}
            taskFormKey={taskFormKey}
            reminders={reminderUi}
            seasonalGreeting={greeting}
            onGoToStats={() => requestTab('stats')}
          />
        )}
        {displayTab === 'mementos' && (
          <MementosTab
            state={state}
            themeId={themeId}
            weeklyRecurring={weeklyRecurring}
            floorsThisWeek={floorsThisWeek}
            onComplete={completeTask}
            onUndo={uncompleteTask}
            onAdd={addTask}
            onAddTarget={addTarget}
            onToggleStep={toggleTargetStep}
            onAddLocation={addLocation}
            onDeleteTask={(t) => deleteTask(t.id, t.title)}
            onDeleteTarget={(t) => deleteTarget(t.id, t.title)}
            onShareTarget={(t) => void shareTarget(t)}
            onDeleteLocation={(l) => deleteLocation(l.id, l.name)}
            onSlotTask={slotTask}
            onAddTemplate={addTemplate}
            taskFormPreset={taskFormPreset}
            taskFormKey={taskFormKey}
            reminders={reminderUi}
          />
        )}
        {displayTab === 'stats' && (
          <StatsTab
            state={state}
            onAddDowntime={addDowntime}
            onCompleteDowntime={completeDowntime}
            onNewSeason={startNewSeason}
            onDeleteDowntime={(d) => deleteDowntime(d.id, d.title)}
          />
        )}
        {displayTab === 'confidants' && (
          <ConfidantsTab
            state={state}
            themeId={themeId}
            today={today}
            onAdd={addConfidant}
            onDelete={(c) => deleteConfidant(c.id, c.name)}
            onSeen={(c) => markSeen(c.id)}
          />
        )}
        {displayTab === 'calendar' && (
          <CalendarTab
            state={state}
            selectedDay={selectedDay}
            onSelect={setSelectedDay}
            onWeather={setWeather}
            onAddDeadline={addDeadline}
            onAddEvent={addEvent}
            onDeleteDeadline={(d) => deleteDeadline(d.id, d.title)}
            onDeleteEvent={(e) => deleteEvent(e.id, e.title)}
            onSetJobException={setJobException}
            onGoToStats={() => requestTab('stats')}
            reminders={reminderUi}
          />
        )}
        {displayTab === 'velvet' && (
          <VelvetTab
            state={state}
            themeId={themeId}
            onFuse={(i) => {
              addTask(i)
              if (i.fusedFrom && i.fusedFrom.length > 0) {
                playSound('fusion')
                setState((s) => ({ ...s, moments: withMoment(s, 'fusion', today) }))
              }
            }}
            onSummon={summonRoutine}
          />
        )}
        {displayTab === 'hideout' && (
          <HideoutTab
            state={state}
            today={today}
            onAddTaskWith={(c) => openTaskForm({ confidantId: c.id })}
            onSeen={(c) => markSeen(c.id)}
          />
        )}
        </BlurFade>
      </main>

      <footer className="app-footer">
        <button className="settings-btn" onClick={() => setShowSettings(true)}>
          <PersonaIcon name="settings" size={18} /> Settings
        </button>
        <p className="version-line">{versionLabel(activeTheme.label)}</p>
      </footer>

      {showOnboarding && (
        <Onboarding
          initialLifeStage={state.lifeStage}
          splashSrc={resolveUiArt('onboarding', themeId)}
          onSampleDay={handleSampleDay}
          onStartEmpty={dismissOnboarding}
        />
      )}

      {showSettings && (
        <SettingsSection
          presets={normalizePresets(state.presets)}
          onPresets={updatePresets}
          lifeStage={state.lifeStage}
          workdays={normalizeWorkdays(state.workdays)}
          onLifeStage={setLifeStage}
          onToggleWorkday={toggleWorkday}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          soundPackChoice={soundPackChoice}
          onSoundPack={chooseSoundPack}
          onPreviewSoundPack={previewSoundPack}
          themeId={themeId}
          onTheme={chooseTheme}
          seasonalOn={seasonalOn}
          onToggleSeasonal={toggleSeasonal}
          musicState={musicState}
          session={session}
          reminders={reminderUi}
          reminderBusy={reminderSettingsBusy}
          onToggleEmailReminders={toggleEmailReminders}
          onSaveReminderSettings={(patch) => saveReminderSettings(patch, 'Reminder settings saved')}
          onSendTestReminder={() => void sendTest()}
          onRetryReminders={() => void loadReminders()}
          testItemTitle={
            state.tasks.find((t) => !t.done)?.title ?? state.deadlines[0]?.title ?? null
          }
          onSignOut={() => void signOut()}
          onExport={doExport}
          onImport={handleImport}
          onReplayOnboarding={() => {
            setShowSettings(false)
            setShowOnboarding(true)
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {confirmDelete && (
        <div className="overlay" role="dialog" aria-label={confirmDelete.title}>
          <div className="rankup-card">
            <p>
              <strong>{confirmDelete.title}</strong>
            </p>
            <p className="rankup-sub">{confirmDelete.message}</p>
            <button
              className="btn-primary btn-block"
              onClick={() => {
                const run = confirmDelete.onConfirm
                setConfirmDelete(null)
                run()
              }}
            >
              Yes, delete it
            </button>
            <button className="btn-ghost btn-block" onClick={() => setConfirmDelete(null)}>
              Keep it
            </button>
          </div>
        </div>
      )}

      <ToastStack toasts={toasts} />
      {trophyBurst > 0 && <CelebrationConfetti key={trophyBurst} />}

      {egg && <EggOverlay kind={egg} onDismiss={dismissEgg} />}

      <nav className="tab-bar" aria-label="Sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            className={tab === t.key ? 'active' : ''}
            onClick={() => requestTab(t.key)}
            aria-current={tab === t.key ? 'page' : undefined}
          >
            <PersonaIcon name={t.icon} size={19} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {accountPrompt && (
        <div className="overlay" role="dialog" aria-label="Save this device to your account">
          <div className="rankup-card">
            {accountPrompt === 'upload' ? (
              <>
                <h2>Save this device?</h2>
                <p>This account has no saved days yet. Upload this device's copy, or keep it on this device only.</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setAccountPrompt(null)
                    setPushEnabled(true)
                  }}
                >
                  Save to account
                </button>
                <button type="button" className="btn-ghost" onClick={() => setAccountPrompt(null)}>
                  Not now
                </button>
              </>
            ) : (
              <>
                <h2>This account already has days</h2>
                <p>Use the copy saved to the account, or replace it with this device. Nothing changes until you choose.</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const remote = pendingRemote.current
                    pendingRemote.current = null
                    if (remote) setState(ensureFullTimeShifts(normalizeState(remote), todayISO()))
                    setAccountPrompt(null)
                    setPushEnabled(true)
                  }}
                >
                  Use account
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    pendingRemote.current = null
                    setAccountPrompt(null)
                    setPushEnabled(true)
                  }}
                >
                  Replace with this device
                </button>
                <button type="button" className="btn-ghost" onClick={() => setAccountPrompt(null)}>
                  Not now
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showWhatsNew && (
        <div className="overlay" role="dialog" aria-label="What's new">
          <div className="rankup-card whats-new-card">
            <CelebrationConfetti />
            <div className="starburst" aria-hidden="true">★</div>
            <p className="celebration-heading"><SparklesText>Version 1.0!</SparklesText></p>
            <p>
              <strong>Take Your Day v{APP_VERSION}</strong> — the full game is here.
            </p>
            <ul className="whats-new-list">
              {WHATS_NEW_FEATURES.map((feature) => (
                <li key={feature.title}>
                  <span className="whats-new-icon" aria-hidden="true">{feature.icon}</span>
                  <span>
                    <strong>{feature.title}</strong>
                    <small>{feature.blurb}</small>
                  </span>
                </li>
              ))}
            </ul>
            <p className="rankup-sub">
              Find this list again any time in Settings → What&apos;s new / About. Now — take your day.
            </p>
            <button className="btn-primary btn-block" onClick={dismissWhatsNew}>Take it!</button>
          </div>
        </div>
      )}

      {rankUps.length > 0 && (
        <div className="overlay" role="dialog" aria-label="Rank up">
          <div className="rankup-card">
            <CelebrationConfetti />
            <RankUpBurst />
            <P5ArtImage src={resolveUiArt('rankUp', themeId)} className="p5-art-banner" alt="" />
            <div className="starburst" aria-hidden="true">★</div>
            <p className="celebration-heading"><SparklesText>Rank up!</SparklesText></p>
            {rankUps.map((u) => {
              const stat = STATS.find((s) => s.key === u.key)!
              return (
                <div key={u.key}>
                  <p>
                    <strong>{stat.label}</strong> has increased to <strong>Rank {u.rank}</strong>!
                  </p>
                  <p className="rankup-sub">{STAT_UNLOCKS[u.key][u.rank]}</p>
                </div>
              )
            })}
            <p className="rankup-sub">The bonds you forge make you stronger. Keep going.</p>
            <button className="btn-primary" onClick={() => setRankUps([])}>Take it!</button>
          </div>
        </div>
      )}

      {confidantRankUp && (
        <div className="overlay" role="dialog" aria-label="Confidant rank up">
          <div className="rankup-card">
            <CelebrationConfetti />
            <P5ArtImage
              src={resolveArcanaArt(confidantRankUp.arcana, themeId)}
              className="p5-art-portrait p5-art-portrait--rankup"
              alt=""
            />
            <div className="starburst" aria-hidden="true">♥</div>
            <p className="celebration-heading"><SparklesText>Bond rank up!</SparklesText></p>
            <p>
              Your bond with <strong>{confidantRankUp.name}</strong> has grown to{' '}
              <strong>Rank {confidantRankUp.rank}</strong>!
            </p>
            <p className="rankup-sub">
              They tell you something new. Write it down so you remember it — a line, a joke, a promise.
            </p>
            <label className="memory-label">
              A memory with {confidantRankUp.name}
              <input
                value={memoryText}
                onChange={(e) => setMemoryText(e.target.value)}
                placeholder="e.g. She told me about the café she wants to open"
              />
            </label>
            <button
              className="btn-primary btn-block"
              onClick={() => {
                saveMemory(confidantRankUp.id, memoryText)
                setConfidantRankUp(null)
                setMemoryText('')
              }}
            >
              {memoryText.trim() ? 'Save memory' : 'Skip for now'}
            </button>
          </div>
        </div>
      )}

      {gateBlocked && (
        <div className="overlay" role="dialog" aria-label="Rank up blocked">
          <div className="rankup-card">
            <div className="starburst" aria-hidden="true">✦</div>
            <p>
              <strong>{gateBlocked.name}</strong> is ready to rank up — but first, your{' '}
              <strong>{statLabel(gateBlocked.gate.stat)}</strong> needs to reach{' '}
              <strong>Rank {gateBlocked.gate.statRank}</strong>.
            </p>
            <p className="rankup-sub">
              Their bond points are held at the threshold, not lost. Train {statLabel(gateBlocked.gate.stat)} and
              come back — they will rank up the moment you do.
            </p>
            <button className="btn-primary" onClick={() => setGateBlocked(null)}>Got it</button>
          </div>
        </div>
      )}

      {clearedTarget && (
        <div className="overlay" role="dialog" aria-label="Target cleared">
          <CallingCard eyebrow="Calling Card" message="Target cleared!">
            <CelebrationConfetti />
            <P5ArtImage src={resolveUiArt('callingCard', themeId)} className="p5-art-banner" alt="" />
            <p className="celebration-word"><ComicText>STOLEN!</ComicText></p>
            <p>
              <strong>{clearedTarget.title}</strong> — the Palace falls.
            </p>
            <p className="rankup-sub">
              You earned +{TARGET_CLEAR_XP} {statLabel(clearedTarget.rewardStat)} XP, and the Calling Card is
              stamped. Take your heart — and your day.
            </p>
            <div className="settings-row">
              <button className="btn-primary" onClick={() => setClearedTarget(null)}>Take it!</button>
              <button className="btn-ghost" onClick={() => void shareTarget(clearedTarget)}>
                Share card
              </button>
            </div>
          </CallingCard>
        </div>
      )}

      {floorCleared !== null && (
        <div className="overlay" role="dialog" aria-label="Mementos floor cleared">
          <div className="rankup-card">
            <CelebrationConfetti />
            <P5ArtImage src={resolveUiArt('mementosBg', themeId)} className="p5-art-banner" alt="" />
            <div className="starburst" aria-hidden="true">✦</div>
            <p className="celebration-heading"><SparklesText>Floor cleared!</SparklesText></p>
            <p>
              <strong>Mementos floor {floorCleared} cleared!</strong>
            </p>
            <p className="rankup-sub">
              Five recurring requests done this week. The depths give way — +{FLOOR_BONUS_XP} Proficiency XP.
            </p>
            <button className="btn-primary" onClick={() => setFloorCleared(null)}>Keep going</button>
          </div>
        </div>
      )}

      {allOutAttack && (
        <Finisher word="All-Out Attack!" subline="All three slots cleared" label="All-Out Attack">
          <CelebrationConfetti />
          <HalftoneBackdrop />
          <P5ArtImage src={resolveUiArt('allOut', themeId)} className="p5-art-banner p5-art-banner--aoa" alt="" />
          <p className="aoa-title"><ComicText>ALL-OUT ATTACK!</ComicText></p>
          <p>
            All three slots cleared. The day is yours — every single part of it.
          </p>
          <ul className="aoa-list">
            {allOutAttack.tasks.map((t) => (
              <li key={t.id}>{t.title}</li>
            ))}
          </ul>
          <p className="rankup-sub">
            {Object.entries(allOutAttack.gains)
              .map(([k, v]) => `+${v} ${statLabel(k as StatKey)}`)
              .join(' · ') || 'No XP this time — the win is the day itself.'}
            {allOutAttack.yen > 0 ? ` · +¥${allOutAttack.yen}` : ''}
          </p>
          <button className="btn-primary" onClick={() => setAllOutAttack(null)}>Take your day!</button>
        </Finisher>
      )}

      {wipe && <ComicWipe label={wipe.label} phase={wipe.phase} />}

      {newSeason !== null && (
        <div className="overlay" role="dialog" aria-label="New season">
          <AwakeningShell />
          <div className="awakening-card">
            <CelebrationConfetti />
            <div className="starburst" aria-hidden="true">✦</div>
            <p className="celebration-heading">
              <SparklesText><ShuffleText text={`Season ${newSeason} begins!`} /></SparklesText>
            </p>
            <p className="rankup-sub">
              A new season, a carried-over head start: +{NG_PLUS_HEAD_START_XP} XP to every stat that needed it.
              Nothing was lost — your Confidants, tasks and targets are all still here. This is New Game+, the
              gentle kind.
            </p>
            <button className="btn-primary" onClick={() => setNewSeason(null)}>Begin Season {newSeason}</button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------------- Shared bits ---------------- */

/** One preset list in Settings: Persona chips with a remove button each,
 *  plus an add row. Writing presets here is what makes the job form a
 *  picker instead of a typing exercise. */
function PresetListEditor(props: {
  label: string
  values: string[]
  placeholder: string
  onChange: (values: string[]) => void
}) {
  const { label, values, placeholder, onChange } = props
  const [draft, setDraft] = useState('')
  function add() {
    const next = addPresetValue(values, draft)
    if (next.length !== values.length) onChange(next)
    setDraft('')
  }
  return (
    <div className="preset-editor">
      <span className="picker-label">{label}</span>
      {values.length === 0 && <p className="hint">None yet — add your first below.</p>}
      <div className="preset-chips">
        {values.map((value) => (
          <span key={value} className="preset-chip">
            ★ {value}
            <button
              type="button"
              className="preset-remove"
              aria-label={`Remove ${value} from ${label}`}
              onClick={() => onChange(values.filter((v) => v !== value))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="preset-add-row">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder={placeholder}
          aria-label={`Add to ${label}`}
        />
        <button type="button" className="btn-primary btn-small" onClick={add} disabled={!draft.trim()}>
          Add
        </button>
      </div>
    </div>
  )
}

function CurrencyPresetEditor(props: {
  values: Presets['currencies']
  onChange: (values: Presets['currencies']) => void
}) {
  const { values, onChange } = props
  const [code, setCode] = useState('')
  const [symbol, setSymbol] = useState('')
  const cleanCode = code.trim().toUpperCase()
  const canAdd = /^[A-Z]{3}$/.test(cleanCode) && !!symbol.trim() && !values.some((c) => c.code === cleanCode)
  function add() {
    if (!canAdd) return
    onChange([...values, { code: cleanCode, symbol: symbol.trim() }])
    setCode('')
    setSymbol('')
  }
  return (
    <div className="preset-editor">
      <span className="picker-label">Currencies</span>
      {values.length === 0 && <p className="hint">None yet — jobs fall back to yen (¥) until you add one.</p>}
      <div className="preset-chips">
        {values.map((currency) => (
          <span key={currency.code} className="preset-chip">
            ★ {currency.symbol} {currency.code}
            <button
              type="button"
              className="preset-remove"
              aria-label={`Remove ${currency.code} from Currencies`}
              onClick={() => onChange(values.filter((c) => c.code !== currency.code))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="preset-add-row">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 3))}
          placeholder="Code (GBP)"
          aria-label="Currency code"
          className="preset-code-input"
        />
        <input
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.slice(0, 4))}
          placeholder="Symbol (£)"
          aria-label="Currency symbol"
          className="preset-symbol-input"
        />
        <button type="button" className="btn-primary btn-small" onClick={add} disabled={!canAdd}>
          Add
        </button>
      </div>
    </div>
  )
}

/** Per-item email reminder picker, on task and deadline cards (the item
 *  already exists, so the API can validate it). The status line is the
 *  honest part: it never calls a reminder active when it cannot send. */
function ReminderPicker(props: {
  kind: ReminderKind
  id: string
  title: string
  done?: boolean
  reminders: ReminderUi
}) {
  const { kind, id, title, done, reminders } = props
  const key = reminderKey(kind, id)
  const choice = reminders.choices[key] ?? 'off'
  const busy = reminders.busyKey === key
  const status = reminderStatusLabel({
    choice,
    loadState: reminders.loadState,
    settings: reminders.settings,
    dueDate: reminders.dueDates[key],
    done,
    today: todayISO(),
  })
  return (
    <div className="reminder-picker">
      <ChipPicker
        label={`✉ Email reminder — ${title}`}
        value={choice}
        options={REMINDER_OPTIONS}
        disabled={busy || reminders.loadState !== 'ready'}
        onChange={(value) => reminders.onChange(kind, id, value)}
        hint={
          <p className="hint reminder-status" aria-live="polite">
            {busy ? 'Saving…' : status}
          </p>
        }
      />
    </div>
  )
}

const COMMON_TIMEZONES = [
  'Europe/London',
  'Europe/Dublin',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
]

/** Settings → Reminders: the master switch (off by default — turning it
 *  on is the consent), address, timezone, send times, and a test send.
 *  Fields are exactly what GET/PUT /api/notification-settings supports. */
function RemindersSettings(props: {
  session: AuthUser | null
  reminders: ReminderUi
  busy: boolean
  onToggleEmailReminders: (on: boolean) => void
  onSave: (patch: {
    email: string | null
    timezone: string | null
    morningTime: string
    eveningTime: string
  }) => Promise<boolean>
  onSendTest: () => void
  onRetry: () => void
  testItemTitle: string | null
}) {
  const { session, reminders, busy, onToggleEmailReminders, onSave, onSendTest, onRetry, testItemTitle } = props
  const settings = reminders.settings
  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [email, setEmail] = useState(settings?.email ?? '')
  const [timezone, setTimezone] = useState(settings?.timezone ?? settings?.effectiveTimezone ?? detected)
  const [morningTime, setMorningTime] = useState(settings?.morningTime ?? '08:00')
  const [eveningTime, setEveningTime] = useState(settings?.eveningTime ?? '20:00')

  if (!session || reminders.loadState === 'signed-out') {
    return (
      <>
        <h3>Reminders</h3>
        <p className="hint">
          Email reminders need an account — sign in at the top of the app, then turn them on here.
          Nothing is emailed until you do.
        </p>
      </>
    )
  }
  if (reminders.loadState === 'loading' || reminders.loadState === 'idle') {
    return (
      <>
        <h3>Reminders</h3>
        <p className="hint">Checking your reminder settings…</p>
      </>
    )
  }
  if (reminders.loadState === 'error' || !settings) {
    return (
      <>
        <h3>Reminders</h3>
        <p className="hint">Could not reach the reminder service — your settings were not loaded.</p>
        <button className="btn-ghost btn-block" onClick={onRetry}>
          Try again
        </button>
      </>
    )
  }
  return (
    <>
      <h3>Reminders</h3>
      <p className="hint">
        One email per item, only for tasks and deadlines you switch on, from Take Your Day
        &lt;reminders@humza.website&gt;. The master switch starts off — turning it on is your
        consent to be emailed.
      </p>
      <TogglePicker
        label="✉ Email reminders"
        sub={
          settings.emailEnabled
            ? `On — sending to ${settings.email ?? settings.accountEmail}`
            : 'Off — no reminder emails will send'
        }
        checked={settings.emailEnabled}
        disabled={busy}
        onChange={onToggleEmailReminders}
      />
      <label>
        Send to (blank = your account email, {settings.accountEmail})
        <input
          type="email"
          value={email}
          placeholder={settings.accountEmail}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
      </label>
      <label>
        Timezone
        <input
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          list="reminder-timezones"
          placeholder={detected}
          autoComplete="off"
        />
        <datalist id="reminder-timezones">
          {[...new Set([detected, ...COMMON_TIMEZONES])].map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
      </label>
      {!settings.effectiveTimezone && (
        <p className="hint">No timezone saved yet — reminders cannot send until one is saved.</p>
      )}
      <div className="form-row">
        <label>
          Morning of, at
          <input type="time" value={morningTime} onChange={(e) => setMorningTime(e.target.value)} />
        </label>
        <label>
          Night before, at
          <input type="time" value={eveningTime} onChange={(e) => setEveningTime(e.target.value)} />
        </label>
      </div>
      <button
        className="btn-primary btn-block"
        disabled={busy}
        onClick={() =>
          void onSave({
            email: email.trim() ? email.trim() : null,
            timezone: timezone.trim() ? timezone.trim() : null,
            morningTime,
            eveningTime,
          })
        }
      >
        Save reminder settings
      </button>
      <p className="hint">
        {testItemTitle
          ? `The test uses “${testItemTitle}” and goes to your account email (${settings.accountEmail}), even if the master switch is off.`
          : 'Add a task or deadline first — the test reminder uses a real item.'}
      </p>
      <button className="btn-ghost btn-block" disabled={busy || !testItemTitle} onClick={onSendTest}>
        Send me a test reminder
      </button>
    </>
  )
}

/** Settings → Music: an original synthesized groove, or the user's own
 *  file stored only on this device. Off by default; never autoplays. */
function MusicSettings(props: { musicState: MusicSnapshot; soundOn: boolean }) {
  const { musicState, soundOn } = props
  const fileRef = useRef<HTMLInputElement>(null)
  const { settings, desiredPlaying, playing, busy, status, error, ownFileName, ownFileSize } =
    musicState
  const ownSizeLabel =
    ownFileSize === null ? '' : ` · ${(ownFileSize / (1024 * 1024)).toFixed(1)} MB`
  const playDisabled =
    busy || settings.source === 'off' || (settings.source === 'own' && !ownFileName) ||
    (!desiredPlaying && !soundOn)

  return (
    <>
      <h3>Music</h3>
      <p className="hint">
        Background music for the day. The built-in groove is an original synthesized loop — no game
        music, no files. Your own music is stored only on this device and never uploaded.
      </p>
      <ChipPicker
        label="Music source"
        layout="cards"
        value={settings.source}
        onChange={(source: MusicSource) => void music.setSource(source)}
        options={[
          { value: 'off', label: 'Off', sub: 'No background music' },
          {
            value: 'builtin',
            label: 'Built-in groove',
            sub: 'Original acid-jazz loop; dreamier in the Velvet Room, tenser in Mementos',
          },
          {
            value: 'own',
            label: 'Your own music',
            sub: ownFileName ? `${ownFileName}${ownSizeLabel}` : 'Pick an audio file from this device',
          },
        ]}
      />

      <div className="music-controls">
        <button
          type="button"
          className="btn-primary"
          disabled={playDisabled}
          aria-pressed={desiredPlaying}
          onClick={() => void music.toggle()}
        >
          {desiredPlaying ? '❚❚ Pause music' : '▶ Play music'}
        </button>
        <label className="music-volume">
          Volume {Math.round(settings.volume * 100)}%
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={Math.round(settings.volume * 100)}
            aria-label="Music volume"
            onChange={(e) => music.setVolume(Number(e.target.value) / 100)}
          />
        </label>
      </div>

      {!soundOn && (
        <p className="hint" role="status">
          Sound is muted above, so music stays silent until you turn sound back on.
        </p>
      )}
      <p className="hint" role="status" aria-live="polite">
        {playing ? '♪ ' : ''}
        {status}
      </p>
      {error && (
        <p className="music-error" role="alert">
          {error}
        </p>
      )}

      <div className="settings-row">
        <button
          type="button"
          className="btn-ghost"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          {ownFileName ? 'Replace your music file' : 'Choose your music file'}
        </button>
        {ownFileName && (
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => void music.removeOwnFile()}
          >
            Remove from this device
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          hidden
          aria-label="Choose your music file"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void music.chooseOwnFile(file)
            e.target.value = ''
          }}
        />
      </div>
      <p className="hint">
        Your file loops from this device only. It is not synced to your account and is not part of
        data export.
      </p>
    </>
  )
}

/** Settings lives in one place now: sound, theme, version, your data,
 *  account, and the tour. It is a full section (overlay), not an eighth
 *  tab — the tab bar stays at seven, per the mobile-PWA rules. */
function SettingsSection(props: {
  presets: Presets
  onPresets: (presets: Presets) => void
  lifeStage?: LifeStage
  workdays: number[]
  onLifeStage: (stage: LifeStage) => void
  onToggleWorkday: (day: number) => void
  soundOn: boolean
  onToggleSound: () => void
  soundPackChoice: SoundPackChoice
  onSoundPack: (choice: SoundPackChoice) => void
  onPreviewSoundPack: (pack: SoundPackId) => void
  themeId: ThemeId
  onTheme: (theme: ThemeId) => void
  seasonalOn: boolean
  onToggleSeasonal: () => void
  musicState: MusicSnapshot
  session: AuthUser | null
  reminders: ReminderUi
  reminderBusy: boolean
  onToggleEmailReminders: (on: boolean) => void
  onSaveReminderSettings: (patch: {
    email: string | null
    timezone: string | null
    morningTime: string
    eveningTime: string
  }) => Promise<boolean>
  onSendTestReminder: () => void
  onRetryReminders: () => void
  testItemTitle: string | null
  onSignOut: () => void
  onExport: () => void
  onImport: (file: File) => void
  onReplayOnboarding: () => void
  onClose: () => void
}) {
  const { presets, onPresets, lifeStage, workdays, onLifeStage, onToggleWorkday, soundOn, onToggleSound, soundPackChoice, onSoundPack, onPreviewSoundPack, themeId, onTheme, seasonalOn, onToggleSeasonal, musicState, session, reminders, reminderBusy, onToggleEmailReminders, onSaveReminderSettings, onSendTestReminder, onRetryReminders, testItemTitle, onSignOut, onExport, onImport, onReplayOnboarding, onClose } = props
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <div className="overlay" role="dialog" aria-label="Settings">
      <div className="rankup-card settings-card">
        <h2>Settings</h2>

        <h3>Life stage</h3>
        <p className="hint">
          Frames the day around real life — slot names, sample tasks, adult-life templates and how Fill my
          day shapes a workday. Nothing else changes.
        </p>
        <ChipPicker
          label="Life stage"
          layout="cards"
          value={lifeStage ?? ''}
          onChange={(value) => {
            if (value) onLifeStage(value as LifeStage)
          }}
          options={[
            { value: '', label: 'Not set', sub: 'Morning / Afternoon / Evening' },
            ...LIFE_STAGES.map((stage) => ({ value: stage.key, label: stage.label, sub: stage.blurb })),
          ]}
        />

        <h3>Workdays</h3>
        <p className="hint">
          Days treated as work or class days. Today is framed around them, and Fill my day keeps those days
          light around the job. Days off fill freely.
        </p>
        <div className="workday-row" role="group" aria-label="Workdays">
          {[
            [1, 'Mon'],
            [2, 'Tue'],
            [3, 'Wed'],
            [4, 'Thu'],
            [5, 'Fri'],
            [6, 'Sat'],
            [7, 'Sun'],
          ].map(([day, label]) => (
            <button
              key={day}
              type="button"
              className={`workday-btn picker-workday ${workdays.includes(day as number) ? 'active' : ''}`}
              aria-pressed={workdays.includes(day as number)}
              onClick={() => onToggleWorkday(day as number)}
            >
              <span aria-hidden="true">{workdays.includes(day as number) ? '★ ' : '☆ '}</span>
              {label}
            </button>
          ))}
        </div>

        <h3>Presets</h3>
        <p className="hint">
          Write your own lists once, then pick from them when you add a job — no retyping your workplace,
          role or currency every time. Anything you type via “Add new…” in the job form lands here too.
        </p>
        <PresetListEditor
          label="Workplaces"
          values={presets.workplaces}
          placeholder="e.g. The office / remote"
          onChange={(workplaces) => onPresets({ ...presets, workplaces })}
        />
        <PresetListEditor
          label="Roles"
          values={presets.roles}
          placeholder="e.g. Software engineer"
          onChange={(roles) => onPresets({ ...presets, roles })}
        />
        <CurrencyPresetEditor
          values={presets.currencies}
          onChange={(currencies) => onPresets({ ...presets, currencies })}
        />

        <RemindersSettings
          key={reminders.settings ? reminders.settings.accountEmail : 'no-settings'}
          session={session}
          reminders={reminders}
          busy={reminderBusy}
          onToggleEmailReminders={onToggleEmailReminders}
          onSave={onSaveReminderSettings}
          onSendTest={onSendTestReminder}
          onRetry={onRetryReminders}
          testItemTitle={testItemTitle}
        />

        <h3>Sound</h3>
        <p className="hint">
          Original synthesized sounds — no game audio, no files. The same eight sounds, voiced per
          theme: Persona 5 punchy, Persona 3 soft and moonlit, Persona 4 bright and poppy.
        </p>
        <TogglePicker
          label="♪ Sound"
          sub={soundOn ? 'Original synthesized sounds are on' : 'Muted — tap to turn them back on'}
          checked={soundOn}
          onChange={onToggleSound}
        />
        <ChipPicker
          label="Sound pack"
          layout="cards"
          value={soundPackChoice}
          onChange={onSoundPack}
          options={SOUND_PACK_OPTIONS.map((o) => ({
            value: o.value,
            label: o.label,
            sub:
              o.value === 'auto'
                ? `${o.sub} (now: ${themeForId(resolveSoundPack('auto', themeId)).label})`
                : o.sub,
            icon: o.icon,
          }))}
        />
        <div className="settings-row" role="group" aria-label="Preview sound packs">
          {SOUND_PACK_OPTIONS.filter((o) => o.value !== 'auto').map((o) => (
            <button
              key={o.value}
              type="button"
              className="btn-ghost btn-small"
              onClick={() => onPreviewSoundPack(o.value as SoundPackId)}
              aria-label={`Preview the ${o.label} sound pack`}
            >
              {o.icon} Hear {o.label}
            </button>
          ))}
        </div>
        {!soundOn && <p className="hint">Sound is muted — previews stay silent until you turn it on.</p>}

        <MusicSettings musicState={musicState} soundOn={soundOn} />

        <h3>Theme</h3>
        <p className="hint">
          Same days, same features — a different skin. Your choice is kept on this device, and the
          built-in music follows it too.
        </p>
        <ChipPicker
          label="Theme"
          layout="cards"
          value={themeId}
          onChange={onTheme}
          options={THEME_OPTIONS.map((t) => ({
            value: t.id,
            label: t.pickerLabel,
            sub: t.blurb,
            icon: t.id === 'persona-3' ? '☾' : t.id === 'persona-4' ? '☀' : '★',
          }))}
        />
        {PLANNED_THEMES.length > 0 && (
          <p className="hint">
            Coming later:{' '}
            {PLANNED_THEMES.map((t) => `${t.label} — ${t.blurb}`).join(' · ')}
          </p>
        )}

        <h3>Seasonal touches</h3>
        <p className="hint">
          Calendar flavour over your theme — Christmas snow, fairy lights and wreath stars, New Year
          sparkle, festive confetti and greetings. Date-driven on this device only; outside those
          windows the app looks exactly as usual. (Midnight has its own surprises — try
          ?egg=midnight or ?egg=darkhour on the app URL to preview them.)
        </p>
        <TogglePicker
          label="✦ Seasonal touches"
          sub={seasonalOn ? 'Festive touches appear in season' : 'Off — no seasonal flavour, ever'}
          checked={seasonalOn}
          onChange={onToggleSeasonal}
        />

        <h3>What&apos;s new / About</h3>
        <p>
          <strong>{versionLabel(themeForId(themeId).label)}</strong>
        </p>
        <p className="hint">
          Version 1.0 — the decided feature set is complete. Semver from here: patch for fixes, minor
          for features.
        </p>
        <ul className="whats-new-list whats-new-list--settings">
          {WHATS_NEW_FEATURES.map((feature) => (
            <li key={feature.title}>
              <span className="whats-new-icon" aria-hidden="true">{feature.icon}</span>
              <span>
                <strong>{feature.title}</strong>
                <small>{feature.blurb}</small>
              </span>
            </li>
          ))}
        </ul>

        <h3>Your data</h3>
        <p className="hint">
          Your days live on this device and, when signed in, in your account. Export keeps a copy; import replaces
          what is here.
        </p>
        <div className="settings-row">
          <button className="btn-primary" onClick={onExport}>
            Export my data (JSON)
          </button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}>
            Import my data (JSON)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onImport(file)
              e.target.value = ''
            }}
          />
        </div>

        <h3>Account</h3>
        {session ? (
          <p>
            Signed in as {session.email}{' '}
            <button className="btn-ghost" onClick={onSignOut}>
              Sign out
            </button>
          </p>
        ) : (
          <p className="hint">Not signed in — use the sign-in form at the top of the app to save your days to an account.</p>
        )}

        <p className="hint">
          Take Your Day is a Persona-inspired habit tracker: three slots a day, five social stats, Confidants with
          Arcana, Mementos requests, Calling Card targets, and a Velvet Room. Original art and sounds only — the
          Phantom Thieves logo is used for the app icon at the owner&apos;s request. Nothing here is shared with
          anyone.
        </p>

        <h3>Need a refresher?</h3>
        <button className="btn-ghost btn-block" onClick={onReplayOnboarding}>
          Replay the tour
        </button>

        <button className="btn-primary btn-block" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  )
}

function WeatherPicker(props: { weather: Weather; onPick: (w: Weather) => void }) {
  const { weather, onPick } = props
  return (
    <ChipPicker
      label="Weather"
      value={weather}
      onChange={onPick}
      hint={<p className="weather-blurb">{WEATHERS.find((w) => w.key === weather)?.blurb}</p>}
      options={WEATHERS.map((w) => ({ value: w.key, label: w.label, icon: w.icon }))}
    />
  )
}

/* ---------------- Sunday review prompt ---------------- */

/** Gentle Sunday nudge towards the weekly broadcast in Stats.
 *  Dismissal is remembered per Sunday in localStorage (device UI
 *  state, not synced) — it never nags twice in a day. */
function SundayReviewPrompt({ onGoToStats }: { onGoToStats: () => void }) {
  const today = todayISO()
  const isSunday = new Date(`${today}T12:00:00`).getDay() === 0
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem('take-your-day:sunday-review') === today
    } catch {
      return false
    }
  })
  if (!isSunday || dismissed) return null
  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem('take-your-day:sunday-review', today)
    } catch {
      // Private mode: it just shows again next Sunday.
    }
  }
  return (
    <div className="sunday-prompt">
      <p>
        <strong>▶ Sunday broadcast:</strong> your week on Take Your Day is
        ready in Stats — requests, XP, bonds and best day.
      </p>
      <div className="sunday-prompt-actions">
        <button
          className="btn-primary"
          onClick={() => {
            dismiss()
            onGoToStats()
          }}
        >
          Watch the review
        </button>
        <button className="btn-ghost" onClick={dismiss}>
          Not today
        </button>
      </div>
    </div>
  )
}

/* ---------------- Today ---------------- */

function TodayTab(props: {
  state: AppState
  tasks: Task[]
  log: DayLog
  tomorrowLog: DayLog
  tomorrow: string
  weather: Weather
  cleared: number
  onComplete: (t: Task) => void
  onUndo: (t: Task) => void
  onAdd: (i: {
    title: string
    stats: StatKey[]
    confidantId?: string
    difficulty: Difficulty
    slot?: Slot
    freeAction?: boolean
    setting?: TaskSetting
    recurring?: Recurrence
    jobId?: string
    yen?: number
    location?: string
  }) => void
  onWeather: (w: Weather) => void
  onPlanTomorrow: (slot: Slot, taskId: string) => void
  onAddJob: (i: {
    title: string
    role: string
    workplace: string
    kind: JobKind
    currency: string
    yenPerShift: number
    stats: StatKey[]
    workdays?: number[]
    slot?: Slot
  }) => void
  onScheduleShift: (job: Job, slot: Slot) => void
  onSetJobException: (jobId: string, date: string, exception: Omit<JobException, 'id' | 'date'> | null) => void
  onRemoveJobException: (job: Job, exception: JobException) => void
  onSlotAdd: (slot: Slot) => void
  onDeleteTask: (t: Task) => void
  onDeleteJob: (j: Job) => void
  onFillMyDay: () => void
  onGoToDeadline: (date: string) => void
  taskFormPreset?: { slot?: Slot; confidantId?: string } | null
  taskFormKey: number
  reminders: ReminderUi
  seasonalGreeting?: SeasonalGreeting | null
  onGoToStats: () => void
}) {
  const { state, tasks, log, tomorrowLog, tomorrow, weather, cleared, onComplete, onUndo, onAdd, onWeather, onPlanTomorrow, onAddJob, onScheduleShift, onSetJobException, onRemoveJobException, onSlotAdd, onDeleteTask, onDeleteJob, onFillMyDay, onGoToDeadline, taskFormPreset, taskFormKey, reminders, seasonalGreeting: greeting, onGoToStats } = props
  const freeTasks = tasks.filter((t) => t.freeAction && !t.slot)
  const openTasks = state.tasks.filter((t) => !t.done && !t.autoJobShift)
  const season = seasonForDate(todayISO())
  const seasonInfo = SEASON_INFO[season]
  const jobs = state.jobs ?? []
  const balances = payBalances(state)
  const nineToFive = state.lifeStage === 'nine-to-five'
  const framing = dayFraming(state.lifeStage, todayISO(), state.workdays)
  const workToday = !!state.lifeStage && isWorkday(todayISO(), state.workdays)
  // Deadlines due within 3 days, plus overdue ones — compact chips that
  // jump to the deadline's day in the Calendar.
  const dueSoon = state.deadlines
    .filter((d) => {
      const n = daysUntil(todayISO(), d.date)
      return n >= 0 && n <= 3
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const overdue = state.deadlines
    .filter((d) => daysUntil(todayISO(), d.date) < 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  return (
    <section>
      <h2>Today&apos;s plan</h2>
      <div className="season-banner">
        <strong>{seasonInfo.label}</strong> — {seasonInfo.blurb}
        {balances.map((b) => (
          <span key={b.code} className="yen-badge">
            {nineToFive ? 'Pay ' : ''}
            {b.code === 'JPY' ? <OdometerCounter value={b.amount} prefix="¥" /> : formatMoney(b.amount, b.code, state.presets)}
          </span>
        ))}
      </div>
      {greeting && (
        <div className="seasonal-greeting">
          <strong>✦ {greeting.title}</strong>
          <p>{greeting.sub}</p>
        </div>
      )}
      <SundayReviewPrompt onGoToStats={onGoToStats} />
      {framing && (
        <p className="life-stage-banner">
          <strong>{workToday && state.lifeStage !== 'shift-work' && state.lifeStage !== 'freelance' ? '◆' : '✦'}</strong>{' '}
          {framing}
        </p>
      )}
      <WeatherPicker weather={weather} onPick={onWeather} />
      {(dueSoon.length > 0 || overdue.length > 0) && (
        <div className="deadline-chips" aria-label="Deadlines coming up">
          {overdue.map((d) => {
            const n = -daysUntil(todayISO(), d.date)
            return (
              <button key={d.id} className="deadline-chip overdue" onClick={() => onGoToDeadline(d.date)}>
                ◆ {d.title} — {n} day{n === 1 ? '' : 's'} overdue
              </button>
            )
          })}
          {dueSoon.map((d) => {
            const n = daysUntil(todayISO(), d.date)
            return (
              <button key={d.id} className="deadline-chip" onClick={() => onGoToDeadline(d.date)}>
                ◆ {d.title} — {n === 0 ? 'due today!' : `due in ${n} day${n === 1 ? '' : 's'}`}
              </button>
            )
          })}
        </div>
      )}
      <p className="hint">
        One activity per slot. {cleared} of 3 slots cleared
        {cleared === 3 ? ' — all slots done.' : '.'}
      </p>
      <StarBorder className="fill-day-wrap">
        <button className="btn-primary btn-block fill-day-btn" onClick={onFillMyDay}>
          ✦ Fill my day
        </button>
      </StarBorder>
      <p className="hint">
        {workToday && state.lifeStage && state.lifeStage !== 'shift-work' && state.lifeStage !== 'freelance'
          ? 'Workday shape: energising before work, light at lunch, home and admin after work. Nothing overwritten.'
          : 'Slots open requests into today’s empty slots — soonest first, stats spread out, nothing overwritten.'}
      </p>
      {SLOTS.map((slot) => {
        const taskId = log.slots[slot.key]
        const task = tasks.find((t) => t.id === taskId)
        return (
          <StarBorder key={slot.key} className="slot-card">
            <div className="slot-label">{slotLabel(slot.key, state.lifeStage)}</div>
            {task ? (
              <TaskRow task={task} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />
            ) : (
              <button className="slot-empty-btn" onClick={() => onSlotAdd(slot.key)}>
                <PersonaIcon name="plus" size={17} /> Add to {slotLabel(slot.key, state.lifeStage)}
              </button>
            )}
          </StarBorder>
        )
      })}

      <h3>Free actions</h3>
      <p className="hint">Quick things that don&apos;t use a time slot — a call, a 10-minute tidy.</p>
      {freeTasks.length === 0 && <p className="hint">No free actions for today.</p>}
      {freeTasks.map((t) => (
        <TaskRow key={t.id} task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />
      ))}

      <h3>Open requests</h3>
      <p className="hint">Requests with no slot yet — everything open, from any day.</p>
      {tasks.filter((t) => !t.slot && !t.freeAction).length === 0 && <p className="hint">No open requests.</p>}
      {tasks
        .filter((t) => !t.slot && !t.freeAction)
        .map((t) => (
          <TaskRow key={t.id} task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />
        ))}

      <h3>Plan tomorrow — {dayLabel(tomorrow)}</h3>
      <p className="hint">Decide tonight, so tomorrow starts decided. Pick an open request for each slot.</p>
      {SLOTS.map((slot) => {
        const taskId = tomorrowLog.slots[slot.key]
        const task = state.tasks.find((t) => t.id === taskId)
        return (
          <div key={slot.key} className="slot-card tomorrow-slot">
            <div className="slot-label">{slotLabel(slot.key, state.lifeStage)}</div>
            <ChipPicker
              label={`Tomorrow — ${slotLabel(slot.key, state.lifeStage)}`}
              layout="cards"
              scrollable
              value={taskId ?? ''}
              onChange={(value) => onPlanTomorrow(slot.key, value)}
              hint={
                openTasks.length === 0 ? (
                  <p className="picker-empty">No open requests to plan. Add one below and it will appear here.</p>
                ) : undefined
              }
              options={requestOptions(openTasks, 'Nothing planned')}
            />
            {task && <p className="slot-planned">★ Planned: {task.title}</p>}
          </div>
        )
      })}

      <h3>{nineToFive ? 'Work' : 'Jobs'}</h3>
      <p className="hint">
        Part-time shifts are scheduled by hand; a full-time job puts its workdays on your calendar for you
        (Monday–Friday, {slotLabel('afternoon', state.lifeStage)} by default), with annual leave and half days
        as exceptions. Pay is a score for now — it buys nothing yet, and balances stay in their own currency.
        {balances.length > 0
          ? ` You have ${balances.map((b) => formatMoney(b.amount, b.code, state.presets)).join(' · ')}.`
          : ''}
      </p>
      {jobs.length === 0 && (
        <p className="hint">
          {nineToFive ? 'No work set up yet. Add it below.' : 'No jobs yet. Add one below — the café, the shop, the library desk.'}
        </p>
      )}
      {jobs.map((job) => (
        <JobRow
          key={job.id}
          job={job}
          state={state}
          lifeStage={state.lifeStage}
          onScheduleShift={onScheduleShift}
          onSetException={onSetJobException}
          onRemoveException={onRemoveJobException}
          onDelete={onDeleteJob}
        />
      ))}
      <AddJobForm onAdd={onAddJob} lifeStage={state.lifeStage} presets={normalizePresets(state.presets)} />

      <AddTaskForm key={taskFormKey} state={state} onAdd={onAdd} preset={taskFormPreset} />
    </section>
  )
}

const WEEKDAYS: [number, string][] = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [7, 'Sun'],
]

function workdaysSummary(workdays?: number[]): string {
  const days = normalizeWorkdays(workdays)
  if (days.join(',') === '1,2,3,4,5') return 'Mon–Fri'
  if (days.length === 0) return 'No fixed days'
  return WEEKDAYS.filter(([day]) => days.includes(day)).map(([, label]) => label).join(' · ')
}

/** Pick a preset value, or type a new one via "Add new…" (which the
 *  parent saves into the presets on submit). With no presets yet the
 *  field is plain free text with a pointer to Settings → Presets. */
function PresetPicker(props: {
  label: string
  values: string[]
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const { label, values, value, onChange, placeholder } = props
  const [adding, setAdding] = useState(values.length === 0)
  const selected = adding ? '__add_new__' : value
  return (
    <div>
      <ChipPicker
        label={label}
        layout="cards"
        scrollable={values.length > 4}
        value={selected}
        onChange={(next) => {
          if (next === '__add_new__') {
            setAdding(true)
            onChange('')
          } else {
            setAdding(false)
            onChange(next)
          }
        }}
        hint={
          values.length === 0 ? (
            <p className="picker-empty">
              No {label.toLowerCase()} presets yet — type one here and it is saved, or write your lists in
              Settings → Presets.
            </p>
          ) : undefined
        }
        options={[
          ...values.map((v) => ({ value: v, label: v })),
          { value: '__add_new__', label: '＋ Add new…', sub: 'Type it once — saved as a preset' },
        ]}
      />
      {adding && (
        <label>
          New {label.toLowerCase()}
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            required
          />
        </label>
      )}
    </div>
  )
}

function JobRow(props: {
  job: Job
  state: AppState
  lifeStage?: LifeStage
  onScheduleShift: (job: Job, slot: Slot) => void
  onSetException: (jobId: string, date: string, exception: Omit<JobException, 'id' | 'date'> | null) => void
  onRemoveException: (job: Job, exception: JobException) => void
  onDelete?: (job: Job) => void
}) {
  const { job, state, lifeStage, onScheduleShift, onSetException, onRemoveException, onDelete } = props
  const nineToFive = lifeStage === 'nine-to-five'
  const fullTime = job.kind === 'full-time'
  const [slot, setSlot] = useState<Slot>('afternoon')
  const [exceptionDate, setExceptionDate] = useState(todayISO())
  const [exceptionKind, setExceptionKind] = useState<'annual-leave' | 'half-day'>('annual-leave')
  const [half, setHalf] = useState<'morning' | 'afternoon'>('morning')
  const exceptions = [...(job.exceptions ?? [])].sort((a, b) => a.date.localeCompare(b.date))
  const next = fullTime ? nextShiftDate(state, job.id, todayISO()) : null
  return (
    <div className="task-row job-row">
      <div className="task-main">
        <strong>
          {job.role ?? job.title}{' '}
          <span className="picker-badge">{fullTime ? 'Full-time' : 'Part-time'}</span>
        </strong>
        <span className="task-meta">
          {job.workplace} · {formatMoney(job.yenPerShift, jobCurrency(job), state.presets)}{' '}
          {fullTime ? 'pay per workday' : nineToFive ? 'pay per workday' : 'per shift'} ·{' '}
          {job.stats.map(statLabel).join(' + ')} +1 XP each
          {fullTime
            ? ` · ${workdaysSummary(job.workdays)} · ${slotLabel(job.slot ?? 'afternoon', lifeStage)}`
            : ''}
          {next ? ` · Next workday ${dayLabel(next)}` : ''}
        </span>
      </div>
      {!fullTime && (
        <>
          <ChipPicker
            label={`${nineToFive ? 'Workday' : 'Shift'} slot for ${job.title}`}
            value={slot}
            onChange={setSlot}
            options={slotOptions(lifeStage)}
          />
          <div className="task-actions">
            <button className="btn-primary btn-small" onClick={() => onScheduleShift(job, slot)}>
              {nineToFive ? 'Log workday' : 'Work a shift'}
            </button>
          </div>
        </>
      )}
      {fullTime && (
        <div className="job-exceptions">
          <p className="hint">
            Workdays are added for you. Book annual leave or a half day and that date adjusts itself —
            completed workdays are never touched.
          </p>
          {exceptions.map((exception) => (
            <div key={exception.id} className="exception-row">
              <span>
                ◆ {dayLabel(exception.date)} —{' '}
                {exception.kind === 'annual-leave'
                  ? 'Annual leave'
                  : `Half day (${exception.half === 'morning' ? 'morning' : 'afternoon'} worked)`}
              </span>
              <button
                type="button"
                className="btn-ghost btn-small delete-btn"
                onClick={() => onRemoveException(job, exception)}
                aria-label={`Remove exception on ${exception.date}`}
              >
                × Remove
              </button>
            </div>
          ))}
          <DatePicker label="Exception date" value={exceptionDate} onChange={setExceptionDate} required />
          <ChipPicker
            label="Exception"
            value={exceptionKind}
            onChange={setExceptionKind}
            options={[
              { value: 'annual-leave', label: 'Annual leave', sub: 'No workday that date' },
              { value: 'half-day', label: 'Half day', sub: 'Half the day, half the pay' },
            ]}
          />
          {exceptionKind === 'half-day' && (
            <ChipPicker
              label="Which half do you work?"
              value={half}
              onChange={setHalf}
              options={[
                { value: 'morning', label: slotLabel('morning', lifeStage) },
                { value: 'afternoon', label: slotLabel('afternoon', lifeStage) },
              ]}
            />
          )}
          <button
            type="button"
            className="btn-primary btn-small"
            onClick={() =>
              onSetException(job.id, exceptionDate, {
                kind: exceptionKind,
                half: exceptionKind === 'half-day' ? half : undefined,
              })
            }
          >
            Book {exceptionKind === 'annual-leave' ? 'annual leave' : 'half day'}
          </button>
        </div>
      )}
      {onDelete && (
        <div className="task-actions">
          <button
            className="btn-ghost btn-small delete-btn"
            onClick={() => onDelete(job)}
            aria-label={`Delete ${job.title}`}
            title={nineToFive ? 'Delete this work' : 'Delete this job'}
          >
            × Delete
          </button>
        </div>
      )}
    </div>
  )
}

function AddJobForm(props: {
  onAdd: (i: {
    title: string
    role: string
    workplace: string
    kind: JobKind
    currency: string
    yenPerShift: number
    stats: StatKey[]
    workdays?: number[]
    slot?: Slot
  }) => void
  lifeStage?: LifeStage
  presets: Presets
}) {
  const { onAdd, lifeStage, presets } = props
  const nineToFive = lifeStage === 'nine-to-five'
  const [kind, setKind] = useState<JobKind>(nineToFive ? 'full-time' : 'part-time')
  const [role, setRole] = useState(presets.roles[0] ?? '')
  const [workplace, setWorkplace] = useState(presets.workplaces[0] ?? '')
  const currencyOptions =
    presets.currencies.length > 0 ? presets.currencies : [{ code: 'JPY', symbol: '¥' }]
  const [currency, setCurrency] = useState(
    currencyOptions.some((c) => c.code === 'GBP') ? 'GBP' : currencyOptions[0].code,
  )
  const [pay, setPay] = useState('500')
  const [stat, setStat] = useState<StatKey>('proficiency')
  const [workdays, setWorkdays] = useState<number[]>([1, 2, 3, 4, 5])
  const [slot, setSlot] = useState<Slot>('afternoon')
  const symbol = currencyOptions.find((c) => c.code === currency)?.symbol ?? currency

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!role.trim() || !workplace.trim()) return
    const payNum = Math.max(0, Math.floor(Number(pay) || 0))
    onAdd({
      title: role.trim(),
      role: role.trim(),
      workplace: workplace.trim(),
      kind,
      currency,
      yenPerShift: payNum,
      stats: [stat],
      workdays: kind === 'full-time' ? workdays : undefined,
      slot: kind === 'full-time' ? slot : undefined,
    })
    setRole('')
    setWorkplace('')
  }

  return (
    <form className="form-card" onSubmit={submit}>
      <h3>{nineToFive ? 'Add your work' : 'Add a job'}</h3>
      <ChipPicker
        label="Job type"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'full-time', label: 'Full-time', sub: 'Workdays added for you, Mon–Fri by default' },
          { value: 'part-time', label: 'Part-time', sub: 'Schedule each shift by hand' },
        ]}
      />
      <PresetPicker
        label="Role"
        values={presets.roles}
        value={role}
        onChange={setRole}
        placeholder={nineToFive ? 'e.g. Software engineer' : 'e.g. Barista'}
      />
      <PresetPicker
        label="Workplace"
        values={presets.workplaces}
        value={workplace}
        onChange={setWorkplace}
        placeholder={nineToFive ? 'e.g. The office / remote' : 'e.g. The café on the corner'}
      />
      <ChipPicker
        label="Currency"
        value={currency}
        onChange={setCurrency}
        options={currencyOptions.map((c) => ({ value: c.code, label: `${c.symbol} ${c.code}` }))}
        hint={
          presets.currencies.length === 0 ? (
            <p className="picker-empty">No currency presets yet — add them in Settings → Presets.</p>
          ) : undefined
        }
      />
      <ChipPicker
        label={kind === 'full-time' || nineToFive ? 'Pay per workday' : 'Pay per shift'}
        value={pay}
        onChange={setPay}
        options={(currency === 'JPY' ? ['0', '500', '1000', '2000', '5000'] : ['0', '50', '100', '200', '500']).map((amount) => ({
          value: amount,
          label: formatMoney(Number(amount), currency, presets),
        }))}
      />
      <label>
        Exact amount ({symbol})
        <input type="number" min="0" value={pay} onChange={(e) => setPay(e.target.value)} required />
      </label>
      {kind === 'full-time' && (
        <>
          <div className="picker-field">
            <span className="picker-label">Workdays</span>
            <div className="workday-row" role="group" aria-label="Full-time workdays">
              {WEEKDAYS.map(([day, label]) => (
                <button
                  key={day}
                  type="button"
                  className={`workday-btn picker-workday ${workdays.includes(day) ? 'active' : ''}`}
                  aria-pressed={workdays.includes(day)}
                  onClick={() =>
                    setWorkdays((current) =>
                      current.includes(day)
                        ? current.filter((d) => d !== day)
                        : [...current, day].sort(),
                    )
                  }
                >
                  <span aria-hidden="true">{workdays.includes(day) ? '★ ' : '☆ '}</span>
                  {label}
                </button>
              ))}
            </div>
            <p className="hint">
              Annual leave and half days are booked per date on the job card once it exists.
            </p>
          </div>
          <ChipPicker
            label="Workday slot"
            value={slot}
            onChange={setSlot}
            options={slotOptions(lifeStage)}
          />
        </>
      )}
      <ChipPicker label="Trains" value={stat} onChange={setStat} options={statOptions()} />
      <button className="btn-primary btn-block" type="submit">
        {kind === 'full-time' ? 'Add full-time job' : nineToFive ? 'Add work' : 'Add job'}
      </button>
    </form>
  )
}

/* ---------------- Mementos ---------------- */

function MementosTab(props: {
  state: AppState
  themeId: ThemeId
  weeklyRecurring: number
  floorsThisWeek: number
  onComplete: (t: Task) => void
  onUndo: (t: Task) => void
  onAdd: (i: {
    title: string
    stats: StatKey[]
    confidantId?: string
    difficulty: Difficulty
    slot?: Slot
    freeAction?: boolean
    setting?: TaskSetting
    recurring?: Recurrence
    jobId?: string
    yen?: number
    location?: string
  }) => void
  onAddTarget: (i: { title: string; date: string; rewardStat: StatKey; steps: string[] }) => void
  onToggleStep: (s: TargetStep) => void
  onAddLocation: (i: { name: string; icon: string; blurb: string }) => void
  onDeleteTask: (t: Task) => void
  onDeleteTarget: (t: Target) => void
  onShareTarget: (t: Target) => void
  onDeleteLocation: (l: Location) => void
  onSlotTask: (t: Task) => void
  onAddTemplate: (t: AdultTemplate) => void
  taskFormPreset?: { slot?: Slot; confidantId?: string } | null
  taskFormKey: number
  reminders: ReminderUi
}) {
  const { state, themeId, weeklyRecurring, floorsThisWeek, onComplete, onUndo, onAdd, onAddTarget, onToggleStep, onAddLocation, onDeleteTask, onDeleteTarget, onShareTarget, onDeleteLocation, onSlotTask, onAddTemplate, taskFormPreset, taskFormKey, reminders } = props
  const mementosArt = resolveUiArt('mementosBg', themeId)
  const [spotFilter, setSpotFilter] = useState<string | null>(null)
  const [newSpotName, setNewSpotName] = useState('')
  const [newSpotIcon, setNewSpotIcon] = useState('📍')
  // The filter blade is a reaction to a change, not an entrance: it only
  // sweeps when the filter actually changes, never on first entry.
  const bladeKey = useRef(0)
  const [bladeNonce, setBladeNonce] = useState(0)
  function changeSpotFilter(next: string | null) {
    if (next === spotFilter) return
    setSpotFilter(next)
    bladeKey.current += 1
    setBladeNonce(bladeKey.current)
  }
  const locations = withDefaultLocations(state.locations)
  const open = tasksAtLocation(state.tasks.filter((t) => !t.done && !isFutureAutoShift(t, todayISO())), spotFilter)
  const done = tasksAtLocation(state.tasks.filter((t) => t.done), spotFilter)
  const recurring = open.filter((t) => t.recurring && t.recurring !== 'none')
  const oneOff = open.filter((t) => !t.recurring || t.recurring === 'none')
  const weather = (state.days[todayISO()] ?? { weather: 'sunny' }).weather ?? 'sunny'
  return (
    <section className="mementos-theme">
      <P5ArtBackdrop src={mementosArt} opacity={0.18} />
      {bladeNonce > 0 && <FilterBlade key={bladeNonce} />}
      <h2>Mementos — requests</h2>
      <p className="hint">Every task is a request. Finish it, earn the XP, and the request is cleared.</p>

      <h3>Local spots</h3>
      <p className="hint">Tap a spot to see only the things you can do there.</p>
      <div className="spot-row" role="group" aria-label="Filter by spot">
        <button
          className={`spot-chip picker-filter-chip ${spotFilter === null ? 'active' : ''}`}
          aria-pressed={spotFilter === null}
          onClick={() => changeSpotFilter(null)}
        >
          <span aria-hidden="true">{spotFilter === null ? '★ ' : '☆ '}</span>All places
        </button>
        {locations.map((l) => {
          const isDefault = DEFAULT_LOCATIONS.some((d) => d.id === l.id)
          return (
            <span key={l.id} className="spot-chip-wrap">
              <button
                className={`spot-chip picker-filter-chip ${spotFilter === l.id ? 'active' : ''}`}
                aria-pressed={spotFilter === l.id}
                onClick={() => changeSpotFilter(spotFilter === l.id ? null : l.id)}
                title={l.blurb}
              >
                <span aria-hidden="true">{spotFilter === l.id ? '★ ' : '☆ '}</span>
                {l.icon} {l.name}
              </button>
              {!isDefault && (
                <button
                  className="spot-delete"
                  onClick={() => onDeleteLocation(l)}
                  aria-label={`Delete spot ${l.name}`}
                  title={`Delete spot ${l.name}`}
                >
                  ×
                </button>
              )}
            </span>
          )
        })}
      </div>
      {spotFilter && (
        <p className="hint">
          Showing requests at {locations.find((l) => l.id === spotFilter)?.name ?? 'this spot'} — tap it again to
          clear the filter.
        </p>
      )}
      <form
        className="spot-add"
        onSubmit={(e) => {
          e.preventDefault()
          if (!newSpotName.trim()) return
          onAddLocation({ name: newSpotName.trim(), icon: newSpotIcon, blurb: 'A place you go.' })
          setNewSpotName('')
        }}
      >
        <input
          value={newSpotName}
          onChange={(e) => setNewSpotName(e.target.value)}
          placeholder="Add a spot — e.g. Beach"
          aria-label="New spot name"
        />
        <ChipPicker
          label="Spot icon"
          layout="grid"
          value={newSpotIcon}
          onChange={setNewSpotIcon}
          options={['📍', '🏋', '📚', '☕', '🌳', '🏠', '🏖', '🏪', '🎵', '🚲'].map((i) => ({
            value: i,
            label: i,
          }))}
        />
        <button className="btn-ghost" type="submit">Add spot</button>
      </form>

      <div className="depth-card">
        <strong>Mementos depths — floor {floorsThisWeek + 1}</strong>
        <p className="hint">
          Recurring chores live down here and never stay done. {weeklyRecurring} done this week —{' '}
          {5 - (weeklyRecurring % 5)} more to clear floor {floorsThisWeek + 1} (+{FLOOR_BONUS_XP} Proficiency XP).
        </p>
        <div className="xp-bar">
          <div className="xp-fill" style={{ width: `${((weeklyRecurring % 5) / 5) * 100}%` }} />
        </div>
      </div>

      {state.lifeStage && (
        <>
          <h3>Adult-life admin</h3>
          <p className="hint">One tap adds an ordinary request with sensible defaults. Delete or change it any time.</p>
          <div className="template-grid">
            {ADULT_TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                className="template-btn"
                onClick={() => onAddTemplate(template)}
                title={template.blurb}
              >
                <strong>＋ {template.title}</strong>
                <span>
                  {template.stats.map(statLabel).join(' + ')}
                  {template.freeAction ? ' · free action' : template.recurring ? ` · ${template.recurring}` : ''}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      <h3>Calling Card targets</h3>
      {state.targets.length === 0 && (
        <p className="hint">No targets yet. A big, scary goal gets a Calling Card — set the date, break it into steps.</p>
      )}
      {state.targets.map((target) => {
        const steps = state.targetSteps.filter((s) => s.targetId === target.id)
        const doneCount = steps.filter((s) => s.done).length
        return (
          <div key={target.id} className={`target-card ${target.status === 'cleared' ? 'cleared' : ''}`}>
            <div className="target-head">
              <strong>{target.title}</strong>
              {target.status === 'cleared' ? (
                <span className="target-stamp"><ComicText>STOLEN!</ComicText></span>
              ) : (
                <span className="target-date">
                  {daysUntil(todayISO(), target.date) === 0
                    ? 'Today!'
                    : daysUntil(todayISO(), target.date) > 0
                      ? `${daysUntil(todayISO(), target.date)} days left`
                      : `${-daysUntil(todayISO(), target.date)} days over`}
                </span>
              )}
              <button
                className="btn-ghost btn-small delete-btn"
                onClick={() => onDeleteTarget(target)}
                aria-label={`Abandon ${target.title}`}
                title="Abandon this Calling Card"
              >
                ×
              </button>
            </div>
            <p className="task-meta">
              Reward: +{TARGET_CLEAR_XP} {statLabel(target.rewardStat)} XP · {doneCount}/{steps.length} steps
            </p>
            {steps.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`step-row picker-step-row ${s.done ? 'done' : ''}`}
                aria-pressed={s.done}
                onClick={() => onToggleStep(s)}
              >
                <span className="picker-star" aria-hidden="true">{s.done ? '★' : '☆'}</span>
                <span className={s.done ? 'step-done' : ''}>{s.title}</span>
              </button>
            ))}
            <div className="target-actions">
              <button
                type="button"
                className="btn-ghost btn-small"
                onClick={() => onShareTarget(target)}
                aria-label={`Share the Calling Card for ${target.title} as an image`}
              >
                Share card
              </button>
            </div>
          </div>
        )
      })}
      <AddTargetForm onAdd={onAddTarget} />

      <h3>Recurring — the depths</h3>
      {recurring.length === 0 && <p className="hint">No recurring requests. Mark a task daily or weekly when you add it.</p>}
      <AnimatedList items={recurring} getKey={(t) => t.id}>
        {(t) => <TaskRow task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} onSlot={onSlotTask} reminders={reminders} />}
      </AnimatedList>

      <h3>One-off requests</h3>
      {oneOff.length === 0 && <p className="hint">No open one-off requests.</p>}
      <AnimatedList items={oneOff} getKey={(t) => t.id}>
        {(t) => <TaskRow task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} onSlot={onSlotTask} reminders={reminders} />}
      </AnimatedList>
      {done.length > 0 && (
        <>
          <h3>Cleared</h3>
          <AnimatedList items={done} getKey={(t) => t.id}>
            {(t) => <TaskRow task={t} state={state} weather={weather} onComplete={onComplete} onUndo={onUndo} onDelete={onDeleteTask} reminders={reminders} />}
          </AnimatedList>
        </>
      )}
      <AddTaskForm key={taskFormKey} state={state} onAdd={onAdd} preset={taskFormPreset} />
    </section>
  )
}

function AddTargetForm(props: { onAdd: (i: { title: string; date: string; rewardStat: StatKey; steps: string[] }) => void }) {
  const { onAdd } = props
  const [title, setTitle] = useState('')
  // A Calling Card is a big goal — a week out is a saner default than today.
  const [date, setDate] = useState(() => addDaysISO(todayISO(), 7))
  const [rewardStat, setRewardStat] = useState<StatKey>('proficiency')
  const [stepsText, setStepsText] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const steps = stepsText.split('\n').map((s) => s.trim()).filter(Boolean)
    if (!title.trim() || steps.length === 0) return
    onAdd({ title: title.trim(), date, rewardStat, steps })
    setTitle('')
    setStepsText('')
    setDate(addDaysISO(todayISO(), 7))
  }

  return (
    <form className="form-card calling-card-form" onSubmit={submit}>
      <h3>Send a Calling Card</h3>
      <label>
        Target — the big goal
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Finish the portfolio" required />
      </label>
      <DatePicker label="Steal its heart by" value={date} onChange={setDate} required />
      <ChipPicker label="Reward stat" value={rewardStat} onChange={setRewardStat} options={statOptions()} />
      <label>
        Steps — one per line
        <textarea
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          placeholder={'Pick three pieces\nDraft the layout\nShip it'}
          rows={3}
          required
        />
      </label>
      <button className="btn-primary btn-block" type="submit">Send the card</button>
    </form>
  )
}

function TaskRow(props: {
  task: Task
  state: AppState
  weather: Weather
  onComplete: (t: Task) => void
  onUndo: (t: Task) => void
  onDelete?: (t: Task) => void
  onSlot?: (t: Task) => void
  reminders?: ReminderUi
}) {
  const { task, state, weather, onComplete, onUndo, onDelete, onSlot, reminders } = props
  const confidant = state.confidants.find((c) => c.id === task.confidantId)
  const statLabels = task.stats.map((k) => STATS.find((s) => s.key === k)?.label).join(' + ')
  const xp = task.difficulty === 'hard' ? 2 : 1
  const blocked = !task.done && isOutdoorBlocked(task, weather)
  const rainBonus = !task.done && hasRainBonus(task, weather)
  const locationName = task.location
    ? state.locations?.find((l) => l.id === task.location)?.name ?? task.location
    : undefined
  return (
    <div className={`task-row ${task.done ? 'done' : ''} ${blocked ? 'blocked' : ''}`} id={`task-${task.id}`}>
      <div className="task-main">
        <strong>{task.done ? <Highlighter>{task.title}</Highlighter> : task.title}</strong>
        <span className="task-meta">
          {statLabels} · +{xp} XP{rainBonus ? ' +1 rain' : ''}{task.difficulty === 'hard' ? ' (hard)' : ''}
          {confidant ? ` · ♥ ${confidant.name}` : ''}
          {task.slot ? ` · ${slotLabel(task.slot, state.lifeStage)}` : ''}
          {task.freeAction ? ' · Free action' : ''}
          {task.recurring && task.recurring !== 'none' ? ` · ${task.recurring}` : ''}
          {task.setting === 'outdoor' ? ' · Outdoors' : task.setting === 'indoor' ? ' · Indoors' : ''}
          {task.fusedFrom ? ' · Fused' : ''}
          {task.yen ? ` · ${state.lifeStage === 'nine-to-five' ? 'pay ' : ''}${formatMoney(task.yen, task.currency ?? 'JPY', state.presets)}` : ''}
          {locationName ? ` · 📍 ${locationName}` : ''}
        </span>
        {blocked && <span className="blocked-note">☂ Blocked today — it is raining. Indoor tasks earn +1 XP instead.</span>}
      </div>
      <div className="task-actions">
        {task.done ? (
          <button className="btn-ghost btn-small" onClick={() => onUndo(task)}>Undo</button>
        ) : (
          <button className="btn-primary btn-small" disabled={blocked} onClick={() => onComplete(task)}>
            {blocked ? 'Rained off' : <><PersonaIcon name="check" size={16} /> Complete</>}
          </button>
        )}
        {!task.done && onSlot && (
          <button
            className="btn-ghost btn-small"
            onClick={() => onSlot(task)}
            title="Put this in today's first free slot"
          >
            <PersonaIcon name="plus" size={15} /> Slot
          </button>
        )}
        {onDelete && (
          <button
            className="btn-ghost btn-small delete-btn"
            onClick={() => onDelete(task)}
            aria-label={`Delete ${task.title}`}
            title="Delete this request"
          >
            × Delete
          </button>
        )}
      </div>
      {reminders && !task.autoJobShift && (
        <ReminderPicker kind="task" id={task.id} title={task.title} done={task.done} reminders={reminders} />
      )}
    </div>
  )
}

/* ---------------- Add task ---------------- */

function AddTaskForm(props: {
  state: AppState
  onAdd: (i: {
    title: string
    stats: StatKey[]
    confidantId?: string
    difficulty: Difficulty
    slot?: Slot
    freeAction?: boolean
    setting?: TaskSetting
    recurring?: Recurrence
    jobId?: string
    yen?: number
    location?: string
  }) => void
  preset?: { slot?: Slot; confidantId?: string } | null
}) {
  const { state, onAdd, preset } = props
  const [title, setTitle] = useState('')
  const [stat, setStat] = useState<StatKey>('knowledge')
  const [confidantId, setConfidantId] = useState(preset?.confidantId ?? '')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [slot, setSlot] = useState(preset?.slot ?? '')
  const [freeAction, setFreeAction] = useState(false)
  const [setting, setSetting] = useState<TaskSetting>('any')
  const [recurring, setRecurring] = useState<Recurrence>('none')
  const [location, setLocation] = useState('')
  // Quick-add first: title + stat. The full form is one tap away, and a
  // per-slot add or "add a task with them" opens it expanded, pre-filled
  // (the form remounts on a new preset — see taskFormKey in App).
  const [expanded, setExpanded] = useState(!!preset)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    onAdd({
      title: trimmed,
      stats: [stat],
      confidantId: confidantId || undefined,
      difficulty,
      slot: freeAction ? undefined : (slot as Slot) || undefined,
      freeAction: freeAction || undefined,
      setting: setting === 'any' ? undefined : setting,
      recurring: recurring === 'none' ? undefined : recurring,
      location: location || undefined,
    })
    setTitle('')
    setSlot('')
    setFreeAction(false)
  }

  return (
    <form className="form-card" id="add-task-form" onSubmit={submit}>
      <h3>Add a request</h3>
      <label>
        What needs doing?
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Go for a run" required />
      </label>
      <ChipPicker label="Trains" value={stat} onChange={setStat} options={statOptions()} />
      {expanded ? (
        <>
          <ChipPicker
            label="Difficulty"
            value={difficulty}
            onChange={setDifficulty}
            options={[
              { value: 'normal', label: 'Normal', sub: '+1 XP' },
              { value: 'hard', label: 'Hard', sub: '+2 XP — the scary one' },
            ]}
          />
          <ChipPicker
            label="Where?"
            value={setting}
            onChange={setSetting}
            options={[
              { value: 'any', label: 'Anywhere' },
              { value: 'indoor', label: 'Indoors', sub: '+1 XP in the rain' },
              { value: 'outdoor', label: 'Outdoors', sub: 'Rained off in the rain' },
            ]}
          />
          <ChipPicker
            label="Time slot"
            layout="cards"
            value={slot}
            onChange={setSlot}
            disabled={freeAction}
            hint={freeAction ? <p className="hint">Free actions never use a slot.</p> : undefined}
            options={[
              { value: '', label: 'No slot', sub: 'Sits in Open requests until you slot it' },
              ...slotOptions(state.lifeStage),
            ]}
          />
          <ChipPicker
            label="Repeats"
            value={recurring}
            onChange={setRecurring}
            options={[
              { value: 'none', label: 'One-off' },
              { value: 'daily', label: 'Daily', sub: 'Mementos depths' },
              { value: 'weekly', label: 'Weekly', sub: 'Mementos depths' },
            ]}
          />
          <TogglePicker
            label="Free action"
            sub="Quick — doesn’t use a time slot"
            checked={freeAction}
            onChange={setFreeAction}
          />
          <ChipPicker
            label="With a Confidant (optional)"
            layout="cards"
            scrollable
            value={confidantId}
            onChange={setConfidantId}
            hint={
              state.confidants.length === 0 ? (
                <p className="picker-empty">
                  No Confidants yet — add one in the Confidants tab and they will appear here as a card.
                </p>
              ) : undefined
            }
            options={confidantOptions(state.confidants)}
          />
          <ChipPicker
            label="Where? (local spot, optional)"
            layout="cards"
            scrollable
            value={location}
            onChange={setLocation}
            options={locationOptions(withDefaultLocations(state.locations))}
          />
          <button className="btn-primary btn-block" type="submit">Add request</button>
          <button className="btn-ghost btn-block" type="button" onClick={() => setExpanded(false)}>
            Fewer options
          </button>
        </>
      ) : (
        <div className="quick-add-row">
          <button className="btn-primary" type="submit">Add request</button>
          <button className="btn-ghost" type="button" onClick={() => setExpanded(true)}>
            More options
          </button>
        </div>
      )}
    </form>
  )
}

/* ---------------- Stats + Downtime ---------------- */

function StatsTab(props: {
  state: AppState
  onAddDowntime: (i: { title: string; kind: DowntimeKind; stat: StatKey }) => void
  onCompleteDowntime: (d: DowntimeItem) => void
  onNewSeason: () => void
  onDeleteDowntime: (d: DowntimeItem) => void
}) {
  const { state, onAddDowntime, onCompleteDowntime, onNewSeason, onDeleteDowntime } = props
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<DowntimeKind>('book')
  const [stat, setStat] = useState<StatKey>('knowledge')
  const [confirmSeason, setConfirmSeason] = useState(false)
  // Last 14 days of XP, from the completion history. Empty bars are rest
  // days, not failures — tap a bar for that day's total.
  const chart = useMemo(() => xpByDay(state, 14, todayISO()), [state])
  const maxXp = Math.max(...chart.map((d) => d.xp), 1)
  const [selectedBar, setSelectedBar] = useState<string | null>(null)
  const selectedDay = chart.find((d) => d.date === selectedBar)
  const open = state.downtime.filter((d) => !d.done)
  const done = state.downtime.filter((d) => d.done)
  const seasonNumber = (state.seasonsCompleted ?? 0) + 1
  const balances = payBalances(state)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    onAddDowntime({ title: title.trim(), kind, stat })
    setTitle('')
  }

  return (
    <section>
      <h2>Social stats</h2>
      <p className="hint">10 XP per rank, up to Rank 5. Normal tasks give +1 XP, hard tasks +2. Rainy indoor tasks +1.</p>
      <div className="season-banner">
        <strong>Season {seasonNumber}</strong> — {SEASON_INFO[seasonForDate(todayISO())].blurb}
        {balances.map((b) => (
          <span key={b.code} className="yen-badge">
            {b.code === 'JPY' ? <NumberTicker value={b.amount} prefix="¥" /> : formatMoney(b.amount, b.code, state.presets)}
          </span>
        ))}
      </div>
      {STATS.map((s) => {
        const xp = state.xp[s.key]
        const rank = statRank(xp)
        const toNext = xpToNextRank(xp)
        const pct = Math.min(100, ((xp % XP_PER_RANK) / XP_PER_RANK) * 100)
        return (
          <div key={s.key} className="stat-card" data-rank={rank}>
            <div className="stat-head">
              <strong>{s.label}</strong>
              <span key={rank} className={`rank-badge ${rank >= 5 ? 'max' : ''}`}>Rank {rank}</span>
            </div>
            <p className="stat-blurb">{s.blurb}</p>
            <div className="xp-bar" aria-label={`${s.label} ${xp} XP`}>
              <div className="xp-fill" style={{ width: rank >= 5 ? '100%' : `${pct}%` }} />
            </div>
            <p className="stat-xp">
              <NumberTicker value={xp} suffix=" XP" />{rank < 5 ? ` · ${toNext} XP to Rank ${rank + 1}` : ' · MAX RANK'}
            </p>
            {rank < 5 && <p className="stat-xp">Next rank unlocks: {STAT_UNLOCKS[s.key][rank + 1]}</p>}
          </div>
        )
      })}

      <h3>Last 14 days</h3>
      <p className="hint">XP earned each day. Empty bars are rest days, not failures. Tap a bar for its total.</p>
      <div className="xp-chart" role="group" aria-label="XP earned in the last 14 days">
        {chart.map((d) => {
          const height = d.xp === 0 ? 6 : Math.max(12, Math.round((d.xp / maxXp) * 84))
          return (
            <button
              key={d.date}
              className={`chart-col ${selectedBar === d.date ? 'selected' : ''}`}
              aria-pressed={selectedBar === d.date}
              onClick={() => setSelectedBar(selectedBar === d.date ? null : d.date)}
              aria-label={`${dayLabel(d.date)} — ${d.xp} XP, ${d.tasks} task${d.tasks === 1 ? '' : 's'}`}
            >
              <span className="chart-xp">{d.xp > 0 ? d.xp : ''}</span>
              <span className={`chart-bar ${d.xp === 0 ? 'empty' : ''}`} style={{ height: `${height}px` }} />
              <span className="chart-day">{Number(d.date.slice(-2))}</span>
            </button>
          )
        })}
      </div>
      {selectedDay && (
        <p className="chart-detail">
          {dayLabel(selectedDay.date)} —{' '}
          {selectedDay.xp === 0
            ? 'no XP that day. A rest day, not a failure.'
            : <><NumberTicker value={selectedDay.xp} suffix=" XP" />{` · ${selectedDay.tasks} task${selectedDay.tasks === 1 ? '' : 's'} finished`}</>}
        </p>
      )}

      <h3>Weekly review</h3>
      <WeeklyReviewCard state={state} />
      <h3>Trophies</h3>
      <TrophiesCabinet state={state} />

      <h3>Downtime</h3>
      <p className="hint">
        Books, films and places — the quiet stuff that still trains a stat. Finish one for +1 XP.
      </p>
      {open.length === 0 && <p className="hint">Nothing on the downtime list.</p>}
      {open.map((d) => (
        <div key={d.id} className="task-row">
          <div className="task-main">
            <strong>{d.title}</strong>
            <span className="task-meta">
              {d.kind === 'book' ? '📖 Book' : d.kind === 'film' ? '🎬 Film' : '📍 Place'} · +1 {statLabel(d.stat)} XP
            </span>
          </div>
          <div className="task-actions">
            <button className="btn-primary btn-small" onClick={() => onCompleteDowntime(d)}>Done</button>
            <button
              className="btn-ghost btn-small delete-btn"
              onClick={() => onDeleteDowntime(d)}
              aria-label={`Delete ${d.title}`}
              title="Delete this Downtime item"
            >
              × Delete
            </button>
          </div>
        </div>
      ))}
      {done.length > 0 && (
        <>
          <h3>Finished downtime</h3>
          {done.map((d) => (
            <div key={d.id} className="task-row done">
              <div className="task-main">
                <strong>{d.title}</strong>
                <span className="task-meta">{statLabel(d.stat)} · +1 XP</span>
              </div>
              <button
                className="btn-ghost btn-small delete-btn"
                onClick={() => onDeleteDowntime(d)}
                aria-label={`Delete ${d.title}`}
                title="Delete this Downtime item"
              >
                × Delete
              </button>
            </div>
          ))}
        </>
      )}
      <form className="form-card" onSubmit={submit}>
        <h3>Add downtime</h3>
        <label>
          What is it?
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The Name of the Wind" required />
        </label>
        <ChipPicker
          label="Kind"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'book', label: 'Book', icon: '📖' },
            { value: 'film', label: 'Film / show', icon: '🎬' },
            { value: 'place', label: 'Place to go', icon: '📍' },
          ]}
        />
        <ChipPicker label="Trains" value={stat} onChange={setStat} options={statOptions()} />
        <button className="btn-primary btn-block" type="submit">Add downtime</button>
      </form>

      <h3>New Game+ — start a new season</h3>
      <p className="hint">
        Finished a season? Start the next one: every stat gets a +{NG_PLUS_HEAD_START_XP} XP head start, and the
        season counter goes up. Nothing is reset and nothing is lost — your Confidants, tasks and targets all stay.
        This is your choice, never automatic.
      </p>
      {confirmSeason ? (
        <div className="form-card">
          <p>
            <strong>Start Season {seasonNumber + 1}?</strong> Every stat gains +{NG_PLUS_HEAD_START_XP} XP (up to
            15 XP). Your ranks, Confidants and history stay exactly as they are.
          </p>
          <div className="form-row">
            <button
              className="btn-primary"
              onClick={() => {
                onNewSeason()
                setConfirmSeason(false)
              }}
            >
              Yes, new season
            </button>
            <button className="btn-ghost" onClick={() => setConfirmSeason(false)}>Not yet</button>
          </div>
        </div>
      ) : (
        <button className="btn-ghost btn-block" onClick={() => setConfirmSeason(true)}>
          Start Season {seasonNumber + 1}
        </button>
      )}
    </section>
  )
}

/* ---------------- Confidants ---------------- */

function ConfidantsTab(props: {
  state: AppState
  themeId: ThemeId
  today: string
  onAdd: (i: { name: string; arcana: string; colour: string; note: string; gates?: StatGate[] }) => void
  onDelete: (c: Confidant) => void
  onSeen: (c: Confidant) => void
}) {
  const { state, themeId, today, onAdd, onDelete, onSeen } = props
  const emptyArt = resolveUiArt('empty', themeId)
  const [name, setName] = useState('')
  const [arcana, setArcana] = useState('Fool')
  const [colour, setColour] = useState(CONFIDANT_COLOURS[0])
  const [note, setNote] = useState('')
  const [gateStat, setGateStat] = useState('')
  const [gateRank, setGateRank] = useState('4')
  const [gateStatRank, setGateStatRank] = useState('3')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const gates = gateStat
      ? [{ rank: Number(gateRank), stat: gateStat as StatKey, statRank: Number(gateStatRank) }]
      : []
    onAdd({ name: name.trim(), arcana, colour, note: note.trim(), gates })
    setName('')
    setNote('')
    setGateStat('')
  }

  return (
    <section>
      <h2>Confidants</h2>
      <p className="hint">
        Real people in your life. Complete a task tagged with them to earn bond points — 3 points ranks them up, up
        to Rank 10. A task that trains their Arcana&apos;s stat earns a +1 affinity bonus.
      </p>
      {state.confidants.length === 0 && (
        <div className="p5-empty">
          <P5ArtImage src={emptyArt} className="p5-art-empty" alt="" />
          <p className="hint">No Confidants yet. Add your first below.</p>
        </div>
      )}
      <div className="confidant-grid">
        {state.confidants.map((c) => {
          const affinityStat = arcanaStat(c.arcana)
          const nextGate = gateForRank(c, c.rank + 1)
          const abilities = confidantAbilities(c)
          const memories = c.memories ?? []
          const stale = isConfidantStale(c, today)
          const daysSince = daysSinceLastSeen(c, today)
          const portrait = resolveArcanaArt(c.arcana, themeId)
          return (
            <div
              key={c.id}
              className={`confidant-card ${stale ? 'stale' : ''} ${portrait ? 'has-p5-art' : ''}`}
              style={{ borderTopColor: c.colour }}
              data-arcana={c.arcana}
            >
              <P5ArtImage src={portrait} className="p5-art-portrait" alt="" />
              <div className="confidant-head">
                <strong>{c.name}</strong>
                <span className="arcana-tag" style={{ background: c.colour }}>{c.arcana}</span>
              </div>
              <p className="rank-line">Rank {c.rank} · {c.points}/3 to next rank</p>
              <div className="xp-bar small">
                <div className="xp-fill" style={{ width: `${(c.points / 3) * 100}%` }} />
              </div>
              <p className="task-meta">Arcana {c.arcana} — affinity: {statLabel(affinityStat)}</p>
              {stale && (
                <p className="stale-note">
                  It&apos;s been a while — reach out? {daysSince !== null ? `${daysSince} days since you last saw them. ` : ''}
                  No rank lost, no punishment. Just a letter unsent.
                </p>
              )}
              {daysSince !== null && !stale && (
                <p className="task-meta">Last seen {daysSince === 0 ? 'today' : `${daysSince} day${daysSince === 1 ? '' : 's'} ago`}</p>
              )}
              {nextGate && (
                <p className="gate-note">
                  🔒 Rank {nextGate.rank} needs {statLabel(nextGate.stat)} Rank {nextGate.statRank}
                  {statRank(state.xp[nextGate.stat]) >= nextGate.statRank ? ' — met ✓' : ' — not yet'}
                </p>
              )}
              {abilities.length > 0 && (
                <ul className="ability-list">
                  {abilities.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
              {c.note && <p className="confidant-note">{c.note}</p>}
              {memories.map((m, i) => (
                <p key={i} className="confidant-note memory">“{m}”</p>
              ))}
              <div className="confidant-actions">
                <button className="btn-ghost btn-small" onClick={() => onSeen(c)}>
                  Seen them
                </button>
                <button
                  className="btn-ghost btn-small delete-btn"
                  onClick={() => onDelete(c)}
                  aria-label={`Delete ${c.name}`}
                  title={`Delete ${c.name}`}
                >
                  × Delete
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <form className="form-card" onSubmit={submit}>
        <h3>Add a Confidant</h3>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maya" required />
        </label>
        <ChipPicker
          label="Arcana"
          layout="grid"
          value={arcana}
          onChange={setArcana}
          hint={
            <p className="hint">
              ★ {arcana} — affinity: {statLabel(arcanaStat(arcana))}. Taken Arcana are marked, but you can
              still pick one.
            </p>
          }
          options={ARCANAS.map((a) => ({
            value: a,
            label: a,
            badge: takenArcana(state.confidants).includes(a) ? 'Taken' : undefined,
          }))}
        />
        <div>
          <label>
            Colour
            <span className="swatch-row" role="group" aria-label="Confidant colour">
              {CONFIDANT_COLOURS.map((col) => (
                <button
                  key={col}
                  type="button"
                  className={`swatch ${colour === col ? 'selected' : ''}`}
                  style={{ background: col }}
                  onClick={() => setColour(col)}
                  aria-label={`Colour ${col}`}
                  aria-pressed={colour === col}
                  title={colour === col ? 'Selected colour' : 'Pick this colour'}
                >
                  {colour === col ? '★' : ''}
                </button>
              ))}
              <input
                type="color"
                value={colour}
                onChange={(e) => setColour(e.target.value)}
                aria-label="Custom colour"
                title="Custom colour"
              />
            </span>
          </label>
        </div>
        <label>
          Note — what ranks them up?
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Gym together on Saturdays" />
        </label>
        <h3>Stat gate (optional)</h3>
        <p className="hint">Make a later rank need a stat first — shown on their card from day one, never a surprise.</p>
        {gateStat && (
          <p className="gate-preview">
            Rank {gateRank} will need {statLabel(gateStat as StatKey)} Rank {gateStatRank}
            {statRank(state.xp[gateStat as StatKey]) >= Number(gateStatRank) ? ' — already met ✓' : ' — not yet'}.
          </p>
        )}
        <ChipPicker
          label="Needs stat"
          value={gateStat}
          onChange={setGateStat}
          options={[
            { value: '', label: 'No gate', sub: 'Ranks up on bond points alone' },
            ...statOptions(),
          ]}
        />
        <div className="form-row">
          <StepperPicker
            label="Rank that needs it"
            value={Number(gateRank)}
            min={2}
            max={10}
            format={(r) => `Rank ${r}`}
            onChange={(r) => setGateRank(String(r))}
          />
          <StepperPicker
            label="At stat rank"
            value={Number(gateStatRank)}
            min={2}
            max={5}
            format={(r) => `Rank ${r}`}
            disabled={!gateStat}
            onChange={(r) => setGateStatRank(String(r))}
          />
        </div>
        <button className="btn-primary btn-block" type="submit">Add Confidant</button>
      </form>
    </section>
  )
}

/* ---------------- Calendar ---------------- */

function CalendarTab(props: {
  state: AppState
  selectedDay: string
  onSelect: (d: string) => void
  onWeather: (date: string, w: Weather) => void
  onAddDeadline: (d: { title: string; date: string; note?: string }) => void
  onAddEvent: (d: { title: string; date: string; note?: string }) => void
  onDeleteDeadline: (d: Deadline) => void
  onDeleteEvent: (e: PlannedEvent) => void
  onSetJobException: (jobId: string, date: string, exception: Omit<JobException, 'id' | 'date'> | null) => void
  onGoToStats: () => void
  reminders: ReminderUi
}) {
  const { state, selectedDay, onSelect, onWeather, onAddDeadline, onAddEvent, onDeleteDeadline, onDeleteEvent, onSetJobException, onGoToStats, reminders } = props
  const [view, setView] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [dlTitle, setDlTitle] = useState('')
  const [dlDate, setDlDate] = useState(todayISO())
  const [dlNote, setDlNote] = useState('')
  const [evTitle, setEvTitle] = useState('')
  const [evDate, setEvDate] = useState(todayISO())
  const [evNote, setEvNote] = useState('')
  const first = new Date(view.year, view.month, 1)
  const startOffset = (first.getDay() + 6) % 7 // Monday-first
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate()
  const cells: (string | null)[] = Array.from({ length: startOffset }, () => null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${view.year}-${String(view.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }
  const monthName = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const selected = state.days[selectedDay]
  const selectedWeather = selected?.weather ?? 'sunny'
  const selectedTasks = useMemo(
    () => (selected ? selected.completed.map((id) => state.tasks.find((t) => t.id === id)).filter((t): t is Task => !!t) : []),
    [selected, state.tasks],
  )
  // What was planned for this day but never done — the day detail used to
  // show only completions, hiding the plan.
  const plannedUndone = useMemo(() => {
    if (!selected) return []
    const slotted = Object.values(selected.slots)
      .map((id) => state.tasks.find((t) => t.id === id))
      .filter((t): t is Task => !!t)
    return slotted.filter((t) => !selected.completed.includes(t.id))
  }, [selected, state.tasks])
  const dayDeadlines = state.deadlines.filter((d) => d.date === selectedDay)
  const dayEvents = (state.events ?? []).filter((e) => e.date === selectedDay)
  const upcoming = state.deadlines
    .filter((d) => daysUntil(todayISO(), d.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const overdue = state.deadlines
    .filter((d) => daysUntil(todayISO(), d.date) < 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const upcomingEv = upcomingEvents(state.events ?? [], todayISO())
  const viewSeason = seasonForDate(`${view.year}-${String(view.month + 1).padStart(2, '0')}-15`)
  const viewSeasonInfo = SEASON_INFO[viewSeason]

  function shift(delta: number) {
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  function submitDeadline(e: React.FormEvent) {
    e.preventDefault()
    if (!dlTitle.trim()) return
    onAddDeadline({ title: dlTitle.trim(), date: dlDate, note: dlNote.trim() || undefined })
    setDlTitle('')
    setDlNote('')
  }

  function submitEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!evTitle.trim()) return
    onAddEvent({ title: evTitle.trim(), date: evDate, note: evNote.trim() || undefined })
    setEvTitle('')
    setEvNote('')
  }

  return (
    <section>
      <h2>Calendar</h2>
      <div className="season-banner">
        <strong>{viewSeasonInfo.label}</strong> — {viewSeasonInfo.blurb}
      </div>
      <div className="cal-head">
        <button className="btn-ghost" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <strong key={monthName} className="cal-month">{monthName}</strong>
        <button className="btn-ghost" onClick={() => shift(1)} aria-label="Next month">›</button>
      </div>
      <button
        className="btn-ghost btn-small cal-today-btn"
        onClick={() => {
          const now = new Date()
          setView({ year: now.getFullYear(), month: now.getMonth() })
          onSelect(todayISO())
        }}
      >
        Today
      </button>
      <div className="cal-grid" role="grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <div key={i} className="cal-dow">{d}</div>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <div key={i} className="cal-cell empty" />
          const log = state.days[iso]
          const completedCount = log?.completed.length ?? 0
          const slotted = Object.keys(log?.slots ?? {}).length
          const cleared = slotted > 0 && completedCount >= slotted && log!.completed.length > 0
          const isToday = iso === todayISO()
          const hasDeadline = state.deadlines.some((d) => d.date === iso)
          const hasEvent = (state.events ?? []).some((e) => e.date === iso)
          const isRainy = log?.weather === 'rainy'
          return (
            <button
              key={iso}
              className={`cal-cell ${selectedDay === iso ? 'selected' : ''} ${isToday ? 'today' : ''}`}
              aria-pressed={selectedDay === iso}
              aria-label={dayLabel(iso)}
              onClick={() => onSelect(iso)}
            >
              <span>{isToday ? <Highlighter type="circle">{Number(iso.slice(-2))}</Highlighter> : Number(iso.slice(-2))}</span>
              {completedCount > 0 && <span className="cal-dot" aria-label={`${completedCount} tasks done`}>●</span>}
              {cleared && <span className="cal-star" aria-label="All slots cleared">★</span>}
              {hasDeadline && <span className="cal-deadline" aria-label="Deadline">◆</span>}
              {hasEvent && <span className="cal-event" aria-label="Event">✦</span>}
              {isRainy && <span className="cal-rain" aria-label="Rainy day">☂</span>}
            </button>
          )
        })}
      </div>
      <p className="cal-legend" aria-label="Calendar legend">
        <span>● Done</span> <span>★ All slots cleared</span> <span>◆ Deadline</span> <span>✦ Event</span> <span>☂ Rainy</span>
      </p>
      <BlurFade key={selectedDay} className="day-detail">
        <h3>{dayLabel(selectedDay)}</h3>
        {selectedDay >= todayISO() ? (
          <WeatherPicker weather={selectedWeather} onPick={(w) => onWeather(selectedDay, w)} />
        ) : (
          <p className="hint">Weather is only set for today and the future — past days keep whatever they had.</p>
        )}
        {dayDeadlines.length > 0 && (
          <p className="deadline-line">◆ Deadline today: {dayDeadlines.map((d) => d.title).join(', ')}</p>
        )}
        {dayEvents.length > 0 && (
          <p className="event-line">✦ Event today: {dayEvents.map((e) => e.title).join(', ')}</p>
        )}
        {(state.jobs ?? [])
          .filter((j) => j.kind === 'full-time')
          .map((job) => {
            const exception = (job.exceptions ?? []).find((e) => e.date === selectedDay)
            return (
              <div key={job.id} className="job-exception-day">
                <p className="hint">
                  {job.role ?? job.title} at {job.workplace}:{' '}
                  {exception
                    ? exception.kind === 'annual-leave'
                      ? 'annual leave this day.'
                      : `half day (${exception.half === 'morning' ? 'morning' : 'afternoon'} worked).`
                    : 'normal workday if it falls on your workdays.'}
                </p>
                <div className="exception-actions">
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onSetJobException(job.id, selectedDay, { kind: 'annual-leave' })}
                  >
                    Annual leave
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onSetJobException(job.id, selectedDay, { kind: 'half-day', half: 'morning' })}
                  >
                    Half day — morning
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onSetJobException(job.id, selectedDay, { kind: 'half-day', half: 'afternoon' })}
                  >
                    Half day — afternoon
                  </button>
                  {exception && (
                    <button
                      type="button"
                      className="btn-ghost btn-small"
                      onClick={() => onSetJobException(job.id, selectedDay, null)}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        {plannedUndone.length > 0 && (
          <>
            <p className="hint">Planned but not done:</p>
            <ul>
              {plannedUndone.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ul>
          </>
        )}
        {!selected || selected.completed.length === 0 ? (
          <p className="hint">Nothing completed that day. Missed days just stay empty — no punishment.</p>
        ) : (
          <ul>
            {selectedTasks.map((t) => (
              <li key={t.id}>{t.title}</li>
            ))}
          </ul>
        )}
      </BlurFade>

      {overdue.length > 0 && (
        <>
          <h3>Overdue deadlines</h3>
          <p className="hint">These dates passed. Move them, or delete them — no punishment either way.</p>
          {overdue.map((d) => {
            const n = -daysUntil(todayISO(), d.date)
            return (
              <div key={d.id} className="deadline-card deadline-overdue">
                <strong>{d.title}</strong>
                <span className="target-date">{n} day{n === 1 ? '' : 's'} over</span>
                <span className="task-meta">{dayLabel(d.date)}{d.note ? ` — ${d.note}` : ''}</span>
                <button
                  className="btn-ghost btn-small delete-btn"
                  onClick={() => onDeleteDeadline(d)}
                  aria-label={`Delete deadline ${d.title}`}
                  title="Delete this deadline"
                >
                  × Delete
                </button>
                <ReminderPicker kind="deadline" id={d.id} title={d.title} reminders={reminders} />
              </div>
            )
          })}
        </>
      )}

      <h3>Deadlines — Palace dates</h3>
      {upcoming.length === 0 && <p className="hint">No deadlines coming up. Add one below — exams, launches, trips.</p>}
      {upcoming.map((d) => {
        const n = daysUntil(todayISO(), d.date)
        return (
          <div key={d.id} className={`deadline-card ${n <= 3 ? 'deadline-urgent' : ''}`}>
            <strong>{d.title}</strong>
            <span className="target-date">{n === 0 ? 'Today!' : `in ${n} day${n === 1 ? '' : 's'}`}</span>
            <span className="task-meta">{dayLabel(d.date)}{d.note ? ` — ${d.note}` : ''}</span>
            <button
              className="btn-ghost btn-small delete-btn"
              onClick={() => onDeleteDeadline(d)}
              aria-label={`Delete deadline ${d.title}`}
              title="Delete this deadline"
            >
              × Delete
            </button>
            <ReminderPicker kind="deadline" id={d.id} title={d.title} reminders={reminders} />
          </div>
        )
      })}
      <form className="form-card" onSubmit={submitDeadline}>
        <h3>Add a deadline</h3>
        <label>
          What is it?
          <input value={dlTitle} onChange={(e) => setDlTitle(e.target.value)} placeholder="e.g. Portfolio deadline" required />
        </label>
        <DatePicker label="Date" value={dlDate} onChange={setDlDate} required />
        <label>
          Note (optional)
          <input value={dlNote} onChange={(e) => setDlNote(e.target.value)} placeholder="e.g. Submit by 5pm" />
        </label>
        <button className="btn-primary btn-block" type="submit">Add deadline</button>
      </form>

      <h3>Events — days to look forward to</h3>
      <p className="hint">
        Not a deadline — a good day. A festival, a trip, a birthday. Plan for it like a school festival.
      </p>
      {upcomingEv.length === 0 && <p className="hint">No events coming up.</p>}
      {upcomingEv.map((e) => {
        const n = daysUntil(todayISO(), e.date)
        return (
          <div key={e.id} className="event-card">
            <strong>{e.title}</strong>
            <span className="target-date">{n === 0 ? 'Today!' : `in ${n} day${n === 1 ? '' : 's'}`}</span>
            <span className="task-meta">{dayLabel(e.date)}{e.note ? ` — ${e.note}` : ''}</span>
            <button
              className="btn-ghost btn-small delete-btn"
              onClick={() => onDeleteEvent(e)}
              aria-label={`Delete event ${e.title}`}
              title="Delete this event"
            >
              × Delete
            </button>
          </div>
        )
      })}
      <form className="form-card" onSubmit={submitEvent}>
        <h3>Add an event</h3>
        <label>
          What is it?
          <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="e.g. Summer festival" required />
        </label>
        <DatePicker label="Date" value={evDate} onChange={setEvDate} required />
        <label>
          Note (optional)
          <input value={evNote} onChange={(e) => setEvNote(e.target.value)} placeholder="e.g. With Maya" />
        </label>
        <button className="btn-primary btn-block" type="submit">Add event</button>
      </form>

      <h3>Seasons</h3>
      <p className="hint">
        Finished a season? New Game+ starts the next one from the Stats tab — every stat gets a +{NG_PLUS_HEAD_START_XP} XP
        head start, nothing is reset.
      </p>
      <button className="btn-ghost btn-block" onClick={onGoToStats}>
        Start a new season →
      </button>
    </section>
  )
}

/* ---------------- Velvet Room ---------------- */

function VelvetTab(props: {
  state: AppState
  themeId: ThemeId
  onFuse: (i: {
    title: string
    stats: StatKey[]
    confidantId?: string
    difficulty: Difficulty
    slot?: Slot
    freeAction?: boolean
    setting?: TaskSetting
    recurring?: Recurrence
    fusedFrom?: string[]
    jobId?: string
    yen?: number
    location?: string
  }) => void
  onSummon: (entry: CompendiumEntry) => void
}) {
  const { state, themeId, onFuse, onSummon } = props
  const velvetBg = resolveUiArt('velvetBg', themeId)
  const attendant = resolveUiArt('velvetAttendant', themeId)
  const [firstId, setFirstId] = useState('')
  const [secondId, setSecondId] = useState('')
  const [fusedName, setFusedName] = useState('')
  const tip = useMemo(() => {
    const day = Number(todayISO().slice(-2))
    return VELVET_TIPS[day % VELVET_TIPS.length]
  }, [])
  const fuseable = state.tasks.filter((t) => !t.done && !t.autoJobShift)
  const first = fuseable.find((t) => t.id === firstId)
  const second = fuseable.find((t) => t.id === secondId)
  const suggestedName =
    first && second ? `${first.title} + ${second.title}` : ''
  const fused = state.tasks.filter((t) => t.fusedFrom && t.fusedFrom.length > 0)
  const compendium = useMemo(() => buildCompendium(state.tasks, state.days), [state.tasks, state.days])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!first || !second || first.id === second.id) return
    const stats = [...new Set([...first.stats, ...second.stats])] as StatKey[]
    onFuse({
      title: (fusedName.trim() || suggestedName).slice(0, 80),
      stats,
      difficulty: first.difficulty === 'hard' || second.difficulty === 'hard' ? 'hard' : 'normal',
      recurring: 'daily',
      fusedFrom: [first.id, second.id],
    })
    setFirstId('')
    setSecondId('')
    setFusedName('')
  }

  return (
    <section className="velvet-theme halftone-host">
      <HalftoneBackdrop />
      <P5ArtBackdrop src={velvetBg} opacity={0.28} />
      <h2>The Velvet Room</h2>
      <div className={`velvet-card ${attendant ? 'has-p5-art' : ''}`}>
        <P5ArtImage src={attendant} className="p5-art-portrait p5-art-portrait--velvet" alt="" />
        <p className="velvet-quote">“<ShuffleText text={tip} />”</p>
        <p className="task-meta">— the attendant, probably. (These words are ours, not Atlus&apos;s.)</p>
      </div>

      <h3>Fuse two routines</h3>
      <p className="hint">
        Pick two requests and fuse them into one daily routine — a run plus a podcast becomes one habit.
        Fusion is just a shortcut for making a combined recurring task. Nothing else changes.
      </p>
      {fuseable.length < 2 && <p className="hint">You need at least two open requests to fuse.</p>}
      <form className="form-card" onSubmit={submit}>
        <ChipPicker
          label="First routine"
          layout="cards"
          scrollable
          value={firstId}
          onChange={setFirstId}
          options={requestOptions(fuseable, 'Pick one…')}
        />
        <ChipPicker
          label="Second routine"
          layout="cards"
          scrollable
          value={secondId}
          onChange={setSecondId}
          options={requestOptions(fuseable, 'Pick one…')}
        />
        {(first || second) && (
          <p className="picker-pair" aria-live="polite">
            {first ? first.title : '…'} <span className="picker-pair-plus">＋</span>{' '}
            {second ? second.title : '…'}
            {first && second && first.id !== second.id
              ? ` → daily routine · ${[...new Set([...first.stats, ...second.stats])].map(statLabel).join(' + ')}`
              : ''}
          </p>
        )}
        <label>
          Name the fusion (optional)
          <input
            value={fusedName}
            onChange={(e) => setFusedName(e.target.value)}
            placeholder={suggestedName || 'e.g. Run + podcast'}
          />
        </label>
        <button className="btn-primary btn-block" type="submit" disabled={!first || !second || first.id === second.id}>
          Fuse them
        </button>
        {(!first || !second || first.id === second.id) && (
          <p className="hint">Pick two different requests to fuse.</p>
        )}
      </form>
      <p className="hint">
        The two originals stay open after fusing — the fusion is a new routine, not a replacement.
      </p>
      {fused.length > 0 && (
        <>
          <div className="fused-head">
            <h3>Fused routines</h3>
            <FusionStamp key={fused.length}>FUSED!</FusionStamp>
          </div>
          <PixelReveal triggerKey={fused.length}>
            <AnimatedList items={fused} getKey={(t) => t.id}>
              {(t) => <p className="task-meta">✦ {t.title} — daily, {t.stats.map(statLabel).join(' + ')}</p>}
            </AnimatedList>
          </PixelReveal>
        </>
      )}

      <h3>The Compendium</h3>
      <p className="hint">
        Every routine you have ever made, with how many times you finished it. Summon one again instead of
        rebuilding it — it comes back as a fresh open request.
      </p>
      {compendium.length === 0 && <p className="hint">Nothing in the Compendium yet. Finish a request and it will be recorded here.</p>}
      <AnimatedList items={compendium} getKey={(entry) => entry.key}>
        {(entry) => (
        <div className="task-row">
          <div className="task-main">
            <strong>{entry.title}</strong>
            <span className="task-meta">
              {entry.stats.map(statLabel).join(' + ')} · {entry.difficulty === 'hard' ? 'Hard' : 'Normal'}
              {entry.recurring && entry.recurring !== 'none' ? ` · ${entry.recurring}` : ''}
              {entry.completions > 0
                ? ` · Finished ${entry.completions} time${entry.completions === 1 ? '' : 's'}`
                : ' · Not finished yet'}
            </span>
          </div>
          <button className="btn-primary btn-small" onClick={() => onSummon(entry)}>
            Summon
          </button>
        </div>
        )}
      </AnimatedList>
      <p className="hint">
        The Compendium grows on its own. You never add to it by hand — finishing things is what fills it.
      </p>
    </section>
  )
}

/* ---------------- Hideout (Later tier) ---------------- */

/** The crew board: the whole Confidant team at a glance. Read-only —
 *  no chat, no social features. Sorted so the people who need attention
 *  come first: stale first, then closest to ranking up. */
function HideoutTab(props: {
  state: AppState
  today: string
  onAddTaskWith: (c: Confidant) => void
  onSeen: (c: Confidant) => void
}) {
  const { state, today, onAddTaskWith, onSeen } = props
  const balances = payBalances(state)
  const rows = state.confidants
    .map((c) => {
      const days = daysSinceLastSeen(c, today)
      const stale = isConfidantStale(c, today)
      const close = c.points >= CONFIDANT_POINTS_PER_RANK - 1 && c.rank < MAX_CONFIDANT_RANK
      return { c, days, stale, close }
    })
    .sort((a, b) => {
      if (a.stale !== b.stale) return a.stale ? -1 : 1
      if (a.close !== b.close) return a.close ? -1 : 1
      return (b.days ?? -1) - (a.days ?? -1)
    })
  const totalRanks = state.confidants.reduce((sum, c) => sum + c.rank, 0)
  const needsAttention = rows.filter((r) => r.stale).length
  const closeToRank = rows.filter((r) => r.close && !r.stale).length
  const suggestion = rows[0]

  return (
    <section>
      <h2>The Hideout</h2>
      <p className="hint">Your crew, at a glance. No messages, no feed — just who matters, and who needs you.</p>

      <div className="depth-card">
        <strong>
          {state.confidants.length} Confidant{state.confidants.length === 1 ? '' : 's'} · {totalRanks} ranks
          between you
        </strong>
        <p className="hint">
          {needsAttention > 0
            ? `${needsAttention} ${needsAttention === 1 ? 'person needs' : 'people need'} a reach-out. `
            : 'Nobody is waiting on you. '}
          {closeToRank > 0 ? `${closeToRank} close to ranking up.` : ''}
          {balances.length > 0 ? (
            <>
              {' '}
              {balances.map((b, i) => (
                <span key={b.code}>
                  {i > 0 ? ' · ' : ''}
                  {b.code === 'JPY' ? <OdometerCounter value={b.amount} prefix="¥" /> : formatMoney(b.amount, b.code, state.presets)}
                </span>
              ))}{' '}
              in the pocket.
            </>
          ) : (
            ''
          )}
        </p>
        {suggestion && (
          <p className="hint">
            {suggestion.stale
              ? `Start here: ${suggestion.c.name} — it has been ${suggestion.days ?? '?'} days. A short message is enough.`
              : suggestion.close
                ? `Start here: ${suggestion.c.name} — one more task with them and they rank up.`
                : `Start here: ${suggestion.c.name} — Rank ${suggestion.c.rank}, ${suggestion.c.arcana}.`}
          </p>
        )}
      </div>

      {rows.length === 0 && <p className="hint">No crew yet. Add a Confidant and they will gather here.</p>}
      <AnimatedList items={rows} getKey={({ c }) => c.id}>
        {({ c, days, stale, close }) => (
        <div className={`task-row ${stale ? 'stale-row' : ''}`}>
          <div className="task-main">
            <strong>{c.name}</strong>
            <span className="task-meta">
              {c.arcana} · Rank {c.rank} · {c.points}/3 to next
              {days === null ? ' · New — not seen yet' : days === 0 ? ' · Seen today' : ` · Seen ${days} day${days === 1 ? '' : 's'} ago`}
            </span>
            {stale && <span className="stale-note">It&apos;s been a while — reach out?</span>}
            {close && !stale && <span className="gate-note">One task away from Rank {c.rank + 1}.</span>}
          </div>
          <div className="task-actions">
            <button className="btn-ghost btn-small" onClick={() => onAddTaskWith(c)}>
              Add a task with them
            </button>
            <button className="btn-ghost btn-small" onClick={() => onSeen(c)}>
              Seen them
            </button>
          </div>
        </div>
        )}
      </AnimatedList>
    </section>
  )
}
