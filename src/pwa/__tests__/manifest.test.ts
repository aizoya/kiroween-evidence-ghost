// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../..');
const manifest = JSON.parse(readFileSync(resolve(root, 'public/manifest.webmanifest'), 'utf8'));
const html = readFileSync(resolve(root, 'index.html'), 'utf8');

function rgb(hex: string): [number, number, number] {
  expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}
function lum([r, g, b]: [number, number, number]) {
  const f = (c: number) => ((c / 255) <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a: string, b: string) {
  const [hi, lo] = [lum(rgb(a)), lum(rgb(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('web app manifest', () => {
  it('has the required fields', () => {
    expect(manifest.name).toBe('Evidence Ghost');
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.display).toBe('standalone');
  });
  it('points at icons that exist, including a maskable one', () => {
    for (const icon of manifest.icons) expect(existsSync(resolve(root, 'public', icon.src)), icon.src).toBe(true);
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });
  it('colours pass 4.5:1 against the white text and icon drawn on them', () => {
    expect(ratio(manifest.theme_color, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    // background_color is the splash screen behind dark text (#212121 is the app text colour).
    expect(ratio(manifest.background_color, '#212121')).toBeGreaterThanOrEqual(4.5);
  });
  it('theme colour matches the page header and index.html', () => {
    expect(html).toContain(`content="${manifest.theme_color}"`);
    expect(html).toContain('rel="manifest"');
  });
});
