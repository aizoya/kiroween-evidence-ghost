# Devpost draft: Evidence Ghost (Kiroween 2026)

Paste-ready text for each field of the Kiroween 2026 submission form. Nothing here has been submitted. Franklyn submits.
Fields marked **[Franklyn]** need something only he can supply or confirm.

## Basics
- **Project name:** Evidence Ghost
- **Elevator pitch (short tagline):** See what your disaster claim file is missing before it matters. Runs on your device, cites a public source for each rule, never decides eligibility.
- **Category:** Costume Contest
- **Bonus prizes to be considered for:** Best Startup Project (needs the three items below). Check the rules page for how other bonus prizes are chosen; tick only what is true.
  - Founder confirmation **[Franklyn]**: tick the box only if true; he is the founder of AIZOYA.
  - LinkedIn profile URL **[Franklyn]**
  - Startup website: https://aizoya.com
- **Built with:** kiro, typescript, react, vite, pdf.js, tesseract.js, ajv, json-schema, fast-check, vitest, service-worker, pwa, vercel
- **Public GitHub repo:** https://github.com/aizoya/kiroween-evidence-ghost (Apache-2.0, `/.kiro` at root)
- **Working app URL:** https://ghost.aizoya.com (no sign-in, no credentials needed)
- **Judges page:** https://ghost.aizoya.com/judges/ (live only after the judges-page branch is merged and deployed; check it loads before pasting)
- **Demo video (public YouTube, under 3 min):** **[Franklyn]** link after upload. Script: `docs/submission/VIDEO_SCRIPT.md`.
- **Instructions for judges (private field):**
  > No account needed. Open https://ghost.aizoya.com and press "Try the sample story". Then press "See the check", "Open the report" and "Open the appeal sheet". To try scanning, add any photo or PDF; text is read in your browser and nothing is uploaded. Switch to Ukrainian with the УК button and to the Register of Damage pack with the Rule pack menu. A 90-second guide is at https://ghost.aizoya.com/judges/.

## Project story

### Inspiration
After a disaster, the paperwork decides a lot. Aid programs and damage registers ask for proof of ownership, proof of occupancy, insurance letters and dates, and a decision letter can start an appeal window. People often sort this on a phone, sometimes offline or in a second language. We wanted a tool that shows which documents a checklist still asks for, before the file goes in.

### What it does
Evidence Ghost is a local-first evidence-readiness checker.
- Pick a rule pack: FEMA Individual Assistance, or Ukraine's Register of Damage category A3.1.
- Add documents: PDFs, text files, photos or scans. Text is read in the browser (PDF text layer, or OCR for photos and scanned pages). Nothing is uploaded.
- Confirm the suggested document type and date for each file. Anything read from a scan says "Needs your eye" until you check it.
- The claim view draws each requirement: present in green, missing as a dashed ghost outline, plus stale and contradictory items, and a "What would make this file ready" list.
- Print an evidence readiness report that names the public source for each rule, shows when that source was last read where we have that date, and lists what the pack does not check.
- The appeal helper prints a page-ID sheet with one stamp line per page you send (application number, disaster number, page X of N) and shows an example window calculated from the decision-letter date you enter, with a reminder to confirm the deadline on your notice.
- Works offline after one visit, in English and Ukrainian. Work is saved only on the device, with export, import and "delete everything".

It never says anyone qualifies. Its limits are in one Scope note at the end.

### How we built it (with Kiro)
Kiro's agent wrote the application, working from specs in supervised mode, with each command and file edit approved by a person or by Claude acting for the founder.
- **Spec-driven development:** five spec sets in `/.kiro/specs` (engine, intake fixes, capture and scan, report and save, offline and accessibility), each with requirements, design and tasks. Kiro implemented the engine's ten tasks from its spec.
- **Steering:** `/.kiro/steering` holds the product and engineering rules Kiro reads on every run: fixtures and source documents are real public documents with a cited URL (the sample story adds invented documents, labelled as invented), every rule cites a public source, status is derived and never stored, no eligibility or legal-advice wording, and English and Ukrainian strings are kept separate. Steering is why the app never says "eligible".
- **Workflow:** Kiro's `feature-pipeline` workflow planned, built and reviewed the rule packs, intake and UI (commit `c052a94`). Its review loop found two issues and its code loop fixed them (`3ca3fc4`). That workflow's plan and review files are in `/.agents/tasks/features/`.
- **Property-based testing:** fast-check properties pin the engine's behaviour, alongside tests that read two real public FEMA PDFs.
- **Task prompts:** each later build round started from a written prompt, kept in `docs/kiro-prompts/`, and Kiro's agent wrote the code.
- **Hooks:** two definitions in `/.kiro/hooks` (rule-pack validation and a forbidden-wording guard). We ran their commands by hand and saw the guard catch a planted word; we have not seen them fire on save, so we don't claim that.
- **Not used:** MCP servers, custom agents and Kiro powers.

Who wrote what: Kiro's agent wrote the application. A few follow-up commits after Kiro's free credits ran out, plus the judges page and these submission notes, were written by Claude; each such commit carries a `Co-Authored-By: Claude` trailer and the README lists them.

### Challenges we ran into
- Real documents broke things the tests had missed: "Release Date" matched "lease", printed dates like "Jul 23, 2024" did not parse, and pdf.js failed silently in the browser with no worker configured. Kiro fixed each from the failing output.
- We had modelled FEMA's 60-day appeal window wrongly at first. It is now calculated from the decision-letter date, and we removed the example pack's generic age cutoff for supporting documents. Regression tests lock both.
- OCR is wrong sometimes. Instead of hiding that, every value read from a scan needs a person's check, and a scan that returns very little text says it may be incomplete.

### Accomplishments
- One engine, two very different programs, two languages, with no server and no account.
- A scan trust layer that doesn't hide failure. 28 of 42 fields matched across 16 generated variants of two invented letters; the other 14 were incorrect or blank. Every scan-derived suggestion is marked "Needs your eye" for review, so none is shown as confirmed until a person checks it, and the correct ones need that check too. On 198 phone-like images made by code from 18 pages of real public FEMA and Register of Damage documents, 457 of 506 fields were read right, and no wrong value was shown without that flag. That run changed both the test images and the app, so it does not say how much straightening alone added. `docs/VALIDATION.md` keeps the failures in.
- Works offline after one visit, checked in headless Chrome with the server stopped.

### What we learned
Spec-first work with Kiro kept a sensitive product on its rules: the steering file is why the app never says "eligible". And testing on real public documents early found bugs that our fixtures hid.

### What's next for Evidence Ghost
- More rule packs (insurance claims, rental assistance, other damage registers), each reviewed by people who work those cases.
- A caseworker mode for legal-aid clinics and recovery groups preparing many files, still with nothing leaving the device.
- Real-phone testing and a native Ukrainian review of the interface text.

## Scope (one note; keep it in the description)
Example rules, not official: each rule names its public source, and the packs may not match current official rules. FEMA rules show no source-read date because the FEMA pages could not be loaded when the packs were last checked, so check them on fema.gov; the Register of Damage pack's sources were read on 2026-11-29. Evidence Ghost never decides eligibility and gives no legal advice. Not yet tested on real phones, on real claimant documents or by native Ukrainian readers.
