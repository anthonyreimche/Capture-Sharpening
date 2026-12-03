import { describe, expect, it } from "vitest";
import {
  COMPUTED_KEYS,
  DERIVED_KEYS,
  EDIT_KEYS,
  KEY,
  autoPatch,
  defaultParams,
  effectiveParams,
  deriveAll,
  derivedPatch,
  isRawMime,
  isXTransMime,
  readParams,
  rederivePatch,
  stageDefaults,
} from "../src/params";

describe("keys", () => {
  it("qualifies the edit keys under their stages", () => {
    expect(KEY.on).toBe("capture-sharpening.sharpen.on");
    expect(KEY.sensitivity).toBe("capture-sharpening.mask.sensitivity");
    expect(KEY.viewMode).toBe("capture-sharpening.view.mode");
    expect(EDIT_KEYS).toEqual([KEY.on, KEY.iterations, KEY.radius, KEY.sensitivity, KEY.boost, KEY.center, KEY.auto]);
    expect(DERIVED_KEYS).toEqual([KEY.maskOn, KEY.draws, KEY.maskRadius, KEY.maskBoost, KEY.maskCenter, KEY.maskAuto]);
  });

  it("keeps the per-photo estimates under keys of their own, apart from the manual values", () => {
    expect(COMPUTED_KEYS).toEqual([KEY.autoRadius, KEY.maskAutoRadius, KEY.autoSensitivity]);
    expect(KEY.autoRadius).toBe("capture-sharpening.sharpen.autoRadius");
    expect(KEY.maskAutoRadius).toBe("capture-sharpening.mask.autoRadius");
    expect(KEY.autoSensitivity).toBe("capture-sharpening.mask.autoSensitivity");
    for (const key of COMPUTED_KEYS) expect(EDIT_KEYS as readonly string[]).not.toContain(key);
  });
});

describe("effectiveParams", () => {
  it("reads the estimates while auto is on and the manual values once it is off", () => {
    const bag = { [KEY.radius]: 0.9, [KEY.sensitivity]: 0.4, [KEY.autoRadius]: 0.6512, [KEY.autoSensitivity]: 0.26 };
    expect(effectiveParams(bag, true)).toMatchObject({ radius: 0.65, sensitivity: 0.26, auto: true });
    expect(effectiveParams({ ...bag, [KEY.auto]: 0 }, true)).toMatchObject({ radius: 0.9, sensitivity: 0.4, auto: false });
  });

  // The shaders fall back the same way: a photo opened before the estimates had
  // keys of their own keeps the values that session stored.
  it("falls back to the stored value while no estimate is held", () => {
    expect(effectiveParams({ [KEY.radius]: 0.7 }, true)).toMatchObject({ radius: 0.7, sensitivity: 0.32 });
    expect(effectiveParams({ [KEY.autoRadius]: -1, [KEY.autoSensitivity]: -1 }, true)).toMatchObject({ radius: 0.5, sensitivity: 0.32 });
  });
});

describe("readParams", () => {
  it("fills an empty bag from the setting's defaults", () => {
    expect(readParams({}, true)).toEqual({ on: true, iterations: 8, radius: 0.5, sensitivity: 0.32, boost: 0, center: 0, auto: true });
    expect(readParams({}, false).on).toBe(false);
  });

  it("clamps, rounds the iterations and ignores non-numbers", () => {
    const p = readParams({ [KEY.iterations]: 40.4, [KEY.radius]: 0.1, [KEY.sensitivity]: "x", [KEY.boost]: Number.NaN, [KEY.on]: 0, [KEY.auto]: 0 }, true);
    expect(p).toEqual({ on: false, iterations: 25, radius: 0.3, sensitivity: 0.32, boost: 0, center: 0, auto: false });
  });

  // Core prints a Slider's value raw, so a value off the 0.01 step shows its
  // every digit.
  it("snaps the sliders' values to their steps", () => {
    const p = readParams({ [KEY.radius]: 0.5372, [KEY.sensitivity]: 0.2649, [KEY.boost]: 0.12345, [KEY.center]: 0.999 }, true);
    expect(p).toMatchObject({ radius: 0.54, sensitivity: 0.26, boost: 0.12, center: 1 });
  });
});

describe("deriveAll", () => {
  it("writes the edit keys and the mirrors the GPU reads", () => {
    const patch = deriveAll({ on: true, iterations: 12, radius: 0.7, sensitivity: 0.25, boost: 0.5, center: 0.1, auto: false });
    expect(patch).toEqual({
      [KEY.on]: 1,
      [KEY.iterations]: 12,
      [KEY.radius]: 0.7,
      [KEY.sensitivity]: 0.25,
      [KEY.boost]: 0.5,
      [KEY.center]: 0.1,
      [KEY.auto]: 0,
      [KEY.maskOn]: 1,
      [KEY.draws]: 24,
      [KEY.maskRadius]: 0.7,
      [KEY.maskBoost]: 0.5,
      [KEY.maskCenter]: 0.1,
      [KEY.maskAuto]: 0,
    });
  });

  it("draws nothing when off", () => {
    expect(deriveAll({ ...defaultParams(true), on: false })[KEY.draws]).toBe(0);
  });
});

describe("rederivePatch", () => {
  it("leaves an empty bag and an agreeing bag alone", () => {
    expect(rederivePatch({}, true)).toBeNull();
    expect(rederivePatch(deriveAll(defaultParams(true)), true)).toBeNull();
    expect(rederivePatch({ [KEY.radius]: 0.5 }, true)).toBeNull();
  });

  it("repairs the mirrors a partial or stale bag leaves wrong", () => {
    expect(rederivePatch({ [KEY.iterations]: 12 }, true)).toEqual({ [KEY.draws]: 24 });
    expect(rederivePatch({ [KEY.radius]: 0.7, [KEY.maskRadius]: 0.5 }, true)).toEqual({ [KEY.maskRadius]: 0.7 });
    expect(rederivePatch({ [KEY.on]: 0 }, true)).toEqual({ [KEY.maskOn]: 0, [KEY.draws]: 0 });
    expect(rederivePatch({ [KEY.on]: 1 }, false)).toEqual({ [KEY.maskOn]: 1, [KEY.draws]: 16 });
  });
});

describe("autoPatch and stageDefaults", () => {
  it("writes the measured values to the estimate keys alone, within the slider ranges", () => {
    expect(autoPatch(1.7, 0.3)).toEqual({ [KEY.autoRadius]: 1.5, [KEY.maskAutoRadius]: 1.5, [KEY.autoSensitivity]: 0.3 });
    expect(autoPatch(0.1, 2)).toEqual({ [KEY.autoRadius]: 0.3, [KEY.maskAutoRadius]: 0.3, [KEY.autoSensitivity]: 1 });
    expect(autoPatch(Math.sqrt(1 / Math.LN2), 0.2649)).toEqual({ [KEY.autoRadius]: 1.2, [KEY.maskAutoRadius]: 1.2, [KEY.autoSensitivity]: 0.26 });
  });

  it("gives the stages their defaults from the setting", () => {
    expect(stageDefaults(true)).toEqual({ on: 1, draws: 16 });
    expect(stageDefaults(false)).toEqual({ on: 0, draws: 0 });
  });

  // An untouched bag runs on these uniform defaults, and rederivePatch measures
  // the mirrors against derivedPatch: they must agree, or an untouched photo
  // would render differently from the edit it reads as.
  it("agree with the mirrors the default edit derives", () => {
    for (const autoApply of [true, false]) {
      const derived = derivedPatch(defaultParams(autoApply));
      expect(stageDefaults(autoApply)).toEqual({ on: derived[KEY.maskOn], draws: derived[KEY.draws] });
      expect(derived[KEY.maskAuto]).toBe(1);
    }
  });
});

describe("mime kinds", () => {
  it("tells RAWs and X-Trans files apart from rendered images", () => {
    expect(isRawMime("image/x-nikon-nef")).toBe(true);
    expect(isRawMime("image/x-adobe-dng")).toBe(true);
    expect(isRawMime("image/jpeg")).toBe(false);
    expect(isRawMime("")).toBe(false);
    expect(isXTransMime("image/x-fuji-raf")).toBe(true);
    expect(isXTransMime("image/x-sony-arw")).toBe(false);
  });
});
