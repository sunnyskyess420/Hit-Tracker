# Handoff — Sunnys Tokes Tracker

Written so another engineer/agent can pick this up cold. Read this, then `README.md`.

## What this is

A private, **single-file PWA** marijuana tracker. One `index.html` (~330 KB) holds markup, CSS and all JS. No build step, no framework, no npm install. Data lives in the user's browser only.

- Repo: `github.com/sunnyskyess420/Hit-Tracker` (branch `main`)
- Live: `https://sunnyskyess420.github.io/Hit-Tracker/` (GitHub Pages, deploy from `main` / root)
- Files: `index.html`, `chart.umd.min.js` (Chart.js 4.4.6, bundled), `sw.js`, `manifest.json`, `screenshot.jpg`, icons (+ `icon-512-maskable.png`), `weed-bg.png`, `hit-sound.wav`, `tools/check.js`, `tools/selftest.js`, `.github/workflows/check.yml`, `.github/workflows/selftest.yml`, `README.md`.

## Architecture in 60 seconds

- JS is one classic script, split into numbered banner sections (`===…===` + `N. TITLE`). Grep those headers to navigate.
- Global state: `log` (tokes), `checkins`, `stash`, `bustups`, `settings`. All persisted to `localStorage` + mirrored to IndexedDB.
- Keys: `hitTrackerLogV2`, `hitTrackerSettingsV2`, `hitTrackerCheckinsV2`, `hitTrackerStashV2`, `hitTrackerBustupsV2`, plus `hitTrackerVaultV1` (only when encryption is on) and `hitTrackerLockV1`.
- `settings` is the god object (limit, currency, costs, quick buttons, tags, theme, sleep window, counts…). Every new field needs: a default in `defaultSettings()`, normalization in `loadAll()` **and** `applyState()` (encrypted path), and sanitizing in `sanitizeImportedSettings()`.
- Rendering: `renderAll()` rebuilds stats, calendar, entries and text — debounced 250 ms. `renderCharts()` only runs when the chart dirty-flag is set (new/changed toke, stash record, or unit change), so logging a toke doesn't rebuild 7 Chart.js instances.
- Encryption: optional, opt-in. PBKDF2-SHA256 (210k) → AES-256-GCM. No PIN hash stored; a wrong PIN fails the GCM tag. `forgotPin()` **erases everything** (typed `ERASE`), by design.

## The toke-weighting rule (read before touching counts)

Everything that says "tokes" is derived, never stored per-entry:

```
entryTokes(e) = entryAmount(e) / gramsPerToke(e.device)
```

- `entryAmount` = explicit grams on the entry → per-device grams (`settings.deviceGramsPerHit`) → `settings.defaultGramsPerHit` (default **0.02 g**).
- `gramsPerToke` uses the same chain, so an entry logged without a weight counts as exactly **1 toke**.
- Example: the Joint quick button is 0.1 g → 0.1 ÷ 0.02 = **5 tokes** in the calendar tally, streaks, trends and "Tokes remaining".
- Counts can be fractional (`fmtTokes` rounds to 0.1). Limits can be set in grams *or* toke-counts (`settings.limitUnit`).
- **Physical counts always win**: `settings.inventoryFix` (Count it) replays history from the real weighing, overriding estimates. Never let a calculated number beat what the user weighed.

## Verify before you ship

```powershell
node tools/check.js          # syntax, duplicate ids, getElementById targets, assets
npm i -D playwright; npx playwright install chromium   # once
node tools/selftest.js       # headless Chromium run of index.html?selftest=1
```

The in-app suite is **73 assertions**; `tools/selftest.js` exits non-zero and prints failure names. State is restored after; nothing is saved.

CI (`.github/workflows/check.yml`) runs `node tools/check.js` on every push. `.github/workflows/selftest.yml` runs the headless suite too — it was written locally but the stored push token lacked `workflow` scope, so it may still be untracked; if `git status` shows it, push it with a token that has that scope (or ask the user to add the file via the GitHub web UI).

Pages deploy takes **1–3 minutes** after a push. `raw.githubusercontent.com` updates instantly, the `github.io` URL lags. Don't conclude a push failed from the live site; check `https://api.github.com/repos/sunnyskyess420/Hit-Tracker/actions/runs`.

## Environment traps (learned the hard way)

1. **Files are UTF-8 with CRLF.** Do not edit with PowerShell `Set-Content -Encoding utf8` — it writes a BOM and, worse, `Get-Content -Raw` without `-Encoding UTF8` decodes as ANSI and double-encodes the whole file (all `•`, `—`, emoji turn to mojibake). Use Python with `newline=""` and preserve CRLF, or the `edit`/`apply_patch` tools which handle it.
2. **Emoji/symbols in source are real characters**, not escapes. Anchoring a patch on `"\u2014"` won't match a literal `—`.
3. **`<body>` appears twice** (app + print report template). Anchor on something unique.
4. **`playwright` is not a repo dependency** — it's installed ad hoc for `tools/selftest.js`. On this machine it lives outside the repo; use `NODE_PATH` or install locally if `require('playwright')` fails.
5. Git identity is already configured in this working copy; pushes work without prompting. Build commits on top of `origin/main` — no force-push.

## Current feature set (do not regress)

Screen order: **Take a Toke** card (log button, quick chips, Undo/Add details/Daily check-in, Bust up + Reup, then the Today block — limit ring, Left/Used today, Extra from yesterday, Since last toke) → **Calendar** (heatmap, big number = tokes/day, colour = grams; tap a day for details + Done button) → **Entries** → **Weed left** (stash maths, Bust up / Reup pair, Manage stash, Count it) → **Patterns** (incl. folded-in week summary) → **Mood & sleep vs usage** → **Vape & concentrate** → charts (**Trend** with 7/14/30/90 d switch, Weekly totals, By hour/weekday/device/size).

One-tap logging; editable/deletable quick buttons; per-toke details (mood/stress/energy/sleep/social/tags/strain/grams/cost); habits stick, moments don't; remembered grams per device; daily limit in grams or tokes with carry-over (`computeGoalBank()`); stash with **chronological ground replay** (`stashBreakdown()`); **Count it** physical override + calibration prompt; bust-ups with configurable amount and real timestamps; T-break; check-in nudge; **sleep window** (excludes overnight hours from gap maths); three themes (neon/earthy/groovy); PIN + panic + optional encryption; verified backups; CSV/JSON; print report; PWA shortcuts + manifest screenshot; undo toasts.

## Rules the product follows

- **Never block logging.** Limit messages are informational.
- **No shame language**, no "goal" wording — it's a *limit*.
- **Estimates must be correctable**: the app guesses grams per toke; Count it and calibration exist so the user can overrule it.
- **Never touch stored data** during a code change. Migrations are additive (settings is at version 9 — the hit→toke quick-button label rewrite); `loadAll()` must tolerate any older shape.
- Storage keys still say `hitTracker*` — that is deliberate, do not "fix" them.

## Known rough edges / next steps

- `avgDaysBetweenBustups` still uses calendar dates, not the sleep window.
- No strain list screen or per-strain stats; no filter-by-strain dropdown.
- Print report still uses `•`/`»` glyphs in its legend (correct for paper, but inconsistent with the app's icons).
- The app is English-only, and copy is deliberately plain.
- `.github/workflows/selftest.yml` exists locally but is untracked (token scope, see above).

## Quick local start

Open `index.html` directly (file://). Phone: *Add to Home Screen* (help text covers Samsung Internet fallback). Data is per-origin — `file://` and the hosted URL are **separate stores**; move data with Backup JSON → Import JSON.
