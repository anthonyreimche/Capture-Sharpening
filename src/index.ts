// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
//
// A port of darktable's capture sharpen (© the darktable developers; the
// algorithm is Ingo Weyrich's, from RawTherapee): Richardson-Lucy deconvolution
// of the luminance right after decode, with a per-pixel Gaussian radius, a
// blend mask that keeps noise, clipped and near-black pixels out, and a corner
// boost. Registers the three stages through the controller, the autoApply
// setting, the Develop panel and the canvas overlay.

import { autoApply, disposeController, initController, resetAll } from "./controller";
import { CaptureOverlay } from "./Overlay";
import { CapturePanel, useRawOnly } from "./Panel";
import { EXT_ID, KEY, deriveAll, readParams } from "./params";
import { initRuntime } from "./runtime";
import type { SafelightAPI } from "./safelight";
import { initStore, store } from "./store";

const PANEL_ID = `${EXT_ID}.panel`;
const OVERLAY_ID = `${EXT_ID}.overlay`;

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  initStore();

  host.registerSettings({
    title: "Capture Sharpening",
    keywords: ["capture", "sharpening", "deconvolution", "raw"],
    fields: [
      {
        key: "autoApply",
        label: "Sharpen RAW photos automatically",
        hint: "New RAW photos start with capture sharpening on, with a radius measured from the photo. Rendered files (JPEG, TIFF, HEIF) are never sharpened.",
        type: "boolean",
        default: true,
      },
    ],
  });

  initController(host);

  host.registerPanel({
    id: PANEL_ID,
    title: "Capture Sharpening",
    component: CapturePanel,
    defaultDock: { module: "develop", direction: "right", order: 7, width: 268 },
    modules: ["develop"],
    onReset: resetAll,
    switch: {
      param: KEY.on,
      patch: (_on, params) => deriveAll(readParams(params, autoApply())),
      useDisabled: useRawOnly,
    },
  });

  host.registerSlot({ id: OVERLAY_ID, slot: "develop-canvas-overlay", component: CaptureOverlay, order: 50 });
}

/** The host sweeps the panel, the slot and the setting after every deactivate;
 *  the controller drops its stages and listeners itself. */
export function deactivate(): void {
  disposeController();
  try {
    store().getState().setView(0);
  } catch {
    /* activate() never ran */
  }
}
