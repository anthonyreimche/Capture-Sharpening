// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// darktable's automatic capture radius (_calcRadiusBayer in capture.c) and its
// automatic contrast sensitivity (_get_variance_threshold), adapted to what
// Safelight hands an extension: the decoded green channel of the native
// centre sample instead of the CFA green sites. A green site keeps its own
// sample through AHD, so green-to-green diagonal pairs carry the native ratio
// and interpolated sites, being smoother, never set the maximum; the camera
// matrix dilutes it a little, so the estimate errs large, the safe side. Every
// pixel is visited where darktable steps over green sites, since the CFA phase
// is unknown here. A sample with no usable pair (a flat field, ratio 1) falls
// back to 0.5: darktable's sqrt(1 / log(1)) is infinite and its clamp turns it
// into 1.5, the strongest radius, on exactly the photos with nothing to measure.

import type { Plane } from "./model";
import type { SourceSample } from "./safelight";

export const RAWEPS = 0.005;
export const LOWER_LIMIT = 0.01;
export const UPPER_LIMIT = 0.9;
export const MIN_SAMPLE_EDGE = 1000;
export const FALLBACK_RADIUS = 0.5;
export const XTRANS_OFFSET = 0.2;
export const RADIUS_MAX = 1.5;

export interface RadiusEstimate {
  radius: number;
  /** False when the fallback stood in: no sample, a small one, or no edges. */
  measured: boolean;
}

export function greenPlane(sample: Pick<SourceSample, "data" | "width" | "height">): Plane {
  const data = new Float32Array(sample.width * sample.height);
  for (let i = 0; i < data.length; i++) data[i] = sample.data[i * 4 + 1];
  return { width: sample.width, height: sample.height, data };
}

/** The largest ratio between a pixel and its lower diagonal neighbours, over
 *  pairs that are lit, not too dark, and not beside a clipped pixel. */
export function maxNeighbourRatio(G: Plane): number {
  const { width, height, data } = G;
  let maxRatio = 1;
  for (let row = 4; row < height - 4; row++) {
    for (let col = 5; col < width - 4; col++) {
      const k = row * width + col;
      const v00 = data[k];
      if (v00 <= RAWEPS) continue;
      const v1m1 = data[k + width - 1];
      const v1p1 = data[k + width + 1];
      const upClipped = Math.max(data[k - width - 1], data[k - width + 1], v1p1) >= UPPER_LIMIT;

      const max0 = Math.max(v00, v1m1);
      if (v1m1 > RAWEPS && max0 > LOWER_LIMIT) {
        const min0 = Math.min(v00, v1m1);
        if (max0 > maxRatio * min0) {
          const clipped = max0 === v00 ? upClipped : Math.max(data[k - 2], v00, data[k + 2 * width - 2], data[k + 2 * width]) >= UPPER_LIMIT;
          if (!clipped) maxRatio = max0 / min0;
        }
      }

      const max1 = Math.max(v00, v1p1);
      if (v1p1 > RAWEPS && max1 > LOWER_LIMIT) {
        const min1 = Math.min(v00, v1p1);
        if (max1 > maxRatio * min1) {
          const clipped = max1 === v00 ? upClipped : Math.max(v00, data[k + 2], data[k + 2 * width], data[k + 2 * width + 2]) >= UPPER_LIMIT;
          if (!clipped) maxRatio = max1 / min1;
        }
      }
    }
  }
  return maxRatio;
}

export function estimateRadius(sample: SourceSample | null, xtrans: boolean): RadiusEstimate {
  const fallback: RadiusEstimate = { radius: FALLBACK_RADIUS, measured: false };
  if (!sample || sample.width < MIN_SAMPLE_EDGE || sample.height < MIN_SAMPLE_EDGE) return fallback;
  const maxRatio = maxNeighbourRatio(greenPlane(sample));
  if (maxRatio <= 1) return fallback;
  const radius = Math.sqrt(1 / Math.log(maxRatio)) + (xtrans ? XTRANS_OFFSET : 0);
  if (!Number.isFinite(radius)) return fallback;
  return { radius: Math.min(RADIUS_MAX, Math.max(0, radius)), measured: true };
}

/** darktable's default threshold, 0.4, less 0.07 and 0.01 for a sensor above 12
 *  and 14 bits (assumed: the decode doesn't report the raw white point), less
 *  0.012 per 100 ISO below 600 and more above, within ISO 100..1000, cut to the
 *  hundredth below: _capture_noise is `0.01f * (int)(100.0f * thr)`, a float32
 *  truncation toward zero. The epsilon keeps an exact hundredth that double
 *  arithmetic lands just under (26 as 25.999…) from dropping a step. */
export function autoSensitivity(iso: number | undefined): number {
  const base = 0.4 - 0.07 - 0.01;
  const clamped = Math.min(1000, Math.max(100, typeof iso === "number" && Number.isFinite(iso) ? iso : 600));
  const thr = base - (0.012 * (600 - clamped)) / 100;
  return Math.trunc(Math.fround(thr * 100) + 1e-4) / 100;
}
