# Offline, accessibility and demo: requirements

Source: docs/kiro-prompts/04-offline-a11y-demo.md. Hard rules: no guard is loosened, rule packs stay "Example rules, not official", no eligibility or legal wording, no push, no new runtime dependency.

1. Offline install
   1.1 A hand-written service worker (no plugin) caches the app shell, tessdata, tesseract assets and the PDF worker. The cache name is versioned and old caches are removed on activate.
   1.2 A web app manifest provides name, short_name, icons, standalone display and theme/background colours that pass the contrast tests.
   1.3 The worker registers only in production builds.
   1.4 The UI says "Ready to work offline" only after the worker reports every required asset cached. Otherwise it says "Offline use not ready yet". Both in English and Ukrainian.
   1.5 The browser smoke test loads the app, waits for the ready status, stops the server, reloads, and proves a report is still produced. If this cannot be proven, README says so.
   1.6 README has an "Offline" section listing what works offline and what does not.
2. Accessibility
   2.1 Every control has an accessible name in both languages.
   2.2 Focus order equals reading order. Focus ring passes 3:1 contrast.
   2.3 Escape closes dialogs and returns focus to the control that opened them.
   2.4 The report summary is announced politely, not on every keystroke.
   2.5 prefers-reduced-motion and prefers-color-scheme are respected without breaking the contrast tests.
   2.6 Role-query tests and a smoke check cover keyboard-only completion of add sample, run check, open report, save, export.
3. Sample story
   3.1 A "Try the sample story" button loads an invented, labelled sample and walks upload, check, report, appeal page-ID sheet, export.
   3.2 The sample is labelled in the UI and in exported files. It is never autosaved.
   3.3 It is a scripted run in browser-smoke and has steps in docs/MANUAL_TEST.md.
4. Honest docs/KIRO_USE.md: what each tool wrote, how specs and steering were used, only hooks that exist.
5. Stretch: Spanish UI only if all guards can cover it.
