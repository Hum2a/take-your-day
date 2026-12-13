# Take Your Day — product summary

> **TODO (Humza):** paste the full plan here. The README points at `../persona-habit-tracker-plan.md`. `src/lib/types.ts` points at `~/workspace/persona-habit-tracker-plan.md`. Neither file is in this repo. Until that plan is pasted, this page is only a summary of what `README.md` and the code already say. Do not treat it as the plan.

Nothing below is a new feature. Sections marked **Inferred** are readings of the code that the README does not state as a product rule.

## What it is

A portrait-first mobile PWA. A Persona-inspired habit tracker: your real life, run like a Persona day. The UI chrome is original (red/black, slanted panels, starbursts; plus Persona 3 / 4 themes). Sounds and music are original. Optional licensed Persona 5 stills may be pulled at build/dev with `P5_ASSETS_KEY` for Humza's personal Worker only — never committed; without the key the original UI stays. Mapping: [`docs/ASSETS.md`](ASSETS.md).

Tabs in the app: **Today**, **Mementos**, **Stats**, **Confidants**, **Calendar**, **Velvet**, **Hideout**.

## Core loop

A day has three slots: **Morning**, **Afternoon**, **Evening**. You add a task, put it in a slot (or leave it on the Mementos board), complete it, and stat XP moves. Missed days stay empty. There is no punishment.

Data lives in `localStorage` (`take-your-day:v1`) and works offline. A JSON export button sits in the footer on every tab. A production build with `VITE_API_URL` unset calls same-origin `/api`. A non-empty `VITE_API_URL` uses that origin. Vite dev with the variable unset stays local. Signed out, the copy says it is local only and is not uploaded. Signed in, after any local/remote reconciliation, a successful API save stores that account's `AppState` on the server, keyed by Better Auth `user.id` (text, not uuid). A failed save stays on this device until a retry succeeds.

## Domain vocabulary

Use these words. Do not rename them in UI copy or in types.

| Term | Meaning in this app |
|---|---|
| Slot | `morning` / `afternoon` / `evening`. Three per day. Labels vary by optional life stage: 9–5 = Before work / Work + lunch / After work; Student = Morning / Classes / Evening; unset = Morning / Afternoon / Evening. |
| Life stage | Optional `lifeStage`: Student, 9–5 worker, Shift work, Freelance/self-employed, Carer/other. Absent on old saves; no framing change until picked. |
| Workdays | ISO weekdays (Mon=1…Sun=7), default Mon–Fri, editable in Settings. Frames Today and shapes Fill my day on workdays. |
| Task / request | A thing to do. Mementos is the request board. The type is `Task`. |
| Stat | One of Knowledge, Guts, Charm, Kindness, Proficiency. Keys: `knowledge`, `guts`, `charm`, `kindness`, `proficiency`. |
| Rank (stat) | 1–5. 10 XP per rank. Rank 1 is the start (0 XP). |
| Difficulty | `normal` is +1 XP per tagged stat. `hard` is +2. |
| Confidant | A real person. Name, Arcana, colour, note. Rank 1–10. 3 bond points per rank. |
| Arcana | Fool, Magician, Priestess, Empress, Emperor, Hierophant, Lovers, Chariot, Strength, Hermit, Fortune, Justice, Hanged Man, Death, Temperance, Devil, Tower, Star, Moon, Sun, Judgement, World. Free text is allowed on the type. |
| Mementos | The task board, plus recurring tasks and floors. |
| Calling Card / target | A big goal with a date, a reward stat, and steps. Clearing every step is a Palace clear. |
| Deadline | A real date on the calendar (exam, launch, trip). Marker ◆. Not the same as a Calling Card. |
| Weather | User-picked per day: sunny, cloudy, rainy. Default sunny. |
| Free action | A quick task that does not consume a slot. |
| Downtime | A book, film, or place. Finishing one gives +1 XP in its stat. |
| Velvet Room | Tips, habit fusion, and the Compendium. |
| Hideout | Read-only view of the crew. No chat. |
| Yen / pay | Fake score from job shifts, per currency (presets in Settings; old jobs stay yen). Balances are never converted or summed across currencies. It buys nothing. |
| Presets | User-written workplace, role and currency lists (Settings → Presets) so adding a job is picking, not typing. |
| Full-time job | Mon–Fri, Afternoon slot by default (both editable); workday shifts auto-created over a rolling 4-week window, with per-date annual-leave / half-day exceptions. |
| New Game+ | An explicit new season. Not a wipe. |
| Music | Settings → Music. Off by default, never autoplays. Built-in groove is an original WebAudio loop (per-tab moods); your own music is a user-picked file in IndexedDB on that device only, never uploaded or synced. Master sound toggle mutes it too. |
| Sound packs | Settings → Sound. The eight original synthesized sounds voiced per theme (Persona 5 punchy/original, Persona 3 soft with echo, Persona 4 bright pops). Auto (default) follows the theme; preview taps per pack. Device-local, master toggle mutes previews too. |
| Calling Card export | Share card on a target renders a 1080×1350 PNG in the active theme on-device (original drawn marks, no game art) and opens the OS share sheet, or downloads where file sharing is unsupported. Nothing is uploaded. |

## Numbers the code and README agree on

From `src/lib/logic.ts` and the README. Change these only when the plan says so, and update `src/lib/logic.test.ts` in the same change.

- Stat XP: normal +1, hard +2, per tagged stat. 10 XP per rank. Ranks 1–5.
- Confidant bond: +1 for a normal tagged task, +2 for hard. 3 points to rank up. Cap rank 10.
- Rain: outdoor tasks are blocked (the button says "Rained off"). Indoor tasks get +1 XP.
- Arcana affinity: a task that trains the Confidant's Arcana stat earns +1 bond point.
- Abilities, real perks: Rank 3 Training Partner (+1 XP on Arcana-stat tasks), Rank 6 Deep Bond (+1 bond point), Rank 9 Kindred (+1 Arcana-stat XP on any task with them).
- Stat gates: a later Confidant rank can require a stat rank (example from the README: Rank 4 needs Charm 3). The card shows it from the start. While the gate is unmet, `applyConfidantPointsWithGates` sets points to 3 and waits. The README says those points are held and never lost. The held 3 are kept. The next completed task tagged with that Confidant is what checks the gate again (`completeTask` in `src/App.tsx` only calls the helper when that task awards bond points). Raising the stat on its own does not rank them up. **Inferred from the code:** a grant that would push the total above 3 is clamped, so the extra points in that grant are dropped (`points: CONFIDANT_POINTS_PER_RANK` inside the blocked branch). The test only covers a +1 that lands exactly on 3.
- Rank-up copy: `STAT_UNLOCKS` in `src/lib/types.ts`. A Confidant rank-up asks for a short memory, stored on the card.
- Calling Card clear: +3 XP in the reward stat, and a "STOLEN ♥" stamp.
- Mementos depths: daily/weekly tasks repeat (`rolloverRecurring`). Every 5 recurring completions in a Monday-start week clears a floor for +2 Proficiency XP, once per floor per week.
- Downtime finish: +1 XP.
- Confidant dimming: 14 days since `lastSeenDate` (`STALE_AFTER_DAYS`). No rank loss. A Confidant with no last-seen date is not stale.
- New Game+: +5 XP toward each stat, capped at 15 XP, and only by raising a stat (`newGamePlusXp` never subtracts). Season counter increments. Nothing else resets.
- Job shift: a normal task in a slot, so weather and XP apply as for any task, plus that shift's yen on completion.

### Arcana → stat

The README names two pairs (Strength → Guts, Lovers → Charm) and leaves the rest as "…". The full map is `ARCANA_STATS` in `src/lib/logic.ts`:

| Stat | Arcana |
|---|---|
| Knowledge | Magician, Priestess, Hermit, Moon |
| Guts | Chariot, Strength, Hanged Man, Death |
| Charm | Empress, Lovers, Devil, Star, Sun |
| Kindness | Hierophant, Justice, Temperance, World |
| Proficiency | Fool, Emperor, Fortune, Tower, Judgement |

**Inferred:** an Arcana string that is not in that table maps to Proficiency (`arcanaStat`). The README does not say this.

## Shipped scope

### MVP (README "What the MVP does")

Today slots, Mementos board, the five stats with a rank-up screen, Confidants, Calendar (dot if anything was completed, starburst if every slotted task was cleared), localStorage plus JSON export, optional server sync of the same state.

### v1 (on top of the MVP)

Weather and deadlines, Tomorrow planner (tonight, plan tomorrow's three slots from open requests), free actions, stat gates, the rank-up unlock copy, Confidant abilities and Arcana affinity, Calling Card targets, Mementos depths, Velvet Room (tips and fusing two open requests into one daily routine), Downtime.

### Reminders (API + picker UI)

Per task and per deadline, a reminder can be `off` (the default), `morning-of`, or `night-before`. A master switch `emailEnabled` also defaults to off. The cron emails an item only when that switch is on and the item is opted in. `POST /api/reminders/test` can still email the signed-in account address about one of that user's own items while either switch is off. It does not use a notification-address override. Per-item pickers live on task/deadline cards; **Settings → Reminders** holds the account-wide delivery settings (master switch, address, timezone, send times, test send). The HTTP contract is in `AGENTS.md`.

### Later tier (on main, on top of v1)

Adult-life framing (life stage, workdays, adult-admin templates, 9–5 Work presentation), part-time and full-time jobs with presets, per-currency pay balances and annual-leave/half-day exceptions, seasons and planned events (✦, a good day, not a deadline), Confidant dimming, Compendium (summon a past routine as a new open request), Hideout, All-Out Attack (end-of-day screen when all three slots are cleared), local spots (gym, library, café, park, home, plus custom spots) that filter the board, New Game+, Persona 3 / 4 themes, seasonal events + midnight eggs, weekly review + trophies, Calling Card PNG export, sound packs, background music, and optional licence-gated Persona 5 art on the P5 theme ([`docs/ASSETS.md`](ASSETS.md)).

Season flavour, from `SEASON_INFO`: spring = new routines, summer = long days, autumn = focus weeks, winter = slow and steady. Northern-hemisphere calendar months in `seasonForDate`.

## Explicitly not built

From the README, not a guess:

- A second login system. Sign-in is the email magic link (and Google when the server enables it).
- Battles or combat.
- Spending yen. It is a score only.

Hideout is read-only. The README says it has no chat and no social features.

Normalized SQL tables (`tasks`, `confidants`, `day_logs`, `deadlines`, `targets`, `target_steps`, `downtime`, `jobs`, `events`, `locations`) exist for later. The API does not write them. State is the `user_state.state` JSON blob.

## Out of scope unless Humza asks

Do not add a new system because it would be "more Persona". That includes a second login, combat, a shop, push notifications, another theme beyond Persona 5/3/4, social or chat features, and switching persistence off the `AppState` JSON. Ask first. Email reminders are the API above, not push notifications.

## Inferred — do not build on these as if they were the plan

- **Sync timestamp.** On load, if the API is reachable, the remote `AppState` replaces local state when `remote.createdAt >= local.createdAt` (`src/App.tsx`). `createdAt` is set in `emptyState()` and is not updated when the user edits. Two copies with the same timestamp take the remote one, including when the remote body is older.
- **All-Out Attack "once per day".** `aoaShownDates` is React state in `App`, not a field on `AppState`. A reload can show the screen again. `isAllOutAttack` needs three filled slots, all completed. An empty day does not count.
- **Jobs and stats.** `Job.stats` is commented as 1–2 stats. `AddJobForm` submits one stat.
- **Undo.** Completing a task and then undoing it removes the completion and does not remove XP. The README lists this as deliberate.
- **Frontend "Synced".** `checkApi()` treats any successful `/api/health` as synced. It does not require `database: "neon"`. The Deploy workflow does require that.
