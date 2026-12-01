import { describe, it, expect } from 'vitest';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

type Tree = { [key: string]: string | Tree };
const leaves = (tree: Tree, prefix = ''): Array<[string, string]> =>
  Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? [[`${prefix}${k}`, v] as [string, string]] : leaves(v, `${prefix}${k}.`),
  );

/** Only the sections this feature adds. The rule pack's own wording is shown as written and is not scanned. */
const sections = ['nav', 'fileBar', 'report', 'appeal', 'offline', 'story', 'ghostView', 'readinessPanel', 'capture'] as const;
const written = (t: typeof en | typeof uk) =>
  sections.flatMap(s => leaves(t[s] as unknown as Tree, `${s}.`));

// What the app must never say on its own. A rule pack's disclaimer may say that the tool does NOT decide eligibility.
const FORBIDDEN_EN = [
  /eligib/i, /qualif/i, /approv/i, /\bdenied\b/i, /\bdenial\b/i, /entitle/i, /legal/i, /lawyer/i, /attorney/i,
  /guarantee/i, /you will (be )?(get|receive|win)/i, /will be accepted/i,
  // "official" may only appear as "not official" or "not an official ...".
  /(?<!not an )(?<!not )official/i,
  /FEMA (says|requires|will)/i, /affiliated|endorsed|on behalf of FEMA/i,
];
const FORBIDDEN_UK = [
  /схвал/i, /відмов/i, /юридичн/i, /адвокат/i, /гарант/i, /право на/i, /відповідає вимогам/i, /підтверд\w* право/i,
  /кваліфікув/i, /має право/i,
  // "офіційн..." may only appear after "не ".
  /(?<!не )офіційн/i,
];

describe('words the app writes itself', () => {
  it.each(written(en))('English %s has no eligibility, approval or legal wording', (key, value) => {
    for (const bad of FORBIDDEN_EN) expect(value, `${key} matched ${bad}`).not.toMatch(bad);
  });

  it.each(written(uk))('Ukrainian %s has no eligibility, approval or legal wording', (key, value) => {
    for (const bad of FORBIDDEN_UK) expect(value, `${key} matched ${bad}`).not.toMatch(bad);
  });

  it('the checks above can fail: they catch wording they are meant to catch', () => {
    expect('You are eligible for help').toMatch(FORBIDDEN_EN[0]);
    expect('Your claim was approved').toMatch(FORBIDDEN_EN[2]);
    expect('This is legal advice').toMatch(FORBIDDEN_EN[6]);
    expect('This is an official form').toMatch(FORBIDDEN_EN[FORBIDDEN_EN.length - 3]);
    expect('A helper, not an official form.').not.toMatch(FORBIDDEN_EN[FORBIDDEN_EN.length - 3]);
    expect('Це офіційна форма').toMatch(FORBIDDEN_UK[FORBIDDEN_UK.length - 1]);
    expect('Ваш запит схвалено').toMatch(FORBIDDEN_UK[0]);
  });
});

describe('required labels', () => {
  it('the report says the rules are examples and not official, in both languages', () => {
    expect(en.report.notOfficial).toBe('Example rules, not official.');
    expect(uk.report.notOfficial).toMatch(/не офіційні/);
  });

  it('the appeal sheet says it is a helper and not an official form, in both languages', () => {
    expect(en.appeal.helperNote).toBe('A helper, not an official form.');
    expect(en.appeal.intro).toMatch(/helper, not an official form/);
    expect(uk.appeal.helperNote).toMatch(/не офіційна форма/);
  });

  it('the deadline wording tells people to check their letter, in both languages', () => {
    expect(en.appeal.windowLine).toBe(
      'The {days}-day window in this rule pack ends on {date}. Check your letter: the date on it controls.',
    );
    expect(uk.appeal.windowLine).toMatch(/Перевірте свій лист/);
  });

  it('the number check says it is loose, in both languages', () => {
    expect(en.appeal.idHint).toMatch(/only check that this looks like a number or code/);
    expect(uk.appeal.idHint).toMatch(/лише перевіряємо/);
  });

  it('the save line says this device only, in both languages', () => {
    expect(en.fileBar.savedLine).toBe('Saved on this device only');
    expect(uk.fileBar.savedLine).toMatch(/лише на цьому пристрої/);
  });

  it('the deadline day count is not written into any UI string', () => {
    for (const [key, value] of [...written(en), ...written(uk)]) {
      if (key === 'appeal.windowLine') continue;
      expect(value, key).not.toMatch(/\b60\b/);
    }
    expect(en.appeal.windowLine).toContain('{days}');
    expect(uk.appeal.windowLine).toContain('{days}');
  });
});
