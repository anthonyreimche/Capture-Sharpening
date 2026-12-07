import { afterEach, describe, expect, it } from "vitest";
import { disposeController, initController, runAuto, resetAll } from "../src/controller";
import { EDIT_KEYS, KEY, MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID, readParams } from "../src/params";
import { initRuntime } from "../src/runtime";
import { initStore, store } from "../src/store";
import type { CatalogPhoto, ComputeUniformsInput, ProcessingStageContribution, SourceSample } from "../src/safelight";
import { fakeApi, flatSample, type PhotoStub, type Rig } from "./support/fake-api";

let rig: Rig;

function start(
  bag: Record<string, unknown> = {},
  photos: PhotoStub | PhotoStub[] = { id: "p1", mimeType: "image/x-nikon-nef", exif: { iso: 100 } },
): Rig {
  rig = fakeApi(bag, Array.isArray(photos) ? photos : [photos]);
  initRuntime(rig.api);
  initStore();
  initController(rig.api);
  return rig;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** A 1024-square sample with one hard vertical step: an edge the estimator can measure (ratio 2). */
function stepSample() {
  const s = flatSample(1024, 1024, 0.3);
  for (let y = 0; y < 1024; y++) {
    for (let x = 512; x < 1024; x++) {
      const o = (y * 1024 + x) * 4;
      s.data[o] = s.data[o + 1] = s.data[o + 2] = 0.6;
    }
  }
  return s;
}

/** sqrt(1 / ln 2), the step's measure, on the Radius slider's 0.01 step. */
const STEP_RADIUS = 1.2;

afterEach(() => {
  disposeController();
});

describe("registration", () => {
  it("registers the three stages with the setting's defaults and re-registers when it changes", () => {
    start();
    expect(rig.stages.map((s) => s.id)).toEqual([MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID]);
    const on = () => rig.stages.filter((s) => s.id === SHARPEN_STAGE_ID).pop()?.uniforms.find((u) => u.key === "on")?.default;
    expect(on()).toBe(1);
    rig.setSetting("autoApply", false);
    expect(rig.stages).toHaveLength(6);
    expect(on()).toBe(0);
  });

  it("unregisters the stages on dispose", () => {
    start();
    disposeController();
    expect(rig.unregisteredStages).toEqual([MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID]);
  });
});

describe("auto values", () => {
  it("measures a RAW once its native decode is bound and writes the estimates live, leaving the sliders' own keys alone", async () => {
    start();
    rig.sample = stepSample();
    expect(rig.sampleReads).toBe(0);
    rig.develop.setState({ sourceSize: { width: 4096, height: 2731, fullWidth: 6000, fullHeight: 4000, native: true } });
    await flush();
    expect(rig.sampleReads).toBe(1);
    const bag = rig.develop.getState().paramBag;
    expect(bag[KEY.autoSensitivity]).toBe(0.26);
    expect(bag[KEY.autoRadius]).toBe(STEP_RADIUS);
    expect(bag[KEY.maskAutoRadius]).toBe(STEP_RADIUS);
    for (const key of EDIT_KEYS) expect(bag[key]).toBeUndefined();
    expect(bag[KEY.maskRadius]).toBeUndefined();
    expect(rig.commits).toEqual([]);
    expect(store().getState().estimate).toEqual({ radius: STEP_RADIUS, sensitivity: 0.26, measured: true });
  });

  it("pushes the ISO's sensitivity live before the decode is bound, and nothing else", () => {
    start();
    const bag = rig.develop.getState().paramBag;
    expect(bag[KEY.autoSensitivity]).toBe(0.26);
    expect(bag[KEY.sensitivity]).toBeUndefined();
    expect(bag[KEY.autoRadius]).toBeUndefined();
    expect(bag[KEY.maskAutoRadius]).toBeUndefined();
    expect(rig.sampleReads).toBe(0);
    expect(rig.commits).toEqual([]);
  });

  it("remembers the estimate for the session and never measures a JPEG or a photo with auto off", async () => {
    start({}, { id: "p1", mimeType: "image/jpeg", exif: {} });
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await flush();
    expect(rig.sampleReads).toBe(0);
    expect(store().getState().isRaw).toBe(false);
    disposeController();

    start({ [KEY.auto]: 0 });
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await flush();
    expect(rig.sampleReads).toBe(0);
    disposeController();

    start();
    rig.sample = stepSample();
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await flush();
    expect(store().getState().estimate?.measured).toBe(true);
    rig.develop.setState({ photoId: "p2" });
    rig.develop.setState({ photoId: "p1", paramBag: {} });
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: false } });
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await flush();
    expect(rig.sampleReads).toBe(1);
    expect(rig.develop.getState().paramBag[KEY.autoSensitivity]).toBe(0.26);
    expect(rig.develop.getState().paramBag[KEY.autoRadius]).toBe(STEP_RADIUS);
  });

  it("measures again once the live decode binds after an unmeasured fallback", async () => {
    start();
    rig.sample = null;
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await flush();
    expect(rig.sampleReads).toBe(1);
    expect(store().getState().estimate).toEqual({ radius: 0.5, sensitivity: 0.26, measured: false });
    rig.sample = stepSample();
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: false } });
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await flush();
    expect(rig.sampleReads).toBe(2);
    expect(store().getState().estimate).toEqual({ radius: STEP_RADIUS, sensitivity: 0.26, measured: true });
    expect(rig.develop.getState().paramBag[KEY.autoRadius]).toBe(STEP_RADIUS);
  });

  it("re-derives stale mirrors live", () => {
    start();
    rig.develop.getState().setDynParams({ [KEY.iterations]: 12 });
    expect(rig.develop.getState().paramBag[KEY.draws]).toBe(24);
    rig.develop.getState().setDynParams({ [KEY.on]: 0 });
    expect(rig.develop.getState().paramBag).toMatchObject({ [KEY.maskOn]: 0, [KEY.draws]: 0 });
  });
});

describe("opening a photo", () => {
  it("repairs the stale mirrors of the bag that arrives with it, without an edit", () => {
    start({}, [
      { id: "p1", mimeType: "image/x-nikon-nef", exif: { iso: 100 } },
      { id: "p2", mimeType: "image/x-nikon-nef", exif: { iso: 200 } },
    ]);
    rig.develop.setState({ photoId: "p2", paramBag: { [KEY.iterations]: 12 } });
    expect(rig.develop.getState().paramBag[KEY.draws]).toBe(24);
    expect(rig.commits).toEqual([]);
  });
});

describe("actions", () => {
  it("Auto measures afresh and commits with auto on, keeping the manual values for later", async () => {
    start({ [KEY.auto]: 0, [KEY.maskAuto]: 0, [KEY.radius]: 1.2 });
    rig.sample = flatSample(1024, 1024, 0.3);
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await runAuto();
    expect(rig.sampleReads).toBe(1);
    expect(rig.develop.getState().paramBag).toMatchObject({
      [KEY.auto]: 1,
      [KEY.maskAuto]: 1,
      [KEY.radius]: 1.2,
      [KEY.autoRadius]: 0.5,
      [KEY.maskAutoRadius]: 0.5,
      [KEY.autoSensitivity]: 0.26,
      [KEY.on]: 1,
      [KEY.draws]: 16,
    });
    expect(rig.commits).toEqual(["Auto capture sharpening"]);
    expect(rig.details).toEqual(["Radius 0.5 · Contrast sensitivity 0.26"]);
  });

  it("leaves the estimates alone on a photo set by hand", async () => {
    start({ [KEY.auto]: 0, [KEY.maskAuto]: 0, [KEY.radius]: 1.2 });
    rig.sample = stepSample();
    rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    await flush();
    const bag = rig.develop.getState().paramBag;
    expect(bag[KEY.autoRadius]).toBeUndefined();
    expect(bag[KEY.autoSensitivity]).toBeUndefined();
  });

  it("Auto waits for the live decode: no measurement and no commit before it binds", async () => {
    start();
    await runAuto();
    expect(rig.sampleReads).toBe(0);
    expect(rig.commits).toEqual([]);
    expect(store().getState().busy).toBe(false);
  });

  it("Reset writes the defaults, leaves on and draws to the setting, and commits once", () => {
    start({ [KEY.on]: 0, [KEY.maskOn]: 0, [KEY.draws]: 0, [KEY.radius]: 1.2, [KEY.iterations]: 3 });
    resetAll();
    const bag = rig.develop.getState().paramBag;
    expect(bag[KEY.on]).toBeUndefined();
    expect(bag[KEY.maskOn]).toBeUndefined();
    expect(bag[KEY.draws]).toBeUndefined();
    expect(bag).toMatchObject({ [KEY.radius]: 0.5, [KEY.iterations]: 8, [KEY.auto]: 1 });
    expect(readParams(bag, true).on).toBe(true);
    expect(readParams(bag, false).on).toBe(false);
    expect(rig.commits).toEqual(["Capture sharpening reset"]);
    expect(rig.details).toEqual(["All settings"]);
  });
});

// Safelight 3.2.10: an export of a photo that isn't open in Develop draws what
// the stages' computeUniforms work out, since such a photo holds only the
// estimates stored when it was last open, and one never opened holds none.
describe("estimates for an export of a photo that isn't open", () => {
  const latest = (id: string): ProcessingStageContribution => rig.stages.filter((s) => s.id === id).pop()!;

  function input(photo: PhotoStub, sample: SourceSample | null, paramBag: Record<string, unknown> = {}) {
    let reads = 0;
    const value: ComputeUniformsInput = {
      photo: photo as unknown as CatalogPhoto,
      paramBag,
      sourceSize: { width: 6000, height: 4000 },
      readSourceSample: async () => {
        reads++;
        return sample;
      },
    };
    return { value, reads: () => reads };
  }

  const exported = async (photo: ReturnType<typeof input>) => ({
    mask: await latest(MASK_STAGE_ID).computeUniforms?.(photo.value),
    sharpen: await latest(SHARPEN_STAGE_ID).computeUniforms?.(photo.value),
  });

  const MIRRORS = {
    mask: { on: 1, radius: 0.5, boost: 0, center: 0, auto: 1 },
    sharpen: { draws: 16 },
  };

  const NEF = { id: "p2", mimeType: "image/x-nikon-nef", exif: { iso: 100 } };

  it("measures a RAW from its native sample, as the open photo's estimates", async () => {
    start();
    rig.sample = stepSample();
    rig.develop.setState({ sourceSize: { width: 4096, height: 2731, fullWidth: 6000, fullHeight: 4000, native: true } });
    await flush();
    const open = rig.develop.getState().paramBag;
    const values = await exported(input(NEF, stepSample()));
    expect(values).toEqual({
      mask: { ...MIRRORS.mask, autoRadius: STEP_RADIUS, autoSensitivity: 0.26 },
      sharpen: { ...MIRRORS.sharpen, autoRadius: STEP_RADIUS },
    });
    expect(values.mask?.autoRadius).toBe(open[KEY.maskAutoRadius]);
    expect(values.mask?.autoSensitivity).toBe(open[KEY.autoSensitivity]);
    expect(values.sharpen?.autoRadius).toBe(open[KEY.autoRadius]);
  });

  it("takes the sensitivity from the photo's own ISO", async () => {
    start();
    const values = await exported(input({ ...NEF, exif: { iso: 1000 } }, stepSample()));
    expect(values.mask?.autoSensitivity).toBe(0.36);
  });

  it("reads the sample once for both stages", async () => {
    start();
    const photo = input(NEF, stepSample());
    await exported(photo);
    expect(photo.reads()).toBe(1);
  });

  it("draws what the photo has stored when there is no sample", async () => {
    start();
    expect(await exported(input(NEF, null))).toEqual(MIRRORS);
  });

  it("draws what the photo has stored for a JPEG, and for a photo set by hand", async () => {
    start();
    const jpeg = input({ id: "p3", mimeType: "image/jpeg", exif: {} }, stepSample());
    expect(await exported(jpeg)).toEqual(MIRRORS);
    expect(jpeg.reads()).toBe(0);
    expect(await exported(input(NEF, stepSample(), { [KEY.auto]: 0 }))).toEqual({
      mask: { ...MIRRORS.mask, auto: 0 },
      sharpen: MIRRORS.sharpen,
    });
  });

  it("works the mirrors out from the edit alone, for a photo never opened", async () => {
    start();
    const bag = { [KEY.on]: 1, [KEY.iterations]: 3, [KEY.radius]: 1.4, [KEY.boost]: 0.2, [KEY.center]: 0.1, [KEY.auto]: 0 };
    expect(await exported(input({ id: "p4", mimeType: "image/jpeg", exif: {} }, null, bag))).toEqual({
      mask: { on: 1, radius: 1.4, boost: 0.2, center: 0.1, auto: 0 },
      sharpen: { draws: 6 },
    });
    expect((await exported(input(NEF, null, { [KEY.on]: 0 }))).sharpen).toEqual({ draws: 0 });
  });

  it("keeps working the estimates out after the stages are registered again", async () => {
    start();
    rig.setSetting("autoApply", false);
    expect((await exported(input(NEF, stepSample()))).sharpen).toEqual({ draws: 0, autoRadius: STEP_RADIUS });
    expect(latest(VIEW_STAGE_ID).computeUniforms).toBeUndefined();
  });
});
