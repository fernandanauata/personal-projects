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
| 2 | Implement plan section 2. Build departures by actual service date, display Vancouver times, handle overnight service, and distinguish the schedule states. | Planned, implementation pending |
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

## Phase 2 implementation plan

Start with [repair plan section 2](repair-plan.md#2-rebuild-departures-from-the-actual-service-calendar). The checked-in departure data represents September 4, 2026 and the stop panel currently skips timetable requests. The checked-in stop data covers September 7, 2026 through January 3, 2027. Use a single saved TransLink ZIP or extracted directory for both outputs and for the release comparisons.

### Stops, manifest, and shards

| File | Format |
|---|---|
| `data/stops.json` | Keep the existing metadata and stop fields. Keep `id` as the internal GTFS string ID and `code` as the public stop number. Add top-level `schemaVersion` and `dataVersion`, plus a `departureShard` number per stop. Preserve `parent_station`, `mode`, `stationSchedulePath`, and route names. |
| `data/departures/manifest.json` | Store both versions, source and publisher `feedVersion` when present, a digest of the GTFS input files, `agencyTimezone`, inclusive `feedStart` and `feedEnd` service dates, and `expiresAt` as Unix seconds. Include indexed `routes` (`route_id` and display name) and `services` (`service_id`), `shardCount`, and `maxOffsetSeconds` across all rows. Key `calendar` by `YYYYMMDD` with `midnightUnixSeconds`, `originUnixSeconds`, and sorted `activeServiceIndices` per date. Store `utcOffsets` as sorted `[fromUnixSeconds, minutesEastOfUtc]` pairs, starting at or before the first covered civil midnight. |
| `data/departures/<dataVersion>/shard-<n>.json` | Store both versions, the shard number, and a map from internal stop ID to departure rows. A row contains `[routeIndex, serviceIndex, offsetSeconds]`. Use seconds from the GTFS time origin and keep hours beyond 24. Write an empty array for a known stop with zero rows. Start with 60 shards and assign them in the builder, so the browser fetches just the selected stop's shard. |

- Build weekdays from each `calendar.txt` record's inclusive dates and weekday flags. Apply `calendar_dates.txt` afterward, adding type `1` and removing type `2`. Support a feed with either calendar file alone. Use `feed_info.txt` for validity when supplied and derive any missing bound from the calendar and exception dates. Include an empty active-service list for covered dates with no service.
- Join `stop_times.txt` to `trips.txt` and `routes.txt` by ID. Use published departure times and exclude `pickup_type=1` (no pickup). If conditional pickups (`2` or `3`) occur in the snapshot, carry the pickup type as a fourth field and label the required arrangement. For wheelchair boarding, preserve explicit `1` or `2`. On a child platform with `0` or blank, inherit the parent's explicit value when available and otherwise use `0`. [GTFS pickup rules](https://gtfs.org/documentation/schedule/reference/#stop_timestxt) · [GTFS wheelchair boarding](https://gtfs.org/documentation/schedule/reference/#stopstxt)
- Derive `dataVersion` from the generated content and schema, excluding the version field itself and the build's reporting timestamp. A changed calendar, shard, or time-zone rule changes the version. Validate coverage, version agreement, complete stop-to-shard mapping, table indices, and relative paths in a temporary output directory. Publish the complete validated set together. Revalidate the fixed stops and manifest URLs and cache successful shards by version and number.

### Service dates, Vancouver times, and countdowns

1. Read `agency_timezone` from `agency.txt` and validate `America/Vancouver` for this feed. At build time, use Node's IANA time-zone data to resolve each covered date's Vancouver noon to a UTC instant and subtract 12 elapsed hours for the GTFS origin. Generate civil midnights and effective UTC offsets from the same rules. Round-trip noon and midnight with `Intl.DateTimeFormat` in the agency zone. Verify the build runtime's UTC−7 offset at `2026-11-01T20:00:00Z`. [GTFS time definition](https://gtfs.org/documentation/schedule/reference/#field-types) · [B.C. permanent Pacific time](https://news.gov.bc.ca/releases/2026AG0013-000209)
2. Check that the current instant is within coverage and find today's Vancouver civil date from the manifest. Use the window from today's midnight through tomorrow, with `expiresAt` as the latest possible exclusive end. Consider each covered service date whose origin plus the `maxOffsetSeconds` range can overlap that window. This catches trips from previous service dates and an origin that falls on the prior civil evening during spring-forward. Apply the calendar to the service date that owns the trip, then add the row's offset to that origin. For an ordinary Monday, `25:10:00` becomes Tuesday at 1:10 a.m.
3. Count eligible departures that actually fall on today's Vancouver civil date for the empty states. For the list, keep instants at or after now and within the window. Sort them and show up to five, with **Tomorrow** on next-day rows. For clock display, shift each departure instant by its manifest offset and format the result in UTC, with a **Vancouver time** label. Compute minutes from the difference between the original departure and current instants, rounded up. This gives the same answer across visitor time zones and browser time-zone data versions.
4. Recompute against the current clock while the detail panel is open and on tab return. Refresh only the departure region so focus stays put. Stop the timer on close or selection change and guard async results so a slow request cannot update a different stop.

### Stop panel states

Keep **View schedule on TransLink** visible throughout.

| State | What riders see |
|---|---|
| Loading | A short loading message while fetching the manifest or shard. |
| Upcoming | **Scheduled** with Vancouver clock times and countdowns. |
| Covered day with no pickups | **No scheduled service today.** Tomorrow's rows may follow if available. |
| Covered day after the last pickup | **No more scheduled departures today.** Tomorrow's rows may follow if available. |
| Expired, future-dated, or missing data | **Scheduled departures are unavailable.** Show the official link and suppress countdowns. A confirmed missing shard or an invalid calendar belongs here. |
| Failed download | **Couldn't load scheduled departures.** Offer **Retry**. Evict a rejected manifest or shard promise so the retry makes a new request. |
| Data version replaced | **Schedule data has been updated. Reload this page.** Show a reload action if versions disagree. If a versioned shard returns 404 or 410, revalidate the manifest once to distinguish a replaced version from a missing shard. |

### Release acceptance fixtures

Use a small local GTFS fixture with an injected clock. Keep the real-snapshot checks below alongside the fixture results. [Release acceptance table](repair-plan.md#release-acceptance-checks)

| Test | Expected result |
|---|---|
| Saturday and Sunday | December 5 and 6, 2026 each have their own trips. Verify that weekday trips are absent from both Vancouver dates. |
| Holiday addition and cancellation | On Friday, December 25, 2026, exceptions add the holiday trip and cancel the ordinary Friday trip. Also run a dates-only fixture to verify explicit additions without a weekly calendar. |
| Past midnight | Monday, December 7 at `25:10:00` appears Tuesday at 1:10 a.m. (`08:10Z`). At Monday 11:55 p.m. it is 75 minutes away and marked **Tomorrow**. At Tuesday 1:00 a.m. it is 10 minutes away and still uses Monday's service. |
| Vancouver offset changes | On March 8, 2026, GTFS `02:30:00` and `03:30:00` resolve to `09:30Z` and `10:30Z` and display 1:30 a.m. and 3:30 a.m. On November 2, 2025, `00:30:00` and `01:30:00` display the two distinct 1:30 a.m. departures an hour apart. On November 1, 2026, `20:00Z` displays 1:00 p.m. after the permanent UTC−7 change. |
| Visitor time zone | Freeze the same instant in browsers set to Vancouver and Tokyo, including when their local dates differ. Both show the same ordered departures, Vancouver day labels, and countdowns. |
| Eligibility and empty states | Exercise a no-pickup row, inherited wheelchair access, explicit child overrides, a covered day with no service, a covered day with past pickups only, and future coverage. A missing stop entry or calendar date shows unavailable. |
| Expiry with the panel open | With `feedEnd=20270103`, advance across `2027-01-04T07:00:00Z` (Vancouver midnight). The panel shows unavailable and keeps the official link. Under the default expiry rule, the final day's `25:10:00` trip falls outside coverage. |
| Fetch and version recovery | Make the first shard request fail and verify that Retry succeeds. Repeat for the manifest. Match old stops to a newer manifest and simulate a removed shard from the old version. Both replacement cases offer reload and keep the official link usable. Verify that opening the first panel fetches only the manifest and one shard, and that a late response cannot overwrite a different stop. |

### Implementation order

1. Pin one feed and add the small acceptance fixtures. Reuse `tools/gtfsUtil.mjs` to resolve input once. Make `node tools/build-data.mjs` the documented entry point with an optional ZIP or extracted directory argument. Use Node 24 and document `unzip` for ZIP input.
2. Adapt both builders to consume that same input and generate the versioned output in a temporary directory. Add calendar expansion, wheelchair inheritance, the time-zone metadata, and shard validation. Confirm that the ZIP and extracted-directory runs give the same data version. Record total and largest compressed shard size on the pinned feed.
3. Update `js/departures.js` and pass the stop-data version from `js/app.js` into the loader. Get the calendar, overnight, offset, and fetch fixtures passing with an injected clock before reconnecting `js/ui/stopDetail.js`. Wire the panel states, timer, retry, and reload actions.
4. Compare departures for bus stop `50001`, SkyTrain platform `58000`, SeaBus stop `57961`, and West Coast Express stop `57952` directly with the same pinned snapshot on dates each serves. Assemble and serve the site under `/personal-projects/accessible-bus-stops-vancouver/` to check relative URLs. On desktop and mobile, exercise search by name, number, and route, the accessibility filter, selection from map and list, keyboard open and close, and the official schedule link.
5. Promote the validated dataset with the app changes. Update the README commands, [CHANGELOG.md](../CHANGELOG.md), and this handoff with the feed version, fixture results, browser checks, and Phase 2 status.

### Decision for Fernanda

- **Overnight service on the final feed date.** Default to expiry at Vancouver midnight after `feedEnd`, so the rider sees the official link without countdowns from then on. Decide whether trips from that final service day should remain visible into the next morning. That would change the expiry rule and its acceptance fixture.
