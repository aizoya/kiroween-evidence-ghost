// @vitest-environment node
/**
 * Task 11: the primary phone actions (Take photo, Choose file, the scan language, the header
 * language and rule-pack controls, and every control used to fix a field) are at least 48 px,
 * and the capture area is one column under 480 px. Read from the stylesheets; the real layout at
 * 375 px is checked by smoke run 1.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const SRC = resolve(__dirname, '../..');
const css = (f: string) => readFileSync(resolve(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (file: string, selector: string) => {
  const text = css(file);
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(text);
  if (!m) throw new Error(`${selector} not found in ${file}`);
  return m[1];
};
const px = (body: string, prop: string) => Number(new RegExp(`${prop}:\\s*(\\d+)px`).exec(body)?.[1] ?? 0);

describe('primary actions are at least 48 px', () => {
  const targets: Array<[string, string, Array<'min-height' | 'min-width'>]> = [
    ['ui/components/Capture.module.css', '.button', ['min-height', 'min-width']], // Take photo, Choose file, Read text, Use this text, Mark as checked
    ['ui/components/Capture.module.css', '.iconButton', ['min-height', 'min-width']], // page tray controls
    ['ui/components/Capture.module.css', '.langSelect', ['min-height']], // scan language
    ['ui/components/DocumentsPanel.module.css', '.button', ['min-height', 'min-width']], // Confirm, Cancel, Delete
    ['ui/App.module.css', '.headerControls select', ['min-height']], // rule pack
    ['ui/App.module.css', '.langButton', ['min-height', 'min-width']], // EN / УК
  ];
  for (const [file, selector, props] of targets) {
    it(`${file} ${selector}`, () => {
      const body = rule(file, selector);
      for (const p of props) expect(px(body, p), p).toBeGreaterThanOrEqual(48);
    });
  }
  it('the fields used to fix a value (type and date) are at least 48 px', () => {
    const text = css('ui/components/DocumentsPanel.module.css');
    const body = /\.pendingPanel select,\s*\.pendingPanel input\s*\{([^}]*)\}/.exec(text)![1];
    expect(px(body, 'min-height')).toBeGreaterThanOrEqual(48);
  });
});

describe('capture area is one column on a phone', () => {
  it('under 480 px the capture buttons take the full width and the language row stacks', () => {
    const text = css('ui/components/Capture.module.css');
    const media = /@media \(max-width: 479px\)\s*\{([\s\S]*?\n)\}/.exec(text)![1];
    expect(media).toMatch(/\.captureButtons > \.button\s*\{\s*flex: 1 1 100%/);
    expect(media).toMatch(/\.langRow\s*\{[^}]*flex-direction: column/);
  });
});
