# Evidence Ghost: brief for an organisation thinking of using or adapting it

Evidence Ghost checks whether a set of documents is ready to send for a claim. It lists what is missing, what is too old, what conflicts, and what would make the file ready. It never says whether anyone is eligible or will be approved, and it is not advice about anyone's case or rights.

## What it does
- Reads documents on the device: PDFs (text layer), text files and phone photos (OCR in the browser, English, Ukrainian or Spanish models).
- Assigns each document a type, date and subject by plain keyword and date rules. The person can correct any of them; everything read from a photo is marked "Needs your eye" until they check it.
- Checks the file against a rule pack and shows a report, an appeal cover sheet and a readiness summary (JSON) that can be saved.
- Ships with two packs: FEMA Individual Assistance documents and the Register of Damage for Ukraine, category A3.1. Both are this project's reading of cited public pages, labelled "not official".

## Data boundaries
- No server. The app is static files; there is no account, no upload and no analytics.
- Documents and photos are read in the browser and not sent anywhere. Photos are never stored.
- Saved work (text only) stays in the browser's local storage on that device. The person can export it or clear it.
- The readiness summary holds the pack id, version and content hash and a status per rule. It holds no document text, file names or dates.
- After one online visit (about 11 MB) the app works offline.

## Licence
Apache License 2.0 (`LICENSE`). You can use, change and redistribute it, including commercially, under that licence's terms. The bundled samples are public FEMA and Register of Damage documents and one CC0 photo; each source and licence basis is in `docs/samples/README.md`. No licence statement was found for the Council of Europe forms, so they are kept for testing only.

## Adapting it to another program
A program's rules live in one JSON rule pack, not in code. `docs/RULE_PACKS.md` documents the fields and how to add a pack; `docs/rule-pack-example/` has a made-up example. Each rule carries its public source and the date someone last read it. Interface text is in `src/ui/i18n/en.ts` and `uk.ts`.

## Honest limits
- Rule packs can be wrong or out of date. Nobody at FEMA or the Register has reviewed them.
- OCR is checked on synthetic phone-like images of 18 real public pages on a desktop, not on real phone photos (`docs/VALIDATION.md`). The document type is the weakest field.
- Type assignment is keyword-based and can be wrong; the person must check it.
- The Ukrainian interface text has not been fully reviewed by a native speaker (`docs/UK_REVIEW.md`).
- Tested in jsdom and desktop Chrome. Not tested on real phones or with screen-reader users.
- Local storage can be cleared by the browser; export is the only backup.
