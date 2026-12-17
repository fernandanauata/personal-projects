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
* GitHub Pages deployed `be9e199`, which includes the wake fix from `744265a`. All seven public files matched the local production build.
* The user reported both checks passed after the Pages update. Keep screen awake retained its setting after fully closing and relaunching, and Counter stayed awake beyond Auto Lock after several app switches. The exact Auto Lock interval was unspecified.

### Focused pass and verification

The Counter retries a released or failed wake lock on visibility changes, focus, or page restoration. All 17 tests, TypeScript checking, and the production build passed. Simulated wake lock events verified release, retry after failure, repeated foreground signals, and cleanup. Actual context growth was unavailable. Recheck the wake preference and repeated foreground behavior by hand on iPhone, then collect the remaining crochet observations.

### Continuation review

* **High confidence, fact.** Counter has a dedicated Add stitch button, reports progress and remaining stitches, and offers Undo when history is available. One Undo after automatic advance passed in the tests.
* **Medium confidence, inference.** A crocheter could miss the completion cue while looking at the work. A subsequent stitch or navigation can clear it. Whether this interrupted the shaping round remains pending.
* **High confidence, fact.** Projects, Counter, and Setup have direct navigation controls when a project is active. Whether those controls or Undo interrupted the shaping round remains pending.

At `744265a`, all 17 tests, TypeScript checking, and the production build passed again. Actual context growth was unavailable. The user subsequently confirmed both wake checks. See the shaping and batch counting observations below. Starting from the current round and pasting pattern instructions remain open requests. Pattern range editing, repeat tracking, and reminders also require approval before implementation.

### Plain round workflow

* **High confidence, fact.** The user shared a pattern photo with ChatGPT to get a clearer breakdown. The example covers rounds 14 through 24, with 78 single crochet stitches per round. The screenshot shows a checklist for completed rounds. While crocheting, the user used a stitch counter app to track the 78 stitches because they were worried about losing their place.
* **Medium confidence, inference.** The current round instruction and live stitch position shown together could make it easier to resume after looking away. This example supports reviewing the open pattern paste request with a ChatGPT breakdown as a possible input.

### Shaping and batch counting

* **High confidence, fact.** In rounds 25 and 26, the user mostly checked off a repeat after each decrease. There were 11 single crochets before each decrease in round 25 and 10 in round 26.
* **High confidence, fact.** In a reported 50 stitch round, the user tapped the counter once for every 10 stitches worked.
* **Medium confidence, inference.** A repeat checkoff marks a pattern step, while a batch tap marks a fixed number of stitches. Both can reduce taps, and the shaping example shows why the decrease is a natural checkpoint.

Observations about losing place, noticing completion, using Undo, and navigating between screens remain pending.

## Field test · December 11, 2026

* **High confidence, fact.** Regular Safari loaded an old build while a private window showed the latest one. Session F1 plans the fix.
* The user asked for a round checklist for amigurumi, with groups to check off, automatic round completion, and a list of rounds. Built in C1 to C6.
* The user reported getting lost when switching projects. C5 added resume at launch and "where you stopped" on Projects. Check in the C6 field trial whether that is enough.
