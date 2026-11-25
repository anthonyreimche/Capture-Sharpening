// Activation: the stages, the panel, the overlay slot and the setting register
// under the extension; deactivate stops listening and drops the stages.

import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID } from "../src/params";
import { store } from "../src/store";
import { fakeApi } from "./support/fake-api";

afterEach(() => {
  deactivate();
});

describe("activate", () => {
  it("registers the three stages, the panel, the overlay and the autoApply setting", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.stages.map((s) => s.id)).toEqual([MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID]);
    expect(rig.panels.map((p) => [p.id, p.title])).toEqual([["capture-sharpening.panel", "Capture Sharpening"]]);
    expect(rig.panels[0].defaultDock).toMatchObject({ module: "develop", direction: "right" });
    expect(rig.slots).toMatchObject([{ id: "capture-sharpening.overlay", slot: "develop-canvas-overlay" }]);
    expect(rig.settingsSections[0].fields).toMatchObject([{ key: "autoApply", type: "boolean", default: true }]);
    expect(store().getState().isRaw).toBe(true);
  });

  it("drops the stages and the view on deactivate", () => {
    const rig = fakeApi();
    activate(rig.api);
    store().getState().setView(2);
    deactivate();
    expect(rig.unregisteredStages).toEqual([MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID]);
    expect(store().getState().view).toBe(0);
  });
});
