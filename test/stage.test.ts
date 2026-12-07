import { describe, expect, it } from "vitest";
import { MASK_PASS_BLUR_V, MASK_PASS_GATE, MASK_PASS_LUMA, RESULT_SENTINEL, SHARPEN_INLINE, SHARPEN_PASS_INIT, SHARPEN_PASS_RL, SIGMA_HELPERS, glslLiteral } from "../src/glsl";
import { CLIP, SIGMA_MAX, SMALL, YMIN } from "../src/model";
import { BLEND_VARIABLE, DERIVED_KEYS, EDIT_KEYS, KEY, MASK_STAGE_ID, MAX_DRAWS, SHARPEN_STAGE_ID, SIGMA_VARIABLE, VIEW_STAGE_ID } from "../src/params";
import { allStages, maskStage, sharpenStage, viewStage } from "../src/stage";
import { passFetches } from "./fetch-budget";

const ENGINE = ["uTexel", "uPassIndex", "uPassCount", "uSrcLinear", "uSourceSize", "uPassRect"];

describe("the three stages", () => {
  it("run in decode order, mask before sharpen, with the view last", () => {
    const [mask, sharpen, view] = allStages(true);
    expect(mask.id).toBe(MASK_STAGE_ID);
    expect(sharpen.id).toBe(SHARPEN_STAGE_ID);
    expect(view.id).toBe(VIEW_STAGE_ID);
    expect([mask.phase, sharpen.phase, view.phase]).toEqual(["decode", "decode", "output-encode"]);
    expect(mask.priority).toBe(10);
    expect(sharpen.priority).toBe(11);
    expect(sharpen.after).toEqual([MASK_STAGE_ID]);
    expect(view.priority).toBe(100000);
    expect([mask.presetScope, sharpen.presetScope, view.presetScope]).toEqual(["global", "global", "per-image"]);
    expect(view.space).toEqual({ encoding: "perceptual", primaries: "rec709" });
  });

  it("run on a crop of the photo, each pass declaring how far one draw reaches", () => {
    const [mask, sharpen] = allStages(true);
    expect(mask.windowSafe).toBe(true);
    expect(sharpen.windowSafe).toBe(true);
    expect(mask.passes?.map((p) => p.reach)).toEqual([0, 2, 6, 6]);
    expect(sharpen.passes?.map((p) => p.reach)).toEqual([0, 4]);
  });

  it("hand the blend and the radius map on as inter-stage variables", () => {
    const [mask, sharpen, view] = allStages(true);
    expect(mask.produces?.map((p) => p.name)).toEqual([BLEND_VARIABLE, SIGMA_VARIABLE]);
    expect(sharpen.consumes).toEqual([BLEND_VARIABLE]);
    expect(view.consumes).toEqual([BLEND_VARIABLE, SIGMA_VARIABLE]);
    expect(sharpen.glsl).toContain(`isv_${BLEND_VARIABLE}`);
    expect(view.glsl).toContain(`isv_${SIGMA_VARIABLE}`);
  });

  it("take their on and draws defaults from the setting", () => {
    const on = sharpenStage(true);
    const off = sharpenStage(false);
    const pick = (s: ReturnType<typeof sharpenStage>, key: string) => s.uniforms.find((u) => u.key === key)?.default;
    expect(pick(on, "on")).toBe(1);
    expect(pick(on, "draws")).toBe(16);
    expect(pick(off, "on")).toBe(0);
    expect(pick(off, "draws")).toBe(0);
    expect(maskStage(true).uniforms.find((u) => u.key === "on")?.default).toBe(1);
    expect(maskStage(false).uniforms.find((u) => u.key === "on")?.default).toBe(0);
  });

  it("declares the slider keys with their ranges and labels on the stage that owns them", () => {
    const sharpen = sharpenStage(true);
    const mask = maskStage(true);
    expect(sharpen.uniforms.map((u) => u.key)).toEqual(["on", "iterations", "radius", "boost", "center", "auto", "draws", "autoRadius"]);
    expect(mask.uniforms.map((u) => u.key)).toEqual(["on", "sensitivity", "radius", "boost", "center", "auto", "autoRadius", "autoSensitivity"]);
    expect(sharpen.uniforms.find((u) => u.key === "iterations")).toMatchObject({ glslType: "int", default: 8, range: { min: 1, max: 25, step: 1 }, label: "Iterations" });
    expect(mask.uniforms.find((u) => u.key === "sensitivity")).toMatchObject({ default: 0.32, label: "Contrast sensitivity" });
    expect(sharpen.uniforms.find((u) => u.key === "auto")?.label).toBeUndefined();
    expect(KEY.draws).toBe(`${SHARPEN_STAGE_ID}.draws`);
  });

  // The estimates and the mirrors are worked out by the extension, so History,
  // Copy Settings, presets and Keyframes leave them alone; the sliders' own keys
  // stay edits.
  it("declares the per-photo estimates and the mirrored keys computed and nothing else", () => {
    const computed = (s: ReturnType<typeof sharpenStage>) => s.uniforms.filter((u) => u.computed === true).map((u) => u.key);
    expect(computed(sharpenStage(true))).toEqual(["draws", "autoRadius"]);
    expect(computed(maskStage(true))).toEqual(["on", "radius", "boost", "center", "auto", "autoRadius", "autoSensitivity"]);
    for (const stage of [sharpenStage(true), maskStage(true)]) {
      for (const u of stage.uniforms.filter((d) => d.computed && d.key.startsWith("auto") && d.key !== "auto")) expect(u).toMatchObject({ default: -1 });
      for (const pass of stage.passes ?? []) {
        for (const u of pass.uniforms ?? []) {
          const declared = stage.uniforms.find((d) => d.key === u.key);
          expect(u.computed === true).toBe(declared?.computed === true);
        }
      }
    }
    expect(maskStage(true).uniforms.find((u) => u.key === "auto")?.default).toBe(1);
  });

  it("keeps every computed key out of the edit keys and every mirror in the computed set", () => {
    const stages = [maskStage(true), sharpenStage(true)];
    const computed = stages.flatMap((s) => s.uniforms.filter((u) => u.computed).map((u) => `${s.id}.${u.key}`));
    for (const key of DERIVED_KEYS) expect(computed).toContain(key);
    for (const key of EDIT_KEYS) expect(computed).not.toContain(key);
  });

  it("select the estimate while auto is on and one is held, else the slider's value", () => {
    expect(SIGMA_HELPERS).toContain("auto > 0.5 && autoRadius > 0.0 ? autoRadius : radius");
    expect(MASK_PASS_GATE).toContain("auto > 0.5 && autoSensitivity >= 0.0 ? autoSensitivity : sensitivity");
    const [mask, sharpen] = allStages(true);
    const keys = (i: number, s = mask) => s.passes?.[i].uniforms?.map((u) => u.key);
    expect(keys(1)).toEqual(["sensitivity", "auto", "autoSensitivity"]);
    expect(keys(3)).toEqual(["radius", "boost", "center", "auto", "autoRadius"]);
    expect(keys(1, sharpen)).toEqual(["radius", "boost", "center", "auto", "autoRadius"]);
  });

  // The mask stage hands on values the sharpen and view stages consume, so
  // core would ignore a dormantWhen there.
  it("leave the sharpen and view stages out while they are at rest", () => {
    const [mask, sharpen, view] = allStages(true);
    expect(sharpen.dormantWhen).toEqual({ on: 0 });
    expect(view.dormantWhen).toEqual({ mode: 0 });
    expect(mask.dormantWhen).toBeUndefined();
  });

  it("keeps the view switch off by default, with no slider of its own", () => {
    expect(viewStage().uniforms).toEqual([{ key: "mode", glslType: "int", default: 0 }]);
    expect(viewStage().passes).toBeUndefined();
  });

  it("gates every pass on `on` and the iteration on `draws`", () => {
    const mask = maskStage(true);
    const sharpen = sharpenStage(true);
    expect(mask.passes?.map((p) => p.iterations)).toEqual([{ key: "on", max: 1 }, { key: "on", max: 1 }, { key: "on", max: 1 }, { key: "on", max: 1 }]);
    expect(sharpen.passes?.map((p) => p.iterations)).toEqual([{ key: "on", max: 1 }, { key: "draws", max: MAX_DRAWS }]);
    expect(sharpen.glsl).toContain("on > 0.5");
  });

  it("keeps the view switch out of every pass and reads no core uniform but the engine's", () => {
    for (const stage of allStages(true)) {
      for (const pass of stage.passes ?? []) {
        const text = `${pass.helpers ?? ""}\n${pass.glsl}`;
        expect(text).not.toContain("mode");
        expect(text).not.toContain("isv_");
        for (const u of text.match(/\bu[A-Z]\w*/g) ?? []) expect(ENGINE).toContain(u);
      }
    }
  });

  it("formats the model's constants into the shaders", () => {
    const [mask, sharpen, view] = allStages(true);
    const rl = sharpen.passes?.[1];
    expect(rl?.glsl).toContain(glslLiteral(SMALL));
    expect(rl?.glsl).toContain(glslLiteral(YMIN));
    expect(mask.passes?.[3].helpers).toContain(glslLiteral(SIGMA_MAX));
    expect(view.glsl).toContain(glslLiteral(SIGMA_MAX));
  });
});

describe("the shaders mirror the model's corrected maths", () => {
  it("clamp the luminance sum only, so a negative channel can pull Y to zero", () => {
    expect(MASK_PASS_LUMA).not.toContain("max(c, 0.0)");
    expect(SHARPEN_PASS_INIT).not.toContain("max(c, 0.0)");
    expect(MASK_PASS_LUMA).toContain("max(0.0, dot(c, ");
    expect(SHARPEN_PASS_INIT).toContain("max(0.0, dot(c, ");
  });

  it("test clipping with a strict greater-than", () => {
    expect(MASK_PASS_LUMA).toContain(`> ${glslLiteral(CLIP)}`);
    expect(MASK_PASS_LUMA).not.toContain(">=");
  });

  it("place the radius map on integer pixel indices of the photo, not pixel centres", () => {
    expect(SIGMA_HELPERS).toContain("sourceUv(uv) * full - 0.5");
  });

  it("take the photo's size from the pixels a pass covers, and the density from those alone", () => {
    expect(SIGMA_HELPERS).toContain("vec2 full = covered / uPassRect.zw;");
    expect(SIGMA_HELPERS).toContain("max(res.x, res.y) / max(covered.x, covered.y)");
  });

  it("round the pass size before testing the border", () => {
    expect(MASK_PASS_GATE).toContain("floor(1.0 / uTexel + 0.5)");
  });
});

describe("result sentinels", () => {
  // The host binds the raw source or another stage's result as stageResult
  // when a chain did not run; only a chain that ran holds the sentinel.
  it("are written by the last mask pass, the sharpen init and the multiply draws", () => {
    const sentinel = glslLiteral(RESULT_SENTINEL);
    expect(MASK_PASS_BLUR_V).toContain(sentinel);
    expect(SHARPEN_PASS_INIT).toContain(sentinel);
    expect(SHARPEN_PASS_RL).toContain(sentinel);
  });

  it("are tested in each stage's own channel before its result is used", () => {
    const [mask, sharpen] = allStages(true);
    const producers = (mask.produces ?? []).map((p) => p.producer);
    expect(producers).toHaveLength(2);
    for (const producer of producers) expect(producer).toContain("stageResult.x < -1000.0");
    expect(SHARPEN_INLINE).toContain("stageResult.y < -1000.0");
    expect(sharpen.glsl).toBe(SHARPEN_INLINE);
  });
});

describe("GPU cost", () => {
  it("stays within the per-draw fetch budget and the draw budget", () => {
    const [mask, sharpen] = allStages(true);
    const maskFetches = (mask.passes ?? []).map(passFetches);
    expect(maskFetches).toEqual([1, 22, 14, 14]);
    const sharpenFetches = (sharpen.passes ?? []).map(passFetches);
    expect(sharpenFetches).toEqual([1, 107]);
    expect(Math.max(...maskFetches, ...sharpenFetches)).toBeLessThanOrEqual(108);
    const draws = (mask.passes?.length ?? 0) + 1 + MAX_DRAWS;
    expect(draws).toBe(55);
  });
});
