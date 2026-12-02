# Demo video script: Evidence Ghost (target about 2:30, hard limit under 3:00)

Version 2, Dec 1, after four external reviews. Changes from v1: opens on the ghost outline, completes the ghost's signature change (Missing, then Needs your eye, then Present) with an invented ownership record, shows the page stamps instead of claiming them, replaces the Kiro folder tour with one real review-and-fix, drops unsupported "most people" claims, and narrates only what is on screen.

## How it is produced (no live recording needed)
- **Screens:** captured from the live app (https://ghost.aizoya.com, build `2f9064f`) in a 500 px wide browser, using only the built-in sample and one invented document (`ownership-tax-receipt-INVENTED.jpg`, marked "SAMPLE - INVENTED DOCUMENT" on its face). No real claimant data.
- **Kiro evidence:** rendered from the repository's own files (`.kiro/specs/engine/tasks.md`, `.kiro/steering/product.md`, `.agents/tasks/features/review.md`, commit `3ca3fc4`), each labelled with its path.
- **Narration:** an AI voice-over (ElevenLabs text to speech) over the app screens, one clip per scene. The end card says the narration is an AI voice.
- **Assembly:** ffmpeg, 1920x1080, captions burned in.
- Upload to YouTube as **Public** only after Franklyn's yes.

## Clip A (about 0:00 to 0:50): the ghost
| On screen | Narration |
|---|---|
| App header with the ghost mark, then the sample's claim view: proof of ownership as a dashed ghost marked MISSING. | "Evidence Ghost shows what a disaster claim file is still missing, before it goes in. Missing items appear as dashed ghost outlines. This is the built-in sample: a fictional homeowner case, plus one real public FEMA fact sheet. The ghost here is proof of ownership, which this example checklist asks for." |
| The invented tax receipt is added; the scanned text appears. | "So I add an invented property tax receipt. Its text is read right here in the browser. Nothing is uploaded." |
| Type and date marked "Needs your eye"; then the card shows "Needs your eye". | "Every value read from a scan says Needs your eye until a person checks it, because scans can be read wrong." |
| After the person marks type and date as checked: the card turns solid. | "I check the type and the date, and the ghost becomes a present item." |

## Clip B (about 0:50 to 1:45): the report and the second program
| On screen | Narration |
|---|---|
| Report: "Example rules, not official", each requirement with its public source. | "The report names the public source for each rule." |
| Report end: "What this pack does not check". | "It also lists what the pack does not check: whether a document is genuine, whether it names you, and whether your date is right. It never decides eligibility." |
| Appeal sheet: page stamps "page 1 of 7" to "page 7 of 7". | "The appeal helper makes a page-ID sheet, with one stamp line for each page you send, and an example window counted from the decision-letter date you enter. Your notice controls the deadline." |
| Ukrainian interface, Register of Damage pack, ghost outline. | "Switch to Ukrainian and to Ukraine's Register of Damage: the same engine, a second rule pack, a second language." |
| Header line "Ready to work offline". | "After one online visit, the app says Ready to work offline once its files are stored on the device." |

## Clip C (about 1:45 to 2:35): how Kiro built it
| On screen | Narration |
|---|---|
| `.kiro/specs/engine/tasks.md` excerpt. | "Kiro's agent built the app from specs. The engine spec has ten tasks, and Kiro implemented them in order." |
| `.kiro/steering/product.md` excerpt. | "Steering keeps it on its rules: a cited public source for every rule, and never a claim that anyone qualifies." |
| `review.md` finding F1, then commit `3ca3fc4`. | "Kiro's feature-pipeline workflow built the intake and interface. Its review loop flagged a hard-coded English label, and its code loop fixed it in both languages." |
| Hooks and disclosure card. | "Two agent hooks are defined. We ran them by hand, and we don't claim they fire on their own. A few late commits were written by Claude, and the README lists each one." |
| End card: ghost.aizoya.com, the repo, "Example rules, not official", "Narration: AI voice (ElevenLabs). Built with Kiro.". | "Evidence Ghost. See what's missing before it matters." |

## Rules this video must meet
Under 3 minutes, public on YouTube, shows the project running. Do not show or describe the Kiro hooks as firing automatically. Show only invented numbers.
