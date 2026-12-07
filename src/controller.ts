// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// Runtime orchestration: register the stages with the autoApply setting's
// defaults and again when it changes; keep the derived bag keys in step with
// the edit; when a RAW's live decode is bound and the photo's values are still
// automatic, measure the radius from the native sample and the sensitivity from
// the ISO and write them live to the computed keys, so opening a photo never
// adds an edit. Before the decode is bound only the ISO's sensitivity is
// written. The Auto button and Reset commit. An export of a photo that isn't
// open measures it from its own decode (computeUniforms, Safelight 3.2.10).

import { autoSensitivity, estimateRadius } from "./radius";
import {
  KEY,
  MASK_STAGE_ID,
  SHARPEN_STAGE_ID,
  STAGE_IDS,
  autoPatch,
  defaultParams,
  deriveAll,
  derivedPatch,
  isRawMime,
  isXTransMime,
  onStep,
  RANGE,
  readParams,
  rederivePatch,
  type Patch,
} from "./params";
import type { CatalogPhoto, ComputeUniformsInput, DevelopState, SafelightAPI, UniformValue } from "./safelight";
import { allStages } from "./stage";
import { store, type Estimate } from "./store";

let api: SafelightAPI;
let unsubscribe: (() => void) | null = null;
let offSettings: (() => void) | null = null;
let seq = 0;
const estimates = new Map<string, Estimate>();

export function autoApply(): boolean {
  return api.settings.get("autoApply", true);
}

function registerStages(): void {
  for (const stage of allStages(autoApply())) {
    const prefix = `${stage.id}.`;
    const own = stage.id === MASK_STAGE_ID || stage.id === SHARPEN_STAGE_ID;
    api.registerProcessingStage(own ? { ...stage, computeUniforms: (input) => computedFor(input, prefix) } : stage);
  }
}

const forExport = new WeakMap<ComputeUniformsInput, Promise<Patch | null>>();

/** The estimates for a photo an export draws while it isn't open, measured
 *  as for the open photo, once per photo: core hands both stages the same
 *  input. Null draws what the photo has stored: not a RAW, set by hand, or no
 *  native sample to measure. */
function exportEstimates(input: ComputeUniformsInput): Promise<Patch | null> {
  let estimates = forExport.get(input);
  if (!estimates) {
    estimates = (async () => {
      const { photo } = input;
      if (!isRawMime(photo.mimeType) || !readParams(input.paramBag, autoApply()).auto) return null;
      const sample = await input.readSourceSample();
      if (!sample) return null;
      const radius = onStep(estimateRadius(sample, isXTransMime(photo.mimeType)).radius, RANGE.radius);
      return autoPatch(radius, onStep(autoSensitivity(photo.exif?.iso), RANGE.sensitivity));
    })();
    forExport.set(input, estimates);
  }
  return estimates;
}

/** One stage's computed values for a photo an export draws while it isn't
 *  open: the mirrors of its edit, worked out from the stored bag as the open
 *  photo's are, and the estimates when it has them. */
async function computedFor(input: ComputeUniformsInput, prefix: string): Promise<Record<string, UniformValue>> {
  const own: Record<string, UniformValue> = {};
  const take = (patch: Patch | null) => {
    if (!patch) return;
    for (const [key, value] of Object.entries(patch)) if (key.startsWith(prefix) && value !== undefined) own[key.slice(prefix.length)] = value;
  };
  take(derivedPatch(readParams(input.paramBag, autoApply())));
  take(await exportEstimates(input));
  return own;
}

export function initController(host: SafelightAPI): void {
  api = host;
  registerStages();
  unsubscribe = api.stores.useDevelopStore.subscribe((state: DevelopState, prev: DevelopState) => {
    if (state.photoId !== prev.photoId) {
      onBagChange(state);
      void syncPhoto();
      return;
    }
    if (state.sourceSize.native !== prev.sourceSize.native) void syncPhoto();
    if (state.paramBag !== prev.paramBag) onBagChange(state);
  });
  offSettings = api.settings.onChange((key) => {
    if (key !== "autoApply") return;
    registerStages();
    onBagChange(api.stores.useDevelopStore.getState());
    store().getState().bumpSettings();
  });
  void syncPhoto();
}

export function disposeController(): void {
  unsubscribe?.();
  unsubscribe = null;
  offSettings?.();
  offSettings = null;
  seq++;
  estimates.clear();
  if (api) for (const id of STAGE_IDS) api.unregisterProcessingStage(id);
}

export function currentPhoto(): CatalogPhoto | null {
  const id = api.stores.useDevelopStore.getState().photoId;
  if (!id) return null;
  return api.stores.useCatalogStore.getState().photos.find((p) => p.id === id) ?? null;
}

/** Repairs mirrors a pasted or older bag left wrong, and re-applies the
 *  remembered estimate when an edit put the values back on automatic. */
function onBagChange(state: DevelopState): void {
  const patch = rederivePatch(state.paramBag, autoApply());
  if (patch) state.setDynParams(patch);
  const estimate = state.photoId ? estimates.get(state.photoId) : undefined;
  if (estimate) pushEstimate(state.photoId!, estimate);
}

function pushEstimate(photoId: string, estimate: Estimate): void {
  const dev = api.stores.useDevelopStore.getState();
  if (dev.photoId !== photoId) return;
  store().getState().setEstimate(estimate);
  if (!readParams(dev.paramBag, autoApply()).auto) return;
  const patch = autoPatch(estimate.radius, estimate.sensitivity);
  if (Object.entries(patch).some(([key, value]) => dev.paramBag[key] !== value)) dev.setDynParams(patch);
}

/** Reads the native sample and measures; null when the photo changed meanwhile. */
async function measure(photoId: string, photo: CatalogPhoto): Promise<Estimate | null> {
  const my = ++seq;
  const sample = api.develop.readSourceSample ? await api.develop.readSourceSample() : null;
  if (my !== seq || api.stores.useDevelopStore.getState().photoId !== photoId) return null;
  const r = estimateRadius(sample, isXTransMime(photo.mimeType));
  if (!r.measured) console.warn(`[capture-sharpening] no native sample to measure ${photoId}; the default radius stands`);
  return {
    radius: onStep(r.radius, RANGE.radius),
    sensitivity: onStep(autoSensitivity(photo.exif?.iso), RANGE.sensitivity),
    measured: r.measured,
  };
}

export async function syncPhoto(): Promise<void> {
  const dev = api.stores.useDevelopStore.getState();
  const photo = currentPhoto();
  const raw = photo ? isRawMime(photo.mimeType) : false;
  const ui = store().getState();
  if (ui.photoId !== dev.photoId || ui.isRaw !== raw) ui.setPhoto(dev.photoId, raw);
  if (!dev.photoId || !photo || !raw) return;
  const p = readParams(dev.paramBag, autoApply());
  if (!p.auto) return;
  const have = estimates.get(dev.photoId);
  if (have) {
    pushEstimate(dev.photoId, have);
    return;
  }
  // The stored or camera preview, or the RAW cache's copy, is bound first: no
  // sample to measure yet, but the ISO already gives the sensitivity. The
  // subscription calls again once the live decode replaces it.
  if (!dev.sourceSize.native) {
    const sensitivity = onStep(autoSensitivity(photo.exif?.iso), RANGE.sensitivity);
    if (dev.paramBag[KEY.autoSensitivity] !== sensitivity) dev.setDynParams({ [KEY.autoSensitivity]: sensitivity });
    return;
  }
  const estimate = await measure(dev.photoId, photo);
  if (!estimate) return;
  if (estimate.measured) estimates.set(dev.photoId, estimate);
  pushEstimate(dev.photoId, estimate);
}

/** The Auto button: a fresh measurement, with auto back on as an edit. Nothing
 *  until the live decode is bound: without its sample the measurement is the
 *  fallback, and writing that would overwrite a real value. */
export async function runAuto(): Promise<void> {
  const dev = api.stores.useDevelopStore.getState();
  const photo = currentPhoto();
  if (!dev.photoId || !photo || !dev.sourceSize.native) return;
  const photoId = dev.photoId;
  store().getState().setBusy(true);
  try {
    const estimate = await measure(photoId, photo);
    if (!estimate) return;
    if (estimate.measured) estimates.set(photoId, estimate);
    store().getState().setEstimate(estimate);
    const d = api.stores.useDevelopStore.getState();
    d.setDynParams({ ...deriveAll({ ...readParams(d.paramBag, autoApply()), auto: true }), ...autoPatch(estimate.radius, estimate.sensitivity) });
    void d.commitEdit("Auto capture sharpening", { detail: `Radius ${estimate.radius} · Contrast sensitivity ${estimate.sensitivity}` });
  } finally {
    store().getState().setBusy(false);
  }
}

/** The panel's Reset: the defaults, as one undo step. `on` and the mirrors it
 *  drives are cleared rather than written, so the photo follows the autoApply
 *  setting again through the stages' uniform defaults. */
export function resetAll(): void {
  const dev = api.stores.useDevelopStore.getState();
  const patch: Patch = { ...deriveAll(defaultParams(autoApply())), [KEY.on]: undefined, [KEY.maskOn]: undefined, [KEY.draws]: undefined };
  dev.setDynParams(patch);
  void dev.commitEdit("Capture sharpening reset", { detail: "All settings" });
}
