// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { addPage, removePage, movePage, rotatePage, MAX_PAGES, type PageItem } from '../pageTray.js';
import type { Rotation } from '../exif.js';

const rotations: Rotation[] = [0, 90, 180, 270];

const trayArb = fc
  .uniqueArray(fc.stringMatching(/^[a-z0-9]{1,6}$/), { minLength: 1, maxLength: 12 })
  .chain(names =>
    fc.tuple(...names.map(() => fc.constantFrom(...rotations))).map(rots =>
      names.map(
        (id, i): PageItem => ({
          id,
          name: `${id}.jpg`,
          blob: new Blob([id]),
          rotation: rots[i],
          exifDate: null,
        }),
      ),
    ),
  );

const ids = (pages: PageItem[]) => pages.map(p => p.id);

describe('page tray properties', () => {
  it('adding a page keeps the existing order and puts the new page last', () => {
    fc.assert(
      fc.property(trayArb, trayArb, (pages, other) => {
        const extra: PageItem = { ...other[0], id: 'NEW' };
        fc.pre(pages.length < MAX_PAGES);
        const next = addPage(pages, extra);
        expect(ids(next)).toEqual([...ids(pages), 'NEW']);
      }),
    );
  });

  it('deleting removes exactly one page and keeps the order of the rest', () => {
    fc.assert(
      fc.property(trayArb, fc.nat(), (pages, k) => {
        const victim = pages[k % pages.length];
        const next = removePage(pages, victim.id);
        expect(next).toHaveLength(pages.length - 1);
        expect(ids(next)).not.toContain(victim.id);
        expect(ids(next)).toEqual(ids(pages).filter(id => id !== victim.id));
      }),
    );
  });

  it('deleting an unknown id changes nothing', () => {
    fc.assert(
      fc.property(trayArb, pages => {
        expect(ids(removePage(pages, 'not-a-page-id!'))).toEqual(ids(pages));
      }),
    );
  });

  it('a move keeps the same set of pages and the same length', () => {
    fc.assert(
      fc.property(trayArb, fc.nat(), fc.constantFrom<-1 | 1>(-1, 1), (pages, k, delta) => {
        const target = pages[k % pages.length];
        const next = movePage(pages, target.id, delta);
        expect(next).toHaveLength(pages.length);
        expect([...ids(next)].sort()).toEqual([...ids(pages)].sort());
      }),
    );
  });

  it('moving a page later and then earlier restores the order', () => {
    fc.assert(
      fc.property(trayArb, fc.nat(), (pages, k) => {
        const i = k % pages.length;
        fc.pre(i < pages.length - 1);
        const id = pages[i].id;
        expect(ids(movePage(movePage(pages, id, 1), id, -1))).toEqual(ids(pages));
      }),
    );
  });

  it('four quarter turns in one direction are the identity', () => {
    fc.assert(
      fc.property(trayArb, fc.nat(), fc.constantFrom<'left' | 'right'>('left', 'right'), (pages, k, dir) => {
        const id = pages[k % pages.length].id;
        let next = pages;
        for (let n = 0; n < 4; n++) next = rotatePage(next, id, dir);
        expect(next.map(p => p.rotation)).toEqual(pages.map(p => p.rotation));
      }),
    );
  });

  it('a right turn then a left turn is the identity, and only the chosen page changes', () => {
    fc.assert(
      fc.property(trayArb, fc.nat(), (pages, k) => {
        const id = pages[k % pages.length].id;
        const turned = rotatePage(pages, id, 'right');
        expect(turned.filter((p, i) => p.rotation !== pages[i].rotation).map(p => p.id)).toEqual([id]);
        expect(rotatePage(turned, id, 'left').map(p => p.rotation)).toEqual(pages.map(p => p.rotation));
        expect(turned.every(p => rotations.includes(p.rotation))).toBe(true);
      }),
    );
  });
});
