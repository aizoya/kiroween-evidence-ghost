/**
 * Pixel preprocessing before OCR. Pure functions on plain arrays, so they run in Node tests and in
 * the browser. A shadow across a page makes one global brightness cut wipe out the dark half of the
 * text; comparing every pixel with the mean of the pixels around it (Bradley and Roth, "Adaptive
 * thresholding using the integral image", 2007) keeps the text and drops the gradient.
 */

/** Luma (ITU-R BT.601) of RGBA pixels, one byte per pixel. */
export function toGrayscale(rgba: ArrayLike<number>, width: number, height: number): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
  }
  return gray;
}

export interface ThresholdOptions {
  /** Side of the square window, as a fraction of the image width. Default 1/8. */
  windowFraction?: number;
  /** A pixel is ink when it is this much darker than the mean around it. Default 0.15. */
  darkness?: number;
}

/**
 * Bradley adaptive threshold. Returns 0 for ink and 255 for paper. A pixel is ink when it is more
 * than `darkness` (a fraction) below the mean of the window around it. Flat areas, however dark
 * or light, come out as paper, so a shadow gradient does not turn into ink.
 */
export function adaptiveThreshold(
  gray: ArrayLike<number>,
  width: number,
  height: number,
  options: ThresholdOptions = {},
): Uint8Array {
  const darkness = options.darkness ?? 0.15;
  const half = Math.max(2, Math.round((width * (options.windowFraction ?? 1 / 8)) / 2));
  // Integral image with a zero border: integral[(y) * (w + 1) + x] = sum of gray[0..y-1][0..x-1].
  const w1 = width + 1;
  const integral = new Float64Array(w1 * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      integral[(y + 1) * w1 + (x + 1)] = integral[y * w1 + (x + 1)] + row;
    }
  }
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(height - 1, y + half);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(width - 1, x + half);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * w1 + (x1 + 1)] -
        integral[y0 * w1 + (x1 + 1)] -
        integral[(y1 + 1) * w1 + x0] +
        integral[y0 * w1 + x0];
      out[y * width + x] = gray[y * width + x] * count < sum * (1 - darkness) ? 0 : 255;
    }
  }
  return out;
}

export interface SkewOptions {
  /** Largest tilt looked for, in degrees, either way. Default 8. */
  maxDegrees?: number;
  /** Step between the angles tried. Default 0.5. */
  step?: number;
  /** The image is sampled down to about this width first. Default 700. */
  sampleWidth?: number;
}

/**
 * How far the lines of text tilt, in degrees, clockwise positive (a line that goes down to the
 * right is positive). Projection profile: for each trial angle, count the ink in horizontal
 * bands; straight text lines make a few full bands and many empty ones, which scores highest.
 * Returns 0 when the image has almost no ink. To straighten the page, rotate it by minus this.
 */
export function estimateSkewDegrees(gray: ArrayLike<number>, width: number, height: number, options: SkewOptions = {}): number {
  const maxDegrees = options.maxDegrees ?? 8;
  const step = options.step ?? 0.5;
  const factor = Math.max(1, Math.floor(width / (options.sampleWidth ?? 700)));
  const w = Math.floor(width / factor);
  const h = Math.floor(height / factor);
  const small = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) small[y * w + x] = gray[y * factor * width + x * factor];
  const ink = adaptiveThreshold(small, w, h);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (ink[y * w + x] === 0) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  if (xs.length < 50) return 0;
  const stride = Math.max(1, Math.floor(xs.length / 40000));
  let best = 0;
  let bestScore = -1;
  const bins = Math.ceil(Math.hypot(w, h)) * 2 + 4;
  for (let a = -maxDegrees; a <= maxDegrees + 1e-9; a += step) {
    const rad = (a * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    const histogram = new Float64Array(bins);
    const offset = bins / 2;
    for (let i = 0; i < xs.length; i += stride) {
      histogram[Math.round(ys[i] * cos - xs[i] * sin + offset)]++;
    }
    let score = 0;
    for (let b = 0; b < bins; b++) score += histogram[b] * histogram[b];
    // A tie goes to the smaller tilt: a page that is already straight stays untouched.
    if (score > bestScore * (1 + 1e-9) || (Math.abs(score - bestScore) <= bestScore * 1e-9 && Math.abs(a) < Math.abs(best))) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

/**
 * Grayscale, then adaptive threshold, written back into the RGBA array as black and white.
 * Alpha is set to 255. Changes `rgba` in place and returns it.
 */
export function preprocessRgbaInPlace<T extends { [index: number]: number; length: number }>(
  rgba: T,
  width: number,
  height: number,
  options: ThresholdOptions = {},
): T {
  const bw = adaptiveThreshold(toGrayscale(rgba, width, height), width, height, options);
  for (let i = 0; i < bw.length; i++) {
    const p = i * 4;
    rgba[p] = bw[i];
    rgba[p + 1] = bw[i];
    rgba[p + 2] = bw[i];
    rgba[p + 3] = 255;
  }
  return rgba;
}
