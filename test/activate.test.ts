// @vitest-environment jsdom
// Activation: the stages, the panel, the overlay slot and the setting register
// under the extension; deactivate stops listening and drops the stages.

import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { KEY, MASK_STAGE_ID, SHARPEN_STAGE_ID, VIEW_STAGE_ID, deriveAll, readParams } from "../src/params";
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

  it("declares the panel's on/off switch on the sharpening flag, with the derived keys written in the same step", () => {
    const rig = fakeApi();
    activate(rig.api);
    const sw = rig.panels[0].switch;
    expect(sw?.param).toBe(KEY.on);
    const off = { ...deriveAll(readParams({}, true)), [KEY.on]: 0 };
    expect(sw?.patch?.(false, off)).toMatchObject({ [KEY.on]: 0, [KEY.maskOn]: 0, [KEY.draws]: 0 });
    const on = { ...off, [KEY.on]: 1 };
    expect(sw?.patch?.(true, on)).toMatchObject({ [KEY.on]: 1, [KEY.maskOn]: 1, [KEY.draws]: 16 });
  });

  it("holds the switch off with the RAW-only reason for a rendered file", () => {
    const rig = fakeApi();
    activate(rig.api);
    const reason = rig.panels[0].switch?.useDisabled;
    store().getState().setPhoto("p1", false);
    expect(renderHook(() => reason?.()).result.current).toBe("Capture sharpening applies to RAW photos only.");
    store().getState().setPhoto("p1", true);
    expect(renderHook(() => reason?.()).result.current).toBeUndefined();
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
