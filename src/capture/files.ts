/**
 * File validation for intake. The type is decided from the first bytes of the
 * file, not from the name or the declared MIME type.
 */

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_FILE_MB = 25;

export type FileKind = 'jpeg' | 'png' | 'webp' | 'heic' | 'pdf' | 'text';
export type FileError = 'empty' | 'too_large' | 'heic' | 'unsupported' | 'corrupt';
export type ValidationResult = { ok: true; kind: FileKind } | { ok: false; error: FileError };

const SNIFF_BYTES = 512;

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let s = '';
  for (let i = start; i < start + length && i < bytes.length; i++) {
    s += String.fromCharCode(bytes[i]);
  }
  return s;
}

/** Identify a binary file kind from its first bytes, or null. */
export function sniffBytes(bytes: Uint8Array): Exclude<FileKind, 'text'> | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return 'webp';
  }
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === 'ftyp' && HEIC_BRANDS.has(ascii(bytes, 8, 4))) {
    return 'heic';
  }
  if (bytes.length >= 5 && ascii(bytes, 0, 5) === '%PDF-') {
    return 'pdf';
  }
  return null;
}

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
}

const BINARY_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']);
const SUPPORTED_BINARY_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

/** Read a byte range from a Blob, with a FileReader fallback for older environments. */
export async function readBytes(blob: Blob, start = 0, end?: number): Promise<Uint8Array> {
  const part = blob.slice(start, end);
  if (typeof part.arrayBuffer === 'function') {
    return new Uint8Array(await part.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(part);
  });
}

/**
 * Check a file before it enters the app.
 * Order: empty, too large, HEIC, bytes, then name-based fallbacks.
 */
export async function validateFile(file: File): Promise<ValidationResult> {
  if (file.size === 0) return { ok: false, error: 'empty' };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: 'too_large' };

  const ext = extensionOf(file.name);
  const head = await readBytes(file, 0, SNIFF_BYTES);
  const byBytes = sniffBytes(head);

  if (byBytes === 'heic' || ext === 'heic' || ext === 'heif') {
    return { ok: false, error: 'heic' };
  }
  if (byBytes) return { ok: true, kind: byBytes };

  // No recognised bytes. A name or type that promises an image or PDF is a damaged file.
  const declared = file.type ?? '';
  if (BINARY_EXTENSIONS.has(ext) || SUPPORTED_BINARY_TYPES.has(declared)) {
    return { ok: false, error: 'corrupt' };
  }

  if (ext === 'txt' || declared === 'text/plain') {
    for (const b of head) {
      if (b === 0) return { ok: false, error: 'corrupt' };
    }
    return { ok: true, kind: 'text' };
  }

  return { ok: false, error: 'unsupported' };
}

export function isImageKind(kind: FileKind): kind is 'jpeg' | 'png' | 'webp' {
  return kind === 'jpeg' || kind === 'png' || kind === 'webp';
}
