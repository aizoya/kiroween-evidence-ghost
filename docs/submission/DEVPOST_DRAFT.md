# Devpost draft: Evidence Ghost (Kiroween 2026)

Paste-ready text for each field of the Kiroween 2026 submission form. Nothing here has been submitted. Franklyn submits.
Fields marked **[Franklyn]** need something only he can supply or confirm.

## Basics
- **Project name:** Evidence Ghost
- **Elevator pitch (short tagline):** See what your disaster claim file is missing before it matters. Runs on your device, cites every rule, never decides eligibility.
- **Category:** Costume Contest
- **Bonus prizes to be considered for:** Best Startup Project (needs the three items below). Best Demo is automatic.
  - Founder confirmation **[Franklyn]**: tick the box only if true; he is the founder of AIZOYA.
  - LinkedIn profile URL **[Franklyn]**
  - Startup website: https://aizoya.com
- **Built with:** kiro, typescript, react, vite, pdf.js, tesseract.js, ajv, json-schema, fast-check, vitest, service-worker, pwa, vercel
- **Public GitHub repo:** https://github.com/aizoya/kiroween-evidence-ghost (Apache-2.0, `/.kiro` at root)
- **Working app URL:** https://ghost.aizoya.com (no sign-in, no credentials needed)
- **Judges page:** https://ghost.aizoya.com/judges/ (only after the branch with it is merged and deployed)
- **Demo video (public YouTube, under 3 min):** **[Franklyn]** link after upload. Script: `docs/submission/VIDEO_SCRIPT.md`.
- **Instructions for judges (private field):**
  > No account needed. Open https://ghost.aizoya.com and press "Try the sample story". Then press "See the check", "Open the report" and "Open the appeal sheet". To try scanning, add any photo or PDF; text is read in your browser and nothing is uploaded. Switch to Ukrainian with the УК button and to the Register of Damage pack with the Rule pack menu. A 90-second guide is at https://ghost.aizoya.com/judges/.

## Project story

### Inspiration
After a disaster, the paperwork decides a lot. Aid programs and damage registers ask for proof of ownership, proof of occupancy, insurance letters and dates, and a decision letter starts an appeal clock. People sort this on a phone, often offline and often in a second language, and they usually find out what was missing only after a denial. We wanted a tool that shows the gap first.

### What it does
Evidence Ghost is a local-first evidence-readiness checker.
- Pick a rule pack: FEMA Individual Assistance, or Ukraine's Register of Damage category A3.1.
- Add documents: PDFs, text files, photos or scans. Text is read in the browser (PDF text layer, or OCR for photos and scanned pages). Nothing is uploaded.
- Confirm the suggested document type and date for each file. Anything read from a scan says "Needs your eye" until you check it.
- The claim view draws each requirement: present in green, missing as a dashed ghost outline, plus stale and contradictory items, and a "What would make this file ready" list.
- Print an evidence readiness report that cites the public source for every rule and lists what the pack does not check.
- The appeal helper prints a sheet with your application number on every page and shows the appeal window the pack describes, with "Check your letter: the date on it controls."
- Works offline after one visit, in English and Ukrainian. Work is saved only on the device, with export, import and "delete everything".

It never says anyone qualifies and never gives legal advice. The rule packs are labelled "Example rules, not official."

### How we built it (with Kiro)
Kiro's agent wrote the application from specs, in supervised mode where a person approved every command and file edit.
- **Spec-driven development:** five spec sets in `/.kiro/specs` (engine, intake fixes, capture and scan, report and save, offline and accessibility), each with requirements, design and tasks. Kiro implemented the engine's ten tasks from its spec.
- **Steering:** `/.kiro/steering` holds product and engineering rules Kiro reads on every run: real public documents only, every rule cites a public source, status is derived and never stored, no eligibility or legal-advice wording, English and Ukrainian strings kept separate.
- **Workflow:** Kiro's feature pipeline planned, built and reviewed the rule packs, intake and UI. Its own review loop found two issues and its code loop fixed them. The plan and review files are in `/.agents/tasks/features/`.
- **Property-based testing:** fast-check properties pin the engine's behaviour, alongside tests that read two real public FEMA PDFs.
- **Hooks:** two hook definitions in `/.kiro/hooks` (rule-pack validation and a forbidden-wording guard). We ran their commands by hand and saw the wording guard catch a planted word. We have not seen them fire on save by themselves, so we do not claim that.
- **Task prompts:** each later build round started from a written prompt, kept in `docs/kiro-prompts/`.
- **Not used:** MCP servers, custom agents and Kiro powers.
- **Disclosure:** when Kiro's free credits ran out, a small set of follow-up commits was written directly by Claude and carries a `Co-Authored-By: Claude` trailer; the README lists each one. The judges page and these submission notes were also written by Claude.

### Challenges we ran into
- Real documents broke things the tests had missed: "Release Date" matched "lease", printed dates like "Jul 23, 2024" did not parse, and pdf.js failed silently in the browser with no worker configured. Kiro fixed each from the failing output.
- We had modelled FEMA's 60-day appeal window wrongly at first. It starts on the decision letter date, and supporting documents do not expire. The pack was corrected and locked with regression tests.
- OCR is wrong sometimes. Instead of hiding that, every value read from a scan needs a person's check, and a scan that returns very little text says it may be incomplete.

### Accomplishments that we're proud of
- One engine, two very different programs, two languages, with no server and no account.
- A trust layer that is honest about OCR: on 16 synthetic degraded images, 28 of 42 fields were read right and every wrong value carried "Needs your eye" in that run (`docs/VALIDATION.md` keeps the failures in).
- Works offline after one visit, checked in headless Chrome with the server stopped.

### What we learned
Spec-first work with Kiro kept a sensitive product on its rules: the steering file is why the app never says "eligible". And testing on real public documents early finds the bugs that fixtures hide.

### What's next for Evidence Ghost
- More rule packs (insurance claims, rental assistance, other damage registers), each reviewed by people who work those cases.
- A caseworker mode for legal-aid clinics and recovery groups preparing many files, still with nothing leaving the device.
- Real-phone testing and a native Ukrainian review of the interface text.

## Honest limits (keep in the description or the README)
Not yet tested on real phones, real claimant documents or by native Ukrainian readers. Rule packs are examples with cited public sources and may not match current official rules.
