# Accessibility review: Crochet Counter

**Status, December 16, 2026.** The findings below describe the app at `866a744` and are kept as written. Since then: A1, A2, A4, A5, A9 and A10 are fixed (announcer, focus after project actions, focusable inactive controls, focus after a round change in C6). A15, A16 and A17 are fixed by the palette tokens. A18 no longer applies, because done groups can now be unchecked. A3 is mostly fixed (Saving, Importing and Reloading states). A13 is partly fixed (the load error has Reload). Still open: A6 (count announcements, planned for v1.6), A7, A8, A11, A12, A14, A19 and A20. No screen reader test has been done. The current plan is in the [handoff](docs/handoff.md).

Reviewed December 12, 2026 at commit `866a744`. Read only: no app code was changed. Severity uses Critical, Serious, Moderate, Minor, with the NN/g 0 to 4 scale as a tiebreaker.

## Scope and stack

* **Screens (4) and shared parts.** Projects, Counter, Setup, Settings, plus the update banner, the nav bar and the load and error messages in `src/main.tsx`. That is under 10, so no scope question was needed.
* **Stack.** Preact, TypeScript, Vite, hand written CSS in `index.html`. No component library, so nothing is handled for you: every role, label and live region below is your own code. Native `button`, `input`, `label`, `table` and `output` are used almost everywhere, which is a strong base.
* **axe-core: not run.** Playwright and axe are not installed in the project. Tell me if you want them added as dev dependencies and I will run axe on all four screens and add the results. Until then, every finding is "confirmed in code" or "inferred", and the manual checklist below covers what code cannot show.

## Summary: top 5 by user impact

1. **A5. Focus is dropped after every checklist tap.** The group you just checked becomes disabled while focused, so keyboard, switch and VoiceOver users must find the next group again after each one.
2. **A1, A2, A3. The app has few in between states.** Saving, importing, exporting and updating give no visible or spoken "working" or "done" message, and the "done" messages that exist are inserted already filled, which screen readers often miss.
3. **A8. Pattern errors are not announced, not tied to the text box, and say "can't read" without saying what to write.** This is the path you just hit with `(6)`.
4. **A10. Delete, Archive and Duplicate drop focus and announce nothing.**
5. **A6. The live count never says the round changed.** Undo, Next round and round completion announce only "N of M stitches".

## In between states

| State | What the user gets now | Gap |
| --- | --- | --- |
| First load | "Loading counter…" status (`main.tsx:190`) | No slow load message. Failure text has no Reload button (A13) |
| Tap on Add stitch, checkbox or batch | Count, checklist and cue change after the write commits | No pending or failed hint on the control. Error shows at the top of the page (A7) |
| Setup save | Button disabled, then "Setup saved." at the top | No "Saving…". Message sits above a long form and stays after more edits (A3, A4) |
| Setup with unsaved edits | Nothing | No unsaved marker. Leaving the screen discards edits silently (A4) |
| Pattern typing | Errors and preview change live | Silent for screen readers (A8) |
| Export backup | A file downloads | No confirmation at all (A2) |
| Import backup | All controls disabled, native confirm, then "Backup restored." | No "Importing…" text (A3) |
| Create project | Form closes at once, then the Counter opens | A failure loses what was typed (A9) |
| Project actions | List changes | No announcement, focus lost (A10) |
| Update ready | Bar with Reload | Appears silently. Reload waits for saves with no feedback (A1, A3) |
| Wake lock refused | "Screen wake lock is unavailable." at the bottom | Fine, but conditional status region (A1) |
| Round complete | "Round N complete" cue, then clears on the next action | Round change itself not announced (A6) |

## Findings

Confidence: High, Medium or Low. Basis: **code** (confirmed in source), **inferred** (follows from code, runtime unconfirmed), none were found by axe.

| ID | Heuristic | WCAG 2.2 | Severity | Where | Who | Evidence | Fix | Conf. and basis |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | 1 Status | 4.1.3 Status Messages | Serious | `main.tsx:40, 165`, `Counter.tsx:101` | Screen reader | `role="status"` elements are created together with their text (`{notice && <p role="status">}`). A live region must exist first, then change, or many readers say nothing | Render empty `role="status"` containers always and swap the text inside, as the cue at `Counter.tsx:87` already does | Medium, inferred |
| A2 | 1 Status | 4.1.3 | Moderate | `main.tsx:110-127` | All, esp. iPhone and screen reader | Export builds a blob and clicks a link. No success or failure text on success | Set a notice such as "Backup downloaded as crochet-counter-backup.json" | High, code |
| A3 | 1 Status | 4.1.3 | Moderate | `main.tsx:55, 132`, `Settings.tsx:17-24`, `Setup.tsx:78`, `main.tsx:26-42` | Screen reader, cognitive | In flight states only set `disabled`. No "Saving…", "Importing…" or "Reloading…" text. Disabled controls also leave the tab order | Show a polite status line for each state and clear it on completion | High, code |
| A4 | 1 Status, 3 Freedom | 4.1.3, best practice (nearest 3.3.4) | Moderate | `main.tsx:60-64, 181`, `Setup.tsx` | All | `notice` clears only on navigation, so "Setup saved." stays after new edits. Leaving Setup drops unsaved edits without a warning | Clear the notice on edit, show "Unsaved changes", warn or keep the draft on leave | High, code |
| A5 | 7 Efficiency | 2.4.3 Focus Order, 2.1.1 Keyboard | Serious | `Counter.tsx:74` | Keyboard, switch, VoiceOver | The pressed checkbox becomes `disabled`, and browsers drop focus from a control that becomes disabled | Use `aria-disabled` and keep focus, or move focus to the new current group after each check | Medium, inferred |
| A6 | 1 Status | 4.1.3 | Moderate | `Counter.tsx:59, 62-85` | Screen reader | The live `output` has only the count. Undo across a round, Next round and auto advance change the round with no spoken change. Checking a group is not announced either | Put the round in the live text ("Round 25, 31 of 72 stitches") and say "Group 3 of 6 done" | High, code |
| A7 | 9 Errors | 3.3.1 Error Identification, 4.1.3 | Moderate | `main.tsx:164`, `Settings.tsx:24` | Low vision, zoom, mobile | Failures render above the nav, far from the Import control or the Add button. At 200% or 400% zoom they are off screen. Nothing receives focus | Show errors beside the control that failed, or scroll to and focus the message | High, code |
| A8 | 9 Errors | 3.3.1, 1.3.1, 3.3.3 Error Suggestion | Serious | `Setup.tsx:31, 53-62`, `pattern.ts` messages | Screen reader, cognitive | The error list is not linked to the textarea and not announced. Failed Save says "pattern lines below" but the list is above the alert. Messages like "can't read X" give no example of the right form | `aria-describedby` and `aria-invalid` on the textarea, focus the error heading on a failed save, reword to "use = 6 for the total" style hints | High, code |
| A9 | 5 Prevention | 3.3.4 (best practice here), 3.3.3 | Moderate | `Projects.tsx:55-56`, `main.tsx:90-99` | All | The form closes before the write finishes. If it fails, the typed name is gone | Close the form only after success, keep values on failure | Medium, inferred |
| A10 | 3 Freedom | 2.4.3, 4.1.3 | Serious | `Projects.tsx:29-37` | Keyboard, screen reader | Delete, Archive and Rename remove or move the focused control. Focus falls to the page start and nothing says what happened | Move focus to the next project or the heading and announce "Deleted X" | Medium, inferred |
| A11 | 4 Standards | 2.4.2 Page Titled, 2.4.3, 4.1.3 | Moderate | `index.html:9`, `main.tsx:60-64` | Screen reader | The title is always "Crochet Counter". Switching screens does not move focus or announce the new screen | Set `document.title` per screen, and focus the `h1` on navigate | High, code |
| A12 | 2 Real world | 2.4.6, 4.1.2, 2.5.3 | Moderate | `Projects.tsx:24-38` | Screen reader, voice control | Every project repeats "Open counter, Rename, Duplicate, Archive, Delete". The `article` has no name | `aria-label="Rename Squig body"` (keeps the visible word first) and `aria-labelledby` on the article | Medium, inferred |
| A13 | 9 Errors | 3.3.3 | Minor | `main.tsx:190, 198-200` | Motor, cognitive | Load failure says to reload the page but has no button. No message if loading is slow | Add a Reload button | High, code |
| A14 | 6 Recognition, 10 Help | 3.3.2 Labels or Instructions | Moderate | `Setup.tsx:54` | Everyone, cognitive | The only format hint is a placeholder that disappears once typing starts | Add a persistent hint below the label with the rules and one example, linked by `aria-describedby` | High, code |
| A15 | 8 Minimalist | 1.4.11 Non-text Contrast | Moderate | `index.html:38` | Low vision, dark mode | Current group border `#503872` is about 2 to 1 against a dark page. Other cues: bold text and dimmed neighbours | Use a lighter outline in dark mode, for example with `prefers-color-scheme` | High on the colour, Medium on impact. Code |
| A16 | 8 Minimalist | 1.4.3 Contrast | Moderate | `index.html:21, 46`, `index.html:39` | Low vision | `GrayText` carries the build id, error source text and done groups. Its value differs per browser and may be under 4.5 to 1 in light mode | Use an explicit colour that measures 4.5 to 1 | Low, inferred. Needs measuring |
| A17 | 8 Minimalist | 1.4.1 Use of Color | Minor | `index.html:22` | Low vision, colour blind | The current screen in the nav differs only by background colour | Add bold or an underline for `[aria-current]` | High, code |
| A18 | 4 Standards | 4.1.2 Name, Role, Value | Minor | `Counter.tsx:74` | Screen reader | Rows are announced as checkboxes but cannot be unchecked, because Undo does that | Add hidden text "Use Undo to uncheck" or explain once above the list | Medium, inferred |
| A19 | 8 Minimalist | 1.4.10 Reflow | Minor | `index.html:13` | Zoom 400% | Four equal nav columns at 320 px leave about 68 px per button, less than "Projects" needs | Let the nav wrap | Low, inferred. Needs manual test |
| A20 | 4 Standards | 1.3.1 Info and Relationships | Minor | `main.tsx:155-163` | Screen reader | `nav` is inside `main`, so "main" contains the nav. Screens are buttons, not links | Move nav to a `header` outside `main` | High, code |

Heuristics with no separate issue: **2 Match with the real world** has only A12. `lang="en"` is set, and button text is plain. **7 Efficiency**: no skip link is needed for four nav items, targets are at least 44 px, and the only gap is A5. **10 Help**: no help exists beyond A14. Unexplained `inc`, `dec` and `sc` are 3.1.4, which is AAA, so not a failure.

## Manual test checklist

Run with VoiceOver on iPhone Safari (and macOS Safari with Cmd+F5) and with a keyboard.

1. **Checklist focus (A5).** On macOS, open Counter at R7. Tab to the current group, press Space. Does focus stay on the control or on the new current group? Press Tab: where does it land?
2. **Live regions (A1, A6).** With VoiceOver on, tap Add stitch five times, then Undo across a round boundary. Note exactly what is spoken. Does it say the round?
3. **Setup save (A1, A3, A4).** Save Setup. Is "Setup saved." spoken? Then edit one letter. Does the old message still show?
4. **Pattern errors (A8).** Type `R2: (1sc, inc) *2 (6` and move on. Is anything announced? Press Save: where does focus go, and is the message heard?
5. **Export and import (A2, A3).** Export a backup on iPhone and note what is seen and heard. Import a file and note anything said during the wait.
6. **Project actions (A10).** On Projects, Tab to Delete, press Enter, confirm. Where is focus? Repeat for Archive.
7. **Screen change (A11).** Switch Counter to Settings with VoiceOver. Is the new screen spoken?
8. **Zoom (A7, A19).** Browser zoom to 200% and 400%, and a 320 px wide window. Is the nav clipped? Trigger a bad import and see whether the error is visible without scrolling.
9. **Contrast (A15, A16).** In dark mode, check the current group border. Measure the Build id and the done groups in light mode with a contrast tool.
10. **Reduced motion.** Turn on Reduce Motion and tap Add stitch. Is there still a visible change?
11. **Forced colours or high contrast.** Check the current group and the current nav item stand out.

## Done well (do not break)

* `lang="en"`, scalable viewport, and rem based sizes with wrapping long text.
* Native `button`, `input`, `label`, `textarea` and `table` with `scope`. Labels wrap their inputs.
* `aria-current="page"` on the nav, and `aria-label` on the nav and checklist.
* The completion cue is a live region that is always present (`Counter.tsx:87`), which is the right pattern for A1.
* `output` makes the count live, and errors use `role="alert"`.
* Done groups use a check mark and strike through, not colour alone.
* Delete and import both ask for confirmation. Import validates before it replaces anything.
* Tap feedback respects `prefers-reduced-motion`. Buttons are at least 44 px tall.
* Dark and light schemes are both supported with `color-scheme`.
