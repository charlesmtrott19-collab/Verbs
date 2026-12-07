# Verbes tests

These tests check the app without changing it. They load `index.html` and `verbs.js` in a simulated browser (jsdom). The app never loads them, so they do nothing on the live site.

## Setup (once, on a laptop)

1. Install Node.js 18 or later (the LTS version from nodejs.org).
2. In the repository folder, run `npm install`.

## Commands

| Command | What it does | When to run it |
| --- | --- | --- |
| `npm test` | All tests: 92 run, plus 2 that need a real export (about 30 seconds) | After every change, before uploading |
| `VERBES_EXPORT=path/to/backup.json npm test` | Also runs the real-data checks on one of your exported backups. Keep the file outside the repository: your data must never be committed, because the site is public. | Before deploying a change to scheduling |
| `npm run validate` | Checks verbs.js: the app's own validation plus consistency checks (stems, auxiliaries, agreement, English subjects, sounds-like text). Exits with an error if anything is wrong. | Every time verbs.js changes |
| `npm run export-forms` then `python3 tests/reference_check.py` | Compares every form with an independent conjugator (needs `pip install mlconjug3`) | When verbs are added or corrected |
| `node tests/make-golden.js` | Rewrites the expected outputs from the current app | Only when a change to tables or planning is intended |

## What the tests pin

- **app.test.js:** the app loads with no errors; all 267 verbs pass validation; the card model (1,136 cards); the first day's plan respects the new-card caps.
- **golden.test.js:** full conjugation tables for 11 sample verbs, and what the planner introduces over 30 days from a fresh start.
- **scheduler.test.js:** every scheduling rule: Good on time and late, Hard, misses on new cards and 1-day reviews, the miss ladder, the constants, and randomised invariants.
- **scheduler-plan.test.js:** at most 120 reviews a day, most at risk first, with new cards paused while any wait; after a 7-day break no day goes over 30 minutes.
- **cardmodel.test.js:** key cards and their person sampling, introduction order, expression, impersonal and pattern cards.
- **session.test.js:** one Start for the day and one session through both blocks within budget; a session left from an earlier day closing.
- **grading.test.js:** in a scheduled session and in Library practice: the front offers only Show answer, keys 1, 2 and 3 reveal before they grade, Hard is graded and logged, and a first-try miss on a new card leaves it new and due tomorrow.
- **hints.test.js:** the front of a card gives no hints (no infinitive, tense, base verb or il/ils note); the answer shows everything.
- **phase2.test.js:** a schedule reset clears missed days; a tapped missed day runs that day's session as real reviews and is filed under that day; the voice button writes a voice off for a card's line.
- **data-safety.test.js:** backup copies (two imports in a row stay restorable; the newest 3 are kept; Import changes nothing if no copy can be kept), no double-advance after a crash, the review log (one record per first try, Undo removes it, it survives export and import, Reset keeps it), and audio-cache eviction.
- **progress.test.js:** the status behind the Library rings, the verbs-done figure, and Library practice leaving the schedule and log alone.
- **sync-tasks.test.js:** two devices stay identical through GitHub sync; missed days stay owed and catch-up sessions bring their own new cards; a stale session never comes back from sync.
- **feedback611.test.js:** English for regular verbs, full tables on answers, rings that fill in quarters, the second pass.
- **verb-data.test.js:** impersonal and reflexive verbs, the -ger and -cer groups, hints on shared English prompts, expressions and families.
- **audio.test.js:** no OpenAI address or key in the app, a recorded clip for every session card, clips fetched only from audio/ and then kept on the device, and tools/make-audio.js (estimate first, needs yes, resumable).
- **ui.test.js:** the type scale, 44 px tap targets, 3:1 control borders, two tabs, and the study keys.
- **validate.test.js:** today's verbs.js passes, and five deliberate mistakes are each caught.
- **real-export.test.js:** (needs `VERBES_EXPORT`) opening the app on your data changes no step or due date, and a year with a 7-day break never exceeds 30 minutes a day.

## When a change is intended

Tests named `CURRENT (Phase n changes)` pin behaviour that a phase was planned to change. When a phase changes such behaviour, update the test in the same commit. For an intended change to tables or planning, run `node tests/make-golden.js`, read the diff of `tests/fixtures/`, and commit it with the change.

## How the loader works

`tests/lib/load-app.js` inlines verbs.js and the scripts into the page in memory. It gives each page its own in-memory IndexedDB (the `fake-indexeddb` package; jsdom has none) and reports "reduced motion", so cards change at once. It also adds one line exposing internals as `window.__verbesTest`. It never writes to the app files.

## Recording the audio (tools/make-audio.js)

The app plays clips recorded in advance (audio/manifest.json and audio/<voice>/*.mp3), falling back to the browser voice. Record them on a laptop:

1. `node tools/make-audio.js --dry-run` shows how many clips are missing and the estimated cost. It spends nothing.
2. `OPENAI_API_KEY=sk-... node tools/make-audio.js` records what is missing after you type yes. Stop and rerun at any time; finished clips are kept.
3. Options: `--voices marin,cedar` (the default), `--full` (also every line a play button can say), `--limit N` (only the first N lines in study order), and `--prune` (delete clips the app no longer uses).
4. Commit the audio/ folder with the change.
