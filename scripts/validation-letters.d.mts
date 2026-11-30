export const LETTERS: Record<
  'en' | 'uk',
  { ocrLang: 'eng' | 'ukr'; lines: string[]; expected: { type: string | null; date: string; subject: string } }
>;
