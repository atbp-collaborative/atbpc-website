# Discovery session form and scheduler — implementation plan

## Scope and current behavior

The public discovery session page uses browser-local demo scheduling. Its form and scheduler are in `src/components/forms/DiscoverySessionForm.tsx`, `src/components/forms/DiscoverySession/*`, and `src/components/calendar/DemoScheduler.tsx`. Demo requests and availability live in `src/lib/calendar/calendar-demo.ts` and `src/hooks/admin/useCalendarDemo.ts`. The existing `/api/discovery/send` route is separate from this preview flow. This plan changes the public form and demo scheduler, plus the shared demo request model and admin view needed to display extended requests accurately.

## Client details

1. Change the client address field in `ClientDetailsModal.tsx` from `city-region-only` to the same full address group used by `ProjectDetailsModal.tsx`. Show Country first and default it to Philippines through `EMPTY_PH_ADDRESS`.
2. Make client address required in the modal and in `isClientDetailsValid` and `discoverySchema`. Apply the project address rules consistently: Philippine addresses need region, province, and city; other countries need a country and city. Keep optional address lines and barangay consistent with the project address group.
3. Continue merging saved local form data with the Philippine default so older browser drafts still load. An incomplete saved client address must no longer mark Client Details complete.

## Venue details

1. Add Google Maps, Bing Maps, and Waze links above the Venue and Location fields in `MeetupVenueModal.tsx`. Open each service in a new tab with accessible labels and safe link attributes.
2. Label Location as a map URL and use URL input behavior. Accept valid `http://` or `https://` URLs from any map service; reject plain text and other schemes. Add an inline error and apply the same check in `isVenueDetailsValid` and the schema for meet-ups.

## Reminders

Replace the online reminder copy in `DiscoverySessionForm.tsx` with:

- “Online discovery sessions use Microsoft Teams as the platform for video communications. We will send an invitation link via your specified email.”
- “30 minutes maximum only; charges apply once exceeded.”

The existing meet-up reminder stays as it is. Since this page currently creates demo requests, keep the final confirmation action clearly labeled as a preview until live invitation delivery exists.

## Scheduler

1. In the public `DemoScheduler` header, remove the “Discovery sessions” eyebrow, change “choose a time” to “discovery sessions,” and remove the duration/location summary line. Preserve the timezone label and the meeting-type prompt when no type is selected. Keep the admin scheduler header behavior intact.
2. Keep past dates disabled using Manila calendar dates. For the public form, require the visitor to choose a date explicitly; an initially displayed day does not count as a selected date. Prevent a stale selected date from remaining actionable after a day or month change; clear the chosen date and timeslots when the meeting type changes.
3. Generate online start times every 30 minutes and meet-up start times every 60 minutes in `calendar-demo.ts`, while retaining each type's base slot duration (30 and 60 minutes respectively).
4. Replace the single selected slot in `CalendarPreview.tsx` with a one-date, consecutive range. Clicking an unselected slot adds it only when it touches the start or end of the range. Clicking a selected slot deselects it; when it is inside the range, remove that slot and all later slots so the remainder stays consecutive. Show a short hint when a separated slot is attempted. A selected slot must have a pressed state and visible selected styling.
5. Calculate start, end, and duration from the range. Extend demo requests with duration or end time, and update overlap checks so the full selected interval is unavailable to other visitors. Update `AdminCalendarClient.tsx` to display the actual request interval and duration. Recheck every selected slot immediately before adding a demo request.
6. Remove the “Scheduling is not connected yet” line from `CalendarPreview.tsx`. Preserve an accurate demo label on the final confirmation action and resulting status message.

## Confirmation modal and submission

1. Remove the selected-time confirmation div from beneath the scheduler.
2. Put a **Submit** button at the top right of the page header in `DiscoverySessionForm.tsx`. Disable it until **all required fields have valid inputs**: meeting type, client details, project details, venue details for meet-ups, an explicitly selected future or current date, and at least one available timeslot in a valid consecutive range.
3. Treat the date and timeslot picker as required form inputs. Feed their selected date, start time, and derived end time into form validation; make `date`, `startTime`, and `endTime` required in `discoverySchema` and `isDiscoveryFormComplete`. Clearing the date or all timeslots must immediately disable Submit.
4. Clicking Submit opens a confirmation modal showing **date, time range, duration, and mode** (Meet-up or Online), in Manila time. Provide Cancel and a final confirmation action. Keep the selected range visible in the scheduler while the modal is open.
5. On final confirmation, revalidate the form, date, selected interval, and availability before creating the demo request. Show success or an actionable error and prevent double submission. Keep the current browser-local demo behavior until the planned live booking integration is connected.

## Verification

- Client address defaults to Philippines, displays Country, and blocks Done and Submit until the required address parts are present; another country follows the foreign-address path.
- Venue Location accepts valid map URLs and rejects prose, malformed URLs, and non-web schemes; the three map links open correctly.
- Past dates cannot be chosen, and selected dates do not become actionable after they pass in Manila time.
- Submit stays disabled until every required field is valid and the visitor explicitly chooses a date and at least one timeslot. Clearing either selection disables it again; a direct submission without them fails schema validation.
- Online times step by 30 minutes; meet-up times step by one hour. Clicking a selected slot deselects it, separated ranges are prevented, and changing date/type clears the range.
- A multi-slot request records its full duration; overlapping slots become unavailable in both public and admin previews. The header Submit button and modal show the correct date, time range, duration, and mode.
- The removed header, summary, disconnected line, and inline confirmation div no longer appear. Run `npm run typecheck` and `npm run build`, then inspect desktop and mobile layouts.

## Delivery order

1. Address and venue validation and UI.
2. Reminder and scheduler header copy.
3. Slot generation, consecutive selection, request duration, and overlap logic.
4. Header Submit button, confirmation modal, and final demo submission state.
5. Verification and layout review.
