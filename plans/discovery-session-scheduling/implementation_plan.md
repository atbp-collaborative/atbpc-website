# Discovery Session scheduling — revised implementation plan

## Confirmed rules

- Timed sessions have exactly one start: **10:00 AM, 2:00 PM, or 7:00 PM**, Manila time. Remove the current consecutive and multiple-timeslot selection logic.
- Tuesday is **online-only**; Wednesday and Thursday allow both types; Friday is **meet-up-only**. Sunday, Monday, and Saturday have no public sessions.
- The earliest request date is **seven Manila calendar days after today**, inclusive. This replaces the prior rolling 24-hour cutoff.
- The explicit same-day and overnight conflict rules replace the prior 48-hour buffer around approved meet-ups.
- **Pending and approved** requests reserve their conflicting availability. Rejected requests release it. Online and meet-up requests share one availability calculation.

## Current code affected

`calendar-demo.ts` generates half-hour/hourly slots from editable hours and weekdays and holds requests with a single `date`, `time`, and `duration`. `DiscoverySessionForm.tsx` and `CalendarPreview.tsx` store and submit consecutive `selectedTimes`. `DemoScheduler.tsx` shows an hourly grid and a month-by-month calendar. `discovery.schema.ts` accepts a generic date/time range. The admin calendar still exposes weekday/hour controls and has sample requests and blocks at times outside the proposed schedule. The browser-local saved calendar state needs a migration so older requests remain visible without creating new off-grid bookings.

## Timed requests and shared conflicts

Keep the current session durations unless changed separately: 30 minutes online and 60 minutes for a timed meet-up. A request chooses one date and one of the three starts. Its confirmation shows the selected type, date, start, and derived end time.

One shared conflict graph applies regardless of whether either request is online or meet-up:

- A pending or approved reservation blocks its own date and start.
- Same day: **10:00 AM ↔ 2:00 PM** and **2:00 PM ↔ 7:00 PM**. A 10:00 AM booking alone leaves 7:00 PM of that date available.
- Overnight: **7:00 PM on date D ↔ 10:00 AM on date D+1**, in either booking order.
- Administrator blocks must be included in the shared availability helper; define whether a manual block affects just its slot or its neighboring conflict slots before implementing that control.

## All-day meet-ups

Add an **All Day** option visible only when Meet-up is selected. A timed meet-up keeps the three single starts; an all-day meet-up chooses one or more dates and has no time-of-day selection. The date selection UI should support clicking a start and end date, visibly highlight the selected days, offer a clear/change action, and work across month boundaries. Validate every included meet-up day against the Wednesday–Friday rule, the one-week lead, and the booking horizon. A one-day all-day meet-up uses the same path with identical start and end dates.

An all-day request reserves **all three starts on every included day** for both session types while pending or approved. It must also respect existing timed requests and blocks when selecting the dates. If its first or last day meets the overnight conflict graph, reserve the adjacent 7:00 PM or 10:00 AM slot as appropriate. The confirmation and admin request list should show the all-day date span and number of booked days, with no fabricated start/end time.

**Implementation assumption:** After the last all-day meet-up date, block the next three Monday–Friday working days. A Wednesday–Friday meet-up therefore blocks the following Monday–Wednesday, in addition to its booked Wednesday–Friday dates. The blackout affects both session types and releases if the request is rejected. This interpretation remains open to correction.

## Month picker and six-month horizon

Make the displayed month/year heading in `DemoScheduler.tsx` an interactive control. Clicking a heading such as **December 2026** switches from the day grid to a twelve-month grid for that year, following the supplied visual reference. Include previous/next year controls; selecting an enabled month returns to its day grid. Make the control keyboard accessible, show the current/selected month, and provide a way back to the day grid.

Apply a single month cap in the UI and booking validation: the **sixth future calendar month and later are disabled**. For example, from December 2026, June 2027 onward is disabled; January–May 2027 remains selectable. Dates earlier than the seven-day lead are also disabled, including dates in an otherwise enabled month. Prevent previous/next arrows and year navigation from reaching a month with no selectable dates. Keep selections valid when the Manila date rolls over or the meeting type changes.

## Implementation order

1. Define the fixed starts, type-specific weekdays, seven-day lead, six-month month cap, and cross-type conflict graph in `calendar-demo.ts`. Replace the old 24-hour/48-hour rules. Include pending and approved requests; ignore rejected requests.
2. Introduce a request shape that distinguishes a **timed** booking from an **all-day meet-up** with start/end dates. Migrate saved demo requests and blocks, retaining legacy off-grid records for admin review while preventing new off-grid requests. Update seeded demo data to valid policy dates and times.
3. Replace `selectedTimes` in `DiscoverySessionForm.tsx` and `CalendarPreview.tsx` with one timed selection or one all-day date selection. Remove consecutive-range and multi-slot copy, errors, duration calculations, and submission paths. Recheck the entire request against fresh calendar state immediately before adding it.
4. Update `DemoScheduler.tsx` with the three timed buttons, all-day date-range interaction, unavailable-day styling, and the month picker. Use one availability helper for public display, click handling, and final submission. Show why an all-day span cannot be selected when a conflicting reservation or block is present.
5. Update `discovery.schema.ts` with conditional timed/all-day validation, including type, day, one-week lead, horizon, date span, fixed timed starts, and derived end time. Update the confirmation modal and `AdminCalendarClient.tsx` for date spans and all-day status. Replace admin weekday/hour settings that contradict the fixed public policy and align manual blocks with the new schedule.

## Verification

- Check all seven weekdays for both types, exactly three timed starts, one timed slot per request, and the seven-day and six-month boundaries in Manila time.
- Check every same-day and overnight conflict in both booking orders, across online and meet-up requests, for pending, approved, and rejected statuses. Confirm stale selections cannot submit after another request or admin change.
- Check one-day and multi-day all-day meet-ups, highlighted date spans across months, all three starts blocked on included days for both types, and the clarified three-working-day blackout around the final date.
- Check month-grid opening/closing, year navigation, disabled sixth-future-month tiles, arrow limits, keyboard interaction, and mobile layout.
- Run unit tests for policy boundaries and state migration, then typecheck and desktop/mobile browser tests for selection, confirmation, and final submission.

## All-day selection assumption

The date picker uses a continuous start/end span. Within that span, only Wednesday–Friday meet-up dates count as booked days; closed days are skipped. This allows a span to cross a weekend. The requestor cannot pick unrelated, disjoint dates in one request. This interpretation remains open to correction.
