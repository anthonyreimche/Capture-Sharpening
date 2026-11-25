// Synthetic scenes for the reference and the GPU: a step edge blurred by a
// known Gaussian (what capture sharpening recovers), flat fields, seeded noise
// and clipped spots (what the blend mask keeps out).

import type { RgbImage } from "../src/model";

export function rgbImage(width: number, height: number, texel: (x: number, y: number) => readonly [number, number, number]): RgbImage {
  const data = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = texel(x, y);
      const o = (y * width + x) * 3;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
    }
  }
  return { width, height, data };
}

/** erf by Abramowitz–Stegun 7.1.26, within 1.5e-7. */
export function erf(x: number): number {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

/** A vertical edge from `low` (left) to `high` (right) at `at`, blurred by a Gaussian of `sigma` pixels. */
export function blurredEdge(width: number, height: number, sigma: number, at = width / 2, low = 0.2, high = 0.8): RgbImage {
  return rgbImage(width, height, (x) => {
    const v = low + (high - low) * 0.5 * (1 + erf((x + 0.5 - at) / (Math.SQRT2 * sigma)));
    return [v, v, v];
  });
}

export function flatField(width: number, height: number, v: number): RgbImage {
  return rgbImage(width, height, () => [v, v, v]);
}

/** Deterministic Gaussian noise (mulberry32 + Box–Muller) around `mean`. */
export function noiseField(width: number, height: number, mean: number, std: number, seed = 1): RgbImage {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return rgbImage(width, height, () => {
    const u = Math.max(rand(), 1e-12);
    const v = rand();
    const n = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    const value = Math.max(0, mean + std * n);
    return [value, value, value];
  });
}

/** The same image with pixel (x, y) set to `value` in every channel. */
export function withSpot(img: RgbImage, x: number, y: number, value: number): RgbImage {
  const data = img.data.slice();
  const o = (y * img.width + x) * 3;
  data[o] = data[o + 1] = data[o + 2] = value;
  return { ...img, data };
}

/** Each pixel repeated 2×2: a frame whose box-average back to the original is exact. */
export function upsample2x(img: RgbImage): RgbImage {
  return rgbImage(img.width * 2, img.height * 2, (x, y) => {
    const o = ((y >> 1) * img.width + (x >> 1)) * 3;
    return [img.data[o], img.data[o + 1], img.data[o + 2]];
  });
}

/** Mean absolute horizontal gradient of the green channel over rows `y0..y1` and columns `x0..x1`. */
export function edgeSlope(img: RgbImage, x0: number, x1: number, y0: number, y1: number): number {
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1 - 1; x++) {
      const o = (y * img.width + x) * 3 + 1;
      sum += Math.abs(img.data[o + 3] - img.data[o]);
      n++;
    }
  }
  return sum / n;
}
