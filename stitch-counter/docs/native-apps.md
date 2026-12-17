# Crochet Counter as an iPhone and Android app

Written December 16, 2026. This is Phase H of the [roadmap](roadmap.md), planned for after the main features. No Ravelry. Nothing here is built.

## Why go native

The web app covers counting well. These need a real app:

* **Lock Screen, Dynamic Island and Home Screen widgets** with a plus button. **High confidence, fact.** Web apps on iPhone cannot add Live Activities or widgets.
* **Haptics on each tap.** **High confidence, fact** from the handoff: Safari on iPhone has no Vibration API.
* **Storage that is never cleared.** **High confidence, fact** from the handoff: WebKit can evict web app data. **Medium confidence, inference:** data inside an installed app is not subject to the same eviction, so photos and stored PDFs are safer there.
* **Watch app.** Phase 2 in the handoff.
* **App Store and Play Store installs**, instead of Add to Home Screen.

## Options

<table>
<thead>
<tr><th>Option</th><th>What it means</th><th>Good</th><th>Costs</th></tr>
</thead>
<tbody>
<tr><td>1 · Wrap with Capacitor</td><td>The current Preact app runs inside a native shell, with native add ons for widgets and haptics</td><td>Reuses almost all code and tests. One app for iPhone and Android. Fastest</td><td>Widgets and Live Activities are still written in Swift and Kotlin. Feels a little less native</td></tr>
<tr><td>2 · Native rewrite</td><td>SwiftUI for iPhone and Watch, Kotlin with Jetpack Compose for Android</td><td>Best feel and battery life. Widgets and Watch share code naturally</td><td>Two new codebases to keep in step. Months of work</td></tr>
<tr><td>3 · Cross platform rewrite</td><td>React Native or Flutter</td><td>One codebase for both phones</td><td>Rewrites the UI anyway, and widgets are still native code</td></tr>
</tbody>
</table>

**Medium confidence, opinion.** Start with option 1 on iPhone. It gets the app, haptics and safer storage quickly while keeping the tested web code. Move to option 2 only if the wrapped app feels slow or the Watch work makes Swift the main codebase anyway. Option 3 has the costs of both and fits less well with a Preact app.

## What makes this easier already

* **High confidence, fact.** The counting rules in `src/counter.ts` and the parser in `src/pattern.ts` are pure functions with no UI, and `tests/transitions.json`, `tests/pattern.json` and `tests/rounds.json` are shared fixtures written for future ports, described in `tests/FIXTURES.md`. A Swift or Kotlin version can be checked against the same cases.
* **High confidence, fact.** Backups are versioned JSON with import validation. Moving to the app is Export backup in the web app, then Import backup in the app. The two cannot share storage, so this step is required.
* **The translator backend** from Phase T, if it is ever built, would work from any app, because each app calls the same Worker.

## What must be settled first

1. **Pieces data model** (roadmap P1). Changing saved data is harder once two apps read it.
2. **One source of truth for a tap.** A Lock Screen or widget plus button runs native code, not the web app. **High confidence, inference.** That means a small native port of the add transition (count, round complete, advance, Undo entry) that passes the shared fixtures, plus a native copy of the current position the widget can read. The app then merges widget taps back into its history. Design this before building widgets.
3. **Decide on the Watch question** from the handoff: standalone or synced with the phone.

## Accounts and costs

* **Apple Developer Program, $99 a year** (High confidence, fact). Needed for TestFlight, the App Store, and installs that do not expire. Without it, Xcode installs on your own iPhone stop working after seven days, as the handoff notes for the Watch. You already have a Mac, which Xcode requires.
* **Google Play, $25 once** (High confidence, fact). For only your own Android phone, installing the app file directly is free.
* **Store requirements.** A privacy policy page, the App Store privacy labels, and screenshots. Data collected is none. If the translator is ever built, it sends uploaded patterns to an AI service, which must be disclosed.
* **Review time.** Each app update goes through store review, while the web app updates as soon as it deploys. Keeping the web app live alongside is cheap.

## Phases

1. **N1 · iPhone shell.** Add Capacitor, build the existing app in Xcode, run it on your iPhone, and import a backup. Check storage survives a week and a phone restart. 10,000 context tokens.
2. **N2 · Native touches.** Haptics on each tap and round complete, the native share sheet for backups, and the app icon. 8,000.
3. **N3 · Shared tap logic.** The native add transition and shared position store from "What must be settled first", tested against the fixtures. 12,000.
4. **N4 · iPhone widget and Lock Screen.** A Home Screen widget, and a Live Activity with a plus button on the Lock Screen and Dynamic Island. Interactive buttons need iOS 17 or later (High confidence, fact). 12,000.
5. **N5 · TestFlight and App Store.** Developer account, privacy policy, store listing, TestFlight on your phone, then submit. Much of this is faster by hand in App Store Connect.
6. **N6 · Android.** Same Capacitor app for Android, a Home Screen widget, and an ongoing notification with a plus button as the Lock Screen equivalent. Internal testing on Google Play or a direct install. 12,000.
7. **N7 · Watch.** Handoff Phase 2, now able to share the native tap logic from N3.

## Risks

* **Medium confidence, inference.** Taps from the widget and the app at the same moment could disagree. N3 must decide which wins and keep one Undo history.
* **Medium confidence, inference.** Capacitor plugins and iOS versions change. Pin versions and keep the shell thin so most logic stays in tested web code.
* **Low confidence, inference.** Apple may question an app that is mostly a web view. Native widgets, haptics and the Live Activity give it real native features, which usually satisfies review.
