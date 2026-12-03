// The three stages on the real renderer (run via `npm run test:gpu`): every
// pass compiles on a real GLSL ES 3.00 driver, the rendered change matches the
// CPU reference through the host's prepass plumbing and inter-stage variables,
// the held estimates stand in for the sliders while auto is on,
// the radius scales with uSourceSize when the texture is a capped copy of the
// decode, off and a bitmap source are bit-exact no-ops, and the view stage
// paints the two maps. An untouched photo (an empty bag) is sharpened with the
// stages' defaults on a RAW and left alone on a bitmap, and a sharpen stage that
// draws no Richardson-Lucy step changes nothing. The open probe hands the
// working colour through on the current process version, so the captured frame
// is the scene's own values.

import { describe, expect, it } from "vitest";
import { CURRENT_PROCESS_VERSION } from "@/catalog/types";
import type { ProcessingStageContribution } from "@/extensions/types";
import type { WebGLRenderer } from "@/rendering/webgl/renderer";
import { OPEN_PROBE, floatImage, identityParams, rendererBuildError, withRenderer, worstDifference, type FloatImage, type Frame } from "@/rendering/webgl/webgl.test-support";
import { SIGMA_MAX, blendMask, captureSharpen, sigmaInTexels, type RgbImage, type SharpenParams } from "@capture/model";
import { KEY } from "@capture/params";
import { allStages } from "@capture/stage";
import { blurredEdge, upsample2x, withSpot } from "@capture-test/scene";

const W = 1024;
const H = 256;
const P: SharpenParams = { iterations: 8, radius: 0.6, sensitivity: 0.3, boost: 0.8, center: 0.1 };
const SCENE: RgbImage = withSpot(blurredEdge(W, H, 0.6), 700, 128, 0.95);
const STAGES = allStages(true) as ProcessingStageContribution[];
const ON = {
  [KEY.on]: 1,
  [KEY.maskOn]: 1,
  [KEY.iterations]: P.iterations,
  [KEY.draws]: 2 * P.iterations,
  [KEY.radius]: P.radius,
  [KEY.maskRadius]: P.radius,
  [KEY.sensitivity]: P.sensitivity,
  [KEY.boost]: P.boost,
  [KEY.maskBoost]: P.boost,
  [KEY.center]: P.center,
  [KEY.maskCenter]: P.center,
};
const OFF = { ...ON, [KEY.on]: 0, [KEY.maskOn]: 0, [KEY.draws]: 0 };

function source(img: RgbImage): FloatImage {
  return floatImage(img.width, img.height, (x, y) => {
    const o = (y * img.width + x) * 3;
    return [img.data[o], img.data[o + 1], img.data[o + 2]];
  });
}

function frame(bag: Record<string, unknown> | null, image: FloatImage | ImageBitmap = source(SCENE), maxEdge?: number): Frame {
  return withRenderer({ stages: bag ? STAGES : [], pipeline: OPEN_PROBE }, (renderer: WebGLRenderer) => {
    if (maxEdge === undefined) renderer.setImage(image);
    else renderer.setImage(image, maxEdge);
    renderer.setParams(identityParams({ processVersion: CURRENT_PROCESS_VERSION }));
    if (bag) renderer.setContributedParams(bag);
    const f = renderer.captureFloatFrame();
    if (!f) throw new Error("captureFloatFrame returned null");
    return f;
  });
}

/** A camera-rendered source with SCENE's structure; `tint` turns its value into a colour. */
async function bitmapOf(tint: (v: number) => readonly [number, number, number]): Promise<ImageBitmap> {
  const pixels = new ImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const rgb = tint(SCENE.data[i * 3]);
    for (let ch = 0; ch < 3; ch++) pixels.data[i * 4 + ch] = Math.round(rgb[ch] * 255);
    pixels.data[i * 4 + 3] = 255;
  }
  return createImageBitmap(pixels);
}

/** Largest relative difference over the interior, where the CPU value is lit. */
function worstRelative(gpu: Frame, cpu: RgbImage, inset = 8): number {
  let worst = 0;
  for (let y = inset; y < cpu.height - inset; y++) {
    for (let x = inset; x < cpu.width - inset; x++) {
      for (let ch = 0; ch < 3; ch++) {
        const want = cpu.data[(y * cpu.width + x) * 3 + ch];
        if (want < 0.05) continue;
        const got = gpu.data[(y * gpu.width + x) * 4 + ch];
        worst = Math.max(worst, Math.abs(got - want) / want);
      }
    }
  }
  return worst;
}

describe("capture sharpening on the GPU", () => {
  it("compiles every pass and the view stage", () => {
    expect(rendererBuildError({ stages: STAGES })).toBeNull();
  });

  it("captures the scene as it is with the stages off", () => {
    expect(worstRelative(frame(OFF), SCENE)).toBeLessThan(2e-3);
  });

  it("is a bit-exact no-op when off", () => {
    expect(frame(OFF).data).toEqual(frame(null).data);
  });

  it("matches the CPU reference within half-float precision", () => {
    const cpu = captureSharpen(SCENE, P);
    expect(worstRelative(frame(ON), cpu)).toBeLessThan(0.005);
  });

  it("sharpens with the held estimates while auto is on, and with the sliders' values once it is off", () => {
    const estimates = { [KEY.autoRadius]: P.radius, [KEY.maskAutoRadius]: P.radius, [KEY.autoSensitivity]: P.sensitivity };
    const sliders = { [KEY.radius]: 1.2, [KEY.maskRadius]: 1.2, [KEY.sensitivity]: 0.6 };
    const cpu = captureSharpen(SCENE, P);
    expect(worstRelative(frame({ ...ON, ...sliders, ...estimates }), cpu)).toBeLessThan(0.005);
    const manual = frame({ ...ON, ...sliders, ...estimates, [KEY.auto]: 0, [KEY.maskAuto]: 0 });
    expect(worstRelative(manual, captureSharpen(SCENE, { ...P, radius: 1.2, sensitivity: 0.6 }))).toBeLessThan(0.005);
    expect(worstRelative(manual, cpu)).toBeGreaterThan(0.005);
  });

  it("scales the radius to the capped texture from uSourceSize", () => {
    const decoded = upsample2x(SCENE);
    const cpu = captureSharpen(SCENE, P, { width: decoded.width, height: decoded.height });
    const gpu = frame(ON, source(decoded), W);
    expect(gpu.width).toBe(W);
    expect(worstRelative(gpu, cpu)).toBeLessThan(0.005);
    const native = captureSharpen(SCENE, P);
    expect(worstRelative(gpu, native)).toBeGreaterThan(0.005);
  });

  it("leaves a bitmap source untouched", async () => {
    const bitmap = await bitmapOf((v) => [v, v, v]);
    try {
      const plain = frame(null, bitmap);
      const sharpened = frame(ON, bitmap);
      expect(sharpened.data).toEqual(plain.data);
    } finally {
      bitmap.close();
    }
  });

  it("an untouched bitmap is left alone", async () => {
    // Coloured: a stage that took the raw source for its result would leave
    // greys alone and shift every hue.
    const bitmap = await bitmapOf((v) => [v, 0.5 * v, 1 - v]);
    try {
      expect(worstDifference(frame({}, bitmap), frame(null, bitmap))).toBe(0);
    } finally {
      bitmap.close();
    }
  });

  it("an untouched RAW sharpens with the defaults", () => {
    const cpu = captureSharpen(SCENE, { iterations: 8, radius: 0.5, sensitivity: 0.32, boost: 0, center: 0 });
    // The scene as it is lies outside the tolerance, so a frame the stages leave alone fails.
    expect(worstRelative(frame(null), cpu)).toBeGreaterThan(5e-3);
    expect(worstRelative(frame({}), cpu)).toBeLessThan(5e-3);
  });

  it("an idle sharpen stage with on set is the identity", () => {
    // `on` still draws the init pass (its count is `{ key: "on", max: 1 }`), so
    // the chain holds est = Y with the sentinel and the inline multiplies by
    // Y / Y: no Richardson-Lucy step means no change, to the bit.
    expect(worstDifference(frame({ ...ON, [KEY.draws]: 0 }), frame(null))).toBe(0);
  });

  it("paints the blend mask and the radius map through the view stage", () => {
    const blend = blendMask(SCENE, P.sensitivity);
    const view1 = frame({ ...ON, [KEY.viewMode]: 1 });
    let worst = 0;
    for (let y = 8; y < H - 8; y++) {
      for (let x = 8; x < W - 8; x++) {
        const o = (y * W + x) * 4;
        expect(view1.data[o]).toBe(view1.data[o + 1]);
        worst = Math.max(worst, Math.abs(view1.data[o] - blend.data[y * W + x]));
      }
    }
    expect(worst).toBeLessThan(3e-3);

    const sigma = sigmaInTexels(W, H, P);
    const view2 = frame({ ...ON, [KEY.viewMode]: 2 });
    for (const [x, y] of [[512, 128], [40, 20], [980, 240], [700, 128], [1, 128], [1022, 128], [512, 4], [512, 247]]) {
      const got = view2.data[(y * W + x) * 4] * SIGMA_MAX;
      expect(Math.abs(got - sigma(x, y)), `σ at (${x}, ${y})`).toBeLessThan(0.02);
    }
  });
});
