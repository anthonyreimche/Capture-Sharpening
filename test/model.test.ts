import { describe, expect, it } from "vitest";
import {
  BLEND_WEIGHTS,
  CLIP,
  DIAMOND,
  LUMA,
  SIGMA_FLOOR,
  SIGMA_MAX,
  SMALL,
  YMIN,
  blendMask,
  blendRaw,
  captureSharpen,
  hotFlags,
  kernelTaps,
  luminance,
  sigmaAt,
  sigmaInTexels,
  type SharpenParams,
} from "../src/model";
import { blurredEdge, edgeSlope, flatField, noiseField, withSpot } from "./scene";

const P: SharpenParams = { iterations: 8, radius: 0.6, sensitivity: 0.3, boost: 0, center: 0 };
const W = 64;
const H = 32;

describe("constants", () => {
  it("lists darktable's 21-pixel diamond", () => {
    expect(DIAMOND).toHaveLength(21);
    expect(DIAMOND.filter(([dx, dy]) => Math.abs(dx) === 2 && Math.abs(dy) === 2)).toHaveLength(0);
    expect(DIAMOND.filter(([, dy]) => dy === -2).map(([dx]) => dx)).toEqual([-1, 0, 1]);
  });

  it("normalizes the σ=2 blend blur", () => {
    expect(BLEND_WEIGHTS).toHaveLength(13);
    expect(BLEND_WEIGHTS.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(BLEND_WEIGHTS[6]).toBeGreaterThan(BLEND_WEIGHTS[5]);
    expect(BLEND_WEIGHTS[0]).toBeCloseTo(BLEND_WEIGHTS[12], 12);
  });
});

describe("kernelTaps", () => {
  it("picks the 5×5 circle below SMALL and the 9×9 circle at and above it, each summing to 1", () => {
    const small = kernelTaps(SMALL - 0.01);
    const large = kernelTaps(SMALL);
    expect(small).toHaveLength(21);
    expect(large).toHaveLength(69);
    expect(small.every((t) => t.dx * t.dx + t.dy * t.dy <= 6.25)).toBe(true);
    expect(large.every((t) => t.dx * t.dx + t.dy * t.dy <= 20.25)).toBe(true);
    expect(small.reduce((a, t) => a + t.w, 0)).toBeCloseTo(1, 10);
    expect(large.reduce((a, t) => a + t.w, 0)).toBeCloseTo(1, 10);
  });

  it("is a delta at the floor σ", () => {
    const taps = kernelTaps(1e-3);
    const centre = taps.find((t) => t.dx === 0 && t.dy === 0);
    expect(centre?.w).toBeCloseTo(1, 10);
  });
});

describe("sigmaAt", () => {
  const size = { width: 6000, height: 4000 };
  it("is the radius at the centre, tapers to 0 at the frame edge, and grows toward the corners with boost", () => {
    expect(sigmaAt(3000, 2000, size.width, size.height, P)).toBeCloseTo(0.6, 10);
    expect(sigmaAt(0, 2000, size.width, size.height, P)).toBe(0);
    expect(sigmaAt(4, 2000, size.width, size.height, P)).toBeCloseTo(0.3, 10);
    const boosted = { ...P, boost: 1, center: 0.2 };
    const sc = Math.hypot(100 - 2000, 100 - 3000) / 2000;
    const want = 0.6 + (1 + 8 * 0.04) * 1 * (sc - 0.5 - 0.2) ** 2;
    expect(sigmaAt(100, 100, size.width, size.height, boosted)).toBeCloseTo(want, 10);
    const corner = Math.hypot(40 - 2000, 40 - 3000) / 2000;
    expect(0.6 + 1.5 * (corner - 0.5) ** 2).toBeGreaterThan(SIGMA_MAX);
    expect(sigmaAt(40, 40, size.width, size.height, { ...P, boost: 1.5 })).toBeCloseTo(SIGMA_MAX, 10);
  });
});

describe("sigmaInTexels", () => {
  it("is the decoded frame's σ at every pixel of a native frame", () => {
    const p = { ...P, boost: 1, center: 0.2 };
    const sigma = sigmaInTexels(64, 32, p);
    let worst = 0;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 64; x++) worst = Math.max(worst, Math.abs(sigma(x, y) - Math.max(SIGMA_FLOOR, sigmaAt(x, y, 64, 32, p))));
    }
    expect(worst).toBeLessThan(1e-12);
  });

  it("tapers mirror-symmetrically at the frame edges", () => {
    const sigma = sigmaInTexels(64, 32, { ...P, center: 0 });
    for (let x = 0; x < 8; x++) expect(Math.abs(sigma(x, 16) - sigma(63 - x, 15))).toBeLessThan(1e-9);
  });
});

describe("luminance and hot flags", () => {
  const pixel = (r: number, g: number, b: number) => ({ width: 1, height: 1, data: new Float32Array([r, g, b]) });

  it("clamps the weighted sum, not the channels", () => {
    expect(luminance(pixel(-0.1, -0.02, 0.2)).data[0]).toBe(0);
    const g = Math.fround(-0.01);
    const want = Math.fround(Math.max(0, LUMA[0] * 0.5 + LUMA[1] * g + LUMA[2] * 0.5));
    expect(want).toBeGreaterThan(0.1);
    expect(luminance(pixel(0.5, -0.01, 0.5)).data[0]).toBeCloseTo(want, 9);
  });

  it("flags a channel strictly above CLIP, not at it", () => {
    const at = pixel(Math.fround(CLIP), Math.fround(CLIP), Math.fround(CLIP));
    const above = pixel(0.9001, 0.9001, 0.9001);
    expect(hotFlags(at, luminance(at)).data[0]).toBe(0);
    expect(hotFlags(above, luminance(above)).data[0]).toBe(1);
    // No float32 equals 0.9, so only a double-precision buffer can sit exactly on the threshold.
    const exact = { width: 1, height: 1, data: new Float64Array([CLIP, CLIP, CLIP]) as unknown as Float32Array };
    expect(hotFlags(exact, luminance(exact)).data[0]).toBe(0);
  });
});

describe("blend mask", () => {
  it("is 0 within the diamond of a clipped pixel and of a near-black pixel, and on the 2-pixel border", () => {
    const img = withSpot(withSpot(flatField(W, H, 0.5), 20, 16, 0.95), 44, 16, YMIN / 2);
    const Y = luminance(img);
    const hot = hotFlags(img, Y);
    const raw = blendRaw(Y, hot, 0.3);
    const mask = blendMask(img, 0.3);
    expect(hot.data[16 * W + 20]).toBe(1);
    expect(hot.data[16 * W + 44]).toBe(1);
    expect(hot.data[16 * W + 30]).toBe(0);
    for (const [dx, dy] of DIAMOND) {
      expect(raw.data[(16 + dy) * W + 20 + dx]).toBe(0);
      expect(raw.data[(16 + dy) * W + 44 + dx]).toBe(0);
    }
    expect(raw.data[1 * W + 30]).toBe(0);
    expect(raw.data[16 * W + 1]).toBe(0);
    expect(raw.data[(H - 2) * W + 30]).toBe(0);
    expect(mask.data[16 * W + 20]).toBeLessThan(0.05);
    expect(mask.data[16 * W + 44]).toBeLessThan(0.05);
    expect(mask.data[1 * W + 30]).toBeLessThan(0.05);
  });

  it("gates a flat field at darktable's offset, with no hot pixels", () => {
    const flat = flatField(32, 32, 0.5);
    const Y = luminance(flat);
    const hot = hotFlags(flat, Y);
    expect(hot.data.every((v) => v === 0)).toBe(true);
    const want = 1.01011 * (1 / (1 + Math.exp(-2.5 + 60 * 0.09)) - 0.01);
    expect(blendRaw(Y, hot, 0.3).data[16 * 32 + 16]).toBeCloseTo(want, 6);
  });

  it("passes a clean edge, and holds noise back more the higher the sensitivity", () => {
    const edge = blendMask(blurredEdge(W, H, 0.6), 0.3);
    expect(edge.data[16 * W + W / 2]).toBeGreaterThan(0.8);
    const interior = (mask: { data: Float32Array }) => {
      let sum = 0;
      for (let y = 8; y < H - 8; y++) for (let x = 8; x < W - 8; x++) sum += mask.data[y * W + x];
      return sum / ((H - 16) * (W - 16));
    };
    const noise = noiseField(W, H, 0.25, 0.003);
    const lax = interior(blendMask(noise, 0.3));
    const strict = interior(blendMask(noise, 0.6));
    expect(lax).toBeLessThan(0.2);
    expect(strict).toBeLessThan(0.01);
    expect(strict).toBeLessThan(lax);
    expect(interior(edge)).toBeLessThan(0.5);
  });
});

describe("captureSharpen", () => {
  it("steepens a blurred edge with each iteration and approaches the step", () => {
    const soft = blurredEdge(W, H, 0.6);
    const slopes = [0, 2, 8].map((iterations) => edgeSlope(captureSharpen(soft, { ...P, iterations }), W / 2 - 1, W / 2 + 1, 8, H - 8));
    expect(slopes[1]).toBeGreaterThan(slopes[0] * 1.1);
    expect(slopes[2]).toBeGreaterThan(slopes[1]);
    expect(slopes[2]).toBeLessThanOrEqual(0.6 + 1e-6);
  });

  it("leaves flat regions as they are", () => {
    const flat = flatField(W, H, 0.4);
    const out = captureSharpen(flat, P);
    for (let i = 0; i < out.data.length; i++) expect(Math.abs(out.data[i] - 0.4)).toBeLessThan(1e-6);
  });

  it("is the identity at 0 iterations", () => {
    const soft = blurredEdge(W, H, 0.6);
    expect(captureSharpen(soft, { ...P, iterations: 0 }).data).toEqual(soft.data);
  });

  it("scales every channel by the same factor", () => {
    const soft = blurredEdge(W, H, 0.6);
    soft.data[(16 * W + 30) * 3] *= 1.5;
    const out = captureSharpen(soft, P);
    const o = (16 * W + 31) * 3;
    expect(out.data[o] / soft.data[o]).toBeCloseTo(out.data[o + 1] / soft.data[o + 1], 6);
  });

  it("takes the σ map from the decoded frame when the image is a capped copy of it", () => {
    const soft = blurredEdge(W, H, 0.6);
    const native = captureSharpen(soft, P);
    const capped = captureSharpen(soft, P, { width: 2 * W, height: 2 * H });
    expect(edgeSlope(capped, W / 2 - 1, W / 2 + 1, 8, H - 8)).toBeLessThan(edgeSlope(native, W / 2 - 1, W / 2 + 1, 8, H - 8));
  });
});
