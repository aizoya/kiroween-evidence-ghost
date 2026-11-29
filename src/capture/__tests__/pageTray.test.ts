// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  addPage,
  removePage,
  movePage,
  rotatePage,
  firstExifDate,
  MAX_PAGES,
  type PageItem,
} from '../pageTray.js';

const page = (id: string, extra: Partial<PageItem> = {}): PageItem => ({
  id,
  name: `${id}.jpg`,
  blob: new Blob([id]),
  rotation: 0,
  exifDate: null,
  ...extra,
});
const ids = (pages: PageItem[]) => pages.map(p => p.id);

describe('page tray', () => {
  const a = page('a');
  const b = page('b');
  const c = page('c');

  it('adds pages at the end', () => {
    expect(ids(addPage([a, b], c))).toEqual(['a', 'b', 'c']);
  });

  it('stops adding at the page limit', () => {
    const full = Array.from({ length: MAX_PAGES }, (_, i) => page(`p${i}`));
    expect(addPage(full, page('extra'))).toHaveLength(MAX_PAGES);
    expect(ids(addPage(full, page('extra')))).not.toContain('extra');
  });

  it('removes exactly the chosen page', () => {
    expect(ids(removePage([a, b, c], 'b'))).toEqual(['a', 'c']);
    expect(ids(removePage([a, b, c], 'zzz'))).toEqual(['a', 'b', 'c']);
  });

  it('moves a page earlier or later and does nothing at the ends', () => {
    expect(ids(movePage([a, b, c], 'c', -1))).toEqual(['a', 'c', 'b']);
    expect(ids(movePage([a, b, c], 'a', 1))).toEqual(['b', 'a', 'c']);
    expect(ids(movePage([a, b, c], 'a', -1))).toEqual(['a', 'b', 'c']);
    expect(ids(movePage([a, b, c], 'c', 1))).toEqual(['a', 'b', 'c']);
    expect(ids(movePage([a, b, c], 'zzz', 1))).toEqual(['a', 'b', 'c']);
  });

  it('rotates one page a quarter turn at a time', () => {
    const turned = rotatePage([a, b], 'a', 'right');
    expect(turned.map(p => p.rotation)).toEqual([90, 0]);
    expect(rotatePage(turned, 'a', 'left').map(p => p.rotation)).toEqual([0, 0]);
    expect(rotatePage([a], 'a', 'left')[0].rotation).toBe(270);
    expect(rotatePage([page('x', { rotation: 270 })], 'x', 'right')[0].rotation).toBe(0);
  });

  it('does not change the input array or its pages', () => {
    const input = [a, b, c];
    movePage(input, 'a', 1);
    removePage(input, 'b');
    rotatePage(input, 'c', 'right');
    expect(ids(input)).toEqual(['a', 'b', 'c']);
    expect(c.rotation).toBe(0);
  });

  it('finds the first photo date in page order', () => {
    expect(firstExifDate([a, page('d', { exifDate: '2024-09-20' }), page('e', { exifDate: '2020-01-01' })])).toBe(
      '2024-09-20',
    );
    expect(firstExifDate([a, b])).toBeNull();
  });
});
