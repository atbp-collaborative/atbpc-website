# Address group alignment — implementation plan

## Finding

`AddressField.tsx` renders the visible address labels itself. For a country other than the Philippines, it renders the administrative levels as nested `TextField` inputs with `label=""`. `TextField.tsx` always renders a label element and appends ` *` when `required` is true. The required city input therefore creates a second, standalone asterisk below the visible `City / Municipality *` label, pushing that input out of its row. The other foreign-address inputs render an empty label element, which can also affect vertical spacing. Philippine fields use `SelectField`, which skips an empty label and does not show this defect.

## Address group inventory

All eight address groups found in the form code use the shared `AddressField`:

| Form or modal | Address group | Required prop | Expected effect |
| --- | --- | --- | --- |
| Discovery Session client details | Client address | Yes | Floating city asterisk and row misalignment for other countries |
| Discovery Session project details | Project site address | Yes | Same |
| Career application | Applicant address | Yes | Same |
| Career emergency contact | Emergency address, when entered separately | Yes | Same, in a one-column layout |
| Partner application addresses modal | Office/warehouse/facility address | Yes | Same, including repeated groups |
| Proposal contact step | Client address | No | Empty nested labels can affect spacing; no floating asterisk |
| Proposal project address modal | Project address | No | Empty nested labels can affect spacing; no floating asterisk |
| Admin people editor | Address | No | Empty nested labels can affect spacing; no floating asterisk |

The shared field renders country, region, province/state/prefecture, city/municipality, district/county/borough, and phase/block/lot/unit/subdivision. Country and city are required when the group is required. Region and province are additionally required for Philippine addresses. The remaining levels are optional. Existing validation in `discovery.schema.ts`, `career.schema.ts`, and `partner.schema.ts` follows these country-specific rules; the proposal and admin usages do not mark the group required.

## Implementation

1. In `TextField.tsx`, render its label element only when a visible label is supplied. Keep the input's `required` attribute independent of label rendering. The only `TextField` calls with `label=""` found in the source are the five nested inputs in `AddressField.tsx`, so this removes the duplicate city marker and empty label rows without changing labeled fields.
2. Keep `AddressField.tsx` as the single owner of each address label and its required marker. Do not remove the visible `City / Municipality *` marker or loosen country-specific validation. Check that switching between Philippines and another country clears the dependent address values as it does now.
3. If the label change reveals a remaining control-height difference, adjust spacing within the shared address group for its text and select branches, including `columns={1}` and two-column layouts. Avoid per-modal offsets.

## Verification

- In both Discovery Session address modals, choose a non-Philippine country. Confirm exactly one city asterisk beside the visible label, no standalone marker, and aligned province/city and district/address-line controls at desktop width. Confirm country and city still block completion until filled.
- Check the career applicant and emergency addresses, the partner modal with multiple entries, proposal client and project addresses, and the admin people address with a non-Philippine country. Inspect every address row for empty-label gaps or misaligned inputs.
- Repeat with Philippines to confirm the cascading selects, required markers, and row alignment remain correct. Check one-column/mobile layouts and light/dark themes used by these forms.
- Run `npm run typecheck`, the form validation tests (`npm run test:forms`), and a focused browser layout check. Add a browser regression assertion for a foreign required address that finds one visible city marker and compares neighboring input positions.

## Scope

This is a shared presentation fix. Address data shape, required-field rules, and submission behavior remain as currently implemented.
