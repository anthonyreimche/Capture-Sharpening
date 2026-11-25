import { describe, expect, it } from "vitest";
import { initRuntime } from "../src/runtime";
import { initStore, store } from "../src/store";
import { fakeApi } from "./support/fake-api";

describe("store", () => {
  it("starts empty, and a new photo drops the estimate and the view", () => {
    initRuntime(fakeApi().api);
    initStore();
    const s = store().getState();
    expect(s).toMatchObject({ photoId: null, isRaw: false, estimate: null, view: 0, busy: false });
    s.setEstimate({ radius: 0.62, sensitivity: 0.28, measured: true });
    s.setView(1);
    store().getState().setPhoto("p2", true);
    expect(store().getState()).toMatchObject({ photoId: "p2", isRaw: true, estimate: null, view: 0 });
  });

  it("counts settings changes so the panel re-reads them", () => {
    initRuntime(fakeApi().api);
    initStore();
    expect(store().getState().settingsVersion).toBe(0);
    store().getState().bumpSettings();
    store().getState().bumpSettings();
    expect(store().getState().settingsVersion).toBe(2);
  });
});
