# Accessible Bus Stops Vancouver handoff

A static Leaflet site for finding wheelchair-accessible TransLink stops in Metro Vancouver. Riders can search and filter stops, view accessibility details, and open official schedules. The app reads bundled TransLink GTFS Static data.

GitHub Pages serves the project under `/personal-projects/accessible-bus-stops-vancouver/`. The root workflow in `personal-projects` copies the project into the shared Pages artifact and publishes it on pushes to `main` or manual dispatch. [Live site](https://fernandanauata.github.io/personal-projects/accessible-bus-stops-vancouver/) · [Root deploy workflow](../../.github/workflows/deploy.yml)

## Working rules

- Complete one phase per session.
- Keep Fernanda involved with progress and decisions that affect the phase.
- Tell Fernanda when a step would be faster for her to do manually.
- Ask before editing beyond the current phase scope.
- Update this handoff and [CHANGELOG.md](../CHANGELOG.md) at the end of each phase. Record what shipped, what was verified, and what remains.

## Phases and status

Use this table for implementation scope and the [repair plan](repair-plan.md) for technical details and acceptance checks.

| Phase | Scope | Status |
|---|---|---|
| 1 | Repair TransLink bus stop links and route rail platforms and SeaBus terminals to official schedules. Hide stale countdowns. Fix the README’s local setup path. See plan section 1 and the local setup item in section 4. | Not started |
| 2 | Implement plan section 2. Build departures by actual service date, display Vancouver times, handle overnight service, and distinguish the schedule states. | Not started |
| 3 | Add daily and manual data refresh to the existing root workflow. Keep search and the stop list usable if the map fails to load. | Not started |

## Out of scope

- Rollback artifacts.
- Retained Stitch Counter builds.
- GTFS Realtime.

## Manual tasks for Fernanda

- Check the Google Cloud and OpenWeatherMap dashboards for legacy project keys and revoke obsolete ones.
- Open the LinkedIn, ArtStation, and Esri documentation links in a regular browser and confirm that each lands on the intended page.

## Next session starts here

Start Phase 1. Read section 1 and the local setup item in section 4 of the repair plan, then trace the schedule link and countdown in `js/stops.js` and `js/ui/stopDetail.js`. Verify that stops `50001`, `60240`, and `58000` and a SeaBus terminal open the correct official schedule destinations. Confirm the stale countdowns are hidden and the README commands work from the repository root. Update this handoff and the changelog before ending the session.
