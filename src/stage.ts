// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// The three stages on the host's stage/prepass framework. The ping-pong carries
// three channels and a Richardson-Lucy half-step needs Y, tmp and est at once,
// so the blend is built by a stage of its own and handed on as an inter-stage
// variable; a view stage at the end of the pipeline paints either map for the
// Alt-drag preview. Keys mirrored between the mask and sharpen stages are the
// derived keys of params.ts; the estimates are its computed keys.

import {
  MASK_HELPERS,
  MASK_INLINE,
  MASK_PASS_BLUR_H,
  MASK_PASS_BLUR_V,
  MASK_PASS_GATE,
  MASK_PASS_LUMA,
  RL_REACH,
  SENTINEL_TEST,
  SHARPEN_INLINE,
  SHARPEN_PASS_INIT,
  SHARPEN_PASS_RL,
  SIGMA_HELPERS,
  VIEW_INLINE,
} from "./glsl";
import { BLEND_RADIUS } from "./model";
import {
  BLEND_VARIABLE,
  DEFAULT_ITERATIONS,
  DEFAULT_RADIUS,
  DEFAULT_SENSITIVITY,
  MASK_STAGE_ID,
  MAX_DRAWS,
  NO_ESTIMATE,
  RANGE,
  SHARPEN_STAGE_ID,
  SIGMA_VARIABLE,
  VIEW_STAGE_ID,
  stageDefaults,
} from "./params";
import type { ProcessingStageContribution, UniformDeclaration } from "./safelight";

const f = (key: string, def: number, range?: { min: number; max: number; step: number }, label?: string): UniformDeclaration => ({
  key,
  glslType: "float",
  default: def,
  ...(range ? { range: { ...range } } : {}),
  ...(label ? { label } : {}),
});

const int = (key: string, def: number, range?: { min: number; max: number; step: number }, label?: string): UniformDeclaration => ({
  ...f(key, def, range, label),
  glslType: "int",
});

const ONCE = { key: "on", max: 1 } as const;

const estimate = (key: string): UniformDeclaration => ({ ...f(key, NO_ESTIMATE), computed: true });

const mirror = (declaration: UniformDeclaration): UniformDeclaration => ({ ...declaration, computed: true });

export function maskStage(autoApply: boolean): ProcessingStageContribution {
  const on = mirror(f("on", stageDefaults(autoApply).on));
  const sensitivity = f("sensitivity", DEFAULT_SENSITIVITY, RANGE.sensitivity, "Contrast sensitivity");
  const radius = mirror(f("radius", DEFAULT_RADIUS));
  const boost = mirror(f("boost", 0));
  const center = mirror(f("center", 0));
  const auto = mirror(f("auto", 1));
  const autoRadius = estimate("autoRadius");
  const autoSensitivity = estimate("autoSensitivity");
  return {
    id: MASK_STAGE_ID,
    name: "Capture Sharpening mask",
    phase: "decode",
    priority: 10,
    windowSafe: true,
    uniforms: [on, sensitivity, radius, boost, center, auto, autoRadius, autoSensitivity],
    passes: [
      { glsl: MASK_PASS_LUMA, iterations: ONCE, reach: 0 },
      { glsl: MASK_PASS_GATE, helpers: MASK_HELPERS, iterations: ONCE, uniforms: [sensitivity, auto, autoSensitivity], reach: 2 },
      { glsl: MASK_PASS_BLUR_H, helpers: MASK_HELPERS, iterations: ONCE, reach: BLEND_RADIUS },
      { glsl: MASK_PASS_BLUR_V, helpers: MASK_HELPERS + SIGMA_HELPERS, iterations: ONCE, uniforms: [radius, boost, center, auto, autoRadius], reach: BLEND_RADIUS },
    ],
    glsl: MASK_INLINE,
    // The sentinel in x refuses a stageResult the passes did not write (glsl.ts).
    produces: [
      { name: BLEND_VARIABLE, glslType: "float", producer: `on > 0.5 && stageResult.x ${SENTINEL_TEST} ? clamp(stageResult.y, 0.0, 1.0) : 0.0` },
      { name: SIGMA_VARIABLE, glslType: "float", producer: `on > 0.5 && stageResult.x ${SENTINEL_TEST} ? stageResult.z : 0.0` },
    ],
    presetScope: "global",
  };
}

export function sharpenStage(autoApply: boolean): ProcessingStageContribution {
  const defaults = stageDefaults(autoApply);
  const on = f("on", defaults.on);
  const iterations = int("iterations", DEFAULT_ITERATIONS, RANGE.iterations, "Iterations");
  const radius = f("radius", DEFAULT_RADIUS, RANGE.radius, "Radius");
  const boost = f("boost", 0, RANGE.boost, "Corner boost");
  const center = f("center", 0, RANGE.center, "Sharp centre");
  const auto = f("auto", 1);
  const draws = mirror(int("draws", defaults.draws));
  const autoRadius = estimate("autoRadius");
  return {
    id: SHARPEN_STAGE_ID,
    name: "Capture Sharpening",
    phase: "decode",
    priority: 11,
    after: [MASK_STAGE_ID],
    windowSafe: true,
    uniforms: [on, iterations, radius, boost, center, auto, draws, autoRadius],
    passes: [
      { glsl: SHARPEN_PASS_INIT, iterations: ONCE, reach: 0 },
      { glsl: SHARPEN_PASS_RL, helpers: SIGMA_HELPERS, iterations: { key: "draws", max: MAX_DRAWS }, uniforms: [radius, boost, center, auto, autoRadius], reach: RL_REACH },
    ],
    glsl: SHARPEN_INLINE,
    consumes: [BLEND_VARIABLE],
    dormantWhen: { on: 0 },
    presetScope: "global",
  };
}

export function viewStage(): ProcessingStageContribution {
  return {
    id: VIEW_STAGE_ID,
    name: "Capture Sharpening view",
    phase: "output-encode",
    priority: 100000,
    // The display domain's own space, declared so the host clips nothing ahead
    // of it on a version 2 photo (needsClippedInput in stage-injection.ts).
    space: { encoding: "perceptual", primaries: "rec709" },
    glsl: VIEW_INLINE,
    // Set only by capture patches (Overlay.ts); never written to a photo's bag.
    uniforms: [{ key: "mode", glslType: "int", default: 0 }],
    consumes: [BLEND_VARIABLE, SIGMA_VARIABLE],
    dormantWhen: { mode: 0 },
    presetScope: "per-image",
  };
}

export function allStages(autoApply: boolean): [ProcessingStageContribution, ProcessingStageContribution, ProcessingStageContribution] {
  return [maskStage(autoApply), sharpenStage(autoApply), viewStage()];
}
