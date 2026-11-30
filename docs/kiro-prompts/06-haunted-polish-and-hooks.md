# Task 06: haunted polish (Costume Contest), real Kiro hooks, README fixes

Context: Kiroween Costume Contest asks for a polished, unforgettable, haunting UI where the spooky elements enhance the function. Judges also look at hooks, specs, steering. Our app is functional but visually plain. Do NOT change engine behaviour or any rule text. Keep every existing test green; do not weaken or delete any test or guard (contrast, 44px targets, forbidden wording, reduced motion).

## A. Haunted theme (UI only, function-first)
1. Dark "midnight" theme as the default look (deep navy/ink background, soft off-white text). Contrast must pass the existing contrast guard (WCAG AA, normal text 4.5:1).
2. A restrained ghost motif that carries meaning, not decoration:
   - Missing/stale/conflict items are the "ghost" outlines: faint glowing dashed outline plus a small original inline-SVG ghost glyph (no trademarked characters). Label text stays the primary signal (never colour or glow alone).
   - When the user adds the missing proof, that outline "solidifies" (short fade to solid). Needs-your-eye items get a steady lantern marker (no flicker).
   - Header: a small original ghost mark next to "Evidence Ghost"; the sample story gets one plain-spoken haunted framing line.
3. Motion: subtle fades/floats only (<= 300 ms, no looping flicker, no flashing). Everything stops under prefers-reduced-motion: reduce.
4. Copy stays plain and calm. No jokes about disasters or war. No spooky wording in rule text, report text or the appeal helper.
5. Any new visible string goes in en.ts and uk.ts; forbidden-wording guard must pass for both.
6. Print stylesheet stays light and legible.
7. Tests: contrast guard covers new colours; reduced-motion test; ghost glyph is aria-hidden when decorative or has a text label when meaningful; extend the smoke script if needed.

## B. Real Kiro hooks (only create what actually works)
Create under .kiro/hooks/ through the Kiro Hooks UI so the format is right, at least:
1. rule-pack-validate: on save of src/rulepacks/*.json or schema JSON, run the rule-pack schema tests and report failures.
2. forbidden-wording: on save of src/ui/i18n/*.ts and rule-pack JSON, run the forbidden-wording test and report any hit.
Run each hook once to prove it fires. Record in docs/KIRO_USE.md exactly what the hooks do and one real trigger result. Do not claim MCP, custom agents or powers.

## C. README and metadata fixes
1. README (~line 30): replace "764 passed at time of writing" with the real number from `npx vitest run`.
2. Make README, docs/VALIDATION.md and docs/KIRO_USE.md agree on every number. List the hooks in the Kiro-use section.
3. Fix typos you find; report each change.

## D. Gates (paste real output)
npx tsc --noEmit, npx vitest run, npm run build, npm run smoke:browser. Work on branch claude/06-haunted-polish with small commits. Do not push to main; do not deploy. Report files changed, test counts, smoke result, and before/after screenshots in docs/screens/ (synthetic data only).

## E. Review findings to fix (from independent proofreading; apply, test, report each)
1. FEMA pack rule fema-02: remove the `contradicts` link between proof of occupancy and proof of ownership (a normal file has both; the source does not say they conflict). Update tests/fixtures that assert the old conflict; say what you changed. Add a `lastVerified` ONLY if you can actually read the source; otherwise leave it absent and keep the README note.
2. en.ts/uk.ts: `expiryDateLabel` "Expires:" -> "Window ends:" (uk "Строк до:"); `readinessPanel.readyMessage` -> "All required items in this rule pack are present. This is not a decision." (uk: "Усі обов'язкові пункти цього набору правил є. Це не рішення."); `story.stepUpload` "Upload:" -> "Add:" (uk "Додавання:"). Forbidden-wording guard must stay green.
3. rd4u-a3-1.json (uk): rd4u-03 "(необов'язково)" -> "(якщо ремонт виконано)"; notChecked #4 first word "Нічого" -> "Будь-чого"; rd4u-01 repeated "правовстановлюючий документ" -> "документи на право власності". Mark all uk edits "needs native review" in docs.
4. fema-individual-assistance.json: US spellings "license", "authorization".
5. docs/landing-draft/index.html: remove "hooks" unless section B hooks exist and work; update stale statements (built, live URL, EN+UK UI, packs FEMA and RD4U) or mark the file "superseded draft".
6. README: say plainly which tool wrote which code (Kiro agent wrote the app; later rounds by Kiro agent, plus Claude commits disclosed), and that `/docs` does not hold the research notes (or add them). docs/KIRO_USE.md: mention prompts 05/05b/06; cite the real files for the "feature-pipeline" claim or drop the claim. docs/VALIDATION.md: fix the "Flagged vs not read" wording so table and text agree. docs/samples/README.md: "real public material", not "nothing is invented".
7. index.html: add a `<meta name="description">`, Open Graph title/description, and a `<noscript>` line explaining the app needs JavaScript; no external hosts.
