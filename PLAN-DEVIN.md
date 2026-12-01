# Sunnys Tokes Tracker — plan for Devin

Audit date: 30 Nov 2026 · commit `3e25cf1` · app is a single-file PWA (`index.html`, 330 KB) served from GitHub Pages.

## Ground rules (do not break these)

1. **Never rename or rewrite storage keys** — `hitTrackerLogV2`, `hitTrackerSettingsV2`, `hitTrackerCheckinsV2`, `hitTrackerStashV2`, `hitTrackerBustupsV2`, `hitTrackerVaultV1`, `hitTrackerLockV1`. Data loss is the only unrecoverable failure here.
2. **Migrations are additive.** Read old shapes, write new ones, never delete a field a user might still have.
3. **Stay single-file.** No build step, no bundler, no CDN. Chart.js stays bundled locally.
4. **Files are UTF-8 with CRLF.** Don't run them through PowerShell `Set-Content`; use Python with `newline=""` or the editor's own writer.
5. **Before every push:** `node tools/check.js` must pass, and the in-app suite (`index.html?selftest=1`) must be green.
6. **No force-push, no history rewrite.** One logical change per commit.
7. Estimates stay correctable: physical counts and manual edits always win over calculated values.

---

## Phase 1 — Delete dead weight (15 min, zero risk)

| Item | Why | Action |
|---|---|---|
| `lighting-weed.mp3` (198 KB) | No longer referenced anywhere; the app plays `hit-sound.wav` | Delete file |
| `hit-tracker-backup.json` (0 bytes) | Empty leftover | Delete file |
| `hit-tracker-backup-fixed.json` (82 KB) | One-off repair file, not part of the app | Delete file |
| `sw.js` ASSETS | Lists `./index.html` twice | Deduplicate |
| `sw.js` cache name | Bump so clients drop the deleted MP3 | `sunnys-tokes-tracker-v7` → `v8` |

**Acceptance:** repo has no unreferenced assets; `node tools/check.js` passes; app loads offline after one visit.

**Keep `hit-tracker.html`** — 533 bytes, redirects old bookmarks. Not worth breaking anyone's link.

---

## Phase 2 — Remove the genuine redundancy (half day)

### 2a. Two charts that are the same chart
`30-day trend` and `Daily usage — last 14 days` are the same line chart with a different window.

- Keep one card, titled **Trend**.
- Add a small range switch: `7d · 14d · 30d · 90d` (pill buttons, same style as the Entries range buttons).
- Delete the second canvas, its note, and the `countByDay`/`gramsByDay` call that fed it.

**Acceptance:** one line chart; switching ranges redraws; note under it updates; no orphan ids in `check.js`.

### 2b. `Weekly report` duplicates `Patterns`
The text card repeats what Patterns already shows (this week vs last, average gap, cost).

- Move the two useful sentences (week-over-week change, estimated spend this week) into the Patterns card as a short paragraph under **Activity**.
- Delete the `Weekly report` card and `renderWeeklyReport()`.

**Acceptance:** Patterns still states the week-over-week change in plain words; no duplicated numbers on screen.

### 2c. Settings that say the same thing twice
`Daily limit`, `Sleep window`, `Bust-up`, `Quick-log mode`, `Stash alert`, `Cost`, `T-break & reminders` each appear as their own `<h2>` inside the tabs. That's fine, but three of them repeat the same explanation text as the field label.

- Keep one line of explanation per section, delete the rest.

**Acceptance:** Settings reads shorter without losing any control.

---

## Phase 3 — Close the testing gap (highest value, 2–3 h)

The app has **73 assertions** in `runSelfTests()` and **CI never runs them**. `check.js` only validates syntax, ids and asset references — that's why a broken `init()` once shipped silently.

1. Expose the result: at the end of `runSelfTests()`, set `window.__selfTests = {passed, failed, failures[]}`.
2. Add `.github/workflows/selftest.yml`:
   ```yaml
   - run: npm i -D playwright && npx playwright install --with-deps chromium
   - run: node tools/selftest.js
   ```
3. `tools/selftest.js`: launch headless Chromium, open `index.html?selftest=1`, wait for `window.__selfTests`, exit 1 with the failure names if any.

**Acceptance:** a deliberately broken function (e.g. `entryAmount` returning 0) makes CI red; a clean push is green.

**Why it matters:** every change Devin or I make is currently verified by hand. This is the one item that protects all the others.

---

## Phase 4 — Performance and polish (half day)

1. **Stop redrawing every chart on every toke.** `renderAll()` destroys and rebuilds all 7 Chart.js instances. Add a `dataChanged` flag: only call `renderCharts()` when an entry, stash record or unit setting changed; otherwise update text only.
   *Acceptance:* logging a toke on a 200-entry log keeps the chart instances (check `charts` object identity), page doesn't flash.
2. **Debounce `renderAll`** during rapid taps (250 ms trailing).
3. **Toast accessibility:** `role="status" aria-live="polite"` on the toast container.
4. **Ring label:** the SVG progress ring has no accessible text; add `role="img"` + `aria-label` with the "x of y used" string.
5. **Reduce WAV weight:** `hit-sound.wav` is 221 KB mono 44.1 kHz for 2.5 s. Re-encode at 32 kHz mono (≈160 KB) or trim trailing decay by 400 ms.

---

## Phase 5 — Install reliability (1 h)

Brave on Android reports "this app can not be installed" while Chrome installs fine. Manifest is now standard (`display: standalone`, no `id`, no WCO override), so what's left is Brave's own gate.

1. Keep the in-app **Install app** button (already wired to `beforeinstallprompt`).
2. Add one line to the install help: *"If your browser refuses, open the site in Samsung Internet → ⋮ → Add page to → Home screen."*
3. Add `screenshots` to `manifest.json` (one 1080×1920 screenshot, ~60 KB) so the install sheet shows a preview instead of a blank card.

**Acceptance:** Chrome installs from the menu; Samsung Internet installs; help text covers both.

---

## Phase 6 — Docs (30 min)

`HANDOFF.md` still describes "hits" and pre-toke-weighting maths; `README.md` is closer but lists features that moved into Settings.

- Rewrite both against the current screen order: Today → Take a Toke → Calendar → Entries → Patterns → Mood & sleep → Weed left → Vape & concentrate → charts.
- Document the toke-weighting rule (a joint counts as ≈4 tokes) and where it comes from.
- Add a short "known limits" section: single device, localStorage first, AdGuard/browser shields can block the service worker.

---

## What to leave alone

- **Single-file architecture.** It is why the app is portable and why it still works offline years later.
- **The ground/nugs replay.** It is fiddly but correct; it took three attempts to get right.
- **Physical count overrides everything.** Never let a calculated number beat what the user weighed.
- **No shame language.** Limits are limits, never goals; no "heavy/light" judgement words.
- **The tally in the calendar** (big number per day, colour by grams).
- **Bundled Chart.js.** Removing the CDN dependency was deliberate.

## Suggested order

1. Phase 1 (5 min, deletes only)
2. Phase 3 (protects everything after it)
3. Phase 2 (the visible win: fewer, clearer cards)
4. Phase 4 → 5 → 6

Each phase is its own commit, and each one ends with `node tools/check.js` plus a manual pass at `index.html?selftest=1`.
