#!/usr/bin/env node
/**
 * Draws the app icons (a simple ghost shape, no official logos) into public/icons/.
 * Usage: node scripts/make-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

function draw(size, maskable) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, size, size);
  // Maskable icons keep the picture inside the central 80% safe zone.
  const scale = maskable ? 0.5 : 0.62;
  const w = size * scale;
  const h = w * 1.1;
  const x = (size - w) / 2;
  const y = (size - h) / 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + w / 2);
  ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  const bumps = 3;
  const bw = w / bumps;
  for (let i = bumps - 1; i >= 0; i--) {
    ctx.quadraticCurveTo(x + bw * i + bw * 0.75, y + h - h * 0.14, x + bw * i + bw / 2, y + h);
    ctx.quadraticCurveTo(x + bw * i + bw * 0.25, y + h + h * 0.0, x + bw * i, y + h);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1a1a2e';
  const eyeR = w * 0.07;
  for (const ex of [0.34, 0.66]) {
    ctx.beginPath();
    ctx.arc(x + w * ex, y + w * 0.5, eyeR, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas.toBuffer('image/png');
}

const files = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
];
for (const [name, size, maskable] of files) {
  writeFileSync(resolve(outDir, name), draw(size, maskable));
  console.log(`wrote public/icons/${name}`);
}
