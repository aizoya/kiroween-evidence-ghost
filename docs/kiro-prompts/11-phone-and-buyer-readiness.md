# Task 11 - phone usability and buyer readiness

Run after Task 10 on the same branch (claude/09-real-docs). No push, no deploy. Never loosen a check. Do not copy any real document text into the repo.
Reviewers (ChatGPT 5.0, Gemini avg 4.75 overall) scored Phone usability 3 and Acquisition appeal about 3. Fix what code can fix; claim nothing we cannot show.

## A. Phone first (skip anything Task 10 already did)
1. Primary actions (Take photo, Choose file, language, fix missing field) have touch targets of at least 48 px, single column under 480 px, no horizontal overflow. Add a vitest/jsdom or smoke check at 375 px width that fails on overflow.
2. One-tap "Needs your eye" card on mobile: lists missing or low-confidence fields; tapping a row focuses the right input (date uses a native date picker).
3. Capture states are visible without scrolling: Reading... / Page added / Could not read this scan, with retake. Errors never silent.

## B. Honesty at the point of use
4. Every extracted value shows its origin: "Read from scan" vs "You typed it", plus a low-confidence marker below the existing threshold.
5. Review/export screen shows the measured scan accuracy line from VALIDATION.md data (read from the data file, not hard-coded) and "not official, not legal advice".
6. Every rule row shows its source citation and last-reviewed date (add the date to the rule packs if missing; use the date we actually reviewed it).

## C. Buyer readiness (only what is true)
7. Export a deterministic readiness summary (JSON) with rule-pack id + version + content hash, per-item status, no document text or personal values by default. Test: same input gives same bytes.
8. Rule-pack JSON schema documented in docs/RULE_PACKS.md so a third party can author a pack; ship one tiny example pack (generic checklist, clearly labelled example).
9. docs/BUYER_BRIEF.md, one page: data boundaries (what stays on device), license, how to add a pack, honest limits. No prices, no customer claims.

## D. Report
tsc, vitest --maxWorkers=4, build, smoke:browser. Report what ran, what failed, what is unverified. Update README counts.
