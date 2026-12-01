# Ukrainian text that needs native review

No native Ukrainian speaker has reviewed the Ukrainian text in this app. The strings below were written or changed by an AI assistant (Task 05, 05b and 06) and should be read by a native speaker before anyone relies on them. Everything in `src/ui/i18n/uk.ts` and the Ukrainian halves of the rule packs is machine-assisted, and the list is only the most recent changes.

## Task 06 edits

| Where | Before | After |
|---|---|---|
| `uk.ts` `ghostView.expiryDateLabel` | Дійсний до: | Строк до: |
| `uk.ts` `readinessPanel.readyMessage` | Ця справа відповідає всім вимогам. | Усі обов'язкові пункти цього набору правил є. Це не рішення. |
| `uk.ts` `story.stepUpload` | Завантаження: додано документів прикладу: {n}. | Додавання: додано документів прикладу: {n}. |
| `rd4u-a3-1.json` rd4u-03 (uk) | Докази ремонту (необов'язково) | Докази ремонту (якщо ремонт виконано) |
| `rd4u-a3-1.json` notChecked #4 (uk) | Нічого у самій формі заяви та строків її подання. | Будь-чого у самій формі заяви та строків її подання. (the first word was changed as asked; the sentence reads oddly and needs a native speaker) |
| `rd4u-a3-1.json` rd4u-01 (uk) | …запис у Держреєстрі прав, правовстановлюючий документ, рішення суду… | …запис у Держреєстрі прав, документи на право власності, рішення суду… |

## Task 08 additions (new Ukrainian strings, none reviewed)

| Where | Text |
|---|---|
| `uk.ts` `capture.unverified` (was "не перевірено") | Потрібна ваша перевірка |
| `uk.ts` `capture.markChecked` | Позначити як перевірене: {field} |
| `uk.ts` `capture.scanIncompleteNote` | У цьому скані могла бути пропущена частина сторінки. Перевірте, чи нічого не бракує, або зробіть фото ще раз за рівного освітлення. |
| `uk.ts` `report.typeNotChecked` | тип не перевірено |

## Task 10 additions (new Ukrainian strings, none reviewed)

`capture.couldNotRead`, `capture.sourceFrom` ("Зі скану:"), `capture.sourceNotLocated` ("Джерело не знайдено"), `capture.dateNotReadHint`, `capture.dateNotRead`, `capture.datesDisagree`, `capture.useDate`, `capture.pageAdded` ("Сторінку {n} додано"), `capture.pageCountOne`, `capture.pageCountMany` ("Сторінок: {n}"), `report.documentLineNoDate`, `report.couldNotRead`, `report.unreadableNote`.

## Task 11 additions (new Ukrainian strings, none reviewed)
`capture.readingNow`, `capture.retake`, `capture.eyeCardHeading` ("Потрібна ваша перевірка: торкніться рядка, щоб виправити"), `capture.eyeFromScan`, `capture.eyeLowConfidence`, `capture.eyeNotRead`, `capture.eyeTwoDates`, `capture.eyeFromPhotoData`, `capture.originScan`, `capture.originScanLow`, `capture.originFile`, `capture.originTyped` ("Ви вказали це самі"), `capture.originPhoto`, both `scanAccuracy` lines (long; the machine-made sentence needs a native reader most), `report.exportSummary`, `report.exportSummaryHint`, `report.notAdvice` ("Цей звіт не є порадою щодо вашої справи чи ваших прав."). Also the made-up example pack in `docs/rule-pack-example/`.
## Earlier edits (Task 05, 05b)

Necessity headings and "applies when" lines, the "what this pack does not check" lists, "Потрібна ваша перевірка" (needs your eye), the "found but not checked" summary sentence, "Також додано (цей набір правил не вимагає)", and the offline and sample-story strings.

## What review should check

- Plain, calm wording; no sense of a decision, approval or promise.
- Terms for the legal documents in `rd4u-a3-1.json` against how Ukrainian registers name them.
- Sentence forms that the machine produced and a person would not say.
