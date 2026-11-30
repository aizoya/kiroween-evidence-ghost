/**
 * The page tray: several photos that form one document. Pure functions that
 * return new arrays and never mutate their input. Ids come from the caller.
 */
import type { Rotation } from './exif.js';

export const MAX_PAGES = 30;

export interface PageItem {
  id: string;
  name: string;
  blob: Blob;
  rotation: Rotation;
  /** YYYY-MM-DD from photo data (EXIF DateTimeOriginal), unverified, or null. */
  exifDate: string | null;
}

/** Append a page. Returns the same array when the tray is full. */
export function addPage(pages: readonly PageItem[], page: PageItem): PageItem[] {
  if (pages.length >= MAX_PAGES) return [...pages];
  return [...pages, page];
}

/** Remove exactly the page with this id. An unknown id changes nothing. */
export function removePage(pages: readonly PageItem[], id: string): PageItem[] {
  const i = pages.findIndex(p => p.id === id);
  if (i < 0) return [...pages];
  return [...pages.slice(0, i), ...pages.slice(i + 1)];
}

/** Swap a page with its neighbour: -1 moves it earlier, 1 moves it later. No-op at the ends. */
export function movePage(pages: readonly PageItem[], id: string, delta: -1 | 1): PageItem[] {
  const from = pages.findIndex(p => p.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= pages.length) return [...pages];
  const next = [...pages];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

const RIGHT: Record<Rotation, Rotation> = { 0: 90, 90: 180, 180: 270, 270: 0 };
const LEFT: Record<Rotation, Rotation> = { 0: 270, 90: 0, 180: 90, 270: 180 };

/** Turn a page a quarter turn. Other pages are untouched. */
export function rotatePage(pages: readonly PageItem[], id: string, dir: 'left' | 'right'): PageItem[] {
  return pages.map(p =>
    p.id === id ? { ...p, rotation: (dir === 'right' ? RIGHT : LEFT)[p.rotation] } : p,
  );
}

/** First photo date found in the tray, in page order, or null. */
export function firstExifDate(pages: readonly PageItem[]): string | null {
  return pages.find(p => p.exifDate)?.exifDate ?? null;
}
