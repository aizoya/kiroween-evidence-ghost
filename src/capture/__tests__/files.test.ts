// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { validateFile, sniffBytes, MAX_FILE_BYTES } from '../files.js';

const SAMPLES = resolve(__dirname, '../../../docs/samples');
// Real public files: a CC0 photo from Wikimedia Commons and a public FEMA fact sheet.
const realJpeg = readFileSync(resolve(SAMPLES, 'commons_bright_lights_ceiling.jpg'));
const realPdf = readFileSync(resolve(SAMPLES, 'fema_8_tips_appealing_decision.pdf'));

const file = (bytes: BlobPart, name: string, type = '') => new File([bytes], name, { type });
const header = (...b: number[]) => new Uint8Array(b);

describe('sniffBytes (header bytes only, not documents)', () => {
  it('recognises the real JPEG and the real PDF', () => {
    expect(sniffBytes(realJpeg)).toBe('jpeg');
    expect(sniffBytes(realPdf)).toBe('pdf');
  });

  it('recognises PNG, WebP and HEIC headers', () => {
    expect(sniffBytes(header(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0))).toBe('png');
    const webp = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ');
    expect(sniffBytes(webp)).toBe('webp');
    const heic = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypheic')]);
    expect(sniffBytes(heic)).toBe('heic');
    const mif1 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypmif1')]);
    expect(sniffBytes(mif1)).toBe('heic');
  });

  it('does not take an MP4 or GIF for an image kind', () => {
    const mp4 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypisom')]);
    expect(sniffBytes(mp4)).toBeNull();
    expect(sniffBytes(new TextEncoder().encode('GIF89a......'))).toBeNull();
    expect(sniffBytes(new Uint8Array(0))).toBeNull();
  });
});

describe('validateFile', () => {
  it('accepts the real JPEG and the real PDF', async () => {
    expect(await validateFile(file(realJpeg, 'photo.jpg', 'image/jpeg'))).toEqual({ ok: true, kind: 'jpeg' });
    expect(await validateFile(file(realPdf, 'sheet.pdf', 'application/pdf'))).toEqual({ ok: true, kind: 'pdf' });
  });

  it('decides by bytes, not by name', async () => {
    expect(await validateFile(file(realJpeg, 'scan.png', 'image/png'))).toEqual({ ok: true, kind: 'jpeg' });
    expect(await validateFile(file(realJpeg, 'no-extension'))).toEqual({ ok: true, kind: 'jpeg' });
  });

  it('accepts a plain text file', async () => {
    expect(await validateFile(file('plain text', 'note.txt', 'text/plain'))).toEqual({ ok: true, kind: 'text' });
  });

  it('rejects an empty file', async () => {
    expect(await validateFile(file('', 'photo.jpg', 'image/jpeg'))).toEqual({ ok: false, error: 'empty' });
  });

  it('rejects a file over 25 MB and accepts one of exactly 25 MB', async () => {
    const over = new Uint8Array(MAX_FILE_BYTES + 1);
    over.set(realJpeg.subarray(0, 16));
    expect(await validateFile(file(over, 'big.jpg', 'image/jpeg'))).toEqual({ ok: false, error: 'too_large' });

    const exact = new Uint8Array(MAX_FILE_BYTES);
    exact.set(realJpeg.subarray(0, 16));
    expect(await validateFile(file(exact, 'edge.jpg', 'image/jpeg'))).toEqual({ ok: true, kind: 'jpeg' });
  });

  it('rejects unsupported types', async () => {
    expect(await validateFile(file('GIF89a......', 'anim.gif', 'image/gif'))).toEqual({
      ok: false,
      error: 'unsupported',
    });
    expect(await validateFile(file(header(0x50, 0x4b, 3, 4, 0, 0), 'letter.docx'))).toEqual({
      ok: false,
      error: 'unsupported',
    });
    expect(await validateFile(file('hello', 'data.csv'))).toEqual({ ok: false, error: 'unsupported' });
  });

  it('flags a file that claims to be an image or PDF but is not as damaged', async () => {
    const noise = new Uint8Array(2000).map((_, i) => (i * 37 + 11) % 251);
    expect(await validateFile(file(noise, 'photo.jpg', 'image/jpeg'))).toEqual({ ok: false, error: 'corrupt' });
    expect(await validateFile(file(noise, 'scan.pdf', 'application/pdf'))).toEqual({ ok: false, error: 'corrupt' });
    expect(await validateFile(file(realJpeg.subarray(0, 2), 'cut.jpg', 'image/jpeg'))).toEqual({
      ok: false,
      error: 'corrupt',
    });
  });

  it('flags binary content in a .txt file as damaged', async () => {
    expect(await validateFile(file(header(0x41, 0, 0x42, 0), 'note.txt', 'text/plain'))).toEqual({
      ok: false,
      error: 'corrupt',
    });
  });

  it('detects HEIC by bytes and by name', async () => {
    const heic = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypheic'), 0, 0, 0, 0]);
    expect(await validateFile(file(heic, 'IMG_0001.jpg', 'image/jpeg'))).toEqual({ ok: false, error: 'heic' });
    expect(await validateFile(file(noiseBytes(), 'IMG_0002.HEIC'))).toEqual({ ok: false, error: 'heic' });
    expect(await validateFile(file(noiseBytes(), 'IMG_0003.heif'))).toEqual({ ok: false, error: 'heic' });
  });
});

function noiseBytes() {
  return new Uint8Array(64).map((_, i) => (i * 13 + 5) % 200);
}
