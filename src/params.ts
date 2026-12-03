// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// The bag contract. Edit keys are what the panel writes and presets carry;
// derived keys are the mirrors the GPU reads (the mask stage's copies of the
// sharpen stage's values, and the sharpen pass's draw count), kept in step by
// the controller. Computed keys hold the per-photo estimates of Radius and
// Contrast sensitivity, which the shaders use instead of the sliders' own
// values while `auto` is on; being computed, they are never an edit. A photo
// with no key at all follows the autoApply setting through the stages' uniform
// defaults, so turning the setting off reaches every photo nobody touched.

export const EXT_ID = "capture-sharpening";
export const MASK_STAGE_ID = `${EXT_ID}.mask`;
export const SHARPEN_STAGE_ID = `${EXT_ID}.sharpen`;
export const VIEW_STAGE_ID = `${EXT_ID}.view`;
export const STAGE_IDS = [MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID] as const;
export const BLEND_VARIABLE = "captureSharpeningBlend";
export const SIGMA_VARIABLE = "captureSharpeningSigma";

export const KEY = {
  on: `${SHARPEN_STAGE_ID}.on`,
  iterations: `${SHARPEN_STAGE_ID}.iterations`,
  radius: `${SHARPEN_STAGE_ID}.radius`,
  boost: `${SHARPEN_STAGE_ID}.boost`,
  center: `${SHARPEN_STAGE_ID}.center`,
  auto: `${SHARPEN_STAGE_ID}.auto`,
  sensitivity: `${MASK_STAGE_ID}.sensitivity`,
  maskOn: `${MASK_STAGE_ID}.on`,
  draws: `${SHARPEN_STAGE_ID}.draws`,
  maskRadius: `${MASK_STAGE_ID}.radius`,
  maskBoost: `${MASK_STAGE_ID}.boost`,
  maskCenter: `${MASK_STAGE_ID}.center`,
  maskAuto: `${MASK_STAGE_ID}.auto`,
  autoRadius: `${SHARPEN_STAGE_ID}.autoRadius`,
  maskAutoRadius: `${MASK_STAGE_ID}.autoRadius`,
  autoSensitivity: `${MASK_STAGE_ID}.autoSensitivity`,
  viewMode: `${VIEW_STAGE_ID}.mode`,
} as const;

export const EDIT_KEYS = [KEY.on, KEY.iterations, KEY.radius, KEY.sensitivity, KEY.boost, KEY.center, KEY.auto] as const;
export const DERIVED_KEYS = [KEY.maskOn, KEY.draws, KEY.maskRadius, KEY.maskBoost, KEY.maskCenter, KEY.maskAuto] as const;
export const COMPUTED_KEYS = [KEY.autoRadius, KEY.maskAutoRadius, KEY.autoSensitivity] as const;
/** The computed keys' default: no estimate held, so the shaders read the slider's value. */
export const NO_ESTIMATE = -1;

export interface Range {
  min: number;
  max: number;
  step: number;
}

export const RANGE = {
  iterations: { min: 1, max: 25, step: 1 },
  radius: { min: 0.3, max: 1.5, step: 0.01 },
  sensitivity: { min: 0, max: 1, step: 0.01 },
  boost: { min: 0, max: 1.5, step: 0.01 },
  center: { min: 0, max: 1, step: 0.01 },
} as const satisfies Record<string, Range>;

export const DEFAULT_ITERATIONS = 8;
export const DEFAULT_RADIUS = 0.5;
export const DEFAULT_SENSITIVITY = 0.32;
/** Two draws per iteration: the division blur, then the multiplication blur. */
export const MAX_DRAWS = 2 * RANGE.iterations.max;

export interface Params {
  on: boolean;
  iterations: number;
  radius: number;
  sensitivity: number;
  boost: number;
  center: number;
  /** Radius and sensitivity follow the controller's estimates, re-measured on open. */
  auto: boolean;
}

export type Bag = Readonly<Record<string, unknown>>;
/** undefined clears a key, so the stage's uniform default applies again. */
export type Patch = Record<string, number | undefined>;

export function defaultParams(autoApply: boolean): Params {
  return { on: autoApply, iterations: DEFAULT_ITERATIONS, radius: DEFAULT_RADIUS, sensitivity: DEFAULT_SENSITIVITY, boost: 0, center: 0, auto: true };
}

/** On the slider's grid: core prints a Slider's value raw, so a value off its
 *  step would show every digit. */
export function onStep(v: number, range: Range): number {
  const c = Math.min(range.max, Math.max(range.min, v));
  const stepped = range.min + Math.round((c - range.min) / range.step) * range.step;
  const decimals = Math.max(0, Math.ceil(-Math.log10(range.step)));
  return Number(stepped.toFixed(decimals));
}

function num(v: unknown, range: Range, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? onStep(v, range) : fallback;
}

function flag(v: unknown, fallback: boolean): boolean {
  return typeof v === "number" && Number.isFinite(v) ? v > 0.5 : fallback;
}

export function readParams(bag: Bag, autoApply: boolean): Params {
  const d = defaultParams(autoApply);
  return {
    on: flag(bag[KEY.on], d.on),
    iterations: num(bag[KEY.iterations], RANGE.iterations, d.iterations),
    radius: num(bag[KEY.radius], RANGE.radius, d.radius),
    sensitivity: num(bag[KEY.sensitivity], RANGE.sensitivity, d.sensitivity),
    boost: num(bag[KEY.boost], RANGE.boost, d.boost),
    center: num(bag[KEY.center], RANGE.center, d.center),
    auto: flag(bag[KEY.auto], d.auto),
  };
}

function isEstimate(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/** Whether the bag holds an estimate under the computed key `key`. */
export function holdsEstimate(bag: Bag, key: string): boolean {
  return isEstimate(bag[key]);
}

function estimate(bag: Bag, key: string, range: Range): number | null {
  const v = bag[key];
  return isEstimate(v) ? onStep(v, range) : null;
}

/** The values the photo renders with: while auto is on, the estimates the bag
 *  holds stand in for the sliders' own values, as the shaders choose them. */
export function effectiveParams(bag: Bag, autoApply: boolean): Params {
  const p = readParams(bag, autoApply);
  if (!p.auto) return p;
  return {
    ...p,
    radius: estimate(bag, KEY.autoRadius, RANGE.radius) ?? p.radius,
    sensitivity: estimate(bag, KEY.autoSensitivity, RANGE.sensitivity) ?? p.sensitivity,
  };
}

export function editPatch(p: Params): Patch {
  return {
    [KEY.on]: p.on ? 1 : 0,
    [KEY.iterations]: p.iterations,
    [KEY.radius]: p.radius,
    [KEY.sensitivity]: p.sensitivity,
    [KEY.boost]: p.boost,
    [KEY.center]: p.center,
    [KEY.auto]: p.auto ? 1 : 0,
  };
}

export function derivedPatch(p: Params): Patch {
  return {
    [KEY.maskOn]: p.on ? 1 : 0,
    [KEY.draws]: p.on ? 2 * p.iterations : 0,
    [KEY.maskRadius]: p.radius,
    [KEY.maskBoost]: p.boost,
    [KEY.maskCenter]: p.center,
    [KEY.maskAuto]: p.auto ? 1 : 0,
  };
}

export function deriveAll(p: Params): Patch {
  return { ...editPatch(p), ...derivedPatch(p) };
}

/** The derived keys that disagree with the edit the bag carries, measured
 *  against what the GPU would read: the bag's value, or the stage's uniform
 *  default where the bag has none. Null when every mirror agrees, so an
 *  untouched bag stays untouched. */
export function rederivePatch(bag: Bag, autoApply: boolean): Patch | null {
  const expected = derivedPatch(readParams(bag, autoApply));
  const defaults = derivedPatch(defaultParams(autoApply));
  const patch: Patch = {};
  for (const [key, value] of Object.entries(expected)) {
    const held = bag[key];
    const effective = typeof held === "number" && Number.isFinite(held) ? held : defaults[key];
    if (effective !== value) patch[key] = value;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** What the controller writes for an estimate: the computed keys alone, so the
 *  sliders' own values and `on` stay as the user left them. */
export function autoPatch(radius: number, sensitivity: number): Patch {
  const r = num(radius, RANGE.radius, DEFAULT_RADIUS);
  const s = num(sensitivity, RANGE.sensitivity, DEFAULT_SENSITIVITY);
  return { [KEY.autoRadius]: r, [KEY.maskAutoRadius]: r, [KEY.autoSensitivity]: s };
}

/** The uniform defaults the stages register with: on and drawing when the
 *  setting says to sharpen RAWs automatically. */
export function stageDefaults(autoApply: boolean): { on: number; draws: number } {
  return { on: autoApply ? 1 : 0, draws: autoApply ? 2 * DEFAULT_ITERATIONS : 0 };
}

/** Safelight's RAW mime types all sit under image/x- (import-photos.ts);
 *  JPEG, PNG, TIFF and HEIF don't. */
export function isRawMime(mimeType: string | undefined): boolean {
  return typeof mimeType === "string" && mimeType.startsWith("image/x-");
}

export function isXTransMime(mimeType: string | undefined): boolean {
  return mimeType === "image/x-fuji-raf";
}
