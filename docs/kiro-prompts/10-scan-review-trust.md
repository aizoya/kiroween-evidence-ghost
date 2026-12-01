# Task 10: make scan mistakes visible and correctable (do this AFTER Task 09 is committed; same branch `claude/09-real-docs`)

Source: an outside review (ChatGPT, 2026-12-01) and our own reading of Task 08. Time-box: about 2 hours. Do not push, merge or deploy.

## A. Show where the value came from
In the scan review (OcrReview / DocumentsPanel), show a cropped piece of the scanned image (or the recognised text line with a few words of context if the image box is not available) next to the date, type and subject that were read, so a person can compare at a glance. The crop stays on the device and is never saved. If the box for a value is unknown, say "Source not located" instead of faking a crop.

## B. "Could not read" is not "missing"
A scan that returned too little text, or whose date/subject could not be read, must be shown to the person and in the report as "Could not read this scan. Retake it or type the values", and must never be counted as "evidence not supplied" or make a requirement look absent because of a bad photo. Keep "no document added" for requirements where nothing was added. Add EN and UK strings, tests, and keep the forbidden-wording guard passing.

## C. Two readings disagree
When the original and the preprocessed reading give different dates, show both and ask the person to choose; do not silently pick one. If Task 09 did not add a second pass, add the minimum needed here for photos only, and keep it only if it does not slow a typical scan by more than a few seconds.

## D. Keep honest
Add the new behaviour to README Known limits and `docs/KIRO_USE.md` (Claude wrote this prompt, reviewed). Run tsc, vitest `--maxWorkers=4`, build, `npm run smoke:browser`. Do not loosen or delete any check. Final report: what ran, what failed, what is unverified.

## E. Findings from Franklyn's first real-phone test (iPhone Safari, 2026-12-01 7:22 PT, a real court document photographed in a shadow; do not copy any of its text into the repo)
1. **No feedback after taking a photo.** With the phone's sound on, nothing told him the photo was added; the new page appeared above the fold and he had to scroll up, so someone could keep shooting without knowing. Fix: when a photo or file is added, (a) scroll the page tray into view or show a sticky, high-contrast "Page N added" message near the Take photo button with a thumbnail, announced through the polite live region, (b) a short click/beep sound (unlock a WebAudio context on the Take photo tap; skip it if audio is blocked) and `navigator.vibrate` where it exists, (c) a visible page counter on the button area ("3 pages"). Add EN and UK strings and tests. Do not break reduced-motion or the forbidden-wording guard.
2. **Date defaulted to today.** The scan gave type "decision_letter" and date 2026-12-01 (today) when no date was read. Check where that date comes from. A date that was not read must never silently become today's date: leave it empty, flag it "Could not read the date, type it", and keep it from counting as a found, dated item. Add a regression test.
3. The text was read with many mistakes on a shadowed phone photo (some names garbled, city and numbers right). That is the weak area Task 09 measures; make sure the review screen from part A makes such errors easy to spot and fix.
