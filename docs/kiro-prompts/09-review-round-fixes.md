# Task 09: fixes from the external review round (Dec 1, 2026)

Branch: create `claude/09-review-fixes` from `main` (check `git log --oneline -1` first). Supervised mode. No push, no deploy. Commit on the branch at the end.

Four external reviewers (Gemini, Grok, Perplexity, Codex/ChatGPT) scored the entry about 6.4/10 on average. The items below are the app-side fixes they asked for. Do not change rule-pack content, the engine, or the validation harness.

## A. Costume Contest: make the ghost visible (UI only)
1. `.card--ghost` in `src/ui/components/GhostView.module.css` already has a dashed outline and a soft glow. Add a slow "breathing" glow (box-shadow and outline opacity, 3 to 4 s ease-in-out, no flicker, no flashing, nothing faster than 1 cycle per 2 s).
2. When a ghost becomes a present item, fade the dashed outline to solid over about 300 ms.
3. Under `prefers-reduced-motion: reduce` there is no animation at all (static glow is fine).
4. Print stays plain: in the print stylesheet, ghost cards are white with a dashed black border and no glow.
5. Label text stays the primary signal. Never colour or glow alone.

## B. Appeal helper window wording
Replace `windowLine` in `src/ui/i18n/en.ts` with:
`Example window: {days} days counted from the decision-letter date you entered ends on {date}. Confirm your deadline using your notice and current program instructions.`
Replace it in `src/ui/i18n/uk.ts` with:
`Приклад строку: {days} днів від дати листа з рішенням, яку ви ввели, закінчується {date}. Перевірте свій строк за вашим повідомленням і чинними інструкціями програми.`
(Ukrainian not yet reviewed by a native speaker; keep that note in README.)
Update the tests that assert the old sentence: `src/ui/__tests__/strings.test.ts`, `src/ui/__tests__/AppealHelper.test.tsx`, `src/report/__tests__/realRender.test.tsx`.

## C. Sample story labelling
Near the Missing card when the sample story is loaded, show one short line (EN and UK): `Sample: a fictional homeowner case. Missing means this example checklist still asks for it, not a ruling.` Add strings to both i18n files; the forbidden-wording test must pass.

## D. Needs your eye after Confirm
Today, if a person presses Confirm without checking a scanned field, the document card shows "Needs your eye" and there is no way to check it later. Add a "Mark as checked" button for each unchecked field on the document card in the Documents list. Add a short secondary line under the badge: `Check this value against the page.` (EN and UK). Add a UI test for the new button.

## E. Subject fallback (small)
When no subject is extracted, the subject falls back to the file name. Keep the fallback, but show it as `Subject not found (file name shown)` with the Needs your eye badge, so a file name is never mistaken for a subject. Unit test it.

## F. Gates and report (paste real output)
- `npx tsc --noEmit`, `npx vitest run --maxWorkers=4`, `npm run build`, `npm run smoke:browser`. Report exact counts.
- Add a short Task 09 entry to `docs/KIRO_USE.md`. Hooks wording stays as is (defined, run by hand, not seen firing on their own), unless you watch one fire on save in this session: then say exactly what fired and when.
- Report: what changed, test counts, `git log --oneline -5`, `git status --short`.
