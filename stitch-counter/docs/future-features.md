# Crochet Counter future features

The order these get built in is in the [roadmap](roadmap.md). Plans for iPhone and Android apps are in [native apps](native-apps.md).

## Patterns

* **Pattern translator.** Upload a PDF, written or with charts, and the app builds the whole project: each piece with its rounds, groups, totals and copies, ready to review before anything is saved. Added December 16, 2026. This replaces the earlier "Photo to instructions" item, which was out of scope while the app ran entirely on device. It needs a paid AI model and a small backend to hold the API key, so it is on hold until the app makes money or a free option can read patterns well, decided December 16, 2026. Design notes are in the pattern samples README (local only, see the handoff).
* **Pieces within a project.** A project holds one pattern section today. Let one project hold several named pieces, such as Body, Legs and Crest, each with its own counter, so switching never loses a round. Add "make N copies" for pieces like Eyes (Make 2) or Claws (Make 6), so each copy is counted and checked off on its own.
* **Repeats that count themselves.** For "work rounds 1 to 12 four times", show "2 of 4 repeats done" and move to the next repeat automatically.
* **Pattern viewer.** Keep the PDF on the phone, highlight the current round, move a marker as rounds finish, and draw or write notes on the page.
* **Pattern tracking.** Pasted pattern lines with a group checklist per round, a Rounds list and resume at launch are built (C1 to C6). Wording the parser does not read yet is listed in the handoff.

## Counting

* **Reminder banner.** Reminders such as "At R36, start decreases" show as a banner with a Got it button, on the round they are set for.
* **Recurring row actions.** Named reminders that repeat every few rounds, moved from section 1 of the shaping plan.
* **Count by N.** Each tap adds 2, 3 or any chosen number.
* **Focus mode.** Hide everything except the count, and count with a tap anywhere on the screen.
* **Linked counters.** Advance a main counter and secondary counters together, such as a stitch repeat within a round.
* **Voice commands.** Count or check off groups by voice. Revisit with the Watch work.

## Projects

* **Continue screen.** Open on the last project with its round, time spent and when it was last worked, and one button to continue. Reopening the last project and page at launch is already built (C5).
* **Project details.** Record yarn, hook size, photos and a description. Show a photo, craft tag and "last worked" time on each project in the list.
* **Folders or tags.** Group projects into categories such as Hats, Sweaters and Home.
* **Project timer.** Use stored start times to calculate time worked, including time while the app is in the background.
* **Statistics.** Hours worked, rounds per day as a chart, days in a row, and recent sessions. Needs the project timer.
* **Levels and badges.** Totals for stitches, rounds and finished projects. Lowest priority.

## Tools

* **Crafting tools.** Increase and decrease spacing (spread N increases evenly across a round), yarn substitution, hook size and unit converters, gauge adjuster, and a stitch abbreviation glossary.
* **Yarn stash.** Track each skein with color, brand, weight, yardage and how many are left.

## Native only

These need an iPhone or Android app, not a web app. See [native apps](native-apps.md).

* **Lock Screen and Dynamic Island counting.** Tap plus without opening the app.
* **Home Screen widgets.** Show the current project and round, with a plus button.
* **Watch app.** Phase 2 in the handoff.

## Not planned

* **Ravelry.** Not needed, per the user on December 16, 2026.

Use stable project and counter IDs and versioned data to leave room for these ideas. Build the fields and UI when the corresponding feature is approved. Add ideas from usability sessions here unless the user explicitly adds them to the MVP.
