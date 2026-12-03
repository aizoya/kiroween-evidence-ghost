# Evidence Ghost

A local-first, deterministic **evidence-readiness checker**. Drop in the documents for a claim file and it shows what is **missing**, **stale** or **contradictory**, and **what would make the file ready**. Rules live in editable JSON rule packs, each rule tied to a cited public source. Kiroween 2026 entry.

- Landing page: https://ghost.aizoya.com
- Live app: https://ghost.aizoya.com/app/
- For judges: https://ghost.aizoya.com/#judges (a 90-second guide; https://ghost.aizoya.com/judges/ redirects there)
- Demo video (2:06): https://www.youtube.com/watch?v=Di_rzB8cgzU
- Repo: https://github.com/aizoya/kiroween-evidence-ghost
- License: Apache-2.0

## What it does
1. Choose a rule pack (FEMA Individual Assistance, or Register of Damage for Ukraine A3.1).
2. Add documents: drop or choose a PDF or TXT file, take a photo, choose photos, or paste an image. Several photos become one document. Text is read **in your browser** (PDF text layer, or OCR for photos and scanned PDFs); nothing is uploaded.
3. Check the scanned text, then confirm the suggested evidence type and date for each document. Dates and subjects from low-quality scans are marked "unverified".
4. Read the claim view: present, missing, stale, contradictory, plus "what would make this file ready". English and Ukrainian.
5. Open **Report** for a printable "Evidence readiness report" (print it or save it as a PDF).
6. Your work is saved **on this device only**, as text. You can export it to a file, import it back, or delete everything on the device.
7. **Appeal helper**: enter your application and disaster numbers to print a sheet that repeats them on every page, with a cover checklist, and enter your decision letter date to see the appeal window from the rule pack ("check your letter, the date on it controls"). It is a helper, not an official form.

Status is **derived** from the evidence and an as-of date. It is never stored. The tool never states eligibility and does not give legal advice. Rule packs are examples, labelled "not official".

## Real documents, real rules
The demo uses real public documents (`docs/samples/`, source URLs in `docs/rulepack-sources/`):
- FEMA, "8 Tips for Appealing FEMA's Decision" (https://www.fema.gov/print/pdf/node/680692)
- FEMA, appeal scenario fact sheet (https://fema.gov/sites/default/files/documents/fema_ia_decision_appeal_scenario.pdf)

Rules cite public sources, for example the 60-day appeal window that starts on the **decision letter date** (https://www.fema.gov/print/pdf/node/696902). Supporting documents do not expire; only the decision letter anchors the deadline.

## Run it
Needs Node 24 or later. On Node 22, 3 PDF tests fail because pdf.js uses `Promise.try`.
```
npm install
npm test          # vitest: unit, property-based, real-PDF and UI tests (1112 passed in 70 files when this line was written; run it for the current number)
npm run build
npm run dev       # the app opens at /app/; the landing page (site/) is plain HTML
npm run smoke:browser   # after a build: checks the built app in a local desktop Chrome (see below)
```
Manual steps for a real phone and a real printer are in `docs/MANUAL_TEST.md`.

## How it is built
- TypeScript, Vite, React; AJV validates rule packs and exported files; pdf.js extracts PDF text locally; tesseract.js does OCR locally from files in `public/` (no CDN); fast-check property tests.
- Pure engine (`src/engine`), keyword intake (`src/intake`), photo capture and scanning (`src/capture`, `src/ocr`), report, export and appeal helper (`src/report`), save on this device (`src/persist`), rule packs (`src/rulepacks`), UI (`src/ui`).
- Kiro specs, steering and workflow notes are in `/.kiro` and `/.agents`.

## Landing page
`https://ghost.aizoya.com/` is a static landing page; the app is at `/app/`.
- Source: `site/` (one hand-written `index.html`, its images, the AIZOYA logo files, the video poster and `sw.js`). It is not under `public/`, so Vite does not copy it into the app.
- Build: Vite builds the app into `dist/app/` (`base: '/app/'`), `scripts/precache.mjs` fills in `dist/app/sw.js`, then `scripts/build-site.mjs` copies `site/` to the root of `dist/`.
- `site/sw.js` is a cleanup worker served at `/sw.js`. Browsers that installed the app when it lived at `/` pick it up on their next visit and it unregisters itself; the `/app/` worker then removes the old cache.
- `vercel.json` redirects `/app` to `/app/` and `/judges/` to `/#judges`.
- The demo video id is set on the `.video` element in `site/index.html` (`data-video-id` and the fallback link next to it). Nothing loads from YouTube until someone presses play.

**After the contest:** the judges content is one block between `<!-- CONTEST:START ... -->` and `<!-- CONTEST:END -->`. A few small items elsewhere (the hero's "Kiroween 2026" label and "Judge guide" button, the "For judges" header link, "Kiroween 2026 entry" in the footer) each carry `data-contest` and a `<!-- CONTEST -->` comment just before them. Delete the block and those elements (`grep -n CONTEST site/index.html` finds them all), the CSS marked "contest block", and the two `/judges` redirects in `vercel.json`. The page reads as complete without them.

## Offline
The production build registers a small hand-written service worker (`public/sw.js`, served at `/app/sw.js` with scope `/app/`). After `npm run build`, `scripts/precache.mjs` writes the list of files into it. On the first visit it downloads the whole app (about 11 MB: the app, the OCR program and English, Ukrainian and Spanish language data, and the PDF reader) into a versioned cache. The page says **"Ready to work offline"** only after the worker reports that every one of those files is cached. Until then it says **"Offline use not ready yet"**.
**Works offline, once the status says ready:** opening the app, adding PDFs and photos, reading text from PDFs, OCR on scans, the check, the report, the appeal sheet, saving on this device, export and import. Nothing you add ever leaves the device, online or offline.
**Does not work offline:** the first visit; getting a new version of the app (the old one keeps running until you reload while online); anything the app links to, such as the public FEMA pages in the report's source list. The camera needs a secure page (https or localhost) and a device camera, not the network.
**Not available at all:** the dev server (`npm run dev`) never registers the worker. Some browsers do not support service workers, and private windows may not keep the cache. The page says so instead of claiming it is ready.
**Proof so far:** the browser smoke test installs the built app in headless desktop Chrome, waits for the ready status, stops the local server, reloads, then makes a report from a text PDF and reads a scanned PDF with OCR. It has not been tried on a real phone, a real "Add to home screen" install, or the live site.
## Known limits (honest)
- Rules are marked required, recommended or conditional. Only required items decide "ready"; the others are listed apart in the report. Those marks are this project's reading of the cited public pages, not an official list. For FEMA, occupancy and ownership are kept required although the fact sheet only gives them as examples.
- Each rule shows its public source and the date that source was last read: 2026-11-29 for the Register of Damage (RD4U) pack, 2026-12-01 for the FEMA pack (its pages were re-read as print-view PDFs in Task 11, after returning 403 in Task 05). A rule without a date would show none, never a made-up one. The report also lists what each pack does not check.
- The type, date and subject read from any scan or photo (at any confidence) show "Needs your eye" until you edit them or press "Mark as checked", and then in the report and on the appeal sheet. Text read from a PDF's text layer or a typed text file is not flagged.
- Photos are thresholded (a local contrast step) and straightened when tilted before OCR. PDF pages are not.
- A date that was not read stays empty ("Could not read the date. Type it.") and, if left empty, is recorded as "date not read": it never shows as the document's date and never starts a window. (Before Task 10 the day the item was added stood in for it.)
- Each value read from a scan shows the scanned words it came from, marked in the recognised line, or "Source not located". This is the OCR text, not a crop of the photo: the app does not ask the OCR engine for word positions.
- A scan with too little text or low confidence says "Could not read this scan. Retake it or type the values." on the item and in the report, and the report warns that a missing item may be on such a scan. "No document added" still means nothing was added.
- A hard photo (confidence under 70) is read a second time without thresholding. If the two readings give different dates, both are offered and the date stays empty until you choose. On the desktop test images this added 0.8 to 2.8 seconds per hard page; on a phone it is not measured.
- After a photo is added the app says "Page N added" with a thumbnail next to the photo buttons, shows the page count, and clicks and buzzes where the phone allows it. Tested in jsdom and desktop Chrome only; the sound and vibration have not been checked on a real phone.
- On 18 pages of real public documents in 11 synthetic phone-like variants (198 images), 457 of 506 scored fields were read right (`docs/VALIDATION.md`). This was measured again in Task 11 after a fault was fixed in how the variants were made: in Task 09, shadow, low-light, JPEG-40 and combined images also carried blur or shadow from earlier variants, and the result then was 449. The rerun also includes the Task 10 app changes; the older comparison runs were not repeated. A combined bad photo and blur are the worst. The document type is the weakest field (80 of 110), and some misses happen on the clean text too: a FEMA fact sheet page is typed as proof of ownership, and the invasion date in the RD4U form's text is read as the form's date. These are synthetic degradations on a desktop, not phone photos.
- Main buttons and form controls are at least 48 px tall and the capture buttons stack in one column under 480 px wide (Task 11). Checked in jsdom and in headless desktop Chrome at 375 px, not on a real phone.
- A "Needs your eye" card above a new item lists each value to check; tapping a row moves to that field. Each value says where it came from: "Read from scan" ("Read from scan, low confidence" on a poor scan), "Read from the file", "From the photo data" or "You set it". The date field uses the browser's own date picker.
- Scan confidence (suggested by a reader of the launch post): tesseract scores every word it reads. After a scan, each photo or scanned page shows "Clear read" or "Weak scan, retake the photo" with its read score (the line is 70, the same as the low-confidence line above). A value read from words scoring under 70 moves to the top of the "Needs your eye" card as "weak read (N%), check this first" and gets a "Weak read" tag. The scores never clear "Needs your eye": a clear read can still be wrong, so every value read from a scan still needs a check.
- The report shows the measured scan accuracy line, read from `docs/validation-data/summary.json` (the same numbers as `docs/VALIDATION.md`), and says it is not advice about your case or your rights.
- "Export readiness summary" saves a JSON file with the pack id, version and content hash and a status per rule. It holds no document text, file names, names, numbers or dates from your documents. The same claim, pack and date give the same bytes.
- The rule-pack format is documented in `docs/RULE_PACKS.md`, with a made-up example pack that the app does not load. `docs/BUYER_BRIEF.md` is a one-page brief for an organisation.
- A page that returns under 100 letters and digits shows "This scan may have missed part of the page". A real page with little text can trigger it.
- Earlier wording, still true: a date or subject that came from a low-confidence scan or a photo shows "Needs your eye" in the report and on the appeal sheet. It is never shown as confirmed: the summary counts such a requirement as "found but not checked", apart from "found with no problem", and it gets a "?" instead of a tick.
- The appeal cover checklist lists required items, then any recommended or conditional documents you supplied under "Also attached (not required by this pack)". Optional documents you did not supply are not listed.
- The Ukrainian text added in Task 05 and 05b (necessity headings, "not checked" lists, "Needs your eye", the attached group) has not been reviewed by a native speaker.
- Intake is keyword-based and can misclassify guidance documents; low-confidence suggestions are flagged and the user confirms.
- "Subject" extraction is weak.
- A decision-letter sample is not publicly available, so the deadline check is demonstrated in tests, not on a real letter.
- The appeal window is only as good as the rule pack and the date you type. It is a reminder to read your letter, not a ruling on any date.
- The report lists whole documents. It does not find which page holds which detail.
- A document with no date in it is not given a stand-in date; the report says "not checked" for any rule that needs one.
- OCR uses small, fast language models and a non-SIMD core, so it is slower and less accurate than it could be. Ukrainian and Spanish OCR load and run but have not been checked on real Ukrainian or Spanish documents.
- Offline use needs one online visit first, about 11 MB of downloads. See "Offline" above.
- Saved work lives in the browser's local storage, which the browser may clear (Safari can, after a period without a visit). Export is the backup. Photos are never stored.
- HEIC photos are not converted; the app tells you how to share a JPEG.
- No Spanish interface. Spanish is available as an OCR language only.
- Rule packs are examples with cited public sources. They may not match the current official rules.

## What is verified, and what is not
**Verified locally, on one Mac, with the code in this repository:**
- `npx tsc --noEmit` is clean and `npm test` passes (1191 tests in 76 files when this section was written, plus 1 skipped helper), including property tests and tests that read the two real FEMA PDFs in `docs/samples/`.
- `npm run build` works.
- `npm run smoke:browser` passes 90 checks (six runs, including offline use, a keyboard-only sample story and the scan validation below) against the built app in headless desktop Chrome 158 at 375 px width, with a fake camera device: OCR runs from the app's own files with every other host blocked, a scanned PDF is read, work is saved and restored, the report and appeal sheet print as black on white with every screen control hidden (Chrome's own PDF of each was read back and checked), export writes a valid file, and "delete everything" leaves no saved key.

- Scan reading was measured on 16 synthetic degraded images of two invented letters (rotation, blur, low contrast, noise, shadow, low resolution). After Task 08, 28 of 42 fields matched (25 before); the other 14 were incorrect or blank (17 before). Re-run on the final build in the Task 09 release gate, 29 of 42 matched and 13 were incorrect or blank. Every scan-derived suggestion is marked "Needs your eye" for review by design, so none of the 13 was shown as confirmed. That is a review prompt, not error detection: the 29 that matched need a check too. It still includes failures: blurred and noisy images are read badly, one blurred image gave a date that exists but is wrong, and the preprocessing that fixed the two shadowed images made two other images worse. A scan that returns very little text now says it may be incomplete. Read the tables in [`docs/VALIDATION.md`](docs/VALIDATION.md) before relying on any scan. These are synthetic images in desktop headless Chrome, not real phones and not real claimant documents.

**Checked on the live site** (https://ghost.aizoya.com): re-check after each deploy that the service-worker build id matches a local build of the same commit. On Dec 1, 2026, after the judges page and Tasks 09 to 11 were merged, it served `main` at `63ee8fa` with build id `48ff7172cc83`, the same as a local build of that commit, and `/judges/` loaded while signed out. Before that merge it served `2f9064f` (build id `68e742273ead`).

**Not verified:**
- Anything on real phones, real claimant documents, native Ukrainian readers or real users. The validation above does not stand in for them.
- A real phone: the real camera, iPhone Safari, Android Chrome, HEIC, touch use, the phone's print and "Save as PDF" screens. Steps are in `docs/MANUAL_TEST.md`; the results tables are empty.
- A real printer.
- OCR on real Ukrainian or Spanish documents, and on photos taken in poor light.
- How long a browser keeps saved work on a phone.
- Whether any rule pack matches the current official rules, and whether any date shown is legally right.

## Research and prep (done before building)
Concept selection, global prior-art research, rules review and external reviews happened before any application code. Those research notes are not in this repository; `/docs` holds the rule-pack source notes (`docs/rulepack-sources/`), the sample documents, the manual test plan and the task prompts. Planning and review assistance came from Claude and other AI assistants.

## Disclosure: who wrote what
- No code written before the hackathon's Oct 30, 2026 start was used; the repository was created on Nov 26, 2026. Third-party open-source libraries (for example pdf.js and Tesseract.js) are listed in `package.json` and keep their own licenses.
- Application code (engine, rule packs, intake, UI) was generated by Kiro's agent from the specs in `/.kiro`.
- After Kiro's free credits ran out, **Claude (Anthropic) directly authored** a small set of follow-up changes through git commits (each carries a `Co-Authored-By: Claude` trailer): the FEMA decision-letter rule and rule-pack correction and one classifier keyword line (`1315d25`); a CSS fix making the "missing" cards readable and the header wrap on phones (`b654fb2`); a fallback that uses the file name when no subject can be extracted, with one UI test and the drop-zone hint text (`8d433cf`); the `package.json` license and description (`001a74e`); one regression test (`femaDeadline.test.ts`) and documentation. All other code is Kiro-generated.
- Later changes after `8408a61` (intake fixes, photo capture and OCR, report and save) were written by the Kiro agent (Kiro IDE, model set to "Auto", so the exact model is not recorded) working from the specs in `/.kiro/specs/intake-fixes`, `capture-and-scan` and `report-and-save`, in a supervised mode where commands and file edits needed a person's approval. The git history is the authoritative record.
- Later rounds (offline install and accessibility, the sample story, required/recommended/conditional rules, trust metadata, the validation harness, review fixes and the visual theme) were also written by the Kiro agent under the same approval mode. Claude wrote the task prompts in `docs/kiro-prompts/` and reviewed the results; Claude's own commits are the ones carrying the trailer above.
- The judges page (first `public/judges/`, now the judges section of the landing page), the landing page itself (`site/`, served at `/`, plus `scripts/build-site.mjs` and the root cleanup worker `site/sw.js`) and the submission notes in `docs/submission/` (Devpost draft, video script, checklist) were written by Claude, not Kiro. They contain no application code. Moving the app to `/app/` was also Claude's change and touched only build and test setup: `vite.config.ts` (`base`, `outDir`), the default path in `scripts/precache.mjs`, the paths in `scripts/browser-smoke.mjs`, `vercel.json` and `package.json`'s build script.
- One later app fix was also written by Claude, after a Codex review of the judges-page pull request: a date or document type the person changes no longer shows the scanned words of the old value (`78f7e06`, `src/ui/components/DocumentsPanel.tsx` and one UI test).
- Kiro agent hooks: two definitions exist in `/.kiro/hooks/` (rule-pack validation and forbidden wording on save). Their commands were run by hand; they have not been seen firing on their own. Details in `docs/KIRO_USE.md`. Not used: MCP servers, custom agents and powers.
