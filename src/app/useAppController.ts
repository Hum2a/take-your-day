// App state, effects and action handlers, moved out of App.tsx
// (MUD-248) so App.tsx is only the shell JSX. Pure move: the body is
// the old App component body verbatim, returning what the shell uses.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
} from '../components/Onboarding'
import {
  type Toast,
} from '../components/Toast'
import {
  type PersonaIconName,
} from '../components/effects'
import {
  shareCallingCard,
} from '../lib/calling-card'
import {
  FLOOR_BONUS_XP,
  TARGET_CLEAR_XP,
  addPresetValue,
  applyConfidantPointsWithGates,
  captureConfidantDelete,
  captureTargetDelete,
  captureTaskDelete,
  confidantPointsFor,
  creditPay,
  deleteConfidantFromState,
  deleteDeadlineFromState,
  deleteDowntimeFromState,
  deleteEventFromState,
  deleteJobFromState,
  deleteLocationFromState,
  deleteTargetFromState,
  deleteTaskFromState,
  ensureFullTimeShifts,
  fillMyDay as computeFillMyDay,
  floorsCleared,
  formatMoney,
  isAllOutAttack,
  isFutureAutoShift,
  isOutdoorBlocked,
  jobCurrency,
  newGamePlusXp,
  normalizePresets,
  normalizeWorkdays,
  rankUpsFromXp,
  restoreConfidantFromState,
  restoreDeadlineFromState,
  restoreTargetFromState,
  restoreTaskFromState,
  rolloverRecurring,
  sampleDay,
  seasonForDate,
  slotLabel,
  statRank,
  targetIsComplete,
  taskInputFromTemplate,
  taskXp,
  type AdultTemplate,
  type CompendiumEntry,
  weeklyRecurringCompletions,
  withDefaultLocations,
} from '../lib/logic'
import {
  moodForTab,
  music,
  type MusicSnapshot,
} from '../lib/music'
import {
  loadSeenVersion,
  saveSeenVersion,
  shouldShowWhatsNew,
} from '../lib/release'
import {
  reminderKey,
  reminderSavedLabel,
  type NotificationSettings,
  type ReminderChoice,
  type ReminderKind,
  type ReminderLoadState,
} from '../lib/reminders'
import {
  TROPHIES,
  earnedTrophies,
  withMoment,
} from '../lib/review'
import {
  PHANTOM_MIDNIGHT_LINE,
  eggForTheme,
  eggPreviewFromSearch,
  isMidnightWindow,
  loadEggLastShown,
  loadSeasonalEnabled,
  saveEggShown,
  saveSeasonalEnabled,
  seasonPreviewFromSearch,
  seasonalEventForDate,
  seasonalGreeting,
  shouldShowEgg,
  type EggKind,
} from '../lib/seasonal'
import {
  SOUND_PACK_OPTIONS,
  loadSoundEnabled,
  loadSoundPackChoice,
  playSound,
  saveSoundEnabled,
  sound,
  type SoundPackChoice,
  type SoundPackId,
} from '../lib/sound'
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
  saveLocal,
  sendTestReminder,
  setItemReminder,
  signOutAccount,
  type AuthUser,
  type SyncStatus,
  updateNotificationSettings,
  validateImport,
} from '../lib/store'
import {
  APP_VERSION,
  loadThemeId,
  saveThemeId,
  themeForId,
  type ThemeId,
} from '../lib/themes'
import {
  LIFE_STAGES,
  SEASON_INFO,
  SLOTS,
  STATS,
  addDaysISO,
  todayISO,
  type AppState,
  type Confidant,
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
  uid,
  weekStartISO,
} from '../lib/types'
import {
  type ReminderUi,
  TAB_WORDS,
  type Tab,
  dayLabel,
  statLabel,
} from '../tabs/shared'

export function useAppController() {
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
  // Mirror the latest values into refs after commit (not during render),
  // for the async sync handlers below that read them outside React.
  useEffect(() => {
    stateRef.current = state
    pushEnabledRef.current = pushEnabled
    lastPushOkRef.current = lastPushOk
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
    // Deferred a microtask so the boot reconcile (which sets state as its
    // async checks resolve) does not start synchronously inside the effect.
    queueMicrotask(() => {
      if (!cancelled) void reconcileAccount()
    })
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

  function takePendingRemote() {
    const remote = pendingRemote.current
    pendingRemote.current = null
    return remote
  }
  function clearPendingRemote() {
    pendingRemote.current = null
  }

  return [
    accountPrompt, activeTheme, addConfidant, addDeadline, addDowntime, addEvent,
    addJob, addLocation, addTarget, addTask, addTemplate, allOutAttack,
    apiUp, chooseSoundPack, chooseTheme, clearedTarget, clearedToday, completeDowntime,
    completeTask, confidantRankUp, confirmDelete, deleteConfidant, deleteDeadline, deleteDowntime,
    deleteEvent, deleteJob, deleteLocation, deleteTarget, deleteTask, dismissEgg,
    dismissOnboarding, dismissWhatsNew, displayTab, doExport, egg, fillMyDay,
    floorCleared, floorsThisWeek, gateBlocked, goToDeadline, googleOn, greeting,
    handleImport, handleSampleDay, lastPushOk, magicLinkOn, markSeen, memoryText,
    musicState, newSeason, now, openTaskForm, pendingRemote, phantomLine,
    planTomorrow, previewSoundPack, pushEnabled, rankUps, reminderSettingsBusy, reminderUi,
    removeJobException, requestTab, saveMemory, scheduleShift, seasonalEvent, seasonalOn,
    selectedDay, session, setAccountPrompt, setAllOutAttack, setClearedTarget, setConfidantRankUp,
    setConfirmDelete, setFloorCleared, setGateBlocked, setJobException, setLifeStage, setMemoryText,
    setNewSeason, setPushEnabled, setRankUps, setSelectedDay, setShowOnboarding, setShowSettings,
    setSignInEmail, setState, setWeather, showOnboarding, showSettings, showWhatsNew,
    signInBusy, signInEmail, signInNote, slotTask, soundOn, soundPackChoice,
    startNewSeason, state, summonRoutine, sync, tab, tabs,
    taskFormKey, taskFormPreset, themeId, tickerSeason, toasts, today,
    todaysLog, todaysTasks, toggleEmailReminders, toggleSeasonal, toggleSound, toggleTargetStep,
    toggleWorkday, tomorrow, tomorrowLog, trophyBurst, uncompleteTask, updatePresets,
    weather, weeklyRecurring, wipe, retrySync, signOut, submitMagicLink, shareTarget, saveReminderSettings, sendTest, loadReminders, takePendingRemote, clearPendingRemote,
  ] as const
}
