// Take Your Day — app shell. State/effects/handlers live in
// src/app/useAppController.ts; tabs in src/tabs/; settings in
// src/components/settings/ (split out in MUD-248, pure move).
import {
  useAppController,
} from './app/useAppController'
import {
  Onboarding,
} from './components/Onboarding'
import {
  P5ArtImage,
} from './components/P5Art'
import {
  EggOverlay,
  SeasonalDecor,
} from './components/Seasonal'
import {
  ToastStack,
} from './components/Toast'
import {
  BlurFade,
  CelebrationConfetti,
  ClickSpark,
  ComicText,
  HalftoneBackdrop,
  Marquee,
  NoiseTexture,
  PersonaIcon,
  ShuffleText,
  SparklesText,
} from './components/effects'
import {
  AwakeningShell,
  CallingCard,
  ComicWipe,
  Finisher,
  GiantWord,
  RankUpBurst,
} from './components/persona/Persona'
import {
  SettingsSection,
} from './components/settings/SettingsSection'
import {
  FLOOR_BONUS_XP,
  NG_PLUS_HEAD_START_XP,
  TARGET_CLEAR_XP,
  ensureFullTimeShifts,
  normalizePresets,
  normalizeWorkdays,
} from './lib/logic'
import {
  resolveArcanaArt,
  resolveUiArt,
} from './lib/p5Art'
import {
  WHATS_NEW_FEATURES,
  versionLabel,
} from './lib/release'
import {
  withMoment,
} from './lib/review'
import {
} from './lib/seasonal'
import {
  playSound,
} from './lib/sound'
import {
  normalizeState,
  startGoogleSignIn,
} from './lib/store'
import {
  APP_VERSION,
} from './lib/themes'
import {
  STATS,
  STAT_UNLOCKS,
  todayISO,
  type StatKey,
} from './lib/types'
import {
  CalendarTab,
} from './tabs/CalendarTab'
import {
  ConfidantsTab,
} from './tabs/ConfidantsTab'
import {
  HideoutTab,
} from './tabs/HideoutTab'
import {
  MementosTab,
} from './tabs/MementosTab'
import {
  StatsTab,
} from './tabs/StatsTab'
import {
  TodayTab,
} from './tabs/TodayTab'
import {
  VelvetTab,
} from './tabs/VelvetTab'
import {
  TAB_WORDS,
  dayLabel,
  statLabel,
} from './tabs/shared'
import './index.css'

export default function App() {
  // Positional tuple from useAppController (order must match its return);
  // a tuple, not an object, keeps the production bundle size-neutral.
  const [
    accountPrompt, activeTheme, addConfidant, addDeadline, addDowntime, addEvent,
    addJob, addLocation, addTarget, addTask, addTemplate, allOutAttack,
    apiUp, chooseSoundPack, chooseTheme, clearedTarget, clearedToday, completeDowntime,
    completeTask, confidantRankUp, confirmDelete, deleteConfidant, deleteDeadline, deleteDowntime,
    deleteEvent, deleteJob, deleteLocation, deleteTarget, deleteTask, dismissEgg,
    dismissOnboarding, dismissWhatsNew, displayTab, doExport, egg, fillMyDay,
    floorCleared, floorsThisWeek, gateBlocked, goToDeadline, googleOn, greeting,
    handleImport, handleSampleDay, lastPushOk, magicLinkOn, markSeen, memoryText,
    musicState, newSeason, _now, openTaskForm, _pendingRemote, phantomLine,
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
    weather, weeklyRecurring, wipe, retrySync, signOut, submitMagicLink,
    shareTarget, saveReminderSettings, sendTest, loadReminders, takePendingRemote, clearPendingRemote,
  ] = useAppController()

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
                    const remote = takePendingRemote()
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
                    clearPendingRemote()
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
