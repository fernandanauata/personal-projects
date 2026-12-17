# Crochet Counter roadmap

Written December 16, 2026. This orders the [future features](future-features.md) into phases. Features come first in the web app. Moving to iPhone and Android comes after, in [native apps](native-apps.md). Sessions follow `AGENTS.md`. Numbers after each session are context token estimates.

## Order at a glance

<table>
<thead>
<tr><th>Phase</th><th>What you get</th><th>Sessions</th><th>Needs</th></tr>
</thead>
<tbody>
<tr><td>A · Finish the current track</td><td>Rounds list, resume where you stopped, review</td><td>2</td><td>Nothing new</td></tr>
<tr><td>P · Pieces</td><td>One project with Body, Legs, Eyes x2 and so on</td><td>3</td><td>A</td></tr>
<tr><td>D · Counting comfort</td><td>Reminder banner, auto repeats, count by N, focus mode</td><td>3</td><td>P</td></tr>
<tr><td>E · Project life</td><td>Continue screen, photos, timer, statistics</td><td>3</td><td>A</td></tr>
<tr><td>V · Pattern viewer</td><td>The PDF on your phone with a moving round marker</td><td>2</td><td>P</td></tr>
<tr><td>G · Tools and stash</td><td>Increase spacing, converters, glossary, yarn stash</td><td>2</td><td>Nothing new</td></tr>
<tr><td>H · Native apps</td><td>iPhone and Android apps, widgets, Lock Screen</td><td>See native apps</td><td>Stable data model</td></tr>
<tr><td>T · Pattern translator, on hold</td><td>Upload a PDF, review, get the whole project</td><td>5</td><td>P and a reason to pay for AI</td></tr>
</tbody>
</table>

**On hold, decided December 16, 2026.** The translator stays a plan. It needs a paid AI model, so it waits until the app makes money or a free option good enough for charts appears. Pieces still come first, because patterns are pasted one piece at a time today and the translator needs them too.

## Phase A · Finish the current track

1. **C5 · Rounds list and resume.** Done, `648da7a`.
2. **C6 · Review and field trial.** Review and fixes done (`1c9478e` to `b216d83`), not yet pushed. The iPhone field trial is pending, and the next steps are in the [handoff](handoff.md).

## Phase P · Pieces

1. **P1 · Data model.** Counter state version 3: a project holds an ordered list of pieces, each with a name, a copy count, its own pattern, position and Undo history. Migrate every existing project to one piece with the same position and history. Backup version 3, still importing older versions. 12,000.
2. **P2 · Screens.** Piece tabs on Counter, adding, renaming, reordering and deleting pieces in Setup, and the Projects list showing the current piece. 12,000.
3. **P3 · Copies.** "Make 2" counts copy 1 then copy 2, each with its own rounds, and shows "Copy 1 of 2". Finishing the last copy shows Piece complete, and finishing every piece shows Pattern complete. 10,000.

## Phase D · Counting comfort

1. **D1 · Reminders.** Round reminders such as "At R36, start decreases", shown as a banner with Got it, plus reminders that repeat every few rounds. Planned in 1d, never built. 10,000.
2. **D2 · Repeats that count themselves.** "Rounds 1 to 12, four times" shows "2 of 4 repeats done" and advances without you touching anything. 10,000.
3. **D3 · Count by N and focus mode.** A per piece step size, and a full screen mode where a tap anywhere counts, with Undo still in reach. 8,000.

## Phase E · Project life

1. **E1 · Continue screen and details.** Opens on the last project with its round and when it was last worked. Projects get a photo, a craft tag, yarn and hook. Photos are stored in IndexedDB and included in backups, which makes backups larger. 12,000.
2. **E2 · Timer.** Start, pause and resume from stored times, so time keeps counting correctly while the app is in the background. 8,000.
3. **E3 · Statistics.** Hours worked, rounds per day, days in a row, recent sessions. 10,000.

## Phase V · Pattern viewer

1. **V1 · PDF on the phone.** Attach a PDF to the project and show it with pdf.js. You link each round range to a page once, so the viewer opens at the current round. 12,000.
2. **V2 · Marks.** Highlight the current round, move a marker as rounds finish, and draw or type notes on the page. 12,000.

## Phase G · Tools and stash

1. **G1 · Calculators.** Increase and decrease spacing, hook and unit converters, gauge adjuster, and a glossary of the stitches the parser knows. 10,000.
2. **G2 · Yarn stash.** Skeins with color, brand, weight, yardage and count, optionally linked to projects. 10,000.

## Phase H · Native apps

Start after Phase D, once the data model with pieces is settled. Details and options are in [native apps](native-apps.md).

## Phase T · Pattern translator, on hold

Pick a PDF, review the pieces and rounds, fix anything flagged, and confirm to create the project.

**Revisit when** the app is monetized or a free model can read patterns. Real patterns, especially charts, need an AI model, and the app has no server today. Options when it resumes:

* **Small backend, recommended.** A Cloudflare Worker holds the Anthropic API key and passes the PDF to Claude. Each pattern costs a few cents (Medium confidence, inference; check pricing first).
* **Your own key on the phone.** No backend, but the key sits in the browser's storage on your phone.
* **On device only.** Extract text with pdf.js and convert it with rules. Free and offline, but it fails on charts, scanned PDFs and unusual notation. **High confidence, inference** from the C1 parser work.

**Privacy.** Patterns you upload go to the AI service. Keep files and results out of the public repo, like the pattern samples folder.

1. **T1 · Backend.** A Worker that accepts one PDF, sends it to Claude with the pattern data model from the pattern samples README, and returns JSON. Size limit, simple rate limit, no storage of files. 10,000.
2. **T2 · Check the arithmetic.** Port `validate.py` to TypeScript: each round must work into the previous round's stitches and make the stated count. Flag mismatches and rounds with no stated count, as the samples README expects. Convert each piece to pattern lines and run the existing parser as the final gate. 10,000.
3. **T3 · Upload and review screen.** Pick a PDF, show progress, then list pieces with copies and rounds. Mismatched and unverified rounds are highlighted and editable as pattern lines. Confirm creates the project with its pieces in one transaction. Only translation needs a connection. 12,000.
4. **T4 · Charts.** Ask the model to translate chart symbols into written rounds, and show the chart crop next to each translated round so you can check it against the symbols. 12,000.
5. **T5 · Field trial.** Translate the Monster Squig, rat tote and one chart pattern, and count from them on the phone. Note every fix you had to make by hand. Faster by hand.

## Not planned

Ravelry. Levels and badges stay in the backlog with the lowest priority.

## Risks

* **High confidence, fact.** Every phase that changes saved data needs a migration that keeps position and Undo, like the C2 and C4 migration gates. Export a backup on the phone before each push that changes the data model.
* **Medium confidence, inference.** AI translation will sometimes be wrong in ways that look right. The arithmetic check and review screen are what make it safe, so do not skip T2 to ship T3 sooner.
* **Medium confidence, inference.** Photos and stored PDFs can grow past what Safari keeps for a web app. Another reason for Phase H.
