# Crochet Counter usability log

Copy this template after each crochet session. After the first two or three sessions, use the notes for one iteration. Record new feature ideas in [Future features](future%2Dfeatures.md) unless you choose to bring them into the MVP.

## Session template

* Project
* Duration
* What I tapped by mistake
* What I looked for and could not find
* Screen dimming or locking issues
* One change I want

## Session 1d · December 8, 2026

### Crochet observations

* **High confidence, fact.** The reported round included decreases. Counter showed stitch progress but gave no indication of where to decrease.
* **High confidence, fact.** The user picked up a project with several rounds already finished. The new counter opened at round 1, so the displayed round did not match the work.
* **Medium confidence, inference.** Showing instructions for the current round alongside the count could reduce switches between the pattern and Counter. The user requested pasting one round or a full pattern to configure stitch types, increases, decreases, and stitch counts.
* No separate shaping round notes were supplied. Completion feedback, Undo, and navigation among Projects, Counter, and Setup still need observations from crochet sessions.

### iPhone observations

* **High confidence, fact.** On the earlier build, Counter stayed awake after the first return from another app, then the screen slept after later switches.
* On the earlier build, the round and count survived screen lock and unlock. The saved stitch count also survived closing and reopening the app.
* Stitch sound worked in the earlier installed build.
* The public Pages bundle differs from the local build at `744265a`, and remote `main` still points to `da18079`. The exact build on the iPhone awaits confirmation.
* On `744265a`, two iPhone checks are pending. First, verify that Keep screen awake retains its setting after fully closing and relaunching the app. Then enable it, switch away and back several times, and leave Counter visible untouched beyond the configured Auto Lock interval.

### Focused pass and verification

The Counter retries a released or failed wake lock on visibility changes, focus, or page restoration. All 17 tests, TypeScript checking, and the production build passed. Simulated wake lock events verified release, retry after failure, repeated foreground signals, and cleanup. Actual context growth was unavailable. Recheck the wake preference and repeated foreground behavior by hand on iPhone, then collect the remaining crochet observations.

### Continuation review

* **High confidence, fact.** Counter has a dedicated Add stitch button, reports progress and remaining stitches, and offers Undo when history is available. One Undo after automatic advance passed in the tests.
* **Medium confidence, inference.** A crocheter could miss the completion cue while looking at the work. A subsequent stitch or navigation can clear it. Whether this interrupted the shaping round remains pending.
* **High confidence, fact.** Projects, Counter, and Setup have direct navigation controls when a project is active. Whether those controls or Undo interrupted the shaping round remains pending.

At `744265a`, all 17 tests, TypeScript checking, and the production build passed again. Actual context growth was unavailable. Confirm access to the updated build on iPhone and record the two device checks by hand. Collect the separate shaping round notes before choosing another usability change. Starting from the current round and pasting pattern instructions remain open requests. Pattern range editing, repeat tracking, and reminders also require approval before implementation.
