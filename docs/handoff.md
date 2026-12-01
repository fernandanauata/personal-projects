# Crochet Counter handoff

## Repo and status

Phase 0 committed the planning files on `main`. Session 1a delivered the first runnable Counter. Paths are relative to the repo root.

<table>
<thead>
<tr><th>Phase or session</th><th>Status</th><th>Estimate</th><th>Actual context growth</th></tr>
</thead>
<tbody>
<tr><td>0 · Planning</td><td>Complete</td><td>Unbudgeted</td><td>Unavailable</td></tr>
<tr><td>1a · Counting</td><td>Complete</td><td>12,000 context tokens</td><td>Pending user measurement</td></tr>
<tr><td>Persistence fix</td><td>Complete</td><td>Unbudgeted</td><td>Unavailable</td></tr>
<tr><td>1b · Offline install</td><td>Planned</td><td>14,000 context tokens</td><td>Pending</td></tr>
<tr><td>1c · MVP screens</td><td>Planned</td><td>20,000 context tokens</td><td>Pending</td></tr>
<tr><td>1d · Usability iteration</td><td>Planned</td><td>12,000 context tokens</td><td>Pending</td></tr>
<tr><td>2 · Apple Watch</td><td>Outline</td><td>2 to 3 sessions</td><td>Pending</td></tr>
<tr><td>3 · ESP32</td><td>Outline</td><td>3 to 5 sessions</td><td>Pending</td></tr>
</tbody>
</table>

`AGENTS.md` holds the working rules and `CLAUDE.md` imports them. See the [usability log](usability%2Dlog.md) and [future features](future%2Dfeatures.md) in `docs/`.

## Context budget

Estimate new visible model context per fresh session. Count prompts, repo instructions, file reads, assistant output, tool calls, diffs, and test or build output. Exclude the platform baseline, unread logs, and hidden reasoning. Billing and caching are separate. Measure growth with the same counter at start and end when available. Mark unavailable or partial measurements, such as after compaction.

## Phase 1 decisions

Use TypeScript, Vite, Preact, and IndexedDB. Preact handles shared UI state with less manual DOM wiring. IndexedDB lets the counter and history save in one transaction. localStorage would make writes synchronous and lacks transactions across records. The app runs entirely on device.

The permanent app URL will be `https://<owner>.github.io/<repo>/`. Owner, repo slug, and exact URL are pending. Use a public GitHub repo and GitHub Actions as the Pages source. Deploy `dist/` on pushes to `main`. Set Vite base to `/<repo>/`. Keep manifest start URL, scope, icons, service worker scope, and cached URLs under that path. Use a database name and cache names unique to this project because Pages sites on the same owner host share an origin. Record the permanent URL in 1b. The IndexedDB database is `fernandanauata.stitchcounter`. [GitHub Pages deployment guide](https://docs.github.com/en/get%2Dstarted/start%2Dyour%2Djourney/deploying%2Dyour%2Dwebsite%2Dautomatically)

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

Test on iPhone 17 Pro with iOS 27, installed from Pages. Cache the app shell on the first online load. Verify offline relaunch and exact recovery after closing mid round. WebKit fixed Screen Wake Lock for Home Screen apps in iOS 18.4. Device behavior still needs a hands on check. Request wake lock while Counter is visible, reacquire on return, and release when leaving or turning it off. If unavailable, show the status and suggest extending Auto Lock temporarily in iPhone Settings. [WebKit wake lock fix](https://bugs.webkit.org/show_bug.cgi?id=254545#c65)

## Phase 1 sessions

1. **1a. Counting and minimal Counter.** Touch package files, `index.html`, `vite.config.ts`, `src/counter.ts`, `src/main.tsx`, and `tests/`. Verify increment, one step Undo after auto advance, manual advance, reset, 50 step history, and target changes in both modes. Risk is ambiguity around transitions.
2. **1b. Install and count offline.** Touch `public/`, `vite.config.ts`, and `.github/workflows/deploy.yml`. Ship install and offline access using the existing persisted counter. Verify install, airplane mode relaunch, and exact persisted count and Undo on the phone. Risks are base path, worker scope, and cache updates. Repo creation and choosing the Pages source are quick by hand.
3. **1c. Finish the four screens.** Touch `src/screens/`, `src/storage.ts`, `src/main.tsx`, and related tests as needed. Verify project actions, rapid taps, backup round trip, invalid import, optional sound, and wake lock after backgrounding. Risks are failed writes and device behavior.
4. **1d. Iterate from actual use.** Touch the affected UI, usability log, and backlog. If time allows, add `src/reminders.ts` and boundary tests. You can test faster by hand during two or three crochet sessions. Review the notes, make one pass, and repeat the crochet task. Risk is expanding MVP scope.

## Later phases

**Phase 2.** Standalone SwiftUI Watch counter with a large tap target and target haptics. Reuse the transition fixtures. Compare Digital Crown input if counting by touch is difficult. Risks are accidental counts and signing. Free Personal Team provisioning requires rebuilding and reinstalling after seven days. Decide on standalone versus sync and weekly reinstall versus paid membership before starting. [Apple provisioning limits](https://developer.apple.com/help/account/basics/about%2Dyour%2Ddeveloper%2Daccount/)

**Phase 3.** Tactile ESP32 counter with integrated OLED and buttons to avoid soldering, plus battery and enclosure. Reuse the transition fixtures and save state in nonvolatile storage. Risks are button bounce, flash wear, and battery life. Choose the board, button count, battery goal, and whether a foot pedal is worth adding before starting.

## Next session

### Session 1a result

Session 1a shipped a single in memory Counter using Vite, Preact, and TypeScript. The screen starts at round 1 with a target of 24 and auto advance off. It supports Add stitch, Undo, Next round, confirmed Reset round, default target edits, and an auto advance toggle. At the end of 1a, refresh started a fresh counter. Use Node 22.18 or later in the 22 series, or Node 24 or later. Run `npm ci` and `npm run dev`, then open the local URL Vite prints.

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

### First steps for 1b

Review the transitions and resolve the open questions first. Confirm the Pages owner, repo slug, and permanent URL. Set the Vite base, add the manifest and service worker, and deploy through GitHub Actions. Verify installation, offline relaunch, and exact recovery of count and Undo on iPhone. Creating the public repo and selecting GitHub Actions as the Pages source are quick to do by hand.
