// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { loadImage } from '@napi-rs/canvas';
import { readExif, stripJpegMetadata, orientationToRotation, parseExifDate } from '../exif.js';

const SAMPLES = resolve(__dirname, '../../../docs/samples');
// Real CC0 photo from Wikimedia Commons, see docs/samples/README.md.
const realJpeg = new Uint8Array(readFileSync(resolve(SAMPLES, 'commons_bright_lights_ceiling.jpg')));

/** Find an ASCII string in bytes. */
function contains(bytes: Uint8Array, text: string): boolean {
  const needle = new TextEncoder().encode(text);
  outer: for (let i = 0; i + needle.length <= bytes.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/**
 * PARSER TEST INPUT, NOT A PHOTO. Builds a tiny JPEG-shaped byte string with an
 * EXIF block so the parser's byte-order, orientation and GPS-pointer handling can
 * be tested. The "image" part is a few filler bytes.
 */
function buildExifJpeg(opts: {
  little: boolean;
  orientation?: number;
  date?: string;
  gps?: boolean;
  dateCount?: number;
}): Uint8Array {
  const { little } = opts;
  const out: number[] = [];
  const u16 = (v: number) => (little ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const u32 = (v: number) =>
    little
      ? [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255]
      : [(v >> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];

  // TIFF layout: header(8) | IFD0 | Exif IFD | date string | GPS IFD
  const ifd0Entries = (opts.orientation ? 1 : 0) + 1 + (opts.gps ? 1 : 0);
  const ifd0Size = 2 + ifd0Entries * 12 + 4;
  const exifIfdAt = 8 + ifd0Size;
  const exifIfdSize = 2 + 12 + 4;
  const dateAt = exifIfdAt + exifIfdSize;
  const dateBytes = [...new TextEncoder().encode(opts.date ?? '2023:05:14 10:20:30'), 0];
  const gpsAt = dateAt + dateBytes.length;

  const tiff: number[] = [];
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  tiff.push(...u16(ifd0Entries));
  if (opts.orientation) tiff.push(...u16(0x0112), ...u16(3), ...u32(1), ...u16(opts.orientation), 0, 0);
  tiff.push(...u16(0x8769), ...u16(4), ...u32(1), ...u32(exifIfdAt));
  if (opts.gps) tiff.push(...u16(0x8825), ...u16(4), ...u32(1), ...u32(gpsAt));
  tiff.push(...u32(0));
  tiff.push(...u16(1), ...u16(0x9003), ...u16(2), ...u32(opts.dateCount ?? dateBytes.length), ...u32(dateAt), ...u32(0));
  tiff.push(...dateBytes);
  if (opts.gps) tiff.push(...new TextEncoder().encode('GPSMARKER-LAT-LON'));

  const payload = [...new TextEncoder().encode('Exif\0\0'), ...tiff];
  out.push(0xff, 0xd8);
  out.push(0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload);
  out.push(0xff, 0xda, 0x00, 0x04, 0x00, 0x00, 1, 2, 3, 4, 5, 6, 0xff, 0xd9);
  return new Uint8Array(out);
}

describe('readExif on the real CC0 JPEG', () => {
  it('reads DateTimeOriginal as a calendar date and the orientation', () => {
    const info = readExif(realJpeg);
    expect(info.dateTimeOriginal).toBe('2024-09-20');
    expect(info.orientation).toBe(1);
  });

  it('exposes no GPS field', () => {
    expect(Object.keys(readExif(realJpeg)).sort()).toEqual(['dateTimeOriginal', 'orientation']);
  });
});

describe('readExif on hand-built parser input', () => {
  it('reads little-endian and big-endian EXIF', () => {
    expect(readExif(buildExifJpeg({ little: true, orientation: 6, date: '2023:05:14 10:20:30' }))).toEqual({
      dateTimeOriginal: '2023-05-14',
      orientation: 6,
    });
    expect(readExif(buildExifJpeg({ little: false, orientation: 8, date: '2021:12:31 23:59:59' }))).toEqual({
      dateTimeOriginal: '2021-12-31',
      orientation: 8,
    });
  });

  it('returns a date without an orientation, and an orientation without a date', () => {
    expect(readExif(buildExifJpeg({ little: true })).orientation).toBeNull();
    expect(readExif(buildExifJpeg({ little: true, orientation: 3, date: 'unknown' }))).toEqual({
      dateTimeOriginal: null,
      orientation: 3,
    });
  });

  it('rejects impossible dates', () => {
    expect(readExif(buildExifJpeg({ little: true, date: '2023:13:45 00:00:00' })).dateTimeOriginal).toBeNull();
    expect(readExif(buildExifJpeg({ little: true, date: '2023:02:30 00:00:00' })).dateTimeOriginal).toBeNull();
  });

  it('ignores a GPS pointer and never returns its contents', () => {
    const info = readExif(buildExifJpeg({ little: true, orientation: 1, gps: true }));
    expect(info).toEqual({ dateTimeOriginal: '2023-05-14', orientation: 1 });
    expect(JSON.stringify(info)).not.toContain('GPS');
  });

  it('survives a date length that points outside the data', () => {
    expect(readExif(buildExifJpeg({ little: true, dateCount: 5000 })).dateTimeOriginal).toBeNull();
  });

  it('returns nulls for truncated, empty and non-JPEG input without throwing', () => {
    const none = { dateTimeOriginal: null, orientation: null };
    expect(readExif(realJpeg.subarray(0, 100))).toEqual(none);
    expect(readExif(realJpeg.subarray(0, 2))).toEqual(none);
    expect(readExif(new Uint8Array(0))).toEqual(none);
    expect(readExif(new TextEncoder().encode('%PDF-1.7 not a jpeg'))).toEqual(none);
  });
});

describe('parseExifDate', () => {
  it('parses the EXIF format and rejects others', () => {
    expect(parseExifDate('2024:09:20 13:08:22')).toBe('2024-09-20');
    expect(parseExifDate('2024:09:20')).toBe('2024-09-20');
    expect(parseExifDate('2024-09-20 13:08:22')).toBeNull();
    expect(parseExifDate('0000:00:00 00:00:00')).toBeNull();
    expect(parseExifDate('')).toBeNull();
  });
});

describe('orientationToRotation', () => {
  it('maps EXIF orientation to a clockwise rotation', () => {
    expect(orientationToRotation(1)).toBe(0);
    expect(orientationToRotation(3)).toBe(180);
    expect(orientationToRotation(6)).toBe(90);
    expect(orientationToRotation(8)).toBe(270);
    expect(orientationToRotation(2)).toBe(0);
    expect(orientationToRotation(null)).toBe(0);
  });
});

describe('stripJpegMetadata', () => {
  it('removes EXIF from the real JPEG and keeps a decodable image', async () => {
    const stripped = stripJpegMetadata(realJpeg);
    expect(contains(realJpeg, 'Exif')).toBe(true);
    expect(contains(stripped, 'Exif')).toBe(false);
    expect(stripped.length).toBeLessThan(realJpeg.length);
    expect(readExif(stripped)).toEqual({ dateTimeOriginal: null, orientation: null });

    const img = await loadImage(Buffer.from(stripped));
    expect(img.width).toBe(1280);
    expect(img.height).toBe(720);
  });

  it('keeps the compressed image data unchanged', () => {
    const stripped = stripJpegMetadata(realJpeg);
    const tail = 4000;
    expect(Array.from(stripped.subarray(stripped.length - tail))).toEqual(
      Array.from(realJpeg.subarray(realJpeg.length - tail)),
    );
  });

  it('removes a hand-built GPS block', () => {
    const input = buildExifJpeg({ little: true, gps: true });
    expect(contains(input, 'GPSMARKER')).toBe(true);
    const stripped = stripJpegMetadata(input);
    expect(contains(stripped, 'GPSMARKER')).toBe(false);
    expect(contains(stripped, 'Exif')).toBe(false);
  });

  it('returns non-JPEG input unchanged', () => {
    const text = new TextEncoder().encode('hello');
    expect(stripJpegMetadata(text)).toBe(text);
  });
});

describe('exif properties', () => {
  it('readExif and stripJpegMetadata never throw on arbitrary bytes', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 400 }), bytes => {
        expect(() => readExif(bytes)).not.toThrow();
        expect(() => stripJpegMetadata(bytes)).not.toThrow();
      }),
      { numRuns: 500 },
    );
  });

  it('for JPEG-shaped bytes, strip never grows the data and is idempotent', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 400 }), tail => {
        const input = new Uint8Array([0xff, 0xd8, ...tail]);
        const once = stripJpegMetadata(input);
        expect(once.length).toBeLessThanOrEqual(input.length);
        expect(Array.from(stripJpegMetadata(once))).toEqual(Array.from(once));
      }),
      { numRuns: 500 },
    );
  });
});
