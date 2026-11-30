import { describe, it, expect } from 'vitest';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else Object.assign(out, leaves(value, path));
  }
  return out;
}

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('English and Ukrainian strings', () => {
  const english = leaves(en as unknown as Tree);
  const ukrainian = leaves(uk as unknown as Tree);

  it('have exactly the same keys', () => {
    expect(Object.keys(ukrainian).sort()).toEqual(Object.keys(english).sort());
  });

  it('use the same {placeholders} in every string', () => {
    for (const key of Object.keys(english)) {
      expect(placeholders(ukrainian[key]), key).toEqual(placeholders(english[key]));
    }
  });

  it('have no empty strings', () => {
    for (const [key, value] of Object.entries({ ...english })) expect(value.trim(), `en ${key}`).not.toBe('');
    for (const [key, value] of Object.entries({ ...ukrainian })) expect(value.trim(), `uk ${key}`).not.toBe('');
  });

  it('has the new capture strings in both languages', () => {
    expect(Object.keys(english).filter(k => k.startsWith('capture.')).length).toBeGreaterThan(30);
    expect(Object.keys(ukrainian).filter(k => k.startsWith('capture.')).length).toBe(
      Object.keys(english).filter(k => k.startsWith('capture.')).length,
    );
  });

  it('gives the exact HEIC advice in English', () => {
    expect(en.capture.errHeic).toBe(
      'Share as JPEG from your Photos app, or choose Most Compatible in camera settings.',
    );
    expect(en.capture.reviewWarning).toBe('Scanned text can contain mistakes. Check dates and names.');
  });
});
