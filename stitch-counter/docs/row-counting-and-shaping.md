# Row counting and shaping implementation plan

**Superseded in part on December 11, 2026.** The round checklist in the handoff replaces sections 1 and 3. Recurring row actions moved to future features. Section 2 remains a later candidate, and its output should become pattern lines.

Keep the current palette. Build the row counter first, the calculator second, and connect them in the final pass. Each session ends with a feature that can be tested independently.

## 1. Row counter and recurring actions

* Add a Rows view to each project alongside the existing stitch Counter. Start at zero completed rows or enter the number already completed. Show both “Rows completed” and “Working row” so a project with two completed rows shows row 3 as the row to work.
* Give Rows a large Complete row button and Undo. Allow multiple named repeat counters with a positive interval and a first due row. For linked repeats, derive progress from the shared row count and display all actions due on the working row before the user completes it. An action due on row 3 with an interval of 3 next appears on rows 6 and 9.
* Let an independent repeat count on its own. Each repeat has one counting source at a time. The main button advances the main count and all linked repeats together. An independent repeat button advances only that repeat. Treat changes to repeat setup as configuration and start a fresh row Undo history when configuration changes.
* Save row state and its latest 50 Undo steps in the existing project transaction. Keep the stitch counter's position and Undo separate. Use stable repeat IDs. Extend backup validation and give older projects and backups an empty row state. Verify project duplication creates independent row state and repeat IDs.
* Verify the row 3 cue appears before completing row 3, two linked repeats can be due together, one Undo restores the prior row and all linked progress, and reload works offline. Cover rapid taps and storage failure.

## 2. Increase and decrease calculator

* Add a project calculator for starting stitches, target stitches, and the number of rows, including one row. Show each shaping row's input and output counts and instructions such as “Work 4 stitches, then increase in the next stitch.” Group identical instructions when possible. Show stretches with no shaping together.
* Use a pure calculation function. Assume a standard increase works two stitches into one and a standard decrease works two stitches together. Spread shaping as evenly as feasible across rows, then distribute the operations among the available stitches within each row. Account for the stitches each operation consumes, including both stitches of a decrease. Apply each row's result as the next row's input.
* Validate positive whole numbers and bound the size of generated output. If a target cannot be reached with the available stitches and rows, explain the constraint and let the user revise the inputs. Equal counts produce plain rows.
* Verify 60 to 72 in one row yields 12 increases and 72 to 60 yields 12 decreases. Verify 60 to 72 across three rows gives 64, 68, and 72. Test uneven division, more rows than changes, equal counts, and a decrease that needs multiple passes, such as 8 to 2 across two rows. Test that generated instructions consume every starting stitch exactly once per row and reach the requested target.

## 3. Show a saved shaping plan while counting

* Let the user save a named calculation to the project and choose its first working row. Default to the current working row and show the placement before saving. Allow one active shaping plan per project and keep saved calculations available for reuse.
* Show instructions for the working row in Rows with the expected stitch count after shaping. Derive the current instruction from the saved plan and row position so Undo and offline reload restore the cue automatically. Keep manual repeat cues visible beside it. Show a distinct completion message after the final planned row.
* Verify a project resumed partway through, activation starting on an existing row, Undo across the last shaping row, backup round trip and import of the older format, and offline relaunch. Run the automated checks and use the installed iPhone app for a real shaping sequence. Checking readability and tap comfort while crocheting is faster by hand.
