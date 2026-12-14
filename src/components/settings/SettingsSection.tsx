// Moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import { useRef, useState } from 'react'
import {
  ChipPicker,
  TogglePicker,
} from '../../components/Pickers'
import {
  addPresetValue,
} from '../../lib/logic'
import {
  music,
  type MusicSnapshot,
  type MusicSource,
} from '../../lib/music'
import {
  WHATS_NEW_FEATURES,
  versionLabel,
} from '../../lib/release'
import {
  REMINDER_OPTIONS,
  reminderKey,
  reminderStatusLabel,
  type ReminderKind,
} from '../../lib/reminders'
import {
  SOUND_PACK_OPTIONS,
  resolveSoundPack,
  type SoundPackChoice,
  type SoundPackId,
} from '../../lib/sound'
import {
  type AuthUser,
} from '../../lib/store'
import {
  PLANNED_THEMES,
  THEME_OPTIONS,
  themeForId,
  type ThemeId,
} from '../../lib/themes'
import {
  LIFE_STAGES,
  todayISO,
  type LifeStage,
  type Presets,
} from '../../lib/types'
import {
  type ReminderUi,
} from '../../tabs/shared'

/** One preset list in Settings: Persona chips with a remove button each,
 *  plus an add row. Writing presets here is what makes the job form a
 *  picker instead of a typing exercise. */
export function PresetListEditor(props: {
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

export function CurrencyPresetEditor(props: {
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
export function ReminderPicker(props: {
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
export function RemindersSettings(props: {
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
export function MusicSettings(props: { musicState: MusicSnapshot; soundOn: boolean }) {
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
export function SettingsSection(props: {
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
