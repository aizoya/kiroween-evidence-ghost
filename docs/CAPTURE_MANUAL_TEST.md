# Capture and scan: manual phone test

Run this on a real phone before you rely on photo capture. Unit tests mock the camera, and the browser smoke test uses Chrome's fake camera, so none of them can tell you how a real iPhone or Android phone behaves.

**What is already automated** (run these first; they should pass):

| Command | What it proves |
|---|---|
| `npx vitest run` | File checks, EXIF, page tray, camera logic with a fake `getUserMedia`, OCR on a rasterized page of a real FEMA PDF, scanned-PDF fallback, the UI with mocked OCR |
| `npm run build && npm run smoke:browser` | In desktop Chrome at 375 px: OCR runs from the app's own files with every other host blocked, a scanned PDF is read, a text-layer PDF skips OCR, controls are at least 44 px, no sideways scroll, a fake camera opens and its tracks stop on Done |

**What only a person can check:** a real phone camera, iPhone Safari and Android Chrome behaviour, HEIC, the phone's file picker, real photo quality, speed, and screen readers.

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
- Offline installs. There is no service worker, so the app and its OCR files must be fetched once.
