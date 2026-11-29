/**
 * Minimal JPEG EXIF reader and metadata stripper. No dependencies.
 *
 * Reads only DateTimeOriginal (0x9003) and Orientation (0x0112). The GPS IFD
 * pointer (0x8825) is never followed, so GPS data is never read.
 * Malformed input returns nulls; nothing here throws.
 */

export type Rotation = 0 | 90 | 180 | 270;

export interface ExifInfo {
  /** Calendar date YYYY-MM-DD from DateTimeOriginal, or null. */
  dateTimeOriginal: string | null;
  /** EXIF orientation 1..8, or null. */
  orientation: number | null;
}

const NONE: ExifInfo = { dateTimeOriginal: null, orientation: null };

const TAG_ORIENTATION = 0x0112;
const TAG_EXIF_IFD = 0x8769;
const TAG_DATE_TIME_ORIGINAL = 0x9003;

interface Segment {
  marker: number;
  /** Offset of the 0xFF that starts the marker. */
  start: number;
  /** Offset just after the segment's last byte. */
  end: number;
}

/**
 * Iterate the header segments of a JPEG up to (not including) SOS.
 * Returns the segments and the offset where scanning stopped.
 */
function readSegments(bytes: Uint8Array): { segments: Segment[]; stop: number } {
  const segments: Segment[] = [];
  let p = 2;
  while (p + 2 <= bytes.length) {
    if (bytes[p] !== 0xff) return { segments, stop: p };
    const marker = bytes[p + 1];
    if (marker === 0xff) {
      p += 1; // fill byte
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      p += 2; // standalone marker
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return { segments, stop: p };
    if (p + 4 > bytes.length) return { segments, stop: p };
    const length = (bytes[p + 2] << 8) | bytes[p + 3];
    if (length < 2 || p + 2 + length > bytes.length) return { segments, stop: p };
    segments.push({ marker, start: p, end: p + 2 + length });
    p += 2 + length;
  }
  return { segments, stop: p };
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function startsWithAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function calendarIso(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Parse "YYYY:MM:DD HH:MM:SS" into YYYY-MM-DD, or null. */
export function parseExifDate(value: string): string | null {
  const m = /^\s*(\d{4}):(\d{2}):(\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?/.exec(value);
  if (!m) return null;
  return calendarIso(+m[1], +m[2], +m[3]);
}

/** Read the TIFF block of an EXIF segment. Never throws. */
function readTiff(tiff: DataView): ExifInfo {
  const size = tiff.byteLength;
  if (size < 8) return NONE;
  const order = tiff.getUint16(0);
  const little = order === 0x4949;
  if (!little && order !== 0x4d4d) return NONE;
  if (tiff.getUint16(2, little) !== 42) return NONE;

  const u16 = (o: number) => (o >= 0 && o + 2 <= size ? tiff.getUint16(o, little) : null);
  const u32 = (o: number) => (o >= 0 && o + 4 <= size ? tiff.getUint32(o, little) : null);

  type Entry = { tag: number; type: number; count: number; valueAt: number };

  const readIfd = (offset: number | null): Entry[] => {
    if (offset === null) return [];
    const count = u16(offset);
    if (count === null) return [];
    const entries: Entry[] = [];
    for (let i = 0; i < count && i < 256; i++) {
      const at = offset + 2 + i * 12;
      const tag = u16(at);
      const type = u16(at + 2);
      const n = u32(at + 4);
      if (tag === null || type === null || n === null || at + 12 > size) break;
      entries.push({ tag, type, count: n, valueAt: at + 8 });
    }
    return entries;
  };

  const ifd0 = readIfd(u32(4));
  let orientation: number | null = null;
  let exifIfdOffset: number | null = null;

  for (const e of ifd0) {
    if (e.tag === TAG_ORIENTATION && e.type === 3 && e.count === 1) {
      const v = u16(e.valueAt);
      if (v !== null && v >= 1 && v <= 8) orientation = v;
    } else if (e.tag === TAG_EXIF_IFD && e.type === 4) {
      exifIfdOffset = u32(e.valueAt);
    }
    // Tag 0x8825 (GPS IFD pointer) is deliberately ignored.
  }

  let dateTimeOriginal: string | null = null;
  for (const e of readIfd(exifIfdOffset)) {
    if (e.tag !== TAG_DATE_TIME_ORIGINAL || e.type !== 2 || e.count < 10) continue;
    const at = e.count > 4 ? u32(e.valueAt) : e.valueAt;
    if (at === null || at + e.count > size) continue;
    let s = '';
    for (let i = 0; i < e.count; i++) {
      const c = tiff.getUint8(at + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    dateTimeOriginal = parseExifDate(s);
  }

  return { dateTimeOriginal, orientation };
}

/** Read DateTimeOriginal and Orientation from a JPEG. Returns nulls on any problem. */
export function readExif(bytes: Uint8Array): ExifInfo {
  try {
    if (!isJpeg(bytes)) return NONE;
    const { segments } = readSegments(bytes);
    for (const seg of segments) {
      if (seg.marker === 0xe1 && startsWithAscii(bytes, seg.start + 4, 'Exif\0\0')) {
        const tiffStart = seg.start + 4 + 6;
        const view = new DataView(bytes.buffer, bytes.byteOffset + tiffStart, seg.end - tiffStart);
        return readTiff(view);
      }
    }
    return NONE;
  } catch {
    return NONE;
  }
}

/** Convert an EXIF orientation value to a clockwise page rotation. Mirrored values give 0. */
export function orientationToRotation(orientation: number | null): Rotation {
  switch (orientation) {
    case 3: return 180;
    case 6: return 90;
    case 8: return 270;
    default: return 0;
  }
}

/**
 * Copy a JPEG without metadata. Kept: JFIF (APP0), ICC colour profile (APP2),
 * Adobe colour transform (APP14) and every non-APP segment. Dropped: EXIF and
 * XMP (APP1), Photoshop/IPTC (APP13), other APPn, and comments. Bytes from the
 * start of the scan are copied unchanged. Non-JPEG input is returned as is.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (!isJpeg(bytes)) return bytes;
  const { segments, stop } = readSegments(bytes);

  const keep = (seg: Segment): boolean => {
    const m = seg.marker;
    if (m === 0xfe) return false; // comment
    if (m >= 0xe0 && m <= 0xef) {
      if (m === 0xe0 || m === 0xee) return true;
      if (m === 0xe2) return startsWithAscii(bytes, seg.start + 4, 'ICC_PROFILE\0');
      return false;
    }
    return true;
  };

  const pieces: Uint8Array[] = [bytes.subarray(0, 2)];
  for (const seg of segments) {
    if (keep(seg)) pieces.push(bytes.subarray(seg.start, seg.end));
  }
  pieces.push(bytes.subarray(stop));

  const total = pieces.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of pieces) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
