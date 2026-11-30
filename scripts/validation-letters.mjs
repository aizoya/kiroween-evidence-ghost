/**
 * The invented letters used to measure how the scanning path copes with poor images.
 * Everything here is made up for the test: "Sample Applicant" is not a real person, and the
 * numbers are not real. `expected` is what a person reading the letter would say, and
 * src/validation/__tests__/letters.test.ts checks that the app reads this exact text the same way.
 */
export const LETTERS = {
  en: {
    ocrLang: 'eng',
    lines: [
      'SAMPLE - invented for the demo. Not a real person, case or letter.',
      'Decision letter',
      'Re: Sample decision letter',
      'Name: Sample Applicant',
      'Date of decision: February 24, 2026',
      'This invented letter stands in for the letter a person',
      'would receive. It is used only to test scanning.',
    ],
    expected: { type: 'decision_letter', date: '2026-02-24', subject: 'Sample decision letter' },
  },
  uk: {
    ocrLang: 'ukr',
    lines: [
      'ЗРАЗОК - вигадано для демонстрації. Не справжня людина чи лист.',
      'Лист-рішення',
      'Тема: Зразок листа-рішення',
      'Заявник: Зразок Заявник',
      'Дата рішення: 24 лютого 2026',
      'Цей вигаданий лист лише імітує лист, який отримує людина.',
      'Його використано тільки для перевірки сканування.',
    ],
    // type is null: the FEMA pack's keywords are English only, so the app does not classify a
    // Ukrainian decision letter as one (it suggests proof_of_occupancy). The Ukrainian images
    // therefore measure the date and the subject only; the type limit is stated in VALIDATION.md.
    expected: { type: null, date: '2026-02-24', subject: 'Зразок листа-рішення' },
  },
};
