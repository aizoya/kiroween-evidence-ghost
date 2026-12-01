# Source notes: FEMA Individual Assistance document requirements (US federal)

Compiled by Claude from FEMA's public fact sheets. Paraphrased; verify against the live pages before relying on it.
Rule pack status: NOT official. Evidence Ghost does not decide eligibility.

Primary source: https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision (released Jul 23 2024)
Other FEMA pages read: https://www.fema.gov/fact-sheet/how-appeal-femas-decision , https://www.fema.gov/fact-sheet/six-tips-appealing-femas-decision

## Evidence types and acceptable examples (as stated by FEMA)
| Type id | What FEMA says | Examples FEMA lists |
|---|---|---|
| proof_of_occupancy | Shows the damaged home was the primary residence at the time of the disaster | utility bills, driver's license, lease; other FEMA pages add government ID or verification from a community or tribal leader |
| proof_of_ownership | Shows the applicant owned the property | mortgage or insurance documents, tax receipts, deed; other FEMA pages add major-repair receipts |
| insurance_document | Policy coverage or settlement; FEMA cannot duplicate benefits an insurer already paid | insurer settlement letter or denial letter, policy coverage |
| proof_of_identity | Listed as a document FEMA may ask for on other FEMA pages (not named on the 8-tips page) | see FEMA "understanding your letter" pages |
| third_party_authorization | Needed if someone else files the appeal | statement signed by the applicant authorizing that person |
| appeal_support | Documentation supporting the reason for an appeal | varies; FEMA's other pages mention repair bids, condemnation notices |

## Necessity of each item (Task 05)
The 8-tips page says to "include documentation to support your reason for appeal" and to provide "any documents FEMA has requested", with examples ("Examples may include"). It does not give one fixed list. The pack therefore separates what the pack treats as required from what is helpful or depends on your situation:
| Rule | Necessity | Why, from the fact sheet |
|---|---|---|
| fema-01 proof of occupancy | required | Tip 3 example; kept required as the pack's conservative reading, to be reviewed by a person |
| fema-02 proof of ownership | required | Tip 3 example; same note |
| fema-07 decision letter | required | Tips 1 and 2: the 60-day window runs from the letter date |
| fema-03 insurance document | conditional | Tip 3: only if an insurer already paid benefits for the same loss |
| fema-04 proof of identity | recommended | Not named on the 8-tips page (see other FEMA pages) |
| fema-05 third-party authorization | conditional | Tip 5: only if someone else sends the appeal |
| fema-06 appeal support | recommended | Tip 3: "documentation to support your reason", varies by reason |
Task 06: `fema-02` used to list `proof_of_occupancy` under `contradicts`, so a file with both documents showed a conflict. The cited source does not say they conflict, and a normal file has both, so the link was removed.

## Sources re-read on 2026-12-01 (Task 11)
Both cited pages were downloaded with curl as FEMA's print-view PDFs (the HTML pages return 403 to some clients) and read in full:
- https://www.fema.gov/print/pdf/node/680692 ("8 Tips for Appealing FEMA's Decision", release date Jul 23, 2024, printed 12/01/2026). Checked: Tip 3 lists insurance documents, proof of occupancy (utility bills, driver's license, lease) and proof of ownership (mortgage or insurance documents, tax receipts, deed); Tip 3 says FEMA cannot provide benefits already received from an insurer; Tip 5 needs a signed statement when someone else appeals; Tips 1 and 6 give 60 days from the decision letter date. Proof of identity is not named on this page (as already noted above).
- https://www.fema.gov/print/pdf/node/696902 ("How to Appeal a FEMA Decision", release date Jun 20, 2025). Checked: "Appeals must be submitted within 60 days of the date on the FEMA decision letter."
The pack and every rule now carry `lastVerified: 2026-12-01`. Nothing in the rules was changed by this reading.

## Time rule
- Appeal is due within 60 days of the date of the FEMA decision letter (postmark or upload).
- Every page asks for the FEMA application number and disaster number.

## Contradiction checks worth encoding
- Occupancy document dated outside the disaster window.
- Ownership document names a different subject than the applicant.
- Insurance payout overlaps the claimed item (duplicate of benefits).

## Correction 2026-11-27 (reviewer finding)
- The 60-day window is anchored on the **decision letter date**, not on the date of supporting documents (source: https://www.fema.gov/print/pdf/node/696902).
- Pack change: `fema-06` (appeal support) no longer has `maxAgeDays`; new rule `fema-07` (decision letter, `maxAgeDays: 60`) carries the deadline. Supporting documents (receipts, estimates, deeds) do not expire under this source.
- Wording note: the engine's STALE status on `fema-07` means "the 60-day window from the letter date has passed", derived from the as-of date, never stored.
