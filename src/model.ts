// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// A port of darktable's capture sharpen (src/iop/demosaicing/capture.c, © the
// darktable developers; the algorithm is Ingo Weyrich's, from RawTherapee):
// the pure maths the GLSL in glsl.ts is formatted from and the GPU tests check
// against. Values are the decoded source as the decode phase sees it: linear
// Rec.709, white balance applied, after the baseline tone.
//
// Deviations from darktable, each noted where it happens: clipping is tested on
// the decoded channels (there is no CFA here); the Richardson-Lucy iteration
// runs on every pixel and `blend` mixes at the end, where darktable leaves
// masked pixels holding stale values that their neighbours then read; taps past
// the frame clamp to the edge, as the GPU's samplers do; σ is continuous rather
// than quantized to the 0.01 steps of darktable's kernel table; a hot pixel on
// the 2-pixel border zeroes its interior neighbours, which darktable's scatter
// skips; the blend mask's σ = 2 blur is an exact FIR Gaussian where darktable
// uses dt_gaussian_fast_blur, a recursive approximation. The automatic radius
// has one more, noted in radius.ts.

export const YMIN = 0.001;
export const CLIP = 0.9;
export const SMALL = 0.66;
export const SIGMA_MAX = 2.55;
export const SIGMA_FLOOR = 1e-3;
export const NORM_MIN = 1.52587890625e-5;
export const SMALL_R2 = 2.5 * 2.5;
export const LARGE_R2 = 4.5 * 4.5;
export const BORDER_TAPER = 8;
export const BLEND_SIGMA = 2;
export const BLEND_RADIUS = 6;
/** BT.709 luminance, darktable's digits. */
export const LUMA = [0.212671, 0.71516, 0.072169] as const;

/** The 21-pixel diamond darktable zeroes around a hot pixel and measures the
 *  variance over: rows −2..2, three wide at the ends, five in the middle. */
export const DIAMOND: readonly (readonly [number, number])[] = (() => {
  const taps: [number, number][] = [];
  for (let dy = -2; dy <= 2; dy++) {
    const hw = Math.abs(dy) === 2 ? 1 : 2;
    for (let dx = -hw; dx <= hw; dx++) taps.push([dx, dy]);
  }
  return taps;
})();

/** Normalized Gaussian of BLEND_SIGMA over −BLEND_RADIUS..BLEND_RADIUS. */
export const BLEND_WEIGHTS: readonly number[] = (() => {
  const raw: number[] = [];
  for (let i = -BLEND_RADIUS; i <= BLEND_RADIUS; i++) raw.push(Math.exp(-(i * i) / (2 * BLEND_SIGMA * BLEND_SIGMA)));
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => w / sum);
})();

export interface Plane {
  width: number;
  height: number;
  data: Float32Array;
}

/** RGB, interleaved, rows top-down. */
export interface RgbImage {
  width: number;
  height: number;
  data: Float32Array;
}

export interface SharpenParams {
  iterations: number;
  radius: number;
  sensitivity: number;
  boost: number;
  center: number;
}

export interface FrameSize {
  width: number;
  height: number;
}

export function plane(width: number, height: number): Plane {
  return { width, height, data: new Float32Array(width * height) };
}

/** darktable clamps the weighted sum, not the channels (`Yold = MAX(0, Σ w·c)`):
 *  a colour outside sRGB can carry negative components, and one whose sum is
 *  negative reads Y = 0, near-black and excluded, rather than a dim pixel to
 *  sharpen. */
export function luminance(img: RgbImage): Plane {
  const Y = plane(img.width, img.height);
  for (let i = 0; i < Y.data.length; i++) {
    const o = i * 3;
    Y.data[i] = Math.max(0, LUMA[0] * img.data[o] + LUMA[1] * img.data[o + 1] + LUMA[2] * img.data[o + 2]);
  }
  return Y;
}

/** 1 where a channel exceeds CLIP or the luminance is under YMIN: darktable's
 *  "heat" test (a strict `>`), on the decoded channels rather than the CFA. */
export function hotFlags(img: RgbImage, Y: Plane): Plane {
  const hot = plane(img.width, img.height);
  for (let i = 0; i < hot.data.length; i++) {
    const o = i * 3;
    const peak = Math.max(img.data[o], img.data[o + 1], img.data[o + 2]);
    hot.data[i] = peak > CLIP || Y.data[i] < YMIN ? 1 : 0;
  }
  return hot;
}

const clampInt = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** darktable's _modify_blend over its _prepare_blend mask: the variance gate at
 *  `sensitivity`, zeroed around hot pixels and on the 2-pixel border. The
 *  neighbourhood centre is clamped two pixels in, as darktable's is. */
export function blendRaw(Y: Plane, hot: Plane, sensitivity: number): Plane {
  const { width, height } = Y;
  const out = plane(width, height);
  const offset = -2.5 + 60 * sensitivity * sensitivity;
  for (let y = 0; y < height; y++) {
    const qy = clampInt(y, 2, height - 3);
    for (let x = 0; x < width; x++) {
      const qx = clampInt(x, 2, width - 3);
      let sum = 0;
      let sumSq = 0;
      let anyHot = 0;
      for (const [dx, dy] of DIAMOND) {
        const k = (qy + dy) * width + qx + dx;
        const v = Y.data[k];
        sum += v;
        sumSq += v * v;
        anyHot = Math.max(anyHot, hot.data[k]);
      }
      const mean = Math.max(sum / 21, NORM_MIN);
      const sd = Math.sqrt(Math.max(0, sumSq - (sum * sum) / 21) / 21);
      const t = Math.log(1 + sd / Math.sqrt(mean));
      const weight = 1 / (1 + Math.exp(offset - 200 * t));
      const border = x < 2 || y < 2 || x > width - 3 || y > height - 3;
      const mask = border || anyHot > 0.5 ? 0 : 1;
      out.data[y * width + x] = Math.min(1, Math.max(0, mask * 1.01011 * (weight - 0.01)));
    }
  }
  return out;
}

function blurBlendAxis(src: Plane, dx: number, dy: number): Plane {
  const { width, height } = src;
  const out = plane(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let i = -BLEND_RADIUS; i <= BLEND_RADIUS; i++) {
        const sx = clampInt(x + i * dx, 0, width - 1);
        const sy = clampInt(y + i * dy, 0, height - 1);
        acc += BLEND_WEIGHTS[i + BLEND_RADIUS] * src.data[sy * width + sx];
      }
      out.data[y * width + x] = acc;
    }
  }
  return out;
}

/** The σ=2 blur of the raw blend, then the max-like combine that gives tiny
 *  edges their strength back: where the blur lowered a value a lot, the raw
 *  value wins. */
export function blendFinal(raw: Plane): Plane {
  const blurred = blurBlendAxis(blurBlendAxis(raw, 1, 0), 0, 1);
  const out = plane(raw.width, raw.height);
  for (let i = 0; i < out.data.length; i++) {
    const diff = raw.data[i] - blurred.data[i];
    const w = 1 / (1 + Math.exp(5 - 10 * diff));
    out.data[i] = Math.min(1, Math.max(0, w * raw.data[i] + (1 - w) * blurred.data[i]));
  }
  return out;
}

export function blendMask(img: RgbImage, sensitivity: number): Plane {
  const Y = luminance(img);
  return blendFinal(blendRaw(Y, hotFlags(img, Y), sensitivity));
}

/** The Gaussian σ at a position in the decoded frame, in that frame's pixels:
 *  the radius, more toward the corners with boost past the sharp centre, tapered
 *  to nothing over the last BORDER_TAPER pixels, capped where darktable's kernel
 *  table ends. */
export function sigmaAt(px: number, py: number, width: number, height: number, p: SharpenParams): number {
  const hw = width / 2;
  const hh = height / 2;
  const mdim = Math.min(hw, hh);
  const sc = Math.hypot(py - hh, px - hw) / mdim;
  const cboost = 1 + 8 * p.center * p.center;
  const corr = cboost * p.boost * Math.max(0, sc - 0.5 - p.center) ** 2;
  const d = Math.max(0, Math.min(px, py, width - px - 1, height - py - 1));
  return Math.min(SIGMA_MAX, ((p.radius + corr) * Math.min(BORDER_TAPER, d)) / BORDER_TAPER);
}

export interface Tap {
  dx: number;
  dy: number;
  w: number;
}

/** darktable's truncated Gaussian: the 5×5 kernel inside r² ≤ 2.5² below
 *  SMALL, the 9×9 inside r² ≤ 4.5² from SMALL up, weights normalized. */
export function kernelTaps(sigma: number): Tap[] {
  const s = Math.max(sigma, SIGMA_FLOOR);
  const large = s >= SMALL;
  const reach = large ? 4 : 2;
  const r2max = large ? LARGE_R2 : SMALL_R2;
  const taps: Tap[] = [];
  let sum = 0;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const r2 = dx * dx + dy * dy;
      if (r2 > r2max) continue;
      const w = Math.exp(-r2 / (2 * s * s));
      taps.push({ dx, dy, w });
      sum += w;
    }
  }
  for (const t of taps) t.w /= sum;
  return taps;
}

/** A per-pixel-σ blur with the kernel class chosen per pixel; taps past the
 *  frame clamp to the edge, as a CLAMP_TO_EDGE sampler does. */
export function blurPlane(src: Plane, sigma: (x: number, y: number) => number): Plane {
  const { width, height } = src;
  const out = plane(width, height);
  const cache = new Map<number, Tap[]>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const s = sigma(x, y);
      let taps = cache.get(s);
      if (!taps) {
        taps = kernelTaps(s);
        cache.set(s, taps);
      }
      let acc = 0;
      for (const t of taps) {
        const sx = clampInt(x + t.dx, 0, width - 1);
        const sy = clampInt(y + t.dy, 0, height - 1);
        acc += t.w * src.data[sy * width + sx];
      }
      out.data[y * width + x] = acc;
    }
  }
  return out;
}

/** est₀ = Y; each iteration: tmp = Y / max(blur(est), YMIN); est *= blur(tmp). */
export function richardsonLucy(Y: Plane, iterations: number, sigma: (x: number, y: number) => number): Plane {
  const est: Plane = { ...Y, data: Y.data.slice() };
  const tmp = plane(Y.width, Y.height);
  for (let it = 0; it < iterations; it++) {
    const b1 = blurPlane(est, sigma);
    for (let i = 0; i < tmp.data.length; i++) tmp.data[i] = Y.data[i] / Math.max(b1.data[i], YMIN);
    const b2 = blurPlane(tmp, sigma);
    for (let i = 0; i < est.data.length; i++) est.data[i] *= b2.data[i];
  }
  return est;
}

/** The σ at image pixel (x, y) in image texels: the decoded frame's σ at the
 *  position the texel covers, scaled by the ratio of the two long edges. `sigmaAt`
 *  counts pixels by integer index, so the texel centre maps to
 *  `(x + 0.5) * ratio - 0.5`: on a native frame that is exactly `x`, and on a 2×
 *  capped copy the midpoint of the two source pixels the texel covers. With no
 *  `source` the image is the decoded frame and the ratio is 1. */
export function sigmaInTexels(width: number, height: number, p: SharpenParams, source: FrameSize = { width, height }): (x: number, y: number) => number {
  const sx = source.width / width;
  const sy = source.height / height;
  const scale = Math.max(width, height) / Math.max(source.width, source.height);
  return (x, y) => Math.max(SIGMA_FLOOR, sigmaAt((x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5, source.width, source.height, p) * scale);
}

/** The whole algorithm on an image that is the decoded frame (default) or a
 *  capped copy of a frame of `source` size, as the preview texture is. */
export function captureSharpen(img: RgbImage, p: SharpenParams, source?: FrameSize): RgbImage {
  const Y = luminance(img);
  const blend = blendFinal(blendRaw(Y, hotFlags(img, Y), p.sensitivity));
  const est = richardsonLucy(Y, p.iterations, sigmaInTexels(img.width, img.height, p, source));
  const out: RgbImage = { ...img, data: img.data.slice() };
  for (let i = 0; i < Y.data.length; i++) {
    const b = blend.data[i];
    if (b <= 0) continue;
    const Yn = b * est.data[i] + (1 - b) * Y.data[i];
    const factor = Yn / Math.max(Y.data[i], YMIN);
    const o = i * 3;
    out.data[o] *= factor;
    out.data[o + 1] *= factor;
    out.data[o + 2] *= factor;
  }
  return out;
}
