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

* **High confidence, fact.** The Counter stayed awake after the first return from another app, then the screen slept after later switches.
* The round and count survived screen lock and unlock. The saved stitch count also survived closing and reopening the app.
* Stitch sound worked in the installed app.
* Wake preference persistence after relaunch is pending. Repeat the foreground check with the updated build on iPhone.

### Focused pass and verification

The Counter retries a released or failed wake lock on visibility changes, focus, or page restoration. All 17 tests, TypeScript checking, and the production build passed. Simulated wake lock events verified release, retry after failure, repeated foreground signals, and cleanup. Actual context growth was unavailable. Recheck the wake preference and repeated foreground behavior by hand on iPhone, then collect the remaining crochet observations.
