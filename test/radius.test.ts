import { describe, expect, it } from "vitest";
import type { SourceSample } from "../src/safelight";
import { FALLBACK_RADIUS, autoSensitivity, estimateRadius, maxNeighbourRatio } from "../src/radius";
import { blurredEdge, rgbImage } from "./scene";
import type { RgbImage } from "../src/model";

function sampleOf(img: RgbImage): SourceSample {
  const data = new Float32Array(img.width * img.height * 4);
  for (let i = 0; i < img.width * img.height; i++) {
    data[i * 4] = img.data[i * 3];
    data[i * 4 + 1] = img.data[i * 3 + 1];
    data[i * 4 + 2] = img.data[i * 3 + 2];
    data[i * 4 + 3] = 1;
  }
  return { data, width: img.width, height: img.height, x: 0, y: 0, sourceWidth: img.width * 3, sourceHeight: img.height * 3 };
}

/** A diagonal edge blurred by σ, so the diagonal neighbour pairs the estimator reads cross it. */
function diagonalEdgeRect(width: number, height: number, sigma: number): RgbImage {
  const edge = blurredEdge(width + height, 1, sigma, height);
  return rgbImage(width, height, (x, y) => {
    const o = Math.min(width + height - 1, Math.max(0, x - y + height)) * 3;
    return [edge.data[o], edge.data[o + 1], edge.data[o + 2]];
  });
}

function diagonalEdge(size: number, sigma: number): RgbImage {
  return diagonalEdgeRect(size, size, sigma);
}

/** The mirror image: the value depends on x + y, so the down-right pair crosses the edge and the down-left pair runs along it. */
function antiDiagonalEdge(size: number, sigma: number): RgbImage {
  const edge = blurredEdge(size * 2, 1, sigma, size);
  return rgbImage(size, size, (x, y) => {
    const o = Math.min(size * 2 - 1, Math.max(0, x + y)) * 3;
    return [edge.data[o], edge.data[o + 1], edge.data[o + 2]];
  });
}

describe("maxNeighbourRatio", () => {
  it("is 1 on a flat field and larger across a sharper edge", () => {
    const flat = sampleOf(rgbImage(32, 32, () => [0.3, 0.3, 0.3]));
    expect(maxNeighbourRatio({ width: 32, height: 32, data: flat.data.filter((_, i) => i % 4 === 1) })).toBe(1);
    const sharp = maxNeighbourRatio(green(diagonalEdge(64, 0.4)));
    const soft = maxNeighbourRatio(green(diagonalEdge(64, 0.9)));
    expect(sharp).toBeGreaterThan(soft);
    expect(soft).toBeGreaterThan(1);
  });

  it("skips pairs beside a clipped pixel", () => {
    const G = green(diagonalEdge(64, 0.4));
    expect(maxNeighbourRatio(G)).toBeGreaterThan(1);
    const clipped = { ...G, data: G.data.slice() };
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.abs(x - y) <= 1) clipped.data[y * 64 + x] = 0.95;
    expect(maxNeighbourRatio(clipped)).toBe(1);
  });

  it("reads the down-right pair as the mirror of the down-left one", () => {
    const diagonal = green(diagonalEdge(64, 0.4));
    const anti = green(antiDiagonalEdge(64, 0.4));
    expect(maxNeighbourRatio(anti)).toBeGreaterThan(1);
    expect(Math.abs(maxNeighbourRatio(anti) - maxNeighbourRatio(diagonal))).toBeLessThan(1e-9);
    const clipped = { ...anti, data: anti.data.slice() };
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.abs(x + y - 64) <= 1) clipped.data[y * 64 + x] = 0.95;
    expect(maxNeighbourRatio(clipped)).toBe(1);
  });
});

const W = 16;
const K = 8 * W + 8;
const UL = K - W - 1;
const UR = K - W + 1;
const DL = K + W - 1;
const DR = K + W + 1;
/** A clipped pixel's own pair with the 0.6 pixel, which no window reads: 0.95 / 0.6. */
const SPIKE = 0.95 / 0.6;

/** The largest ratio in a 16×16 plane of zeros, which the estimator ignores (at or under RAWEPS), with the given pixels set. */
function ratioOf(pixels: Record<number, number>): number {
  const data = new Float32Array(W * W);
  for (const [at, value] of Object.entries(pixels)) data[Number(at)] = value;
  return maxNeighbourRatio({ width: W, height: W, data });
}

describe("maxNeighbourRatio clipping windows", () => {
  it("reads a ratio of 2 from either pair, whichever pixel is larger", () => {
    expect(ratioOf({ [K]: 0.6, [DL]: 0.3 })).toBeCloseTo(2, 6);
    expect(ratioOf({ [K]: 0.6, [DR]: 0.3 })).toBeCloseTo(2, 6);
    expect(ratioOf({ [K]: 0.3, [DL]: 0.6 })).toBeCloseTo(2, 6);
    expect(ratioOf({ [K]: 0.3, [DR]: 0.6 })).toBeCloseTo(2, 6);
  });

  const upWindowOfPairOne: [string, number][] = [["up-left", UL], ["up-right", UR], ["down-right", DR]];
  it.each(upWindowOfPairOne)("skips the down-left pair of a larger pixel with a clipped %s neighbour", (_name, at) => {
    expect(ratioOf({ [K]: 0.6, [DL]: 0.3, [at]: 0.95 })).toBeCloseTo(SPIKE, 6);
  });

  const upWindowOfPairTwo: [string, number][] = [["up-left", UL], ["up-right", UR]];
  it.each(upWindowOfPairTwo)("skips the down-right pair of a larger pixel with a clipped %s neighbour", (_name, at) => {
    expect(ratioOf({ [K]: 0.6, [DR]: 0.3, [at]: 0.95 })).toBeCloseTo(SPIKE, 6);
  });

  it("skips the down-right pair when the pixel it pairs with is itself clipped", () => {
    expect(ratioOf({ [K]: 1, [DR]: 0.95 })).toBe(1);
  });

  const farWindowOfPairOne: [string, number][] = [["left", K - 2], ["lower-left", K + 2 * W - 2], ["lower-right", K + 2 * W]];
  it.each(farWindowOfPairOne)("skips the down-left pair of a larger neighbour with a clipped %s pixel beyond it", (_name, at) => {
    expect(ratioOf({ [K]: 0.3, [DL]: 0.6, [at]: 0.95 })).toBeCloseTo(SPIKE, 6);
  });

  const farWindowOfPairTwo: [string, number][] = [["right", K + 2], ["lower-left", K + 2 * W], ["lower-right", K + 2 * W + 2]];
  it.each(farWindowOfPairTwo)("skips the down-right pair of a larger neighbour with a clipped %s pixel beyond it", (_name, at) => {
    expect(ratioOf({ [K]: 0.3, [DR]: 0.6, [at]: 0.95 })).toBeCloseTo(SPIKE, 6);
  });

  it("skips either pair of a larger neighbour when the smaller pixel is itself clipped", () => {
    expect(ratioOf({ [K]: 0.95, [DL]: 1.9 })).toBe(1);
    expect(ratioOf({ [K]: 0.95, [DR]: 1.9 })).toBe(1);
  });

  it("ignores pairs no brighter than the lower limit", () => {
    expect(ratioOf({ [K]: 0.009, [DL]: 0.006 })).toBe(1);
    expect(ratioOf({ [K]: 0.009, [DR]: 0.006 })).toBe(1);
    expect(ratioOf({ [K]: 0.012, [DL]: 0.006 })).toBeCloseTo(2, 6);
  });

  it("visits rows 4 to height - 5 and columns 5 to width - 5 only", () => {
    const pairAt = (row: number, col: number) => ratioOf({ [row * W + col]: 0.6, [(row + 1) * W + col - 1]: 0.3 });
    expect(pairAt(4, 5)).toBeCloseTo(2, 6);
    expect(pairAt(W - 5, W - 5)).toBeCloseTo(2, 6);
    expect(pairAt(3, 8)).toBe(1);
    expect(pairAt(W - 4, 8)).toBe(1);
    expect(pairAt(8, 4)).toBe(1);
    expect(pairAt(8, W - 4)).toBe(1);
  });
});

function green(img: RgbImage) {
  const data = new Float32Array(img.width * img.height);
  for (let i = 0; i < data.length; i++) data[i] = img.data[i * 3 + 1];
  return { width: img.width, height: img.height, data };
}

describe("estimateRadius", () => {
  it("ranks blurs in order and stays within the slider range", () => {
    const radii = [0.4, 0.7, 1.0].map((s) => estimateRadius(sampleOf(diagonalEdge(1024, s)), false));
    expect(radii.every((r) => r.measured)).toBe(true);
    expect(radii[0].radius).toBeLessThan(radii[1].radius);
    expect(radii[1].radius).toBeLessThan(radii[2].radius);
    expect(radii[2].radius).toBeLessThanOrEqual(1.5);
    expect(radii[0].radius).toBeGreaterThan(0);
  });

  it("adds 0.2 for an X-Trans sensor", () => {
    const sample = sampleOf(diagonalEdge(1024, 0.6));
    const bayer = estimateRadius(sample, false).radius;
    const xtrans = estimateRadius(sample, true).radius;
    expect(xtrans).toBeCloseTo(Math.min(1.5, bayer + 0.2), 10);
  });

  it("falls back to 0.5 without a sample, on a small sample and on a flat one", () => {
    expect(estimateRadius(null, false)).toEqual({ radius: FALLBACK_RADIUS, measured: false });
    expect(estimateRadius(sampleOf(diagonalEdge(900, 0.6)), false)).toEqual({ radius: FALLBACK_RADIUS, measured: false });
    expect(estimateRadius(sampleOf(rgbImage(1024, 1024, () => [0.3, 0.3, 0.3])), false)).toEqual({ radius: FALLBACK_RADIUS, measured: false });
  });

  it("turns a ratio of 4 into sqrt(1 / ln 4), plus 0.2 for X-Trans", () => {
    const spike = sampleOf(rgbImage(1024, 1024, (x, y) => (x === 512 && y === 512 ? [0.8, 0.8, 0.8] : [0.2, 0.2, 0.2])));
    const expected = Math.sqrt(1 / Math.log(4));
    const bayer = estimateRadius(spike, false);
    const xtrans = estimateRadius(spike, true);
    expect(bayer.measured).toBe(true);
    expect(xtrans.measured).toBe(true);
    expect(Math.abs(bayer.radius - expected)).toBeLessThan(1e-6);
    expect(Math.abs(xtrans.radius - (expected + 0.2))).toBeLessThan(1e-6);
  });

  it("caps at 1.5 after the X-Trans offset is added", () => {
    const soft = sampleOf(diagonalEdge(1024, 2));
    const bayer = estimateRadius(soft, false).radius;
    expect(bayer).toBeGreaterThan(1.3);
    expect(bayer).toBeLessThan(1.5);
    expect(estimateRadius(soft, true).radius).toBe(1.5);
    expect(estimateRadius(sampleOf(diagonalEdge(1024, 3)), false).radius).toBe(1.5);
  });

  it("needs both sides of the sample to reach 1000 pixels", () => {
    const fallback = { radius: FALLBACK_RADIUS, measured: false };
    expect(estimateRadius(sampleOf(diagonalEdgeRect(1024, 900, 0.6)), false)).toEqual(fallback);
    expect(estimateRadius(sampleOf(diagonalEdgeRect(900, 1024, 0.6)), false)).toEqual(fallback);
    expect(estimateRadius(sampleOf(diagonalEdge(1000, 0.6)), false).measured).toBe(true);
  });
});

describe("autoSensitivity", () => {
  it("follows darktable's ISO table for a 14-bit sensor", () => {
    expect(autoSensitivity(100)).toBe(0.26);
    expect(autoSensitivity(600)).toBe(0.32);
    expect(autoSensitivity(undefined)).toBe(0.32);
    expect(autoSensitivity(1000)).toBe(0.36);
    expect(autoSensitivity(3200)).toBe(0.36);
    expect(autoSensitivity(50)).toBe(0.26);
  });

  it("truncates to the hundredth below, as darktable's int cast does", () => {
    expect(autoSensitivity(160)).toBe(0.26);
    expect(autoSensitivity(400)).toBe(0.29);
  });
});
