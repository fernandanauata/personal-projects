# Shared fixtures

These JSON files describe behavior that every version of the app must match, including future Swift or Kotlin ports. The JavaScript runners are the `*.test.mjs` files next to them. A port should load the same files and run the same checks.

## pattern.json

Each case has `input` (pasted text), `rounds` and optional `errors`.

* A round lists `round`, `total` and `boxes`, the stitches made by each checkbox in order.
* `inMR` and `notes` appear only when the round has them.
* `labels` and `repeats` are optional. When present, compare every checkbox label, and every `[repeatNumber, repeatCount]` pair.
* `errors` are full messages, such as `Line 4: unknown stitch hdcinc`, in line order. Messages use no dashes.

Limits that live in the JavaScript tests only: 20,000 input characters, counts and repeats from 1 to 999, round numbers up to 9999, 1,000 checkboxes per round and 500 rounds per pattern.

## transitions.json

Each case starts a counter with `defaultTarget`, an optional `position`, `autoAdvance` (default false) and an optional `pattern` text, parsed with the pattern rules above. Each step applies `action` and then checks `round`, `count`, `target`, `completedRound` and `overage` (default 0).

Optional step checks, only where a case lists them: `patternFinished`, `pastPattern`, and `history`, the number of Undo steps saved.

Rules worth knowing: Undo keeps the latest 50 positions. An action that changes nothing saves no Undo step. Counting stops once the last pattern round reaches its total, until Next round (shown as Keep counting).

## rounds.json

* `rows` cases build a project from `pattern` (or none) and `position`, with a default target of 24. They check each round's status as `round:status`, and the resume text shown on Projects.
* `launch` cases check which project and page open at launch from the saved projects and the `lastProject` and `lastPage` preferences.

## v1-backup.json

A synthetic version 1 backup used to test migration. The expected result is checked in `storage.test.mjs`.
