# Changelog

All notable changes to Take Your Day. Dates are from the git history;
the app was built in a burst across 10–11 December 2026, so most of
the story is those two days.

## Unreleased

- Optional licensed Persona 5 art via `@hum2a/persona5-assets`: curated
  pull at `predev` / `prebuild`, Deploy secret `P5_ASSETS_KEY`, Arcana
  portraits on Confidant cards, Velvet / Mementos backdrops, celebration
  and onboarding art on the Persona 5 theme. Missing key keeps the
  original UI. Mapping: `docs/ASSETS.md` (shipped on `main` via #36).
- Docs polish: README hero + shields.io badges, mermaid architecture,
  scripts/testing tables, assets section, related projects; stale notes
  fixed in `docs/PRODUCT.md` and `docs/ASSETS.md`.

## [1.0.0] — 2026-12-11

The decided feature set is complete — and then some. The planned
0.1.0 step was skipped at the owner's call: straight to 1.0. Semver
from here (patch for fixes, minor for features). First open after
updating shows a one-time Version 1.0 celebration; the headline list
lives permanently in Settings → What's new / About.

What's inside 1.0:

- **The day loop** — three slots a day (framed around real life:
  Student, 9–5 worker, Shift work, Freelance, Carer/other), five
  social stats with ranks, Confidants with Arcana, affinity, abilities
  and stat gates, Mementos requests with recurring depths and floors,
  Calling Card targets, weather + deadlines, Tomorrow planner, free
  actions, Downtime, Hideout, local spots, All-Out Attack, New Game+.
- **Velvet Room** — habit fusion and the Compendium of every routine
  ever made.
- **Jobs / Work** — part-time and full-time jobs from your own presets
  (workplaces, roles, currencies), per-currency balances that are
  never converted or summed, auto-created workday shifts, annual
  leave and half days.
- **Three themes** — Persona 5 (red/black, the default), Persona 3
  (deep blue, moonlight) and Persona 4 (bright yellow, Midnight
  Channel), picked in Settings and kept on the device.
- **Music + sound** — an original synthesized groove per theme (or
  your own music file, stored only on your device), eight original
  sounds voiced per theme as sound packs, master mute.
- **Accounts + sync** — Better Auth sign-in (email magic link, Google
  when configured), per-user state on Neon, honest sync states,
  local-only mode that never pretends.
- **Email reminders** — per task or deadline: off, morning of, or
  night before. Off by default at both switches, sent once, never
  twice, with a test-send button.
- **Persona pickers everywhere** — no native dropdowns; stats, slots,
  Confidants, Arcana, dates, filters and settings all use the shared
  chip/card picker system.
- **Seasonal events + midnight eggs** — Christmas and New Year
  flavour per theme, and a Midnight Channel / Dark Hour surprise in
  the first minute after midnight.
- **Weekly review + trophies** — a Sunday broadcast of your week in
  Stats, and a 22-trophy cabinet. Celebration only: nothing can be
  lost, rest days pause chains instead of resetting them.
- **Calling Card export** — share any target as a themed 1080×1350
  image, rendered on-device.
- **Usability throughout** — onboarding with a sample day, toasts with
  undo for deletes, Fill my day, a last-14-days XP chart, deadline
  countdown chips, export/import, and a stale-cache-proof PWA shell.

## [0.0.1] — 2026-12-10 to 2026-12-11 (the building period)

Everything above was built under this version number, in batches:

- **2026-12-10** — MVP day loop, then v1 (weather, deadlines,
  Tomorrow planner, stat gates, abilities/affinity, Calling Cards,
  Mementos depths, Velvet Room, Downtime), the later tier (jobs/yen,
  seasons/events, Compendium, Hideout, All-Out Attack, local spots,
  New Game+), the Persona restyle, and the Worker + Neon deploy
  plumbing (PRs #1–#13).
- **2026-12-11, infrastructure** — single-Worker serving (app + API,
  same origin), per-user Better Auth sessions, per-item email
  reminders on the Worker cron, and the blank-screen fix for stale
  installed copies (PRs #14, #18, #20–#22).
- **2026-12-11, app batches** — usability refinement (#15), Phantom
  Thieves logo icon set + Persona 5 theme designation (#16), sound
  engine (#17), Settings/Fill my day/XP chart/undo (#19), adult/9–5
  tailoring (#23), Persona pickers (#24), bespoke component effects
  (#25), job presets/currencies/full-time jobs (#26), reminder
  picker UI (#27), background music (#28), Persona 3 theme (#29),
  Persona 4 theme (#30), seasonal events + midnight eggs (#31),
  weekly review + trophies (#32), Calling Card export + sound packs
  (#33).
