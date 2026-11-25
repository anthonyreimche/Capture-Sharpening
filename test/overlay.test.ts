// @vitest-environment jsdom
// The overlay draws a capture of the blend mask or the radius map over the
// canvas while the panel's view is on, recaptures when the photo's own keys
// change, and nothing is written to the bag.

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CaptureOverlay, VIEW_THROTTLE_MS, viewPatch, viewSignature } from "../src/Overlay";
import { KEY } from "../src/params";
import { initRuntime } from "../src/runtime";
import type { DevelopStoreState } from "../src/safelight";
import { initStore, store } from "../src/store";
import { fakeApi, fakeBitmap, type Rig } from "./support/fake-api";

let rig: Rig;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The overlay on a fake host whose captures are numbered bitmaps; `closed`
 *  lists the numbers of the bitmaps the overlay has closed, in order. */
function mount(bag: Record<string, unknown> = { [KEY.radius]: 0.6 }) {
  vi.useFakeTimers();
  const closed: number[] = [];
  let made = 0;
  rig = fakeApi(bag, undefined, () => {
    const id = ++made;
    return Promise.resolve(fakeBitmap(4, 4, () => void closed.push(id)));
  });
  rig.overlay.rect = { x: 10, y: 20, w: 100, h: 50 };
  initRuntime(rig.api);
  initStore();
  const element = () => rig.api.react.createElement(CaptureOverlay);
  const view = render(element());
  return { closed, element, ...view };
}

/** Lets the throttled capture start and its bitmap land. */
async function settle(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(VIEW_THROTTLE_MS);
  });
}

function stateOf(paramBag: Record<string, unknown>, photoId = "p1"): DevelopStoreState {
  return { ...fakeApi().develop.getState(), paramBag, photoId };
}

describe("viewPatch", () => {
  it("adds the view switch over the photo's own keys only", () => {
    expect(viewPatch({ [KEY.radius]: 0.7, "other.key": 3 }, 1)).toEqual({ [KEY.radius]: 0.7, [KEY.viewMode]: 1 });
  });
});

describe("viewSignature", () => {
  it("is the same for the same own keys in any insertion order", () => {
    const a = stateOf({ [KEY.radius]: 0.6, [KEY.iterations]: 5 });
    const b = stateOf({ [KEY.iterations]: 5, [KEY.radius]: 0.6 });
    expect(viewSignature(a)).toBe(viewSignature(b));
  });

  it("changes when an own key changes", () => {
    expect(viewSignature(stateOf({ [KEY.radius]: 0.6 }))).not.toBe(viewSignature(stateOf({ [KEY.radius]: 0.7 })));
  });

  it("ignores other extensions' keys and the view switch itself", () => {
    const base = viewSignature(stateOf({ [KEY.radius]: 0.6 }));
    expect(viewSignature(stateOf({ [KEY.radius]: 0.6, "other.key": 5 }))).toBe(base);
    expect(viewSignature(stateOf({ [KEY.radius]: 0.6, [KEY.viewMode]: 2 }))).toBe(base);
  });

  it("depends on the photo", () => {
    expect(viewSignature(stateOf({ [KEY.radius]: 0.6 }, "p1"))).not.toBe(viewSignature(stateOf({ [KEY.radius]: 0.6 }, "p2")));
  });

  it("reads the preview bag while one is held", () => {
    const state = { ...stateOf({ [KEY.radius]: 0.6 }), previewParamBag: { [KEY.radius]: 0.9 } };
    expect(viewSignature(state)).toBe(viewSignature(stateOf({ [KEY.radius]: 0.9 })));
  });
});

describe("CaptureOverlay", () => {
  it("captures with the view switch while a view is on and draws it over the image", async () => {
    vi.useFakeTimers();
    rig = fakeApi({ [KEY.radius]: 0.6 }, undefined, () => Promise.resolve(fakeBitmap(4, 4)));
    rig.overlay.rect = { x: 10, y: 20, w: 100, h: 50 };
    initRuntime(rig.api);
    initStore();
    render(rig.api.react.createElement(CaptureOverlay));
    expect(rig.captures).toEqual([]);
    act(() => store().getState().setView(1));
    await act(async () => {
      vi.advanceTimersByTime(VIEW_THROTTLE_MS);
      await Promise.resolve();
    });
    expect(rig.captures).toEqual([{ asShown: true, paramBag: { [KEY.radius]: 0.6, [KEY.viewMode]: 1 } }]);
    const canvas = screen.getByTestId("capture-view");
    expect(canvas.style.left).toBe("10px");
    expect(rig.develop.getState().paramBag[KEY.viewMode]).toBeUndefined();
    act(() => store().getState().setView(0));
    expect(screen.queryByTestId("capture-view")).toBeNull();
  });

  it("closes the frame and removes the canvas when the view goes off", async () => {
    const { closed } = mount();
    act(() => store().getState().setView(1));
    await settle();
    expect(screen.getByTestId("capture-view")).toBeTruthy();
    expect(closed).toEqual([]);
    act(() => store().getState().setView(0));
    expect(screen.queryByTestId("capture-view")).toBeNull();
    expect(closed).toEqual([1]);
  });

  it("closes a frame that lands after the view went off", async () => {
    vi.useFakeTimers();
    const closed: number[] = [];
    let land: (bitmap: ImageBitmap) => void = () => undefined;
    rig = fakeApi({ [KEY.radius]: 0.6 }, undefined, () => new Promise<ImageBitmap>((resolve) => void (land = resolve)));
    rig.overlay.rect = { x: 10, y: 20, w: 100, h: 50 };
    initRuntime(rig.api);
    initStore();
    render(rig.api.react.createElement(CaptureOverlay));
    act(() => store().getState().setView(1));
    await settle();
    expect(rig.captures).toHaveLength(1);
    act(() => store().getState().setView(0));
    await act(async () => {
      land(fakeBitmap(4, 4, () => void closed.push(1)));
      await Promise.resolve();
    });
    expect(closed).toEqual([1]);
    expect(screen.queryByTestId("capture-view")).toBeNull();
  });

  it("closes the frame on unmount", async () => {
    const { closed, unmount } = mount();
    act(() => store().getState().setView(1));
    await settle();
    unmount();
    expect(closed).toEqual([1]);
  });

  it("closes a superseded frame when a photo key changes and recaptures", async () => {
    const { closed } = mount();
    act(() => store().getState().setView(1));
    await settle();
    expect(rig.captures).toHaveLength(1);
    act(() => rig.develop.getState().setDynParams({ [KEY.radius]: 0.7 }));
    await settle();
    expect(rig.captures).toHaveLength(2);
    expect(rig.captures[1]).toEqual({ asShown: true, paramBag: { [KEY.radius]: 0.7, [KEY.viewMode]: 1 } });
    expect(closed).toEqual([1]);
    expect(screen.getByTestId("capture-view")).toBeTruthy();
  });

  it("hides the frame when the geometry changes and recaptures", async () => {
    const { closed, element, rerender } = mount();
    act(() => store().getState().setView(1));
    await settle();
    expect(screen.getByTestId("capture-view")).toBeTruthy();
    rig.overlay.nonce = 1;
    rig.overlay.rect = { x: 30, y: 40, w: 80, h: 40 };
    rerender(element());
    expect(screen.queryByTestId("capture-view")).toBeNull();
    await settle();
    expect(rig.captures).toHaveLength(2);
    const canvas = screen.getByTestId("capture-view");
    expect(canvas.style.left).toBe("30px");
    expect(closed).toEqual([1]);
  });

  it("does not recapture for other extensions' keys or the view switch", async () => {
    mount();
    act(() => store().getState().setView(1));
    await settle();
    expect(rig.captures).toHaveLength(1);
    act(() => rig.develop.getState().setDynParams({ "other.key": 5 }));
    await settle();
    act(() => rig.develop.getState().setDynParams({ [KEY.viewMode]: 3 }));
    await settle();
    expect(rig.captures).toHaveLength(1);
    act(() => rig.develop.getState().setDynParams({ [KEY.radius]: 0.7 }));
    await settle();
    expect(rig.captures).toHaveLength(2);
  });

  it("hides the old mode's frame until the new mode's capture lands", async () => {
    const { closed } = mount();
    act(() => store().getState().setView(1));
    await settle();
    expect(screen.getByTestId("capture-view")).toBeTruthy();
    act(() => store().getState().setView(2));
    expect(screen.queryByTestId("capture-view")).toBeNull();
    await settle();
    expect(rig.captures[1]).toEqual({ asShown: true, paramBag: { [KEY.radius]: 0.6, [KEY.viewMode]: 2 } });
    expect(screen.getByTestId("capture-view")).toBeTruthy();
    expect(closed).toEqual([1]);
  });
});
