// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// The GPU side of model.ts, formatted from its constants. Every helper is
// prefixed `cs`; uniform keys are rewritten by whole-identifier replace, so the
// bodies name `on`, `sensitivity`, `radius`, `boost`, `center`, `auto`,
// `autoRadius`, `autoSensitivity` and `mode` only as those params. While `auto`
// is on, an estimate the bag holds (0 or more) stands in for the slider's value. `half` is reserved in GLSL ES, hence `mid` for the centre.
//
// Channels. Mask stage: x = Y, then y = hot flag → raw blend → blurred blend,
// z = raw blend during the blur, then σ in decoded pixels for the view; the
// last pass puts RESULT_SENTINEL in x, which nothing reads after it.
// Sharpen stage: x = Y, y = tmp (Y / blur(est)), z = est; even draws write y,
// odd draws write z and put RESULT_SENTINEL in y, which no even draw reads. The
// init pass writes it too and the last draw is always odd, so a chain that ran
// ends with y at the sentinel.
//
// A bitmap or the camera preview (uSrcLinear false) is left alone because the
// luma pass marks every pixel hot, so the blend reads 0, and the RL pass returns
// early, so est stays Y. A chain that did not run is refused by the sentinels:
// for an idle stage, one starved of a texture unit or one whose pass failed to
// compile, the host binds the raw source or another stage's result as
// stageResult, and neither holds the sentinel in that stage's channel (mask x,
// sharpen y), so the producers and the inline apply nothing.

import {
  BLEND_RADIUS,
  BLEND_WEIGHTS,
  BORDER_TAPER,
  CLIP,
  LARGE_R2,
  LUMA,
  NORM_MIN,
  SIGMA_FLOOR,
  SIGMA_MAX,
  SMALL,
  SMALL_R2,
  YMIN,
} from "./model";
import { BLEND_VARIABLE, SIGMA_VARIABLE } from "./params";

/** A GLSL float literal that always carries a decimal point, so integers do
 *  not become int literals and exponents stay valid. */
export function glslLiteral(v: number): string {
  const s = v.toPrecision(10);
  if (/e/i.test(s)) {
    const [mantissa, exponent] = s.split(/e/i);
    const m = mantissa.includes(".") ? mantissa : `${mantissa}.0`;
    return `${m}e${Number(exponent)}`;
  }
  return s.includes(".") ? s : `${s}.0`;
}

const lit = glslLiteral;
const LUMA_VEC = `vec3(${lit(LUMA[0])}, ${lit(LUMA[1])}, ${lit(LUMA[2])})`;

/** Marks a pass chain's result as its own (see the channel notes above).
 *  Exact in half float, and far below anything a source or a result holds. */
export const RESULT_SENTINEL = -1e4;
/** The GLSL comparison that accepts RESULT_SENTINEL without relying on exact equality. */
export const SENTINEL_TEST = "< -1000.0";

/** The σ map (model.ts sigmaAt) at a pass UV, in decoded-frame pixels and in
 *  this pass's texels. uSourceSize is the decoded pixels the pass covers and
 *  uPassRect where they sit in the photo (the whole photo, or a zoomed view's
 *  crop of it); while uSourceSize reads zero (no source yet) the pass
 *  resolution stands in. */
export const SIGMA_HELPERS = `
float csSigmaSource(vec2 uv) {
  vec2 res = 1.0 / uTexel;
  vec2 covered = uSourceSize.x > 0.0 ? uSourceSize : res;
  vec2 full = covered / uPassRect.zw;
  vec2 px = sourceUv(uv) * full - 0.5;
  vec2 mid = full * 0.5;
  float mdim = min(mid.x, mid.y);
  float sc = length(px - mid) / mdim;
  float cboost = 1.0 + 8.0 * center * center;
  float corr = cboost * boost * pow(max(0.0, sc - 0.5 - center), 2.0);
  float d = max(0.0, min(min(px.x, px.y), min(full.x - px.x - 1.0, full.y - px.y - 1.0)));
  float r = auto > 0.5 && autoRadius > 0.0 ? autoRadius : radius;
  return min(${lit(SIGMA_MAX)}, (r + corr) * min(${lit(BORDER_TAPER)}, d) / ${lit(BORDER_TAPER)});
}
float csSigmaPass(vec2 uv) {
  vec2 res = 1.0 / uTexel;
  vec2 covered = uSourceSize.x > 0.0 ? uSourceSize : res;
  return max(${lit(SIGMA_FLOOR)}, csSigmaSource(uv) * max(res.x, res.y) / max(covered.x, covered.y));
}
`;

const blendWeightChain = BLEND_WEIGHTS.slice(BLEND_RADIUS)
  .map((w, i) => ({ w, i }))
  .reduceRight((rest, { w, i }) => `(i == ${i} ? ${lit(w)} : ${rest})`, "0.0");

/** One tap of the 21-pixel diamond: Y, Y² and the hot flag at an offset. */
export const MASK_HELPERS = `
vec3 csTap(vec2 q, int dx, int dy) {
  vec3 s = readPrev((q + vec2(float(dx), float(dy)) + 0.5) * uTexel);
  return vec3(s.x, s.x * s.x, s.y);
}
float csBlendW(int i) { i = i < 0 ? -i : i; return ${blendWeightChain}; }
`;

export const MASK_PASS_LUMA = `
{
  float Y = max(0.0, dot(c, ${LUMA_VEC}));
  float hot = (!uSrcLinear || max(c.r, max(c.g, c.b)) > ${lit(CLIP)} || Y < ${lit(YMIN)}) ? 1.0 : 0.0;
  c = vec3(Y, hot, 0.0);
}`;

export const MASK_PASS_GATE = `
{
  vec2 res = floor(1.0 / uTexel + 0.5);
  vec2 p = floor(vUv * res);
  vec2 q = clamp(p, vec2(2.0), res - 3.0);
  vec3 acc = vec3(0.0);
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      acc += csTap(q, dx, dy);
    }
  }
  for (int dx = -1; dx <= 1; dx++) {
    acc += csTap(q, dx, -2);
    acc += csTap(q, dx, 2);
  }
  float mean = max(acc.x / 21.0, ${lit(NORM_MIN)});
  float sd = sqrt(max(0.0, acc.y - acc.x * acc.x / 21.0) / 21.0);
  float t = log(1.0 + sd / sqrt(mean));
  float sens = auto > 0.5 && autoSensitivity >= 0.0 ? autoSensitivity : sensitivity;
  float offset = -2.5 + 60.0 * sens * sens;
  float weight = 1.0 / (1.0 + exp(offset - 200.0 * t));
  bool border = p.x < 2.0 || p.y < 2.0 || p.x > res.x - 3.0 || p.y > res.y - 3.0;
  float mask = (border || acc.z > 0.5) ? 0.0 : 1.0;
  c = vec3(c.x, clamp(mask * 1.01011 * (weight - 0.01), 0.0, 1.0), 0.0);
}`;

export const MASK_PASS_BLUR_H = `
{
  float acc = 0.0;
  for (int i = -${BLEND_RADIUS}; i <= ${BLEND_RADIUS}; i++) {
    acc += csBlendW(i) * readPrev(vUv + vec2(float(i), 0.0) * uTexel).y;
  }
  c = vec3(c.x, acc, c.y);
}`;

export const MASK_PASS_BLUR_V = `
{
  float acc = 0.0;
  for (int i = -${BLEND_RADIUS}; i <= ${BLEND_RADIUS}; i++) {
    acc += csBlendW(i) * readPrev(vUv + vec2(0.0, float(i)) * uTexel).y;
  }
  float raw = c.z;
  float w = 1.0 / (1.0 + exp(5.0 - 10.0 * (raw - acc)));
  c = vec3(${lit(RESULT_SENTINEL)}, clamp(w * raw + (1.0 - w) * acc, 0.0, 1.0), csSigmaSource(vUv));
}`;

/** The mask stage changes nothing itself; its result reaches the sharpen and
 *  view stages as inter-stage variables (stage.ts produces). */
export const MASK_INLINE = `
{
  lin = lin;
}`;

export const SHARPEN_PASS_INIT = `
{
  float Y = max(0.0, dot(c, ${LUMA_VEC}));
  c = vec3(Y, ${lit(RESULT_SENTINEL)}, Y);
}`;

/** The widest Gaussian a Richardson-Lucy draw sums, in texels on each side. */
export const RL_REACH = 4;

function rlLoop(reach: number, r2max: number): string {
  return `
      for (int dy = -${reach}; dy <= ${reach}; dy++) {
        for (int dx = -${reach}; dx <= ${reach}; dx++) {
          float r2 = float(dx * dx + dy * dy);
          if (r2 <= ${lit(r2max)}) {
            float w = exp(-r2 / (2.0 * s * s));
            vec3 n = readPrev(vUv + vec2(float(dx), float(dy)) * uTexel);
            acc += w * (mul ? n.y : n.z);
            wsum += w;
          }
        }
      }`;
}

export const SHARPEN_PASS_RL = `
{
  if (uSrcLinear) {
    bool mul = (uPassIndex % 2) == 1;
    float s = csSigmaPass(vUv);
    float acc = 0.0;
    float wsum = 0.0;
    if (s < ${lit(SMALL)}) {${rlLoop(2, SMALL_R2)}
    } else {${rlLoop(RL_REACH, LARGE_R2)}
    }
    float blurred = acc / wsum;
    c = mul ? vec3(c.x, ${lit(RESULT_SENTINEL)}, c.z * blurred) : vec3(c.x, c.x / max(blurred, ${lit(YMIN)}), c.z);
  }
}`;

export const SHARPEN_INLINE = `
if (on > 0.5 && stageResult.y ${SENTINEL_TEST} && isv_${BLEND_VARIABLE} > 0.0) {
  float Y = stageResult.x;
  float Yn = mix(Y, stageResult.z, clamp(isv_${BLEND_VARIABLE}, 0.0, 1.0));
  lin *= Yn / max(Y, ${lit(YMIN)});
}`;

export const VIEW_INLINE = `
if (mode == 1) {
  c = vec3(isv_${BLEND_VARIABLE});
} else if (mode == 2) {
  c = vec3(isv_${SIGMA_VARIABLE} / ${lit(SIGMA_MAX)});
}`;
