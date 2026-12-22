# Crochet Counter handoff

Current state as of December 22, 2026, after the v1.6 deployment and local pattern paste review. Read this first. The full session by session history is in the [session log](session%2Dlog.md); where the two differ, this file is current. App paths are relative to `stitch-counter/`.

## 1. Project overview

**Purpose.** A crochet round and stitch counter for iPhone that follows a written pattern. Paste the pattern lines for one piece, and the app shows each round's groups as a checklist, counts stitches, moves to the next round on its own and never loses your place.

**Target users.** First the owner, who crochets amigurumi on an iPhone 13 Pro and installs the app to the Home Screen. Later, other crocheters, if the app is monetized or moves to the App Store.

**Vision.** Phase 1 is an offline web app. Then pieces within a project, counting comfort, project life and tools (see the [roadmap](roadmap.md)), then native iPhone and Android apps with widgets and Lock Screen counting ([native apps](native%2Dapps.md)), an Apple Watch counter (Phase 2) and a tactile ESP32 counter (Phase 3).

**Guiding principles.**

* **Position and Undo are sacred.** Every count change saves with its Undo step in one transaction. A failed write keeps the last saved state. Every data change ships with a migration that keeps position and Undo.
* **Everything on device.** No server, no account, no tracking. Backups are versioned JSON files the user keeps.
* **One counter, no parallel state.** The checklist, Rounds list and resume text are all read from the round and stitch position.
* **Never guess what a pattern means.** Unclear lines are errors that say what to write, never a silent reading.
* **Accessible by default.** No color alone, inactive controls stay focusable and say why, focus never gets lost, important changes are spoken.
* **Pure, portable logic.** Counting and parsing are pure functions checked by shared JSON fixtures that future Swift or Kotlin ports must pass.
* **Small reviewed batches.** Plain language, no dashes in docs or UI copy.

## 2. Current implementation

**Stack.** TypeScript, Preact, Vite, IndexedDB, hand written CSS in `index.html`, a service worker for offline use. No component library and no runtime dependency besides Preact. Tests use Node's built in test runner with `fake-indexeddb`. Node `^22.18` or `>=24`. Run `npm ci`, `npm run dev`, `npm test`, `npm run build` (build runs the typecheck first).

**Hosting.** https://fernandanauata.github.io/personal-projects/stitch-counter/ on GitHub Pages. The root workflow `.github/workflows/deploy.yml` tests, builds and publishes on every push to `main`. The Vite base is `/personal-projects/stitch-counter/`. Keep the manifest, icons, worker scope and cached URLs under that path, and keep the database and cache names unique, because other Pages projects share the origin. Data saved on a development URL belongs to that origin only.

**Key files.**

<table>
<thead><tr><th>File</th><th>Role</th></tr></thead>
<tbody>
<tr><td><code>src/counter.ts</code></td><td>Pure counter state (version 2) and <code>transition</code>: add, addBatch, checkGroup, uncheckGroup, nextRound, resetRound, undo, setDefaultTarget, setAutoAdvance. <code>getProgress</code> gives target, remaining, overage, pattern round, current group, <code>patternFinished</code>, <code>pastPattern</code>. <code>focusAfterRoundChange</code></td></tr>
<tr><td><code>src/pattern.ts</code></td><td>Pure parser: <code>parsePattern(text)</code> returns <code>{ rounds, errors }</code>. Limits and the stitch table live here</td></tr>
<tr><td><code>src/patternPreview.ts</code></td><td>Pure preview rows and summary for Setup</td></tr>
<tr><td><code>src/rounds.ts</code></td><td>Pure <code>roundRows</code>, <code>extraRound</code>, <code>resumeText</code>, <code>resolveLaunch</code></td></tr>
<tr><td><code>src/backup.ts</code></td><td>Project and preference types, validation (light and strict), version 1 migration, <code>validateBackup</code></td></tr>
<tr><td><code>src/storage.ts</code></td><td>IndexedDB: open and upgrade, one transaction per action, preferences, import, <code>readRawData</code>, waiting for writes before a reload</td></tr>
<tr><td><code>src/main.tsx</code></td><td>App shell: navigation, resume, saves and errors, export and import, update banner, load error screen</td></tr>
<tr><td><code>src/screens/</code></td><td>Projects, Counter, Rounds, Setup, Settings</td></tr>
<tr><td><code>src/announcer.ts</code>, <code>src/inactive.ts</code>, <code>src/download.ts</code></td><td>One live region; <code>aria-disabled</code> with a reason; JSON download</td></tr>
<tr><td><code>src/wakeLock.ts</code>, <code>src/update.ts</code>, <code>src/sw.js</code></td><td>Keep screen awake on Counter; update checks; cache first worker that takes over at once</td></tr>
<tr><td><code>index.html</code></td><td>All styles and palette tokens, light and dark</td></tr>
</tbody>
</table>

**Data.** Database `fernandanauata.stitchcounter`, schema 3. Store `counters` (key `counterId`) holds one project per record: IDs, name, notes, archived, `position { round, count }`, `history` (latest 50 positions) and `settings { defaultTarget, autoAdvance, pattern: { source, rounds } | null }`. Store `preferences` holds one record `app`: `sound`, `keepScreenAwake`, `lastProject`, `lastPage`. Backups are version 2 and still import version 1 (migrated the same way as the schema upgrade).

**How the main features work.**

* **Projects.** Create with a name and starting round, rename, duplicate, archive, restore, delete with confirmation. Each shows where it stopped, such as "R23, stitch 14 of 42", "R7, extra round 1 after the pattern, stitch 3 of 24" or "Pattern complete". Messages appear above the project they concern, and focus moves to a neighbouring project after archive, restore or delete.
* **Counter.** Round, "N of M stitches", remaining or over target, the round's pattern line, and a checklist of groups ("N of M groups done"). Add stitch takes most of the screen. Below: +10 stitches or Add remaining N, Undo, Next round (Keep counting after the pattern), Reset round with confirmation. A tap on the current group checks it; a tap on a done group unchecks it and every later one. Finishing a round shows "Round N complete" and moves on. Finishing the last pattern round shows a Pattern complete panel instead of Add stitch. Rounds after that carry an "Extra round N" badge.
* **Rounds.** Every pattern round marked Done, Current or Upcoming in words and marks, scrolled to the current one, with Open counter. An extra round gets its own row below the pattern.
* **Setup.** Name, default target, pattern lines with a live preview and error list, auto advance, notes. Save reads "Save setup", "Save changes", "Saving…" after 500 ms, then "Saved ✓". Nothing saves while the pattern has errors. Leaving with unsaved edits asks first.
* **Settings.** Sound, Keep screen awake, Export backup, Import backup (validated in full, confirmed, then one atomic replace), and the version label such as "v1.5 · 9384743".
* **Resume.** The last project and page (Projects, Counter, Rounds or Setup, never Settings) reopen at launch, falling back to the first active project's Counter.
* **Updates and errors.** A new build shows "Update ready" with Reload, which waits for open saves. A newer database in another tab shows "A newer version is open". If saved data cannot be opened, the load error offers Reload and Download saved data (every record exactly as saved).

## 3. Completed work

<table>
<thead><tr><th>Session</th><th>What it delivered</th><th>Key commits</th><th>Verified</th></tr></thead>
<tbody>
<tr><td>0, 1a</td><td>Plan, pure counter, shared transition fixtures</td><td>early history</td><td>Tests</td></tr>
<tr><td>Persistence, Pages, wake lock</td><td>IndexedDB, deploy, Keep screen awake</td><td>early history</td><td>iPhone lock and relaunch</td></tr>
<tr><td>1b</td><td>Install and offline</td><td><code>da18079</code></td><td>iPhone airplane mode relaunch with Undo</td></tr>
<tr><td>1c, 1d</td><td>Four screens, backups, schema 2, wake retry</td><td><code>d4496f1</code>, <code>744265a</code></td><td>iPhone wake, sound, lock</td></tr>
<tr><td>Counting pass</td><td>Starting round, guided repeats (later replaced)</td><td><code>92cce38</code></td><td>Browser</td></tr>
<tr><td>F1</td><td>Reliable updates, build label</td><td><code>7008d19</code></td><td>iPhone, December 11</td></tr>
<tr><td>C1 to C4</td><td>Parser, schema 3 migration, Setup paste, Counter checklist</td><td><code>d4cc915</code>, <code>e706f04</code>, <code>e7f3635</code>, <code>958564f</code></td><td>Browser with a real pattern, synthetic migration gate</td></tr>
<tr><td>Accessibility batches 1, 2, inactive states, palette</td><td>Create form and Setup safety, announcer, focus after project actions, focusable inactive controls, palette v1.5</td><td><code>d120057</code> to <code>015250a</code></td><td>Browser; screen reader pass deferred</td></tr>
<tr><td>Pattern complete, period headers</td><td>Last round stays put; <code>R1.</code> headers</td><td><code>f0a8471</code>, <code>9384743</code></td><td>Deployed; period paste checked on iPhone</td></tr>
<tr><td>C5</td><td>Rounds list, resume at launch</td><td><code>648da7a</code></td><td>Browser</td></tr>
<tr><td>C6 review</td><td>Nine ranked findings</td><td><code>1c9478e</code></td><td>Read only review</td></tr>
<tr><td>C6 fixes</td><td>Last stitch double tap, focus after a round change, amigurumi wording, saved data download, lenient resume, strict import rounds, fixtures, extra rounds</td><td><code>63f2f52</code>, <code>4dd6026</code>, <code>7e73960</code>, <code>78fe527</code>, <code>d346c8d</code>, <code>b216d83</code></td><td>133 tests, build, browser pane at the Pages path</td></tr>
</tbody>
</table>

**C6 verification.** All 133 tests, TypeScript checking and the production build passed. In the browser pane, keyboard checks moved focus to R2's current group after finishing R1, and to Add stitch after a round followed by one with no line. Two clicks on the last stitch stopped at 4 of 4 with focus on the Pattern complete panel. Undo, Keep counting, the extra round badge, the Rounds row and the Projects text matched. No console errors. The 94 round lines in the local pattern samples parse exactly as before the wording changes. Not checked: the load error screen in a browser (tests only), VoiceOver, a real iPhone.

## 4. Product decisions

### Counting

* A project starts at its chosen round with 0 stitches. Add stitch acts at once, with a visual change and optional sound (iPhone Safari has no vibration).
* The target is the pattern round's total, otherwise the default target. Landing exactly on it shows "Round N complete". A pattern round always moves to the next round at 0 in the same action, except the last pattern round, which stays and shows Pattern complete; counting stops there until Keep counting. A round with no pattern line follows the auto advance setting.
* Undo restores the position before any counting action, including one that advanced a round. 50 steps per project survive reloads. An action that changes nothing saves no step. Reset at 0 is inactive.
* Settings and pattern edits never move the position or touch Undo. A lower total shows the overage.
* Next round can be used early. Keep counting starts an extra round with the default target, which is never shown as part of the pattern.
* Actions are serialized and each saves immediately. Round and count stay within safe integers.

### Pattern lines (crochet conventions)

* One round or range per line. Headers `R7:`, `Round 7:`, `Rnd 7:`, with `:` or `.`. Ranges `R8 to R12:` or `R8-R12:`, where a hyphen or an en dash works, with or without spaces. Blank lines, code fences and `#` lines are skipped; line numbers still count them. Two rounds on one line is an error.
* Items separated by commas: `[count] stitch [FLO|BLO]`, or a group `(…) xN` with `x`, `X`, `×` or `*`. A count may follow the stitch (`sc 6`). Square brackets holding stitches and followed by a repeat (`[sc, inc] x6`) are a group; other square brackets are notes. A single stitch can repeat (`inc x6`). Nesting is an error, and a group needs its repeat.
* Stitches made: `sc hdc dc tr st` 1, `inc` 2, `dec invdec sc2tog hdc2tog dc2tog` 1. The total counts stitches made. `ch` and `sl st` stay in notes (decided December 11).
* Total: `= 42`, `= 42 sts`, or `(42)` at the end. A mismatch is "adds up to 42, not 40". Magic ring: `in MR`, `into MR`, `in a magic ring`, `in a magic loop`, at the end. One final period is ignored.
* `6 sc around` is 6 sc. `sc around (18)` and `inc in each st around (12)` take the count from the total and must be alone on the line. Errors instead of guesses: `sc around` with no total, `2 sc in each st` (an increase), `6 sc 6`, a total `around` cannot make.
* Each bad line gets one error with its line number and a hint. Rounds may skip or come out of order but may not overlap. Limits: 20,000 characters, counts and repeats 1 to 999, rounds 1 to 9999, 1,000 checkboxes per round, 500 rounds.
* One pattern section per project for now. Pieces and "Make 2" copies are roadmap Phase P.

### Checklist

* One checkbox per repeat of a group and per item outside a repeat. A group is done when the count reaches its end. Checking moves the count to the group's end as one Undo step. Only the current group can be checked. Add stitch and the batch control work inside a group.
* Unchecking a done group moves the count to its start and clears every later group, one Undo step, with "Group 2 unchecked" or "Groups 2 to 4 unchecked" shown below the list.
* Focus stays on a checked group unless the check finishes the round; then it moves to the next round's current group, or Add stitch.

### Data and recovery

* Schema upgrades run inside the upgrade transaction. Any record that cannot be upgraded aborts the whole upgrade, leaving the old data untouched, and the load error offers the raw download.
* Saves use a light check, so stricter rules can never block counting on saved data. Imports and Setup saves also check every round field the screens read.
* Resume preferences fall back to their defaults when missing or invalid. Sound and keep awake are required.
* Version 1 targets migrate to `N st` lines and guides to equal groups with the instruction as a note.

### Accessibility

* Inactive controls use `aria-disabled` plus a click guard, one dashed, unfilled style, and a reason (visible under Save, hidden text elsewhere).
* One persistent polite live region (`announce`) for status messages. Messages never cover the focused control (WCAG 2.4.11).
* Approved for v1.6, not built: count announcements. The count stops being live, so taps are silent. Round changes speak "Round 29", completion speaks "Round 28 complete. Round 29" once, an Undo across a round speaks "Back to round 28", the last round speaks "Pattern complete", and a "Read current count" button beside Undo speaks the round, count or groups.

### Technical

* Preact over hand written DOM; IndexedDB over localStorage for transactions; no backend. The worker calls `skipWaiting`, and registration uses `updateViaCache: 'none'`. Fixtures are the contract for ports.

## 5. Design direction

* **Palette.** Coral, rose, blush and sage tokens in `index.html`, light and dark, with contrast ratios recorded in [palette](palette.md). Only `text` goes on coral and sage fills. The focus ring uses the text color.
* **States never rely on color.** Done: sage fill, check mark, solid edge. Current: 2px heavy edge, bold. Upcoming or inactive: dashed or dotted edge, no fill. Current screen: filled with a 2px edge. Errors and success: mark, sentence and a left bar. Extra round: a bordered "Extra round N" badge plus a sentence.
* **Layout.** Add stitch is always the largest target. The checklist scrolls inside at most 30 percent of the screen and scrolls itself, never the page. Targets at least 44 px. Respect reduced motion. Messages sit in the page flow next to what they concern.
* **Copy.** Short plain sentences, numbers as digits, no dashes, words alongside marks ("Done", "Current").
* **App icons** stay purple until the user redraws them in Figma.

## 6. Known limitations

* **Pattern syntax still unsupported:** multi word stitch names, loop markers on a whole group, `in MR` mid line, a total in square brackets like `[18]` (kept as an unchecked note), and whole multi piece patterns in one paste.
* **Round gaps:** the counter visits missing round numbers using the default target. The completion message counts only rounds defined in the pattern.
* **Accessibility:** count announcements and Read current count are implemented locally. Actual VoiceOver speech, keyboard navigation, and the remaining items in [the accessibility review](../ACCESSIBILITY_REVIEW.md) still need a device pass.
* **Technical debt.** No UI test harness (screens are checked by hand or in the browser pane). `duplicate` skips validation. WebKit can evict web app data, so backups matter.

## 7. Roadmap

* **Done:** Phase 1 counting, offline, screens, F1, C1 to C6 code.
* **Now:** finish Phase A. Verify the pattern paste fix on iPhone after approval and deployment, then run the combined field trial and VoiceOver pass.
* **Next:** The deferred accessibility test pass, which must happen before Phase 1 is called complete or before Phase 2, whichever comes first.
* **Later, in order:** P pieces, D counting comfort, E project life, V pattern viewer, G tools and stash ([roadmap](roadmap.md)), then H native apps, starting with a Capacitor wrapper on iPhone ([native apps](native%2Dapps.md)). T pattern translator is on hold until the app is monetized or a free model can read patterns.
* **Phase 2, Apple Watch:** standalone SwiftUI counter with haptics, reusing the fixtures. Decide standalone or synced, and weekly reinstall or a paid developer account, before starting.
* **Phase 3, ESP32:** tactile counter with an OLED and buttons, reusing the fixtures. Choose the board, buttons, battery goal and whether to add a foot pedal first.
* **Not planned:** Ravelry. Ideas without a phase are in [future features](future%2Dfeatures.md).

## 8. Testing

* **Automated:** All 155 tests passed and the production build passed TypeScript and Vite checks during the v1.6 review. The C6 test breakdown was `tests/counter.test.mjs` 25, `pattern.test.mjs` 66, `rounds.test.mjs` 21, `storage.test.mjs` 17, `patternPreview.test.mjs` 3, `announcer.test.mjs` 1.
* **Shared fixtures for ports** ([format guide](../tests/FIXTURES.md)): `pattern.json` 38 cases, `transitions.json` 14 cases, `rounds.json` 5 row and 4 launch cases, and `v1-backup.json`, the synthetic migration backup.
* **Local pattern samples.** `pattern-samples/` (ignored by git) holds `head-f.json`, `rat-tote.json`, `teeth.json`, `validate.py` and a README for the future translator. `rat-tote.json` reproduces a paid pattern: never commit or copy its text into the repo. Pull round lines from them in a scratch script to check parser changes for regressions. The Monster Squig file used in C1 to C4 is no longer in Downloads.
* **Browser checks.** The browser pane cannot register service workers. Start the dev server from `.claude/launch.json` (port 5179) and open the Pages path. Use a separate test project, since the dev origin keeps its own data.
* **Outstanding device testing.**
  1. The C6 field trial below.
  2. The Pattern complete panel on the phone (never checked).
  3. The deferred accessibility pass with VoiceOver on iPhone and a keyboard on macOS: create failure alert, delete and archive focus and messages, Setup save, export and import messages, checklist focus including round changes, the update banner after a deploy, count announcements once built, Save button states, project messages on a real phone, and every inactive control's reason. The longer list is in the accessibility review.
  4. The load error screen and Download saved data on a phone.

**C6 field trial checklist.** Export a backup first and keep it.

1. Paste one piece of a real pattern into a new project. Expected: every round previews; each failing line names its line and says what to write.
2. Tap Add stitch a few times. Expected: the count, the current group's outline and "N of M st" inside it agree.
3. Check two groups, then Undo once. Expected: back at the end of the first group, with the second current again.
4. Tap an earlier done group. Expected: it and every later group clear, with "Groups 2 to 4 unchecked" below the list.
5. Finish a round by checking its last group. Expected: "Round N complete", the next round at 0, highlight on its first group or on Add stitch.
6. Undo right after. Expected: the earlier round, at the start of its last group.
7. Open Rounds. Expected: check marks on done rounds, an arrow and Open counter on the current one, dotted later rounds.
8. On the last round, double tap the last stitch. Expected: Pattern complete replaces Add stitch, 0 remaining, nothing over target.
9. Undo once. Expected: the last round reopens just before its end. Finish it again.
10. Press Keep counting. Expected: "Extra round 1" badge and "Not part of the pattern, which ended at R…", its own row on Rounds, and one Undo back to the panel.
11. Close the app fully and reopen. Expected: same project, page and count, and Projects shows where you stopped.

## 9. Repository status

* **Repo and branch.** `stitch-counter/` inside `fernandanauata/personal-projects`, branch `main`.
* **Unpushed:** Local main is two commits ahead of the local origin/main reference at `cf49caf`. The commits are `12faf93` for the deployment handoff and `634c6b5` for the parser batch. GitHub Pages serves v1.6 from `cf49caf`.
* **Uncommitted, other projects:** `audio-transcriber/` changes and `gatherly/` in the parent repo belong to other work. Stage only `stitch-counter/` paths.
* **Temporary artifacts.** `stitch-counter/.claude/launch.json` is untracked (preview server config for port 5179); keep it or add it to `.gitignore`, the user's call. The dev origin's local data holds test projects "C6 focus check" and "Test teeth". `dist/` is ignored.

## 10. Working rules

* `AGENTS.md` applies to every session: start with this handoff, work only on the requested session and ask before widening it, keep planning sessions free of app code, plans within 1,200 words, concise reads and output, say when something is faster by hand, label critiques with confidence and basis, no dashes in docs or UI copy, run the tests and update this handoff at session end, stop at 150 percent of the context estimate.
* **Models.** Strongest model for planning and review; a cheaper model for implementation. No subagents.
* **Needs the user's approval:** commits (ask unless the request says to commit), every push and deploy, new dependencies (Playwright and axe are not to be installed; the user runs axe DevTools by hand), data model changes, new pattern rules, UX rule changes, and anything outside the requested scope.
* **Commits.** One logical change per commit, an imperative subject, a short body saying what and why, and the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (or the attribution the session is given).
* **Never commit** `pattern-samples/` or pattern text from it.

## 11. Next session

### v1.6 browser review

* **Pattern setup:** A synthetic R1, R2 and R4 pattern previewed 4, 3 and 1 stitches. The preview showed chain and joining slip stitch as notes. It accepted a repeat written as `2 times`, `2 sc in next st`, and `sc in next 3 st`. An ambiguous `2 sc in next 3 st` showed a line specific error with suggested rewrites.
* **Counter:** Auto advance moved from R1 to R2. Undo restored R1 at 1 of 4 stitches. R3 used the default target of 24. Finishing R4 showed and announced “All 3 rounds done.”
* **Recovery:** Settings showed v1.6 and a separate saved data picker. A synthetic file showed two eligible projects and one damaged record. Deselecting one eligible project and confirming added only the selected project at R3, stitch 2 of 24. The existing project and both visible preference values stayed as they were. Undo restored stitch 1 and reload reopened at that count.
* **Announcements:** Read current count populated the browser status region with the round, count, and remaining stitches. The completion and recovery messages also reached that region. Actual VoiceOver speech and focus behavior on iPhone remain pending.
* **Coverage:** Local browser with synthetic data. The load error download, offline behavior, and the installed iPhone app remain to be verified. The two synthetic projects are in local browser storage.

### Next step

Ask before committing this planning update. With separate push approval, release the parser batch and confirm GitHub Actions succeeds, production Settings shows the updated commit label, and the complete throw previews 74 rows at 81 stitches each. Then the owner exports a fresh backup and runs the combined iPhone field trial and VoiceOver checklist by hand. Finish Phase A before building Phase P. Record device results in [the usability log](usability%2Dlog.md).

The owner exported a backup before the v1.6 deployment. [GitHub Actions run 51133599151](https://github.com/fernandanauata/personal%2Dprojects/actions/runs/51133599151) succeeded and production Settings showed v1.6 · cf49caf after refresh.

### Pattern paste follow up

* **Local changes:** The parser accepts row labels without a colon, color headings, foundation chain instructions, FPDC and BPDC, and a trailing Turn. A repeat can reuse an earlier row or alternate between two earlier rows. Setup groups the alternate rows by stitch and checklist totals. Counter shows the resolved row instructions. Foundation and color instructions appear with the following row.
* **Complete plain text:** Setup accepts the supplied title, materials, gauge, and abbreviation lines. An explicit rule about the starting chain applies only to the matching chain at the start of subsequent rows. Counter retains the color change guidance beside the transition and the finishing instruction on the last row.
* **Local browser verification:** The complete plain text previewed all 74 rows at 81 stitches each, 5994 in all, and saved. Counter showed a one stitch chain group on rows 52 and 53, the color change instruction on row 52, and the new color on row 53. The earlier compact excerpt previewed 74 rows at 80 stitches each because it omitted the counting rules. R4 showed the resolved R2 instructions after reload. The temporary browser projects were deleted after verification.
* **Remaining format limit:** The Markdown overview and its quick reference are summary material. Use the complete plain text for this trial. The quick reference omits the first row's explicit credit for the starting chain and keeps the color transitions outside the row instructions. The parser reads text pasted into Setup.
* **Automated verification:** All 161 tests passed. TypeScript and the production build passed.
* **Next:** Commit and deploy with approval, then paste the full text and confirm 74 rows at 81 stitches each on iPhone before VoiceOver. The owner can run the combined trial directly on the installed app.

### Pattern variation review

* **Local changes:** Setup accepts Row labels, bare foundation chains, counted and uncounted chain wording, more explicit join forms, front and back loop prefixes, SCBLO, HHDC, EXdc, explicit increases, and stitch groups worked into one stitch. It calculates a counted run up to the last foundation chain when the foundation and starting chain are given. Worked slip stitches in stitch groups count. A named joining slip stitch does not count. When a declared total and separate join are present, the parser checks whether the interior bare slip stitches account for the total and flags ambiguous counts.
* **Inline examples:** Separate parser checks matched the shoe totals of 28, 40, 40, 34, 31, and 31, the applique head totals of 15 and 23, and the snout total of 8. The purse body matched all 33 rows with 26, 30, and then 34 stitches per round. Its strap needs its own counter and a final row number. Repeated shoe and applique sections need separate counters.
* **Attachments:** Standalone numbered lines accepted out of lines checked were 339 of 359 for Jasper, 109 of 157 for Flying Eyeball Monster, 267 of 293 for Monster Squig, 192 of 206 for Rat Tote Bag, 0 of 17 for Seed Stitch Cardigan, and 1 of 12 for Scalloped Flower Doily. These counts measure lines parsed without adjoining context. None of the six complete attachments saved as one pattern. Whole pattern support needs section selection and more explicit rules for chain spaces, corners, openings, and conditional or open ended repeats. No attached pattern text was added to the repository.
* **Verification:** All 165 tests passed. TypeScript and the production build passed. The variation checks used the parser and synthetic regression tests. The iPhone trial remains pending.
* **Release status:** The reviewed parser batch remains local until a separate push approval.

### Whole pattern paste and piece picker plan

**Baseline.** The local parser batch passed 165 tests. It adds oval foundations, explicit increases, SCBLO, HHDC, EXdc, worked and joining slip stitches, counted starting chains, color headings, FPDC, BPDC, Turn and repeat rows. The iPhone trial and VoiceOver pass remain pending. The trial needs one piece per project.

**Structure.** A project is a folder of pieces. Open its folder for several pieces or go straight to Counter for one. Use Library tags if project grouping is ever needed. Remove the global bar. Ship navigation on schema 3, then migrate the data, add manual pieces and finally split a paste. Map saved Projects to Library and Setup to Pattern. On schema 4, default lastPiece to the first piece.

* **Library.** Continue opens the last piece at its saved position in one tap. Active rows open projects and show piece count and progress. Include New project, collapsed Archived projects and the sole Settings button in the top corner.
* **Project folder.** Show the project name, Back to Library and ordered pieces with their positions and status written as Not started, In progress, Needs review or Done. Add pieces by hand or from a paste. Project details holds name and notes. More holds Rename, Duplicate, Archive and Delete.
* **Piece.** Switch among Count, Rounds and Pattern. Pattern holds the piece name, pattern lines, preview, errors, default target and auto advance. The Counter header offers the sibling picker sheet, such as “Shoe 2 ▾”.
* **Counter.** Show the small piece name and large round, then “N of M stitches” in the largest text, remaining or overage, instruction and checklist. Add stitch is the largest target. Keep Undo, Read current count and Next round visible. Round options holds +10, Add remaining and Reset round with confirmation.
* **Settings.** Sound, keep screen awake, export and import backup, and version.

**Session sequence.** Use the strongest model for planning and review, and a cheaper model for implementation. This planning session and the sequence below total eleven agent sessions across two planning, five implementation and four review sessions. The owner runs four iPhone trials by hand. The agent records results.

1. **Release parser batch.** After approval, push both commits, verify GitHub Actions and the production label, and confirm the complete throw previews 74 rows at 81 stitches each.
2. **Phase A trial.** Owner exports a backup and runs the combined trial and VoiceOver checklist. Log screen, expected, actual and severity. Mark Phase A complete or list blockers.
3. **Wireframes and IA.** Write navigation.md with each heading, content priority, controls, Back destination, empty and error states, and every visible or spoken message. Sketch grayscale Library, folder, Count, Rounds, Pattern and picker in Figma or precise descriptions. Owner runs prebuild checks and approves.
4. **Navigation.** Build Library, Continue, Back, Project details, piece views and Round options on schema 3. Test resume mapping and one heading per screen. Pass tests and build, and check every route and Back destination in a browser.
5. **Navigation review and trial.** Rank findings High, Medium or Low confidence with their basis. Owner runs applicable phone checks.
6. **Pieces data model.** Schema 4 adds a projects store with ID, name, notes, archive flag, optional paste and lastPiece. Counters share projectId and gain pieceName and pieceOrder. Each count saves one record with its own Undo. Migrate each project to Main in one upgrade transaction. One invalid record aborts the upgrade. Backup version 3 accepts shared project IDs and imports versions 1 and 2. Recover each project with its pieces as one unit. Add piece fixtures, compare synthetic schema 3 database and backup migrations field by field, round trip two pieces and test failed writes. No visible UI change.
7. **Migration review.** Check position, Undo, atomic writes and import edges. Fix all High findings before manual pieces.
8. **Folder and manual pieces.** Add, rename, reorder and delete pieces. Confirm deletion of counted pieces. Add the picker, name the last piece in Library and reopen it on launch. Switching speaks “Shoe 1. Round 3, 14 of 40 stitches.” The last round speaks “Piece complete” in projects with several pieces.
9. **Pieces review and trial.** Owner counts the teddy bear shoes as manually added pieces.
10. **Split a whole paste.** Run splitPattern once on creation or Add pieces from a paste. Return names, line ranges, shared counting notes and status. A heading starts a piece when its next round or row restarts at or below the previous number. Continuing color headings stay within the piece. Mark ambiguity Needs review. Parse each piece with parsePattern. Review in pattern order, adjust boundaries and text, number duplicate names, and save unresolved pieces as drafts. Edit saved pieces independently to protect positions. Check 20,000 characters against six attachments and propose a change if needed. Test with short synthetic patterns only.
11. **Split review and final trial.** Owner runs acceptance checks on the installed app.

**Acceptance.** On wireframes, identify piece, round and count in five seconds. Find pattern edit, rename, backup export and archive without guidance. Log wrong first taps. Resume takes zero taps or one via Continue. Switching takes two or fewer, and Pattern takes one from Counter.

On iPhone, count a round one handed without accidental Undo or Reset. Read count and round at arm's length. Resume after ten minutes locked. Notice a wrong piece within ten stitches, undo and switch. Reach Library within two taps with project and piece visible in context. Separate destructive controls from Add stitch and Undo, and name losses in confirmations. Create, paste and count unaided from an empty app.

Give each screen one heading, name Back destinations and announce picker size and selection. Keep Add stitch visible at maximum text size with no clipping. Check dark mode and palette contrast. Verify reload, backup restore and migration preserve positions and all 50 Undo steps. VoiceOver reads piece name, readiness and selection, then focuses the chosen Counter.

The throw stays one piece. Shoes yield eight ordered pieces with numbered duplicate names and isolated counts and Undo. The purse body counts while its strap explains why it needs review. A cardigan or doily draft shows unresolved lines while ready siblings count. Never invent a total.

**Later.** Defer Make 2 copies and parser rules for chain spaces, corners, openings and repeats to a desired length. Each new rule needs approval.

**Planning verification.** All 165 tests passed. TypeScript and the production build passed. Actual context growth was unavailable.

## Context budget

Estimate new visible model context per fresh session: prompts, repo instructions, file reads, output, tool calls, diffs and test output, not the platform baseline or hidden reasoning. Measure growth with the same counter at start and end when available, and mark it unavailable otherwise. Actual context growth was unavailable for the v1.6 and pattern paste reviews.

## Version label

Settings shows "v{major}.{minor} · {short commit}". The version lives in `package.json`. Bump the minor version for each batch the user reviews, and the major version at each phase. Current working tree: v1.6 (Phase 1). Production: v1.6 from `cf49caf`.
