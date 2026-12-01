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
| 1 | Repair TransLink bus stop links and route rail platforms and SeaBus terminals to official schedules. Hide stale countdowns. Fix the README’s local setup path. See plan section 1 and the local setup item in section 4. | Complete (2026-12-01) |
| 2 | Implement plan section 2. Build departures by actual service date, display Vancouver times, handle overnight service, and distinguish the schedule states. | Not started |
| 3 | Add daily and manual data refresh to the existing root workflow. Keep search and the stop list usable if the map fails to load. | Not started |

## Out of scope

- Rollback artifacts.
- Retained Stitch Counter builds.
- GTFS Realtime.

## Manual tasks for Fernanda

- Check the Google Cloud and OpenWeatherMap dashboards for legacy project keys and revoke obsolete ones.
- Open the LinkedIn, ArtStation, and Esri documentation links in a regular browser and confirm that each lands on the intended page.

## Phase 1 release check

Opened each schedule link from the app in Chrome using the README’s local server commands from the `personal-projects` root.

| App stop | Confirmed TransLink destination |
|---|---|
| 50001 | [Westbound Davie St @ Bidwell St](https://www.translink.ca/schedules-and-maps/stop/50001/schedule) |
| 60240 | [Lenora Rd @ Melmore Rd](https://www.translink.ca/schedules-and-maps/stop/60240/schedule) |
| 58000 | [Stadium-Chinatown Station](https://www.translink.ca/schedules-and-maps/station/stadium-chinatown/schedule) |
| 57961 | [SeaBus departures from Lonsdale Quay](https://www.translink.ca/schedules-and-maps/seabus) |
| 57952 | [West Coast Express timetable for Mission City](https://www.translink.ca/schedules-and-maps/west-coast-express) |

Stop data was regenerated from TransLink GTFS Static covering September 7, 2026 through January 3, 2027. It now includes parent stations and route-derived modes. The stop panels showed the temporary unavailability message and made no timetable requests. The missing bus code fallback also passed a direct check.

## Next session starts here

Start Phase 2 in section 2 of the [repair plan](repair-plan.md). The existing departure builder and shards are available for reference. Restore in-app departures after the timetable resolves actual Vancouver service dates and distinguishes unavailable data from days with no service.
