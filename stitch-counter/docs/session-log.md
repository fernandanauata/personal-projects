# Crochet Counter session log

The session by session record from Phase 0 through C6, moved here from the handoff on December 16, 2026. It is kept as history. **Where it differs from [the handoff](handoff.md), the handoff is current.** Rules this log states that were later changed:

* "Unchecking is Undo" and "Done groups cannot be tapped": replaced December 12, 2026. A done group can be tapped to uncheck it and every later group.
* "A pattern round always advances", including the last one: replaced December 16, 2026. The last pattern round stays put and shows Pattern complete.
* Bad resume preferences are rejected: replaced in C6. They fall back to their defaults.
* Per round targets, guides, `completeRepeat` and reminders in Setup: replaced by pattern lines in C2. Reminders were never built.
* `disabled` controls: replaced by `aria-disabled` with a reason.
* Status tables and "Next step" lines below show the state at the time they were written.

## Repo and status

Phase 0 committed the planning files on `main`. Session 1a delivered the first runnable Counter. App paths are relative to the `stitch-counter/` directory unless stated otherwise.

<table>
<thead>
<tr><th>Phase or session</th><th>Status</th><th>Estimate</th><th>Actual context growth</th></tr>
</thead>
<tbody>
<tr><td>0 · Planning</td><td>Complete</td><td>Unbudgeted</td><td>Unavailable</td></tr>
<tr><td>1a · Counting</td><td>Complete</td><td>12,000 context tokens</td><td>Pending user measurement</td></tr>
<tr><td>Persistence fix</td><td>Complete</td><td>Unbudgeted</td><td>Unavailable</td></tr>
<tr><td>Pages and wake lock</td><td>Deployed</td><td>Unbudgeted</td><td>Unavailable</td></tr>
<tr><td>1b · Offline install</td><td>Complete</td><td>11,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>1c · MVP screens</td><td>Complete</td><td>18,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>1d · Usability iteration</td><td>Pass complete, device retest pending</td><td>12,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>F1 · Reliable updates</td><td>Complete, iPhone check passed</td><td>10,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>C1 · Pattern parser</td><td>Complete</td><td>9,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>C2 · Data model and migration</td><td>Complete, not deployed</td><td>12,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>C3 · Setup paste</td><td>Complete, not deployed</td><td>10,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>C4 · Counter checklist</td><td>Complete, not deployed, migration gate passed</td><td>10,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>C5 · Rounds list and resume</td><td>Committed as 648da7a, not pushed, not deployed</td><td>10,000 context tokens</td><td>Unavailable</td></tr>
<tr><td>C6 · Review and field trial</td><td>Review and fixes committed, not pushed, iPhone trial pending</td><td>Unbudgeted</td><td>Unavailable</td></tr>
<tr><td>2 · Apple Watch</td><td>Outline</td><td>2 to 3 sessions</td><td>Pending</td></tr>
<tr><td>3 · ESP32</td><td>Outline</td><td>3 to 5 sessions</td><td>Pending</td></tr>
</tbody>
</table>

`AGENTS.md` holds the working rules and `CLAUDE.md` imports them. See the [usability log](usability%2Dlog.md), [future features](future%2Dfeatures.md), the phased [roadmap](roadmap.md) and the [native apps](native%2Dapps.md) plan in `docs/`.

## Context budget

Estimate new visible model context per fresh session. Count prompts, repo instructions, file reads, assistant output, tool calls, diffs, and test or build output. Exclude the platform baseline, unread logs, and hidden reasoning. Billing and caching are separate. Measure growth with the same counter at start and end when available. Mark unavailable or partial measurements, such as after compaction.

## Phase 1 decisions

Use TypeScript, Vite, Preact, and IndexedDB. Preact handles shared UI state with less manual DOM wiring. IndexedDB lets the counter and history save in one transaction. localStorage would make writes synchronous and lacks transactions across records. The app runs entirely on device.

The permanent app URL is https://fernandanauata.github.io/personal-projects/stitch-counter/ and its origin is `https://fernandanauata.github.io`. The app lives in the `stitch-counter/` folder of the personal-projects repo. The root workflow `.github/workflows/deploy.yml` builds it and publishes it with the other projects on pushes to `main`. The Vite base is `/personal-projects/stitch-counter/`. Keep manifest start URL, scope, icons, service worker scope, and cached URLs under that path. Use a database name and cache names unique to this project because Pages sites on the same owner host share an origin. The IndexedDB database remains `fernandanauata.stitchcounter`. Counts saved on a development URL belong to that origin.

1. **Projects.** Show each project name, current round, and progress. Create, rename, duplicate, archive, restore, and confirm deletion.
2. **Counter.** Give most of the screen to Add stitch. Show round, count against target, and remaining stitches or overage. Keep Undo, Next round, and Reset round outside the tap area.
3. **Setup.** Edit name, positive whole number default target, per round overrides, auto advance, optional notes, and reminders.
4. **Settings.** Offer optional sound, Keep screen awake, Export backup, and Import backup. Export all app data as versioned JSON. Validate the entire import, confirm replacement, and commit it atomically. WebKit can evict local data. [WebKit storage policy](https://webkit.org/blog/14403/updates%2Dto%2Dstorage%2Dpolicy/)

### Counting contract

* A new counter starts at round 1 with 0 stitches. Next round can be used early and starts the next round at 0. Confirm reset before setting the current round to 0. Add stitch acts immediately.
* Add stitch increases count by one. When it lands exactly on the target, show a clear completion cue. Auto advance, when enabled, moves to the next round at 0 as part of the same action. Keep the completion cue visible through the move. Show a visual change on every saved tap and offer optional sound. iPhone Safari lacks the Vibration API. [WebKit Vibration API issue](https://bugs.webkit.org/show_bug.cgi?id=288846)
* **One Undo after auto advance** returns to the previous round at target minus one. For example, adding at round 3 with 23 of 24 moves to round 4 with 0, and Undo restores round 3 with 23 of 24.
* Undo restores the previous counting position for add, next round, and reset. Persist 50 undo steps per project across reloads. Save project settings independently.
* Target edits preserve the count and never advance the round. Lowering the target below the count shows the overage, even if auto advance is enabled. Counts above target show zero remaining and the amount over.
* Serialize actions and save every mutation immediately. Commit the count and undo history together. If writing fails, show the error and keep the last saved state.
* Keep transitions pure and independent of the UI. Use stable project and counter IDs, one counter per project, and a versioned data format. Share JSON transition fixtures with future ports. Add future fields only when their features are built.
* Reminders accept comma separated round numbers and inclusive ranges such as `23, 26 to 27, 29` with a label. Validate entries in Setup and show matching labels for this round and the next. Cut reminders first if time runs short.

### iPhone check

On iPhone 13 Pro, open the Pages URL in Safari. With Keep screen awake enabled, leave the Counter visible without touching the phone for longer than the Auto Lock time. Switch to another app, return to Safari, and repeat. Add stitches and note the round and count. Lock the phone with the side button, unlock it, reload Safari, and check that the round and count match. Toggle Keep screen awake off and reload to check that the preference persists. Installation and offline recovery checks follow in 1b.

## Phase 1 sessions

1. **1a. Counting and minimal Counter.** Touch package files, `index.html`, `vite.config.ts`, `src/counter.ts`, `src/main.tsx`, and `tests/`. Verify increment, one step Undo after auto advance, manual advance, reset, 50 step history, and target changes in both modes. Risk is ambiguity around transitions.
2. **1b. Install and count offline.** Touch `public/` and related tests as needed. Ship install and offline access using the existing persisted counter. Verify install, airplane mode relaunch, and exact persisted count and Undo on the phone. Risks are worker scope and cache updates.
3. **1c. Finish the four screens.** Touch `src/screens/`, `src/storage.ts`, `src/main.tsx`, and related tests as needed. Verify project actions, rapid taps, backup round trip, invalid import, optional sound, and moving Keep screen awake to Settings. Risks are failed writes and device behavior.
4. **1d. Iterate from actual use.** Touch the affected UI, usability log, and backlog. If time allows, add `src/reminders.ts` and boundary tests. You can test faster by hand during two or three crochet sessions. Review the notes, make one pass, and repeat the crochet task. Risk is expanding MVP scope.

## Later phases

**Phase 2.** Standalone SwiftUI Watch counter with a large tap target and target haptics. Reuse the transition fixtures. Compare Digital Crown input if counting by touch is difficult. Risks are accidental counts and signing. Free Personal Team provisioning requires rebuilding and reinstalling after seven days. Decide on standalone versus sync and weekly reinstall versus paid membership before starting. [Apple provisioning limits](https://developer.apple.com/help/account/basics/about%2Dyour%2Ddeveloper%2Daccount/)

**Phase 3.** Tactile ESP32 counter with integrated OLED and buttons to avoid soldering, plus battery and enclosure. Reuse the transition fixtures and save state in nonvolatile storage. Risks are button bounce, flash wear, and battery life. Choose the board, button count, battery goal, and whether a foot pedal is worth adding before starting.

## Next session

### Session 1a result

Session 1a shipped a single in memory Counter using Vite, Preact, and TypeScript. The screen starts at round 1 with a target of 24 and auto advance off. It supports Add stitch, Undo, Next round, confirmed Reset round, default target edits, and an auto advance toggle. At the end of 1a, refresh started a fresh counter. Use Node 22.18 or later in the 22 series, or Node 24 or later. From `stitch-counter/`, run `npm ci` and `npm run dev`, then open the local URL Vite prints.

The pure transition module uses a versioned state with project and counter IDs. It tracks the latest 50 counting positions. Undo restores position under the current settings. The logic supports per round overrides. The screen exposes the default target. Completion is emitted when an Add stitch lands exactly on the effective target. The screen holds that cue through auto advance and clears it on the next state change. Targets use positive safe integers and round and count stay within the safe integer range.

All 11 tests passed, including six shared JSON scenarios in `tests/transitions.json`. TypeScript checking and the Vite production build passed. The Vite development scan and transform both use Preact JSX. A fresh scan succeeded and the development server served the Counter module with Preact. Browser click through is pending.

### Persistence fix result

Persistence moved forward from 1b after the iPhone screen lock and wake test reset the counter. In 1a, any reload reset the in memory state. The cause of the reload on the phone is unverified.

IndexedDB schema version 1 stores the versioned counter record. Counting actions and settings save in ordered transactions. Each counting mutation writes the position and Undo history together. The UI loads the saved record before rendering the Counter and shows an error while keeping the last saved count if a transaction fails.

All 14 unit tests passed, including restoration and Undo after reopening the database, rapid action ordering, and rollback on an aborted save. TypeScript checking and the production build passed. Actual context growth was unavailable. Verify lock and wake and a Safari reload on the iPhone before proceeding with 1b.

### Open questions for the transition review

* **Medium confidence, inference.** Reset at zero is a no op and leaves the next Undo available. Confirm whether a reset at zero should ever consume a history step.
* **Medium confidence, inference.** Undo, manual advance, and target edits do not emit a completion cue. Confirm whether returning to an exact target through Undo or editing the target should offer separate feedback.
* **Medium confidence, opinion.** The completion cue lasts until the next state change. Check whether this is enough time during rapid taps and whether changing a setting should dismiss the cue.
* **High confidence, inference.** Enabling auto advance at or above target keeps the current position. Confirm that manual advance is the intended way forward in this case, since the next tap will go over target.

### Pages and wake lock result

Pages deployment moved forward from 1b. Wake lock behavior and the preference moved forward from 1c. The Counter owns the lock while visible and enabled, releases it on exit or when turned off, and requests it again when Safari returns to the foreground. The toggle defaults to on and remembers the choice. Move the control to Settings in 1c and keep the lock tied to the Counter.

All 14 local tests passed, including persistence after reopening IndexedDB. TypeScript checking and the production build passed. GitHub Actions deployed successfully. On the live Pages URL, a desktop browser reload restored the saved count, Undo, and the off preference. Actual context growth is unavailable. The iPhone Safari checks above are pending.

### Repository move verification

In the new checkout, dependency installation, all 14 tests, TypeScript checking, and the production build passed. The permanent Pages URL served the Counter. Actual context growth was unavailable.

### First steps for 1b

Complete the iPhone Safari checks and review the transition questions. Add the manifest and service worker under the existing Pages base path. Verify installation, offline relaunch, and exact recovery of count and Undo on iPhone.

### Shared crochet conversation review

The [shared conversation](https://chatgpt.com/share/6b15cd1b%2D2190%2D83e8%2D8c8c%2D4efa85996e87) showed three useful levels of progress. Identical rounds can be checked off as a section, plain rounds can be counted stitch by stitch, and shaping rounds benefit from tracking repeats and distinct opening and closing steps.

* **High confidence, inference.** The planned Setup screen can let the user enter a round range once with a shared target and instruction. Show the current instruction in Counter and preview changes in the next round. The transition module already supports individual round targets.
* **Medium confidence, inference.** Prototype a repeat action after Setup. Show the active instruction and repeat number. Save a completed repeat and its output stitches as one undoable action. Test with round 28, which has a distinct start and finish.
* **Medium confidence, opinion.** Keep a short explanation beside shaping abbreviations. If structured pattern entry is added, compare the stitches used and made against the pattern counts and show discrepancies for review.

All 14 tests passed. TypeScript checking and the production build passed. Actual context growth was unavailable. The next scheduled session remains 1b. Before expanding 1c, use one plain round and one shaping round by hand to see which progress controls feel useful.

### Proposed plan for pattern guidance

1. **1b. Verify offline recovery.** Finish the iPhone Safari checks, then install from the existing Pages URL. In airplane mode, close and reopen the app. Verify the current round, count, and Undo before counting again.
2. **1c. Make room for pattern guidance.** Finish the planned project, setup, counter, and settings flows. If the range editor is approved for 1c, let Setup save a start round, end round, target, and short instruction for each section. Show the current instruction and a preview when the next round changes. Keep the default target and existing individual round targets, with individual targets taking precedence. Verify that the existing saved counter opens with its count and Undo preserved, and that advancing from round 24 to 25 changes the instruction and target together.
3. **1d. Try the controls while crocheting.** Use a plain round and a shaping round. Try checking off shaping repeats by hand and record when the stitch count, repeat count, or abbreviation help is needed. Test the round 28 opening, five repeats, and closing steps.
4. **Later session, subject to approval.** If the trial favors repeat tracking, build an ordered set of steps for a shaping round and a control that completes the current step. Derive the active step from stitches made. Support both single stitch taps and completing the remainder of the current step, with one Undo per action. Verify the round 28 boundaries at 8, 53, and 60 stitches, including reload and Undo. Add one short explanation for `dec` where it appears. Revisit pattern import after testing manual entry.

Planning review only. All 14 tests, TypeScript checking, and the production build passed. Actual context growth was unavailable.

### Session 1b transition review

* **High confidence, fact.** Reset at zero leaves history intact, and the button is disabled at zero. Keep Undo pointed at the last counting change.
* **High confidence, fact.** Only Add stitch reaching the target emits completion. Undo restores position, Next round moves forward, and target edits preserve position. Keep the cue tied to completing a round by counting.
* **Medium confidence, opinion.** Rapid counting may make the cue too brief. In 1d, observe whether it is visible for long enough and whether a settings change should dismiss it.
* **High confidence, fact.** Enabling auto advance at or above target preserves position. Next round is the way forward from that position because a further Add stitch takes the count farther past the target.

### Session 1b result

The production build emits a service worker beside the manifest under the existing Pages path. It caches the built HTML, bundle, manifest, and icons as one version. Updates wait for the previous worker's clients to close. Cache cleanup applies to this app's shell caches. The worker leaves IndexedDB and the Keep screen awake preference under their existing keys.

All 14 tests, TypeScript checking, and the production build passed. Chromium reported no installability errors on a local production build served at the Pages path. A counter saved with the previous build reopened at round 2 with 2 stitches after updating. After closing Chromium, stopping the server, and reopening with the same profile, the exact position and the off preference returned. Undo restored round 2 with 1 stitch. A new offline tap persisted after reload. The worker scope and cache URLs stayed under the Pages path, and another cache on the same origin remained present. Actual context growth was unavailable.

GitHub Pages deployed commit `da18079`. All seven live files matched the verified production build. [Deployment run](https://github.com/fernandanauata/personal-projects/actions/runs/47708533736)

On December 8, 2026, the user confirmed that the installed iPhone app restored the exact round and stitch count after fully closing and reopening in airplane mode. Undo restored the previous count while still offline. The iPhone wake preference across relaunch and the Safari lock and wake checks above remain pending and are faster by hand. WebKit gives the Home Screen app separate storage. [WebKit storage behavior](https://webkit.org/blog/14787/webkit%2Dfeatures%2Din%2Dsafari%2D17%2D2/)

### Session 1c result

Projects shows round and stitch progress, with create, rename, duplicate, archive, restore, and confirmed delete. A duplicate copies the saved position, Undo history, and setup into a separate active project. Counter retains its counting and completion behavior. Setup saves the name, default target, individual round overrides, auto advance, and notes together. Settings controls stitch sound and Keep screen awake. Counter requests the wake lock only while visible. Version 1 JSON backups include active and archived projects, their Undo histories, and both preferences. Import validates all records before offering replacement and saves projects and preferences in one transaction.

IndexedDB schema version 2 keeps the original IDs, exact position, settings, and Undo history under the same database name. The migrated project is named My project and the original wake preference is copied into IndexedDB. On launch, the app opens the first active project, or Projects if none exists.

All 17 tests, TypeScript checking, and the production build passed. Tests covered migration, serialized writes, project actions, backup round trip, invalid import, and rollback on an aborted write. At the Pages path, Chromium verified the upgrade from the previous counter, Settings sound playback, the Counter wake lock lifecycle with a simulated lock, Setup, project actions, rapid taps through automatic advance, backup download, confirmation and cancellation, and invalid import. Chromium reported no installability errors. With the server stopped after a full browser close, the app reopened with the exact saved position and Undo history. An offline Undo persisted after reloading. Actual context growth was unavailable.

The iPhone offline result above applies to session 1b. For 1c, verify the Settings wake preference across iPhone relaunch, the Safari foreground and screen lock checks, and sound on the installed app. Those device checks are faster by hand. Next is the session 1d usability review during real crochet sessions.

### Session 1d result

The [usability log](usability%2Dlog.md) records the crochet and iPhone findings. Starting a project partway through and finding where to decrease both interrupted the reported round. Pattern paste and starting from the current round remain open. Separate shaping observations, completion feedback, Undo, and navigation still need review.

The focused pass updates the wake lock lifecycle so Counter can retry on foreground events after a release or failed request. All 17 tests, TypeScript checking, and the production build passed. Simulated events verified reacquisition and cleanup. Actual context growth was unavailable.

On iPhone, the user confirmed count recovery after screen lock and sound in the installed app. The next step is to verify wake preference persistence and retest multiple app switches with the updated build on the phone. These checks are faster by hand. Collect the remaining crochet observations before choosing another usability change.

### Session 1d continuation

The screen lock recovery and installed sound results apply to the earlier build. GitHub Pages deployed `be9e199`, which includes `744265a`, and all seven public files matched the local production build. After the Pages update, the user confirmed Keep screen awake persisted across full relaunch and Counter stayed awake past Auto Lock after several app switches. The exact Auto Lock interval was unspecified. [Deployment run](https://github.com/fernandanauata/personal%2Dprojects/actions/runs/48104195653)

All 17 tests, TypeScript checking, and the production build passed. Actual context growth was unavailable. The user checked off repeats after decreases in rounds 25 and 26 and used batches of 10 in a reported 50 stitch round. Next, decide whether to prioritize starting from the current round, then review pattern paste using the supplied ChatGPT breakdown. Gather any interruptions around completion, Undo, and navigation during future use. Starting from the current round and pasting pattern instructions remain open for a scope decision. Pattern range editing, repeat tracking, and reminders require approval before implementation.

### Counting feature pass

New projects can start at a chosen round. Setup accepts pasted instructions, a stitch target, and an optional number of equal repeats for an individual round. Confirm the round and target in Setup before saving. Counter shows the saved instructions and offers either a batch of up to 10 stitches or a control that finishes the current repeat. Both record one Undo step. Repeat progress comes from the saved stitch position so individual stitches, repeats, reloads, and Undo stay in sync. The repeat control supports equal repeats that cover the entire round.

All 19 tests, TypeScript checking, and the production build passed. At the Pages path, Chromium verified project creation at round 25, pasted instructions, six repeat checkoffs to reach 72 stitches, completion, reload, Undo, and batch counting on the next round. Actual context growth was unavailable. Next, deploy this feature pass when requested and try rounds 25 and 26 and a plain round on iPhone. Observe whether the instructions and controls are easy to use while crocheting.

### Row counting and shaping planning

The user prioritized a saved row counter with recurring actions and a calculator for evenly spaced increases and decreases. The [implementation plan](row%2Dcounting%2Dand%2Dshaping.md) covers the row counter, calculator, and saved shaping instructions. All 19 existing tests, TypeScript checking, and the production build passed. Actual context growth was unavailable. Next session implements the row counter and recurring actions.

## Version label

Settings shows the version and short commit hash, such as "v1.4 · dbd7cd6". The version lives in `package.json`, and the label shows its major and minor numbers. Bump the minor version for each batch the user reviews. Bump the major version at each phase and reset the minor version to 0. The current build is v1.5, in Phase 1.

## Field test plan

Planned December 11, 2026 from field test findings. No app code changed.

### Session F1 · Reliable updates

**Bug.** Regular Safari keeps showing an old build while a private window shows the latest.

* **High confidence, inference from `src/sw.js`.** The worker serves the cached shell first and never calls `skipWaiting`, so a new worker waits until every tab and the Home Screen app close, which rarely happens on iPhone.

**Result, December 11, 2026.** The worker now calls `skipWaiting` after caching a new build and still serves the cache first offline. `src/update.ts` registers with `updateViaCache: 'none'` and checks again whenever the app returns to the foreground. When a new worker replaces an existing one, an "Update ready" bar offers Reload, which waits for open saves to finish. A newer database version now shows "A newer version is open. Reload to continue." instead of failing silently. Settings shows the build commit, such as "Build bef997c".

All 20 tests passed, including a new one for waiting on saves and reporting a newer database version. TypeScript checking and the production build passed. The in app browser cannot register service workers, so a scripted Chromium served three builds at the Pages path. The deployed build switched to the new one after one reload. A third build showed the bar, a stitch tapped just before Reload was kept, and the round 23 project, Undo, and an offline reload all held. One early run timed out waiting for the new worker. A debug run and the rerun passed. Actual context growth was unavailable.

GitHub Pages deployed `7008d19`, and the live worker and bundle include the fix and that build ID. [Deployment run](https://github.com/fernandanauata/personal%2Dprojects/actions/runs/48907437601) Next, the user checks on iPhone that Settings shows the deployed commit and that a new project can start at round 23. Phones on the old build should switch after one or two reloads.

**iPhone check passed.** On December 11, 2026 the user confirmed build 0e97f76 on iPhone and that a new project started at round 23.

### Round checklist decisions

* **Format.** One round per line: `R7: (5 sc, inc) x6 = 42`. A range such as `R8 to R12: 42 sc = 42`, or the common hyphen form, makes identical rounds. Items are separated by commas, and plain stitches may come before and after a repeat, as in `R7: 2 sc, (5 sc, inc) x5, 3 sc, inc = 42`. An item is an optional count and a stitch, or a group in parentheses followed by `x` and a number. Nesting is not allowed. The `= total` is optional, but a mismatch is an error. Text in square brackets is a note, such as a color change `[change to pink]`. A trailing `in MR` is allowed. Blank lines are skipped.
* **Stitch output.** The total counts stitches made. `sc`, `hdc`, `dc`, `tr`, and `st` make 1. `inc` makes 2. `dec`, `invdec`, and `sc2tog` make 1 from 2. `FLO` and `BLO` mark the loop, as in `6 sc FLO`, and leave the count unchanged. An unknown stitch is an error on that line.
* **Groups.** One checkbox is one repeat of a group, so `(5 sc, inc) x6` gives 6 checkboxes of 7 stitches. Each item outside a repeat is one checkbox, so the longer `R7` gives 8.
* **Validation.** List every error with its line number and text, such as "Line 4: unknown stitch hdcinc" or "Line 6: adds up to 40, not 42". Rounds must not overlap. Nothing saves while errors remain.
* **One counter, no parallel state.** The checklist is a view of the existing round and stitch position. Checking a group moves the count to the end of that group as one Undo step. A group counts as done when the count has reached its end. Add stitch and the batch control still work inside a group, and the group checks itself off when the count reaches its end. Only the current group can be checked. Unchecking is Undo.
* **Completion.** A round with a pattern line uses its total as the target and always moves to the next round on completion, keeping the existing cue. Rounds without a line use the default target and the auto advance setting. Finishing the last pattern round stays on that round and shows "Pattern complete" in place of Add stitch (changed December 16, 2026, see Pattern complete stays put).
* **What gets replaced.** Pattern lines replace the per round targets, instructions, and repeats. The current `completeRepeat` becomes `checkGroup`. Existing guides migrate to equal groups, and plain round targets migrate to `N st` lines. This supersedes sections 1 and 3 of the [shaping plan](row%2Dcounting%2Dand%2Dshaping.md). Its calculator stays a later candidate that outputs pattern lines.

### Session C1 · Pattern parser

Touch a new `src/pattern.ts`, `tests/pattern.test.mjs`, and `tests/pattern.json`. Pure functions only, with no UI or storage. Estimate 9,000 context tokens. Return parsed rounds with groups and totals, or errors with line numbers. Add a test for each of these: stitches before and after a repeat, `inc`, `dec`, `invdec`, `FLO`, `BLO`, a color change note, a total counted as stitches made, checkbox counts per repeat, ranges, totals that do not match, unknown stitches, nesting, overlapping rounds, `in MR`, and an input size limit.

### Session C1 result

`src/pattern.ts` exports `parsePattern(text)`, which returns `{ rounds, errors }`. It is pure and has no UI or storage. `rounds` holds every line that parsed, in input order. Save only when `errors` is empty. It is added to the typecheck script so it is checked before anything imports it.

**Final format.**

* One round or range per line. Header: `R7:`, `Round 7:` or `Rnd 7:`, with a period such as `R7.` working the same as the colon (added December 16, 2026). A second header on the same line, outside notes, is the error "R2 is on the same line. Put each round on its own line". Range: `R8 to R12:`, `R8-R12:` or `R8 - 12:` (hyphen or en dash). Case does not matter. Blank lines are skipped, and line numbers count them.
* Items are separated by commas. An item is `[count] stitch [FLO|BLO]`, or `(stitch items) x N`. `x`, `X`, the multiplication sign and `*` all work. Nesting is an error. A group without `x N` is an error.
* Stitches: `sc hdc dc tr st` make 1, `inc` makes 2, `dec invdec sc2tog` make 1. The total counts stitches made, so `3 inc` is 6. Anything else is "unknown stitch X".
* `= total` is optional and may end with `st`, `sts` or `stitches`. A mismatch is "adds up to 42, not 40". Only one `=` is allowed.
* `[notes]` can appear anywhere, including inside a group and after the total. Commas, parentheses and `=` inside a note are ignored. A note on its own between commas attaches to the item before it. Notes are kept on the item and on `round.notes`, and add no stitches.
* A trailing `in MR` before or after the total sets `inMR` on the round. It is not allowed mid line.
* A range makes one independent round object per number, all with the same `line`.
* Each bad line gets one error, the first problem found: `{ line, text, message }` with `message` such as "Line 4: unknown stitch hdcinc". Input over 20,000 characters returns one error with `line: null`.
* Limits: counts and repeats 1 to 999, round numbers 1 to 9999, 1,000 checkboxes per round, 500 rounds per pattern.
* Round output: `items` (single or group, with steps, repeat and stitches made), `checkboxes`, `total`, `inMR`, `notes`. A checkbox has `label`, `made`, `end` (stitch position when done), `itemIndex`, `repeatNumber` and `repeatCount`. `(5 sc, inc) x6` gives 6 checkboxes of 7. The longer R7 gives 8, ending at 2, 9, 16, 23, 30, 37, 40 and 42.

**Decisions on ambiguous points.**

* A line can have several problems, but only the first is reported so the list stays one error per line.
* Round gaps and out of order rounds are allowed. Only overlaps are errors, and the message names the earlier line.
* A line with an error does not claim its rounds, so a later line is never blamed for overlapping a broken one.
* A group with no `x N` is an error instead of meaning one repeat.
* `in MR` is also accepted after the total, and a missing total is allowed with `in MR`.
* The total is a stitches made check. Per round counts are not compared with the previous round.

**Deferred.** `ch`, `sl st` and other multi word or zero stitch names, a `x N` after a single stitch, loop markers on a whole group, `in MR` mid line, and `#` comment lines. A plain stitch already needs only a table entry in `STITCH_MADE`. Real patterns will show which matter, so check this at C6.

All 61 tests passed, with 20 existing and 41 new for the parser. They cover each C1 case, ranges, a Windows line ending, error line numbers, size and count limits, and no dashes in messages. Cases that future ports can reuse are in `tests/pattern.json`. TypeScript checking and the production build passed. Actual context growth was unavailable. Next is C2.

### Session C1 follow up · x N on a single stitch

A single stitch can now take a repeat, as in `R2: inc x6 = 12`. It parses as a group of one stitch, so it gives one checkbox per repeat. The six checkboxes each make 2 stitches, because `inc` makes 2. A count and a loop marker work too, as in `2 sc x3` and `sc FLO x4`, and `x` can be the multiplication sign or `*`. Three tests cover it.

**Real pattern run (Monster Squig, 126 round lines in 20 sections).** 121 lines parse and 5 fail. All five are the Crest rounds, such as `R6: sc = 12 [work 11 hdc before sc, ...]`. The parser reads `sc` as 1 stitch and ignores the note, so it reports "adds up to 1, not 12". The 11 hdc exist only inside a note. This does not come from the spec. The line is written in a way the format cannot express, so the fix is in the text, such as `R6: 11 hdc, sc = 12`. That works today because `hdc` is already a known stitch. The numbers in the pattern are right and nothing was changed.

* **Not failures.** Notes with `ch`, `sl st`, `turn` and other words parse because notes are ignored. `in MR` parses on every R1 line. Ranges and `x N` lines parse.
* **Pasting the whole markdown file fails by design.** Run as one paste, the headings and code fences give 20 "expected a round" errors, and repeated R1 to R27 across pieces give 89 overlap errors. Each piece has to be pasted into its own project. The `ch`, `sl st` and `hdc` as a note issues are the C6 questions already listed under Deferred.
* **Decision needed, not added.** A way to write `ch` and `sl st` as zero stitch steps would let the Legs heel rows (`R7`, `R8`) and the Eyelids carry their turning chains as real steps. That is a new stitch rule, so it is left for the user.

All 64 tests passed after this change.

### Session C2 result

Counter state is now version 2. `settings.pattern` holds `{ source, rounds }`, where `rounds` is the parser output, or `null`. `roundTargets`, `roundGuides`, `setRoundTarget` and `completeRepeat` are gone. `src/counter.ts` takes the target from the pattern round total and falls back to the default target. A pattern round always moves to the next round on completion, and a round without a line follows the auto advance setting. `checkGroup { round, index }` moves the count to the end of the current group as one Undo step. It does nothing for a stale index, a different round, or a round with no pattern line. `getProgress` also returns `patternRound`, `currentGroup` (the unchecked group, or -1) and `patternComplete`, which is true once the position is past the highest pattern round. `addBatch` now also works inside a group.

IndexedDB moved to schema 3. The upgrade runs in the upgrade transaction. A version 2 project keeps its position, Undo history, name, notes and archive flag. A round target becomes `R23: 42 st`. A guide with repeats becomes equal groups with the instruction as a note, as in `R25: (12 st) x6 [Work 11 sc, then dec]`. Brackets in an instruction become parentheses. If any record cannot be upgraded the whole upgrade aborts and schema 2 data stays as it was, and the app shows its load error. Backup export is version 2, and a version 1 backup still imports and migrates the same way. A version 1 file holding version 2 projects, or the reverse, is rejected.

**Decisions on ambiguous points.**

* A round target over 999 stitches, a round over 9999, or more than 500 rounds cannot be a pattern line, so that round drops back to the default target. The count and Undo are never touched. Notes are cut to 400 characters each, and dropped if the total passes the 20,000 character input limit.
* Stored rounds are checked shallowly (round, total, ascending checkbox ends that reach the total, no repeated round) and not re parsed against the source, so a future parser change cannot make saved projects unsavable.
* `checkGroup` carries the group index so a double tap cannot check the next group.
* The fixture file `tests/transitions.json` replaced its round override case with three pattern cases. Fixtures now use an optional `pattern` text, so a port needs the parser.
* A pattern edit is a `setup` save and never changes position or history. Lowering a total below the count shows the overage.

**Minimal screen changes, so the app still builds.** Setup swaps the override rows for one plain Pattern lines box. Save lists every parse error and saves nothing while any remain. There is no preview. Counter shows the pattern line, "N of M groups done", "Pattern complete", and a Check group button beside the batch control. These are stand ins. C3 and C4 replace them.

All 73 tests passed, with 9 new or rewritten for C2. They cover the fixtures, Undo after the last group, a stale index, Pattern complete, schema 2 to 3 upgrade with position and Undo kept, an aborted upgrade, version 1 and 2 backup import, invalid pattern backups, and pattern edits that leave position alone. TypeScript checking and the production build passed. Actual context growth was unavailable. Nothing was deployed or pushed. Browser click through is pending until C3 and C4.

### Session C2 · Data model and migration

Touch `src/counter.ts`, `src/storage.ts`, `src/backup.ts`, and tests. Estimate 12,000 context tokens. Move the counter state to version 2 with `settings.pattern` holding the parsed rounds and the source text. Add `checkGroup`, take the target from the pattern, and auto advance pattern rounds. Upgrade IndexedDB to schema 3 inside the upgrade transaction, migrating guides and round targets. Export backup version 2 and keep importing version 1. Verify the existing project keeps its position and Undo, Undo after the last group returns to that group's start, pattern edits never move the position, and an aborted upgrade leaves data intact.

### Decisions on C2 open questions

Recorded December 11, 2026.

* **Crest hdc lines.** Fixed in the user's converter prompt, so the source text now reads `R6: 11 hdc, sc = 12`. No parser change.
* **`ch` and `sl st`.** They stay in notes. There are no zero stitch steps.
* **One pattern section per project.** Each piece (Body, Legs, Crest) is pasted into its own project. "Parts within a project", including "make N copies" for pieces like Eyes (Make 2) or Claws (Make 6), is now in [future features](future%2Dfeatures.md).
* **Migration gate.** Replaced December 11, 2026. The user has no real version 1 backup, so the gate is a synthetic one, now passed (see the C4 result). Before the first push, still open the deployed app's own Export backup once and keep the file, since that is the only real copy of the phone data.

### Session C3 · Setup paste

Touch `src/screens/Setup.tsx` and related tests. Estimate 10,000 context tokens. Replace the per round rows with one pattern text area, a parsed preview (round, groups, total), and the error list. Keep the name, default target, auto advance, and notes. Save everything in one transaction.

### Session C3 result

Setup now has one Pattern lines box with a live preview and error list. It re parses on every edit, which is cheap under the 20,000 character cap. The preview shows one row per source line (a range such as R8 to R12 is one row) with round, groups and stitches, plus a summary such as "45 rounds from 32 lines, 2223 stitches in all." `R1 in MR` is marked. While errors remain, each shows its message and the source line, and the preview says it covers only the lines that read correctly so far. Save with errors shows "Fix the pattern lines below. Nothing was saved." and writes nothing. Name, default target, auto advance, notes and pattern still save through the one existing `setup` action, so they stay in one transaction. New files are `src/patternPreview.ts` (pure `previewRows` and `summarizePattern`, added to the typecheck script) and `tests/patternPreview.test.mjs`.

**Real pattern run (Monster Squig, from outside the repo, not copied or committed).** Body (45 rounds from 32 lines), Legs (27 rounds) and Crest Largest Thorns (6 rounds) each parse with no errors, checked in a script and pasted one at a time into the Setup preview in a browser. Body R28 shows 8 groups and 60 stitches. The Crest R6 line `11 hdc, sc = 12` parses now that the source is fixed. Nothing failed. A deliberately broken paste listed all three errors with line numbers and text, and the earlier valid lines still previewed.

All 76 tests passed, with 3 new. TypeScript checking and the production build passed. In the browser, a project saved the Crest pattern, and after a reload Setup showed the same six lines and Counter showed R1 with "0 of 1 groups done". There were no console errors. Actual context growth was unavailable. Nothing was deployed or pushed.

**Decisions on ambiguous points.**

* Paste a section's lines only. Superseded in the C4 session: `parsePattern` now skips blank lines, lines starting with a code fence and lines starting with `#`, so a whole markdown section pastes as is. Line numbers still count skipped lines.
* Save stays enabled with errors so the click explains why nothing saved. The live list already shows the errors.
* The preview lists stitches per round and groups per round, not a running total, to match the checklist in C4.
* Unsaved edits are lost when leaving Setup, as before. No warning was added.

### Session C4 · Counter checklist

Touch `src/screens/Counter.tsx` and styles. Estimate 10,000 context tokens. Show the current round's line and its groups as large check targets, with done groups marked and only the current group enabled. Keep Add stitch, the batch control, Undo, Next round, and Reset round. Verify `R7` end to end, including reload offline and rapid taps. Keep the existing palette.

### Session C4 result

**Parser follow up.** `parsePattern` skips blank lines, lines that start with three backticks and lines that start with `#`, after trimming. Line numbers still count them, and any other bad line still errors. Three new tests cover headings, fences with a language tag, indentation, and a whole markdown section. This closes the `#` comment lines item under C1 Deferred.

**Counter.** The Check group stand in is gone. Counter shows the round's line, "N of M groups done" and a list of large checkboxes, one per group. A done group shows a check mark and strike through, the current group has a heavy outline and is the only enabled one, and later groups are dimmed and disabled. Each row shows its label, "2 of 6" for repeats, and its stitches. The current group shows progress inside it, such as "5 of 7 st". Tapping the current group sends `checkGroup { round, index }`, one Undo step. Done groups cannot be tapped, because unchecking is Undo. The list scrolls inside a box of at most 30 percent of the screen height and keeps the current group centered, so Add stitch stays the biggest target. Add stitch, the batch control, Undo, Next round and Reset round are unchanged. Styles are in `index.html` and use the existing palette. Each row is a button with role checkbox and `aria-checked`.

**Browser run with the user's real pattern.** Dev server at the Pages path, Chromium based browser pane. The file named in the request was a placeholder and there is no .txt in Downloads, so the run used `~/Downloads/Monster-Squig.md`, read in place and not copied into the repo. The whole Body section, with its `## Body` heading and fences, pasted with no errors: 45 rounds from 32 lines, 2223 stitches. Results on Counter:

* R2 `inc x6` showed 6 checkboxes of 2 stitches.
* R7 `(5 sc, inc) x6` showed 6 checkboxes of 7 stitches. Checking two groups gave 14 of 42, and Undo gave 7 of 42.
* Mid group, two Add stitch taps showed "2 of 7 st" in group 2 at 9 of 42. Then the batch control moved the count to 19, which left group 3 current at "5 of 7 st". Two more taps reached 21 and group 3 checked itself.
* R14 to R24 each showed one checkbox, and checking it advanced round by round with the "Round N complete" cue each time.
* R28 showed 8 groups (7 sc, dec, five of `(8 sc, dec)`, 7 sc) and a total of 60. Checking two groups gave 8 of 60 and Undo gave 7 of 60. After a reload the position and checklist matched.
* Checking every group of R7 completed the round and moved to R8 at 0. Checking through to the end showed "Pattern complete" at round 46 with the default target.
* At 375 pixel width the list, current group and Add stitch fit together on one screen.

**Migration gate, passed.** The synthetic version 1 backup is `tests/v1-backup.json`, built from the version 1 schema in git history (the code before C2). It holds no personal data. Project "Squig body": round 25, 31 stitches, default target 24, auto advance off, per round targets for rounds 1 to 13 (multiples of 6), 14 to 24 (78), 25 (72), 26 and 27 (66), 28 (60) and 29 (50), guides on R25 and R26 with 6 repeats and on R28 with 0 repeats, two line notes, and a full 50 step Undo history that crosses the round 24 to 25 boundary. A second project, "Practice square", is archived at round 3, 4 stitches, with no targets. Preferences are sound on and keep awake on. Both routes were run in the browser against a local build and gave the same result:

* **Schema 2 upgrade.** Database seeded at schema 2 as the deployed app stores it, then the app opened. It reached schema 3.
* **Backup import.** The same data through Settings, Import backup.

Result for both: round 25, 31 of 72 stitches, all 50 history steps kept (first R24 at 60, last R25 at 30), notes kept, preferences kept, the archived project kept with no pattern, and no `roundTargets` or `roundGuides` left. Undo pressed 32 times went back through round 25 to round 24 at 78 of 78. The pattern lines Squig body became:

```text
R1: 6 st
R2: 12 st
... (R3 to R13, then R14 to R24 are each 78 st)
R25: (12 st) x6 [Work 11 sc, then dec]
R26: (11 st) x6 [10 sc, dec (marker at back)]
R27: 66 st
R28: 60 st [7 sc, dec, (8 sc, dec) x5, 7 sc]
R29: 50 st
```

Counter at R25 then showed 6 groups of 12 stitches, with 2 done and the third at "7 of 12 st". A migration test with this file now runs in `npm test` for both routes.

**Failed migration.** In the browser, schema 2 was seeded with one good project and one corrupt one (round 0, negative count, history that is not a list). The app opened, showed "Could not load the saved projects. Reload the page to try again.", and the database was still schema 2 with both records still version 1 and still holding `roundTargets`, with no pattern key written. A reload gave the same state. The abort test in `tests/storage.test.mjs` covers the same case.

**One fix made while testing.** The upgrade cursor called `continue()` after it aborted, which logged an uncaught `TransactionInactiveError`. It now stops after an abort. Data was safe before the fix, and the console is clean after it.

**Decisions on ambiguous points.**

* A guide with 0 repeats, such as R28, becomes one plain `60 st` line with the instruction in the note, so it shows one checkbox. The instruction text is kept for reading but is not parsed into groups. Rewrite it by hand in Setup to get the 8 group version.
* A round has no pattern line if it had no target in version 1. Round 1 to 13 and 14 to 24 lines are one per round, not ranges, because migration writes `N st` per round.
* The checklist heading stays a plain count ("2 of 6 groups done") and no running total was added.
* Group label for `inc x6` reads `(inc)` because the parser stores a single stitch with a repeat as a group.

All 80 tests passed, with 1 new migration test and 3 new parser tests since C3. TypeScript checking and the production build passed. Actual context growth was unavailable. Nothing was deployed or pushed.

### Session C5 · Rounds list and resume

Touch a new `src/screens/Rounds.tsx`, `src/main.tsx`, and `src/storage.ts`. Estimate 10,000 context tokens. List every pattern round marked done, current, or upcoming, scrolled to the current round, with the current round linking to Counter. Projects shows where each project stopped, such as "R23, stitch 14 of 42". Save the last opened project and page as preferences and reopen them at launch.

* **High confidence, fact from `src/main.tsx`.** Launch always opens the first active project, not the last one used. Changing pages also clears the completion cue. Position is saved per project, so the round and count should already be correct.
* **Medium confidence, inference.** The field test ran on the old cached build, so "started at round 1" was likely the cache bug. F1 verification on iPhone confirms it.

### Session C5 result

**Rounds screen.** `src/screens/Rounds.tsx` lists every pattern round of the open project, one row per round (a range gives one row per round with the shared line). Each row says Done, Current or Upcoming in words, with a check mark for done and an arrow for current, so color is never the only cue. Done rows are sage, the current row has the heavy outline, upcoming rows have a dotted border. The list scrolls to the current round on arrival and leaves focus alone, as the other screens do. The current row holds an Open counter button, spoken as "Open counter for round 23". When no row is current (pattern finished, past the pattern, or a round with no line) an Open counter button sits above the list. A project with no pattern shows "This project has no pattern lines. Add them in Setup to see every round here." Rounds is a fifth nav item, inactive with the existing reason when no project is open.

**Logic.** `src/rounds.ts` is pure and added to the typecheck script. `roundRows` marks rounds before the position done, the position current, later rounds upcoming. The last pattern round counts as done once it reaches its total. `resumeText` gives "R23, stitch 14 of 42", or "Pattern complete". `resolveLaunch` picks the project and page at launch.

**Projects.** Each project shows `resumeText` in place of "Round N · count of target stitches".

**Resume.** Preferences gain `lastProject` (id or null) and `lastPage` (Projects, Counter, Rounds or Setup), saved in one transaction whenever the project or page changes. No backup version bump: export includes them, import accepts backups without them (defaults null and Counter) and rejects bad values. `normalizePreferences` also fills them in for data saved before C5, so there is no schema change. At launch the app reopens the remembered page if its project still exists and is active, otherwise the first active project's Counter as before. After a backup import the remembered project is reopened the same way.

**Decisions on ambiguous points, for review.**

* Settings is never saved as the last page, so a launch never lands there. After importing, the user stays on Settings.
* A failed resume write is ignored silently, since resuming is a convenience and counts save separately.
* If the last project was archived or deleted, the saved id is cleared and launch opens the first active project's Counter, even if the last page was Projects.
* Reopening on Setup discards nothing, since unsaved edits were never kept.
* The version label was not bumped. Bump it to v1.6 when the user reviews the batch, or with count announcements.

All 97 tests (10 new in `tests/rounds.test.mjs`, three existing assertions updated for the new preference fields), TypeScript checking and the production build passed. New tests cover round status (position, ranges, finished, past the pattern, gap round, no pattern, Undo and advance), resume text, launch fallbacks, preference save, export and import round trip, an older backup without the fields, and rejected bad values. In the browser pane at the Pages path, a seeded project at R23 with 14 stitches opened on Counter with no saved page, Rounds showed R1 to R22 done, R23 current and R24 to R30 upcoming scrolled into view, Projects showed "R23, stitch 14 of 138", and a project with no pattern showed the empty text. Moving to a second project's Rounds page and reloading reopened it there. Settings was not saved, and archiving the remembered project cleared the id and fell back to the first active project. No console errors. Not checked: a screen reader, the Open counter button by keyboard, dark mode, a real iPhone, or the finished pattern fallback button in the browser. Actual context growth was unavailable. Nothing was committed or deployed.

**Next step.** Ask before committing. Then C6, the review and field trial. Add Rounds to the deferred accessibility pass.

### Session C6 · Review and field trial

Use the strongest model to review C1 to C5, then try a real amigurumi pattern on iPhone. Trying it while crocheting is faster by hand.

### Session C6 review result

Reviewed December 16, 2026 at `648da7a`, read only. No app code changed. Labels give confidence, then basis.

1. **Medium severity. A quick double tap on the last stitch of the pattern goes one past it.** High, fact: run in a scratch script. `transition` stops `addBatch` and `checkGroup` once the last round is finished but not `add` (`src/counter.ts:114` to `134`). The second tap is sent before Add stitch is replaced, so the panel shows with "1 over target" and Undo needs two presses.
2. **Medium. Finishing a round with a group check drops or misplaces focus.** High, fact from code, runtime not checked. Rows are keyed by index (`src/screens/Counter.tsx:104`), so after the round advances focus lands on an upcoming group of the new round, or on nothing when the new round has fewer groups or no pattern line.
3. **Medium. Common amigurumi wording fails or gives a misleading message.** High that it fails, fact. Medium that real patterns use it, inference. `[sc, inc] x6` says "unknown stitch x6" because square brackets are notes. `in magic ring`, `into MR`, `sc 6`, `6 sc around`, `hdc2tog` and a period after `x6` all fail.
4. **Medium. One record that cannot be upgraded blocks the whole app, with no way to export.** High, fact (`src/storage.ts:32` to `37`, `src/main.tsx:266`). Data stays safe, but the user cannot reach it. Opinion: keep the abort, but offer a raw export from the load error.
5. **Low. A bad or unknown `lastPage` blocks loading and rejects a whole backup.** High, fact (`src/backup.ts:28`, `src/storage.ts:124`). Opinion: fall back to the defaults, since resume is a convenience, and future pages would otherwise make backups one way.
6. **Low. Shared fixtures miss C4 and C5 behavior.** High, fact. `tests/transitions.json` has no last round, Keep counting, Undo from finished or invalid uncheck case. No fixture covers `roundRows`, `resumeText` or `resolveLaunch`. `tests/pattern.json` lacks Round and Rnd headers, skipped lines, and checkbox labels and repeat numbers.
7. **Low. Stored rounds are checked shallowly.** High, fact (`src/backup.ts:94`). A hand edited backup with rounds missing `label` or `source` imports and shows "undefined".
8. **Low, known.** Round changes and Undo across a round are still silent (A6, planned for v1.6), and moving from Rounds to Counter drops focus (A11).
9. **Low, opinion.** Projects shows an extra round as "R7, stitch 0 of 24" with no "after the pattern" mark (`src/rounds.ts:36`).

**Held up well.** Each count change and its Undo step save in one transaction. A failed save keeps the last saved state on screen. Import is checked in full before one atomic replace. Stale group taps are ignored. Migration keeps position and all 50 Undo steps, and the abort test covers a bad record.

All 97 tests, TypeScript checking and the production build passed. Actual context growth was unavailable.

**Field trial checklist, by hand on iPhone.** Export a backup first and keep it.

1. Paste one piece of a real pattern into a new project. Note every line that fails and its message.
2. Count a few stitches with Add stitch. Check that the count, the current group and "N of M st" agree.
3. Check two groups, then Undo once. The count returns to the end of the first group.
4. Uncheck an earlier group and read the "Groups N to M unchecked" message.
5. Finish a round with a group check. Note where focus or the highlight ends up.
6. Count through a round change, then Undo across it. You should be back on the earlier round, one stitch or one group before its end.
7. Open Rounds. Done, current and upcoming should match the counter.
8. On the last round, double tap the last stitch. Finding 1 predicts "1 over target" beside "Pattern complete". Note what you see.
9. Undo, finish again, then press Keep counting and Undo back to the panel.
10. Close the app fully, reopen it, and check the project, page and count. Check Projects shows where you stopped.
11. Note any wording you had to edit by hand.

**Next step at review time.** The user runs the field trial. Then decide which findings to fix, with findings 1 and 2 first. Ask before committing this handoff update. C5 is one commit ahead of origin and not deployed.

### Session C6 fixes

Built December 16, 2026 at the user's request, in five commits, none pushed or deployed. Findings 1 to 7 and 9 are fixed. Finding 8 stays in v1.6.

* **Counting (findings 1 and 2).** `transition` ignores `add`, `addBatch` and `checkGroup` once the last pattern round is finished, so a quick double tap on the last stitch adds nothing and one Undo reopens the round. Group rows are keyed by round and index. When a group check finishes a round, focus moves to the new round's current group, or to Add stitch when that round has no checklist (`focusAfterRoundChange` in `src/counter.ts`). A check that does not finish the round still keeps focus on the checked group, as approved. Finishing the pattern still focuses the Pattern complete panel.
* **Pattern wording (finding 3).** New forms: `[sc, inc] x6` (square brackets holding stitches and followed by a repeat are a group, other brackets stay notes), `in magic ring`, `into MR`, `in a magic loop`, a count after the stitch (`sc 6`, `inc 6`), `hdc2tog` and `dc2tog`, and one period at the end of a line or before the total. `6 sc around` is 6 sc. `sc around (18)` and `inc in each st around (12)` take the count from the total and must be the only item. Forms that would need a guess are errors: `sc around` with no total, `2 sc in each st` (an increase, not 2 sc), `6 sc 6`, a total `around` cannot make, and `around` beside other items. Every new form was an error before, so no line that parsed before changes. The 94 round lines in the local pattern samples parse exactly as before.
* **Data safety (findings 4, 5 and 7).** The load error now offers Reload and Download saved data. `readRawData` reads every store as saved, with keys, without upgrading or creating a database. The app cannot import that file yet. A missing, bad or unknown `lastProject` or `lastPage` now falls back to null and Counter, at load and at import, which supersedes the C5 rule that rejected them. Sound and keep awake are still required. Imports and Setup saves check every round field the screens read (label, made, end, repeat numbers, source, round and checkbox limits). Counting keeps the light check, so data already on the phone can never be refused.
* **Fixtures (finding 6).** `tests/pattern.json`, `tests/transitions.json` and the new `tests/rounds.json` cover the cases listed in the review. Transition steps can check `patternFinished`, `pastPattern` and `history`. `tests/FIXTURES.md` explains each format for the ports.
* **Extra rounds (finding 9).** Counter shows an "Extra round 1" badge and "Not part of the pattern, which ended at R6." Rounds lists the extra round in its own row below the pattern. Projects reads "R7, extra round 1 after the pattern, stitch 3 of 24".

All 133 tests (36 new), TypeScript checking and the production build passed. In the browser pane at the Pages path, keyboard checks moved focus to R2's current group after finishing R1, and to Add stitch after finishing a round followed by one with no line. Two scripted clicks on the last stitch stopped at 4 of 4 with focus on the panel. Undo, Keep counting, the extra round badge, the Rounds row and the Projects text matched, with no console errors. Not checked: the load error screen in a browser (covered by tests only), VoiceOver, and a real iPhone. A test project "C6 focus check" was left in the dev origin's local data. Actual context growth was unavailable.

**Open decisions for the user.**

* Restoring the saved data file needs a later session. Should Import accept it?
* "All N rounds done" uses the highest round number, so a pattern with a gap (R1, R2, R4) says "All 4 rounds". This was there before C6.
* Still unsupported: `6 times` repeats, `ch` and `sl st` as steps, `sc in next 3 st`, `2 sc in next st`, and a total in square brackets such as `[18]`, which stays an unchecked note.
* Whether a group check that does not finish the round should move focus to the next group.
* Bump the version label to v1.6 now or with count announcements.

**Field trial checklist with expected results.** Export a backup first and keep it.

1. Paste one piece of a real pattern into a new project. Expected: Setup previews every round. Each failing line names its line number and says what to write. Note any you had to rewrite.
2. Tap Add stitch a few times. Expected: the count, the current group's outline and "N of M st" inside it all agree.
3. Check two groups, then Undo once. Expected: the count returns to the end of the first group, and the second group is current again.
4. Tap an earlier done group. Expected: it and every later group clear, and "Groups 2 to 4 unchecked" (or "Group 2 unchecked") shows below the list.
5. Finish a round by checking its last group. Expected: "Round N complete" shows, the next round opens at 0, and the highlight is on its first group (or Add stitch when it has no checklist).
6. Undo right after that. Expected: back on the earlier round, at the start of its last group.
7. Open Rounds. Expected: done rounds have a check mark, the current round has an arrow and Open counter, later rounds are dotted.
8. On the last round, double tap the last stitch. Expected: "Pattern complete, All N rounds done" replaces Add stitch, with 0 remaining and nothing over target.
9. Undo once. Expected: the last round reopens one stitch (or one group) before its end. Finish it again.
10. Press Keep counting. Expected: "Round N" with an "Extra round 1" badge and "Not part of the pattern, which ended at R…". Rounds shows it in its own row. One Undo returns to the Pattern complete panel.
11. Close the app fully and reopen it. Expected: the same project and page reopen with the same count. Projects shows where you stopped, such as "R7, extra round 1 after the pattern, stitch 0 of 24" or "Pattern complete".

**Next step.** The user reviews the commits, then decides when to push and deploy. Then the field trial on iPhone with the checklist above.

### Follow up · Total in parentheses

Patterns pasted from other sources often end a line with the total in parentheses, as in `R2: (1sc, inc) *2 (6)`. The parser now reads a trailing `(6)` or `(6 sts)` the same as `= 6`, including a mismatch error, with notes or `in MR` before or after it. A parenthesis holding only a number is never a valid group, so there is no clash with groups, which still need `x N`. Using both `= 6` and `(6)` on one line is still an error. All 82 tests, TypeScript checking and the production build passed. Committed locally and not pushed, so the deployed app still shows the old error until the next push.

### Accessibility review

`ACCESSIBILITY_REVIEW.md` in this folder holds a read only review against the ten usability heuristics and WCAG 2.2 AA: 20 findings, a table of in between states, and a manual VoiceOver and keyboard checklist. axe was not run because Playwright and axe are not installed, and nothing was installed without asking. No app code changed. Top items are focus lost after each checklist tap, missing or silent saving, importing and exporting states, silent pattern errors, and lost focus after Delete or Archive. The review file went to the app folder, not the parent repo root, because that root holds other projects. Next step is for the user to choose which findings to fix. All 82 tests passed.

### Accessibility fixes, in batches

Source: `ACCESSIBILITY_REVIEW.md` (finding IDs such as A5 refer to it). Each batch is one change set that stops for the user's review before the next starts. Ask before committing, per `AGENTS.md`. The user runs axe DevTools by hand, so install neither Playwright nor axe.

**Batch 1 · Data loss. Done and committed.** The create project form stays open with its values until the save succeeds. A failure shows inline in the form: "Could not create the project. Nothing was added. Your entries are still here, so you can try again." While saving, Create and Cancel use `aria-disabled` with a click guard instead of `disabled`, so focus stays where it was. After a failure, focus stays on Create when it was clicked, or on the field when Enter was pressed, and the error is a `role="alert"`. Focus is not moved to the error. Setup tells the app when it has unsaved edits (`onDirtyChange`, a ref in `src/main.tsx`). Leaving Setup through the nav asks "Leave Setup? Your unsaved changes will be lost." Closing the tab and the update Reload button show the browser's own prompt. An edit counts only if saving would store something different, so extra spaces on the name do not count, and neither does text with no readable rounds (see batch 3, which changes that).

Checked in a browser: a forced write failure kept the form, the values and focus, and a retry created the project. A clean Setup left without asking. A dirty one asked, Cancel stayed, OK left and discarded, and saving cleared the warning. Not exercised: clicking Cancel or Create twice during a slow save, because a forced failure resolves too fast. The guard is two lines in `src/screens/Projects.tsx`. 82 tests, TypeScript checking and the build passed. The app has no UI test harness, so these checks were manual.

**Batch 2 · Shared announcer. Done. Built and accepted December 12, 2026.** Add one persistent polite live region, mounted once at app start in `src/main.tsx` and always present, plus an `announce(message)` helper. Do not create live regions on demand, since the review found that text inserted with the region is often not spoken (A1). Use it for:

* Setup save: "Saving setup" then "Setup saved". Clear the "Setup saved." notice on the next edit, since it currently stays after more changes (A4).
* Import (working, done, failure) and export ("Backup downloaded as crochet-counter-backup.json", or the failure).
* The update banner appearing, and a pending state for its Reload button.
* Delete and archive (and ideally duplicate and rename), such as "Deleted Squig body".
* After Delete or Archive, move focus to the next project in the same list, or to the list heading if that list is empty (A10). After deleting the last item of a longer list, focus goes to the one before it. Decided December 12, 2026.
* The create project failure keeps only its inline `role="alert"`, which already announces it. Verify with VoiceOver that the alert is spoken.
* Test the batch 1 double click guard on Create and Cancel with a temporary delay or a unit test.

**Batch 2 result.** `src/announcer.ts` mounts one visually hidden live region at start and speaks the latest message. Setup, import, export, the update banner and project actions use it. The visible notice and banner no longer carry their own `role="status"`, so nothing is spoken twice. Archive, Restore and Delete move focus to a neighbouring project heading, or to the Projects heading when the list empties. After deleting the last item of a longer list, focus goes to the one before it. Restore is included because it removes the focused button the same way. Import and export failures stay as `role="alert"` only, for the same reason as the create failure. A cancelled unsaved changes prompt used to leave Reload dead, and it now works again after one second. Setup Save still uses `disabled` while saving.

Checked in a browser with scripted clicks: with a temporary 3 second delay (removed), repeat clicks on Create and a click on Cancel left the form open, kept focus on Create and made one project. Focus and spoken text matched for rename, duplicate, archive, restore and delete. Setup save, export, import, a bad import and the newer version banner behaved as described. All 83 tests (1 new for the announcer), TypeScript checking and the build passed. Actual context growth was unavailable. Not checked: any screen reader, the "Update ready" banner, the Reload pending state and the cancelled prompt recovery.

Manual checks for this batch are in the Deferred accessibility test pass below.

**Batch 3 · Pattern errors. After batch 2.** In `src/screens/Setup.tsx` and the `pattern.ts` messages:

* Link the error list to the textarea with `aria-describedby` and set `aria-invalid`.
* Announce the error count through the announcer when the count changes, not on every keystroke.
* Rewrite "can't read X" so it says the expected format, for example that a total is written `= 6` or `(6)`, and that a repeat is `x6`. Keep the messages free of dashes.
* Fix "Fix the pattern lines below": the list is above the alert. Consider moving focus to the error heading on a failed Save.
* Unreadable pattern text must block Save with an error. Batch 1 currently treats text with no readable rounds as not unsaved, and Save drops it. After this batch that text must count as unsaved again, so leaving Setup warns.

**On hold.**

* **Count announcements (A6).** Approved with changes on December 12, 2026. Unblocked the same day. Build after the inactive states are reviewed.
  * The count stays visible but stops being a live region, so taps are silent.
  * A round change from completion or Next round speaks "Round 29" through the announcer. Completion speaks "Round 28 complete. Round 29" once, and the visible cue stops being its own live region.
  * An Undo that crosses a round speaks "Back to round 28".
  * A "Read current count" button beside Undo speaks "Round 28, 7 of 60 stitches". On a checklist round it speaks groups instead, such as "Round 5, 3 of 6 groups".
  * Checking a group, batch adds and Reset round stay silent unless the round changes.
  * Added December 12, 2026: when the last pattern round finishes, speak "Pattern complete" instead of announcing a next round. With multi part patterns (future) this becomes "Part complete" for one part and "Pattern complete" for the whole pattern.
  * **Open question for the user.** Should finishing the pattern also get a visual celebration moment, and what would it look like? Any animation must respect `prefers-reduced-motion`. Do not build it without a decision.
  * **Held for the user's decision.** Whether a round change also speaks the next round's instruction, such as "Round 29: 30 sc". Do not build it without approval.
* **Checklist focus (A5).** No longer a blocker. The approved inactive states keep the pressed group focusable, and the result is checked in the deferred pass.
* **Playwright and axe.** Not installed. The user runs axe DevTools by hand and may paste results.

**Batch 4 · Saving and failed states while counting (A7). After batch 3.** Scheduled December 12, 2026.

* Show saving and failed states on the Add stitch, group checkbox and batch buttons.
* Show each error inline, next to the control that failed, not at the top of the page, and announce it.
* Setup Save already does both (see Feedback changes).
* The other half of A7, import and export errors on Settings, stays at the top of the page and is not scheduled.

**Not scheduled.** A11 per screen titles and focus, A12 button names per project, A13 Reload button on the load failure, A14 persistent format hint for pattern lines, A15 to A17 and A19 contrast, current screen cue and nav reflow, A18 checkbox role hint, A20 nav landmark. Ask which to take next.

**Decided December 12, 2026.** Setup keeps the leave warning only. No draft will be built.

### Feedback changes

Built December 12, 2026 from the user's feedback after batch 2. Committed, not pushed.

* **Ignore rule.** The repo root `.gitignore` now ignores `stitch-counter/pattern-samples/`. `git status --ignored` lists all five files as ignored, and none was ever tracked.
* **Project actions.** Rename, duplicate, archive, restore and delete now show the spoken text in the on page message below the nav. The message clears on a screen change.
* **Where "Setup saved." was.** At the top of the page, between the nav and the Setup heading, so usually out of view from the Save button. It is removed.
* **Setup Save button.** It reads "Save changes" with unsaved edits, "Saving…" only after 500 ms, and "Saved ✓" with `aria-disabled` until the next edit. An untouched form still reads "Save setup". A failure shows "Couldn't save. Your changes are still here." under the button as an alert. The announcer says "Setup saved for [project name]", and "Saving setup" only for a slow save.

All 83 tests, TypeScript checking and the production build passed. A browser pane run checked the button states with a held write and a forced write failure, the five project messages, and the pinned message and inline error at phone width. Not checked: any screen reader or a real iPhone. Actual context growth was unavailable. The next step is the user's review, then batch 3.

### Message placement

December 12, 2026. The pinned message could cover the focused element (WCAG 2.4.11), so nothing is pinned now. On Projects the message sits in the page flow directly above the project it is about, or under the Projects heading when that list empties, and pushes content down. It is scrolled into view if needed. Auto dismiss was rejected because a timed overlay still covers content while shown, and a phone has no hover to hold it open. Other screens keep the message below the nav.

All 83 tests, TypeScript checking and the build passed. A browser pane run at phone width found the message and the focused control both on screen with no overlap after all five actions. Not checked: a screen reader or a real iPhone. Actual context growth was unavailable. Committed, not pushed.

### Deferred accessibility test pass

Deferred December 12, 2026 by the user. All VoiceOver and manual accessibility testing happens in one pass. **It must be done before Phase 1 is considered complete or before the Apple Watch phase starts, whichever comes first.** Feature work does not wait on it. Use VoiceOver on iPhone, plus a keyboard on macOS. The longer checklist in `ACCESSIBILITY_REVIEW.md` still applies.

1. Force a create failure and confirm the alert is spoken.
2. Delete and archive: confirm the new focus and "Deleted" or "Archived" are both heard.
3. Focus cut off: if the focus move cuts off "Deleted" or "Archived", delay the announcement by about 200 ms.
4. Save Setup, export and import: confirm each done message is spoken once.
5. Checklist focus (A5): check and uncheck groups with a keyboard and VoiceOver and confirm focus stays on a useful control, including when the round changes.
6. Update banner and Reload, after a GitHub Pages deploy: the "Update ready" banner and the "Reloading" state, including a cancelled unsaved changes prompt.
7. Count announcements: taps are silent, round changes, Undo across a round, "Pattern complete" and "Read current count" are spoken as approved.
8. Save button states: "Save setup", "Save changes", "Saving…", "Saved" and the failure message.
9. Project messages: rename, duplicate, archive, restore and delete are spoken and visible on a real iPhone without covering the focused control.
10. Inactive states: each inactive control can be focused, is announced as dimmed, and reads its reason.

### Inactive states · approved

Decided December 12, 2026. **Wait for the user's A5 checklist focus result on the current build before building.**

**Rules.** Use `aria-disabled` plus a click guard, never `disabled`, so the control stays focusable. Use one shared inactive style token everywhere. Do not show the state by color alone: also remove the fill or change the border. Expose a reason with `aria-describedby` where it is not obvious. The reason is visible text under Save. Everywhere else it is for screen readers only.

<table>
<thead><tr><th>Control</th><th>Inactive when</th><th>Reason</th></tr></thead>
<tbody>
<tr><td>Nav: Counter, Setup</td><td>No active project is selected</td><td>Open or create a project first.</td></tr>
<tr><td>Nav: all four</td><td>A backup is importing</td><td>Importing a backup. Please wait.</td></tr>
<tr><td>Settings checkboxes, Export, Import</td><td>A backup is importing</td><td>Same as above</td></tr>
<tr><td>Save setup</td><td>No changes</td><td>No changes to save.</td></tr>
<tr><td>Saved ✓ or Saving…</td><td>Just saved, or a slow save</td><td>None, the label says it</td></tr>
<tr><td>Create project, Cancel</td><td>The project is saving</td><td>Saving your project.</td></tr>
<tr><td>Reload on the update bar</td><td>Already reloading</td><td>None, the label says it</td></tr>
<tr><td>+10 stitches or Add remaining</td><td>Count is at or over target</td><td>This round has reached its target.</td></tr>
<tr><td>Undo</td><td>No history</td><td>Nothing to undo yet.</td></tr>
<tr><td>Reset round</td><td>Count is 0</td><td>This round is already at 0.</td></tr>
<tr><td>Upcoming checklist group</td><td>An earlier group is not finished</td><td>Finish group 3 first. The number is the current group. The user may revisit this.</td></tr>
</tbody>
</table>

**Changes to current behavior.**

* **Create project** stays active when the name or starting round is invalid. Pressing it shows the inline error and moves focus to the first invalid field. Save does the same.
* **Fact from code.** Both forms use `required` fields, so the browser's own prompt currently stops an empty field before the inline error can show. Neither form moves focus to the invalid field today.
* **Accepted December 12, 2026.** Add `noValidate` to the Save and Create forms and move focus to the first invalid field.
* **Count and round limits** have no inactive state. Add stitch and Next round stay active and clamp silently.
* **Checked groups** stay active. Tapping one unchecks it and the announcer says "Group 2 unchecked". This replaces the earlier rule that unchecking is Undo, and drops the proposed "Use Undo to uncheck" reason.

**Unchecking several groups. Accepted December 12, 2026.** Groups are read from one stitch count, so unchecking a group also unchecks every later one. Move the count to the start of the tapped group as one Undo step. When more than one group clears, announce it and show it on screen as "Groups 2 to 4 unchecked". For one group, use "Group 2 unchecked". The message must not cover the focused element. A finished round moves on at once, so its groups cannot be unchecked from the checklist and Undo still covers that.

**Unblocked December 12, 2026.** The A5 check moved to the deferred pass.

**Result.** Built as approved. `src/inactive.ts` gives a control `aria-disabled` and its reason, each click handler ignores the press, and one style in `index.html` uses a dashed border with no fill. No control uses `disabled` now. Save and Create use `noValidate` and move focus to the first invalid field. A new `uncheckGroup` action moves the count to the start of the tapped group as one Undo step, with a new case in `tests/transitions.json`.

**Decisions on ambiguous points, for review.**

* Save stays active when the pattern box holds unreadable text, so pressing it shows the error. That text still does not trigger the leave warning until batch 3.
* A pattern error moves focus to the pattern box.
* Both "Group 2 unchecked" and the message for several groups are spoken and shown below the checklist until the next counting action. Changed at review.
* Unchecking plays no stitch sound.

All 84 tests, TypeScript checking and the production build passed. A browser pane run with scripted clicks checked the inactive attributes and reasons, the invalid field focus, checking and unchecking with focus kept, the importing state, and no console errors. Not checked: any screen reader, real keyboard use or a real iPhone. Actual context growth was unavailable. Approved and committed December 12, 2026, not pushed.

**Held for the palette work.** Checked groups must not look inactive. They get a sage treatment plus a check mark, clearly different from the dashed inactive style.

The [palette tokens](palette.md) were approved with changes and applied in v1.5. Approved after browser review on December 12, 2026.

All 84 tests and the production build passed. Every ratio in the palette doc matched the CSS values. A browser pane run at phone width checked both modes, including focus on the current group, done and inactive groups, pattern errors and a success message. Not checked: a real iPhone. Actual context growth was unavailable.

**Review changes.** The focus ring uses the text color. The checklist auto scroll from C4 never moved, because its calculation subtracted the list's page offset. It now sets the scroll position of the checklist only, so the page never moves, smooth unless reduced motion is set.

**Next step.** Pushed and deployed December 12, 2026. The live build reads "v1.5 · 015250a". Next is count announcements, which will be v1.6.

**App icons.** They stay purple. The user will redesign them in Figma later.

### Pattern complete stays put

Reported December 16, 2026: finishing R6 of a 6 round pattern moved to R7 at the default target of 24, which read as a random extra round. This followed the C2 rule, so the rule changed with the user's approval.

* `transition` advances every pattern round except the last one. That round stays at its total, even with auto advance on. `getProgress` replaces `patternComplete` with `patternFinished` (last round at or over its total) and `pastPattern` (beyond the last round).
* Counter replaces Add stitch with a "Pattern complete, All N rounds done" panel, hides the batch button, and renames Next round to Keep counting. Focus moves to the panel and the announcer says "Pattern complete. All N rounds done." instead of "Round N complete". Undo returns to the last round before its final stitch.
* Keep counting starts a plain round with the default target, marked "Extra round after the pattern". Projects already past the end, like Big teeth at R7, show that mark. One Undo there returns to the finished panel or to R6 at 23 of 24.

All 84 tests, TypeScript checking and the production build passed. Two tests gained a second pattern round so they still cover advancing, and the Pattern complete test was rewritten. In the browser pane, a 2 round pattern stopped at R2 with 3 of 3, extra taps did nothing, Keep counting opened R3 at 0 of 24, and Undo returned to the panel. Actual context growth was unavailable. Deployed with the period fix below.

### Period after the round number

Reported December 16, 2026 from the phone: `R1. 4sc in MR R2. (1sc, inc)*2 (6)` and the next two lines all failed with "expected a round". The only unsupported part was the period after the round number. `*2` and a trailing `(6)` already worked. The header now accepts `.` or `:`. Line 1 also held two rounds, which now gets its own error naming R2, instead of being split silently, so the line numbers and source shown in Counter stay one round per line.

All 87 tests, TypeScript checking and the production build passed, with 3 new: period headers including a range, a round named inside a note, and two rounds on one line in `tests/pattern.json`. The pasted text parses as R1 to R4 with totals 4, 6, 8 and 10 once R2 starts its own line. Actual context growth was unavailable.

**Deployed December 16, 2026.** Both this fix and Pattern complete stays put were committed as `f0a8471` and `9384743`, pushed, and deployed. The live build serves `9384743`. On iPhone, the user pasted R1 to R4 with periods, R2 on its own line, and it parsed with no errors. The Pattern complete panel has not been checked on the phone yet. Next is count announcements, which will be v1.6.

### Feature planning · December 16, 2026

Planning only, no app code. The user shared 25 App Store screenshots from three counter apps and asked for a PDF pattern translator that builds the whole project with pieces and rounds. Future features was regrouped and extended, with Ravelry marked not planned. The new [roadmap](roadmap.md) orders the work as A (C5, C6), P pieces, T translator, D counting comfort, E project life, V pattern viewer, G tools and stash, then H native. [Native apps](native%2Dapps.md) recommends wrapping the web app with Capacitor on iPhone first. All 87 tests still pass, and no code changed. Actual context growth was unavailable. The translator stays a plan, on hold until the app is monetized or a free model can read patterns. Next is C5 as planned.

## Future feature: pattern import

Importing written patterns, and later charts, as a reviewed list of parts and rounds. Scope, pipeline and data model are in [the pattern samples README](../pattern%2Dsamples/README.md). Nothing is built. The `pattern-samples/` folder is ignored by git because it reproduces a paid pattern and the repo is public, so that link works only in a local checkout that has the folder. Never commit it or copy its pattern text into the repo.
