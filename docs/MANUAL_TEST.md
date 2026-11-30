# Manual test: capture, scan, report and save

Run this on a real phone and on a real printer or PDF viewer before you rely on photo capture, the report, saved work or the appeal sheet. Unit tests mock the camera, and the browser smoke test uses desktop Chrome with a fake camera and Chrome's own PDF output, so none of them can tell you how a real iPhone, a real Android phone or a real printer behaves.

**What is already automated** (run these first; they should pass):

| Command | What it proves |
|---|---|
| `npx vitest run` | File checks, EXIF, page tray, camera logic with a fake `getUserMedia`, OCR on a rasterized page of a real FEMA PDF, scanned-PDF fallback, the UI with mocked OCR |
| `npm run build && npm run smoke:browser` | In desktop Chrome at 375 px: OCR runs from the app's own files with every other host blocked, a scanned PDF is read, a text-layer PDF skips OCR, controls are at least 44 px, no sideways scroll, a fake camera opens and its tracks stop on Done. Also: work is saved on the device as text and restored after a reload, the report and the appeal sheet print as black-on-white (7:1 or better) with every screen control hidden, Chrome's PDF of each holds the right text, export writes a valid file, and "delete everything" leaves no saved key. Also: the built app installs its service worker, says "Ready to work offline", and with the local server stopped still opens, makes a report and reads a scan with OCR; the sample story runs from the keyboard alone (Tab and Enter) through check, report, appeal sheet and export, and the printed report, the printed sheet and the exported file all carry the sample label |

`npx vitest run` also covers the report model, the appeal sheet, export and import (with round-trip and bad-file property tests), save and delete logic, the deadline helper, headings, labels, focus order and stylesheet contrast, using the two real FEMA PDFs in `docs/samples/`.

**What only a person can check:** a real phone camera, iPhone Safari and Android Chrome behaviour, HEIC, the phone's file picker, real photo quality, speed, screen readers, how saved work behaves on a phone over days, the phone's own print and "Save as PDF" screens, and a real printer.

## Before you start

**1. Use public documents only.** Do not photograph anything with real personal data. Good test material:

- `docs/samples/fema_8_tips_appealing_decision.pdf`: open it on a laptop screen, or print page 1. This is the page the automated OCR tests use.
- `src/capture/__tests__/fixtures/fema_8_tips_page1_scanned.pdf`: a scanned-style PDF with no text layer. Copy it to the phone (AirDrop, USB, or cloud drive).
- `docs/samples/commons_bright_lights_ceiling.jpg`: a CC0 photo with a photo date (2024-09-20) and no GPS.
- Any ordinary photo of a plain object, for the photo-date test.

**2. Serve the app so the phone can open it. The camera needs a secure page** (`https://`, or `http://localhost`). A plain `http://192.168.x.x` address is not secure: the camera is not offered, and the app should show the fallback line (that is test C4). Options:

| Option | How | Camera works? |
|---|---|---|
| Android over USB | Build, run `npm run preview`, open `chrome://inspect/#devices` on the desktop, tick "Port forwarding" for the preview port to `localhost:<port>`, then open `http://localhost:<port>` on the phone | Yes |
| Any HTTPS static host | Upload the `dist/` folder to a host you control. The app uploads nothing; the host only serves files | Yes |
| Same Wi-Fi, plain HTTP | `npx vite preview --host 0.0.0.0` (opens the preview to your network; stop it afterwards) and open `http://<your-computer-ip>:4173` | No (use for C4) |

**3. Record the device** in the results table at the end.

## Tests

Mark each cell **P** (pass), **F** (fail, add a note), or **N/A**. "Expected" is what must happen.

### Camera

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| C1 | Open the app. Tap **Take photo**. Allow the camera. | The live view shows the rear camera. **Capture page** becomes tappable. | | |
| C2 | Tap **Capture page** twice, pointing at two different things. | The page tray shows "Pages (2)", with two thumbnails. The camera stays open. | | |
| C3 | Tap **Done**. | The camera view closes. The camera indicator (iPhone: orange dot, Android: green dot) goes off within a second. The two pages stay. | | |
| C4 | Open the app over plain `http://<ip>` (insecure) and tap **Take photo**. | One line says no camera is available, with a **Choose or take a photo** button. Nothing crashes. | | |
| C5 | Reload. Tap **Take photo** and **Deny** the permission. | One line says the camera is blocked and how to allow it, plus **Choose or take a photo**. | | |
| C6 | After C5, tap **Choose or take a photo**. | The phone offers its camera or library. A photo you take or pick appears in the tray. | | |
| C7 | Switch to another app while the camera is open, then come back. | The camera still works, or the fallback line appears. No frozen black screen with no way out. | | |

### Photos and HEIC

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| P1 | Tap **Choose file** and pick a JPEG from the photo library. | A thumbnail appears in the tray. | | |
| P2 | Take a photo holding the phone sideways (landscape) and add it. | The thumbnail is the right way up (the photo's orientation is applied). | | |
| P3 | Use rotate left, rotate right, move earlier, move later and delete on a page. | Each does what its label says. Each button is easy to hit with a thumb (no mis-taps on a neighbour). | | |
| P4 | iPhone with camera format **High Efficiency**: pick a recent photo. | Either Safari converts it to JPEG and it is added, **or** the message "Share as JPEG from your Photos app, or choose Most Compatible in camera settings." appears. Write down which. | | N/A |
| P5 | Settings, Camera, Formats, **Most Compatible**. Take a new photo and add it. | It is added. | | N/A |
| P6 | Pick a file over 25 MB (a long video works). | "…is larger than 25 MB. Choose a smaller file." | | |
| P7 | Pick a file that is not a photo or PDF (a contact card, a zip). | "…is not a file type we can read." | | |
| P8 | Add the photo `commons_bright_lights_ceiling.jpg`, read its text, press **Use this text**. | A button offers "Use photo date 2024-09-20 (from photo data, unverified)". Pressing it fills the date and shows the tags "unverified" and "from photo data". No place or GPS information appears anywhere. | | |

### Reading text (OCR)

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| O1 | Photograph page 1 of the FEMA fact sheet on a screen or on paper, in good light. Tap **Read text from pages**. | A progress bar with "Reading page 1 of 1" and a **Cancel** button. Then an editable text box with the line "Scanned text can contain mistakes. Check dates and names." The text includes "appeal" and "deadline". Note how many seconds it took: ____ | | |
| O2 | Start a scan of 3 pages and tap **Cancel** in the middle. | The scan stops within a couple of seconds. The message says it was cancelled and nothing was added. The pages are still in the tray. | | |
| O3 | Photograph the same page in dim light or slightly blurred. | A note says the scan was hard to read. After **Use this text**, the date and subject carry the tag "unverified" and a low-quality note. | | |
| O4 | Edit a word in the text box, then **Use this text**. | The classification uses your edited text. | | |
| O5 | Take 3 photos of 3 pages. Reorder them, then read the text. | The text follows the tray order. | | |
| O6 | Choose `fema_8_tips_page1_scanned.pdf` (scanned PDF). | OCR starts on its own, the text box shows the page text including "appeal". | | |
| O7 | Choose the real `fema_8_tips_appealing_decision.pdf`. | No OCR progress. The type and date fields appear straight away, with the general guidance notice. | | |
| O8 | Scan a page once so OCR files are loaded. Turn on airplane mode. Scan again. | The second scan works. (The first scan needs the connection to the app's own server: the OCR files are downloaded then, about 6 MB. There is no offline install yet.) | | |
| O9 | Switch the app to Ukrainian. Check the **Scan language** box. | It says Українська. Change it to English and back. Scanning a printed Ukrainian page returns Ukrainian text with some mistakes. | | |
| O10 | Add 10 photos from the library and read them all. | Progress moves page by page. The page does not reload or crash. Note the time: ____ | | |

### Access and comfort

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| A1 | Hold the phone in portrait (about 375 px wide). Scroll the whole page. | No sideways scrolling anywhere. Nothing is cut off. | | |
| A2 | Rotate to landscape and back. | The layout adapts. No lost state. | | |
| A3 | Turn on VoiceOver (iPhone) or TalkBack (Android). Move through the tray. | Each button is read with its page number, for example "Rotate page 2 right". The progress bar is announced. | | |
| A4 | Attach a keyboard (or use a laptop). Tab through the capture area. | Every control gets a clearly visible focus ring, in a sensible order. **Enter** or **Space** on the drop zone opens the file picker. | | |
| A5 | Turn on **Reduce Motion** (iPhone) or **Remove animations** (Android), then rotate a page and run a scan. | The thumbnail turns and the progress bar fills without animation. | | |

### Save and resume on this device

Use public documents only, as above. After each step, note what you see.

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| S1 | Open the app for the first time. | The page says "Saved on this device only". Nothing is saved yet. | | |
| S2 | Add a document (for example the FEMA fact sheet PDF) and confirm it. Close the tab. Open the app again. | The document is back, and the page says "Your saved work was restored." | | |
| S3 | Change something (delete the document). | The "restored" line goes away. Close and reopen: the document is still gone. | | |
| S4 | Add a document, then send the browser to the background, swipe the app away, and reopen it after a few minutes. | Your work is still there. (This is the "phone closed" case.) | | |
| S5 | Untick **Save my work on this device**. | The line changes to "Not saved. Closing this page loses your work. Use Export to keep a copy." Close and reopen: nothing is restored, and the box is still unticked. | | |
| S6 | Tick the box again and add a document. | The line says it is saved. Close and reopen: restored. | | |
| S7 | Open the app in a private or incognito tab and add a document. | Either it saves, or the page says this browser could not save your work and points to Export. It must not stay silent. | | |
| S8 | Look in the browser's site settings for this site (storage). | Only text is stored. No photos or scans. | | |
| S9 | **Safari only:** leave the app unused for about a week, then open it. | Write down whether your saved work survived. Safari can clear site data after a period without a visit; that is why Export exists. | | N/A |

### Delete everything on this device

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| X1 | Add a document and a photo page. Tap **Delete everything on this device**. | A question appears: "Delete everything on this device? This cannot be undone. Files you exported are not touched." The button **Keep my work** has focus. | | |
| X2 | Tap **Keep my work**. | Nothing changes, and focus goes back to the Delete button. | | |
| X3 | Tap Delete again, then **Yes, delete everything**. | The documents, the photo tray and any scanned text are gone. A line says everything was deleted. | | |
| X4 | Reload the page. | Nothing is restored. | | |
| X5 | Check that a file you exported earlier is still in your Files or Downloads. | It is untouched. | | |

### Export and import

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| E1 | Add a document and tap **Export file**. | A file named `evidence-ghost-YYYY-MM-DD.json` is saved or offered for saving. Open it in a text viewer: it is readable text listing the documents and dates, and the results. | | |
| E2 | Tap **Delete everything**, then **Import file** and choose that file. | The documents come back. The page says the status was worked out again. | | |
| E3 | With a document on screen, import the same file. | The page asks before replacing. **Keep my work** leaves things as they were. | | |
| E4 | Import a file that is not an Evidence Ghost file (a photo, a PDF). | A plain message says what is wrong and ends with "Nothing was changed." | | |
| E5 | Open the exported file in a text editor, change a date to `2024-02-30`, save, and import it. | The message names the field (`claimFile.evidence[0].date`) and says nothing was changed. | | |
| E6 | Edit the exported file so `"ready"` says `true`, and import it. | The page still shows the real status, worked out from the documents. | | |

### Report and printing

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| R1 | Tap **Report**. | The report opens and focus is on its title, "Evidence readiness report". | | |
| R2 | Read the top of the report. | It names the rule pack and its version, says "Example rules, not official.", and shows today's date. | | |
| R3 | Read the list of requirements. | Each has a status in words (Document found, Missing, Past its window, Conflict), the documents behind it with their pages, and a public source link. | | |
| R4 | Add a document that has no date in it and look at the report. | It says "date not checked". It does not present today's date as the document's date. | | |
| R5 | Add the FEMA fact sheet as a document and look at the report. | It is marked "general guidance, not a case document". | | |
| R6 | Read the whole report for any promise about the result of a claim. | There is none. It lists documents and dates only. | | |
| R7 | Tap **Print / Save as PDF**. | The phone's print screen opens. Choose "Save as PDF". The preview shows only the report: no buttons, no menu bar, no save line. | | |
| R8 | Open the saved PDF. | Black text on white. Status is readable without colour. Links show their address as text. Requirements are not split across pages in the middle of a box. | | |
| R9 | Print it on paper if you can, in black and white. | Everything is readable. | | |
| R10 | Switch to Ukrainian and open the report. | The labels and the pack's descriptions are Ukrainian. Document names stay as they are. | | |

### Appeal page-ID helper

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| H1 | Tap **Appeal helper**. | Focus is on the page title. The page says it is a helper, not an official form. | | |
| H2 | Type an application number and a disaster number (made-up values such as `TEST-APP-0001`). | The fields are labelled. A line explains the numbers are only checked loosely. | | |
| H3 | Type `TEST#1` as a number. | A warning says it does not look like a usual number. It can still be used. | | |
| H4 | Set **Pages in your appeal** to 3. | The sheet shows "Application no. …, Disaster no. …, page 1 of 3", page 2 of 3, page 3 of 3. | | |
| H5 | Leave the numbers empty. | The sheet prints blanks (`________`) to fill in by hand. | | |
| H6 | Read the checklist on the cover. | One line per requirement, ticked with the file name where a document was found. | | |
| H7 | Tap **Print the sheet** and save as PDF. | Only the sheet prints: the form fields and buttons are not in the PDF. Page 1 is the cover with the checklist. The stamps start on a new page. | | |
| H8 | Switch to Ukrainian. | Each English stamp has a Ukrainian line under it. The English stays. | | |

### Appeal window

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| D1 | Open the Appeal helper with the FEMA pack. Enter the decision letter date `2026-01-01`. | The page says the 60-day window in this rule pack ends on 2026-03-02 and "Check your letter: the date on it controls." The same sentence is on the printed cover. | | |
| D2 | Add a document typed as the decision letter. | A button offers "Use the date from my decision letter document (date)". Nothing is filled in until you press it. | | |
| D3 | Enter a date long ago. | The page says the date is already past by this device's calendar and to check your letter. | | |
| D4 | Switch the rule pack to the Register of Damage pack. | There is no decision letter date field and no window. (That pack has no dated window.) | | |

### Sample story
Serve the built app (`npm run build`, then `npm run preview`, or any static server over `dist/`). Nothing real is needed: the sample is invented, plus one public FEMA fact sheet.

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| T1 | Tap **Try the sample story**. | Four documents are added. Three file names start with `SAMPLE - ` and are invented; the fourth is the public fact sheet, also prefixed. A dashed box says "Sample story: the case is invented." The save line says nothing from the sample is saved. | | |
| T2 | Tap **See the check**, then **Open the report**. | The report opens with "Sample story: invented example, not a real case." under the heading. Some requirements are found, some are missing. | | |
| T3 | Tap **Open the appeal sheet**. | The numbers are `SAMPLE-0001` and `SAMPLE-DR-0001`. The sheet carries the sample label and a stamp for each page. | | |
| T4 | Tap **Export the sample file**. Open the file in a text viewer. | The file name contains `sample`. The file has `"sample": true` and every source starts with `SAMPLE - `. | | |
| T5 | Close the tab and open the app again. | Nothing from the sample was kept. If you had saved work before, it is back. | | |
| T6 | Add one of your own test documents first, then tap **Try the sample story**. | The app asks before replacing. After you tap **Remove the sample**, your document is back. | | |

### Offline

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| N1 | Open the app over https (or localhost) while online and wait. | The line near the top changes from "Offline use not ready yet" to "Ready to work offline". If it never changes, note the browser and whether it was a private window. | | |
| N2 | Turn on airplane mode. Close the tab. Open the app again from the address bar or the home-screen icon. | The app opens. | | |
| N3 | Offline, add the scanned PDF (`fema_8_tips_page1_scanned.pdf`). | Text is read with OCR and the review box fills in. | | |
| N4 | Offline, make a report and open the print screen. | The report appears. The phone's own print or "Save as PDF" works. | | |
| N5 | Use "Add to Home Screen" (iPhone) or "Install app" (Android). Open the icon. | The app opens in its own window with the ghost icon, and the offline line still says ready. | | |

### Keyboard and screen reader
Use a laptop with the keyboard only, then repeat with VoiceOver (Mac or iPhone) or TalkBack.

| ID | Steps | Expected | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| K1 | Tab from the top of the page to **Try the sample story** and press Enter. | Focus is visible at every stop and moves top to bottom. | | |
| K2 | Press Enter on **Open the report**. | Focus lands on the report heading. A screen reader reads the heading, then one sentence with the totals. | | |
| K3 | Press **Delete everything on this device**, then Escape. | The confirm step closes and focus is back on the Delete button. | | |
| K4 | Press **Take photo**, then Escape. | The camera view closes, the camera light goes off, focus is back on Take photo. | | |
| K5 | Switch the device to "reduce motion", reload. | The ghost no longer fades. | | |
| K6 | Type in the appeal fields with a screen reader on. | It reads the fields you type in. It does not read out the report summary on every key. | | |

## Results

| Field | iPhone | Android |
|---|---|---|
| Device model | | |
| OS version | | |
| Browser and version | Safari | Chrome |
| App served from | | |
| Date tested | | |
| Tester | | |
| Tests passed / failed | | |
| Scan speed for O1 | | |

**Failures and notes:**

## What this test cannot cover

- Cameras on phones you did not test. Camera behaviour differs between makers.
- Real accuracy on your own documents. OCR quality depends on light, focus and print. The bundled models are the small, fast ones.
- Offline on a real phone and "Add to Home Screen". The automated test proves it in desktop Chrome only. Tests N1 to N5 above are the phone check, and the results tables are empty.
- Real screen readers. Automated tests check names, focus order and live regions, not what VoiceOver or TalkBack say.
- Dark mode. The app has no dark colour scheme (see README).
- Whether a deadline is legally right. The window comes from the rule pack and the date you enter. It is a reminder to read your letter, not a ruling on any date.
- Whether a rule pack matches the current official rules. The packs are examples with cited public sources; check the sources.
- How long a browser keeps saved work. Export is the backup.
