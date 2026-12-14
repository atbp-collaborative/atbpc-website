# Centralized document modal — implementation plan

## Goal and scope

Use one reusable documents modal for every file upload on the current public intake forms: partner applications (`supplier`, `builder`, `consultant`), grow with us applications (`regular-programs`, `apprenticeship-programs`), and request a proposal. Each form supplies its own document list and required rules; the modal supplies the common upload or shared-folder interaction.

The current forms save submissions to browser local storage through `saveIntakeRecord`. The plan covers that submission path and the local admin intake view. Existing `/api/*/send` routes are not called by these forms, so they do not need to change unless the forms are later connected to them.

## Proposed modal copy and behavior

- Title: **Documents** (or the existing route-specific title, such as **Documents & Licenses** or **Business Registrations**).
- Intro: **Add the documents below. You can upload files totaling up to 4 MB, or share a folder from Google Drive, OneDrive, or iCloud.**
- In upload mode, show a small circular progress indicator in the modal header beside a live total such as **0.27 MB / 4 MB**. Draw the green progress arc clockwise around the circle as the combined file size grows from 0% to 100%; clamp the arc at a full circle. The numeric total remains visible so color is not the only signal. Recalculate immediately when files are added, replaced, or removed, and reset it to **0 MB / 4 MB** when the upload draft is cleared.
- Switch label: **My documents total more than 4 MB — share a folder link instead**.
- When the switch is off, show the existing file controls. Reject a file if adding it would push the combined size of all files in this modal above 4 MiB (4 × 1024 × 1024 bytes), and explain that the applicant can use the switch. Keep the existing file-type checks; replace the current 5 MB per-file and 100 MB catalog limits with the shared total limit for these modals.
- When the switch is on, show one required **Shared folder link** URL field, followed by a plain text **Folder name** field for each listed document. For proposal attachments, use one **References / attachments folder name** field to represent that group. Do not upload files in this mode.
- Help text: **Please organize your documents into clearly named folders in the shared drive. We appreciate it—it helps us find and review each item. Make sure the link gives our team access.**
- Accept only valid HTTPS URLs for supported Google Drive, OneDrive, and iCloud sharing links. Validate the URL and provider on the client and in form validation. The site cannot prove that permissions are correct, so ask the applicant to confirm access without claiming the link was verified.
- Required document fields remain required in either mode. Optional document fields remain optional. Trim folder names, reject blank or path-like entries for required fields, and show errors beside the relevant controls. Save/Confirm only when the active mode is valid, and submit only the active mode so stale file data is never mixed with a folder link.
- Track whether the current modal draft differs from the last saved selection, including added/removed files, URL or folder-name edits, and the selected mode. If the user changes from upload to link or link to upload while the current mode has unsaved field edits, first show a confirmation dialog: **Switching methods will clear the unsaved entries in this modal. Continue?** **Keep editing** leaves the mode and fields intact; **Clear and switch** resets the unsaved fields, resets the upload total when applicable, and opens the other mode. If no fields are dirty, switch directly. A saved selection is never erased merely by toggling the switch; clearing saved data must be an explicit, reviewable edit.
- Closing the modal with the close button, Escape, or backdrop while it has unsaved edits shows a confirmation dialog: **Discard your unsaved document changes?** **Keep editing** returns to the modal; **Discard changes** closes it and restores the last saved selection. With no unsaved edits, close directly. Save/Confirm commits the modal draft atomically. Reopening restores the saved selection. Provide a visible completion state on the form button. Keep focus inside the topmost dialog, return focus appropriately when a confirmation is dismissed, and return focus to the form trigger when the documents modal closes.

## Form-specific changes

| Form | Modal contents and trigger | Existing rule to preserve |
| --- | --- | --- |
| Partner supplier | Business registrations plus **Catalog (PDF)** in the same modal. Replace the inline Catalog upload with a button that opens this modal. | Catalog and product category are required for submission. |
| Partner builder | Existing SEC, BIR, DTI, and PhilGEPS fields in the shared modal. | Keep the PCAB License text field outside the modal; it is currently a separate required form field. |
| Partner consultant | Existing registrations plus PRC and PTR licenses in the shared modal. | Preserve the current consultant document requirement during submission. |
| Grow with us, both routes | Keep the role-dependent document list, including the résumé, inside the shared modal. | Changing department or role clears its old document selection and shared-folder mapping; preserve the apprenticeship route's optional document rules. |
| Request a proposal | Replace the inline attachments group and the three fields under **4b. Documents** with one **Documents** button/modal. Show references/attachments, TCT/OCT/CCT, lot or lease plan, and deed of restrictions together. | Keep the three property documents required and references/attachments optional. In upload mode, retain the existing maximum of three PDF attachments. Renumber the remaining Step 4 sections after merging. |

The current partner registration modal requires every visible field to save, although builder/supplier submission validation does not require those registrations and consultant submission validation checks only PRC or PTR. Preserve the existing submission rules in this work; make the modal's completion indicator and Save behavior consistent with the required rules chosen for each variant rather than implying that optional registrations block submission.

## Data and implementation

1. Add a shared document model in `src/lib/forms/`: `{ mode: 'upload', files }` or `{ mode: 'link', sharedFolderUrl, folderNames }`, keyed by document field name. Define one document configuration for label, accepted type, required status, and multi-file behavior. Use a single validator for modal Save and form submission so both modes obey the same required rules and 4 MiB aggregate upload limit.
2. Build a reusable modal shell/body from `MultiRegistrationModal.tsx` and `DocumentsModal.tsx`. Reuse `FileUploadField` and `MultiFileUploadField` for upload mode, adding aggregate-size feedback and the header progress ring. Use accessible URL and folder-name inputs for link mode. Keep the route-specific title and field configuration as props. Centralize dirty-state detection and the two confirmation flows so all forms handle switching and closing the same way.
3. Update `PartnerApplicationForm.tsx`, `CareerForm.tsx`, and `ProposalForm/Step4Additional.tsx` to open the shared modal. Store the document selection in each form's state, remove duplicate inline upload controls, and use the shared validator in `partner.schema.ts`, `career.schema.ts`, and `proposal.schema.ts`. Convert proposal files to the existing base64 shape only in upload mode; keep the current draft persistence behavior, where file content is not restored after reload but link data can be restored.
4. Update `saveIntakeRecord` and `IntakeDetails` to present either file metadata or a clickable shared folder URL with each document's folder name. Do not treat folder-name strings as uploaded files. Keep the active mode explicit in the saved record, and omit unused-mode data. Add readable labels for the new values.
5. Remove unused modal wiring after each route uses the shared component. Update existing helper text so no form advertises the old 5 MB / 100 MB limits or asks users to upload files outside the modal.

## Verification

- Unit-test the document validator: total exactly 4 MiB, total over 4 MiB, mixed file sizes, supplier catalog, required versus optional fields, invalid or unsupported URLs, and blank folder names. Test dirty-state comparisons for files, URL and folder names, and mode changes.
- Browser-test every partner variant, both career routes, and proposal: opening the modal, the upload and link views, the header ring and size readout as files change, Save disabled/enabled states, cancel versus save, reopening with saved values, and submission eligibility in each mode. Verify that dirty mode changes ask before resetting, and that close button, Escape, and backdrop each ask before discarding; confirm **Keep editing** retains entries in every case.
- Check the supplier Catalog trigger, proposal attachments plus three documents in one modal, role change clearing career documents, light/dark themes, small screens, keyboard focus, and the local admin display of both file and link submissions.
- Run `npm run typecheck`, `npm run test:forms`, and the focused Playwright form suite.

