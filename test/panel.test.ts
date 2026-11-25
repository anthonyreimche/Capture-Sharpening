// @vitest-environment jsdom
// The panel: the toggle and sliders write the bag live and commit on release,
// Radius and Contrast sensitivity drop `auto` when dragged, badges say where
// the automatic values came from, a non-RAW photo gets the RAW-only line, and
// Alt-dragging sets the view the overlay paints.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { disposeController, initController } from "../src/controller";
import { CapturePanel, RADIUS_HINT, RAW_ONLY } from "../src/Panel";
import { KEY } from "../src/params";
import { initRuntime } from "../src/runtime";
import { initStore, store } from "../src/store";
import { fakeApi, type Rig } from "./support/fake-api";

let rig: Rig;

function mount(bag: Record<string, unknown> = {}, mimeType = "image/x-nikon-nef") {
  rig = fakeApi(bag, [{ id: "p1", mimeType, exif: { iso: 200 } }]);
  initRuntime(rig.api);
  initStore();
  initController(rig.api);
  return render(rig.api.react.createElement(CapturePanel));
}

const slider = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

afterEach(() => {
  cleanup();
  disposeController();
});

describe("CapturePanel", () => {
  it("shows the toggle on, the defaults and the ISO's sensitivity for an untouched RAW", () => {
    mount();
    expect((screen.getByLabelText("Capture sharpening") as HTMLInputElement).checked).toBe(true);
    expect(slider("Iterations").value).toBe("8");
    expect(slider("Radius").value).toBe("0.5");
    expect(slider("Contrast sensitivity").value).toBe("0.27");
    expect(slider("Corner boost").value).toBe("0");
    expect(screen.queryByLabelText("Sharp centre")).toBeNull();
    expect(screen.queryByText(RADIUS_HINT)).toBeNull();
    expect(slider("Radius").closest("[title]")?.getAttribute("title")).toBe(RADIUS_HINT);
    expect(screen.getByTestId("capture-controls").parentElement?.hasAttribute("title")).toBe(false);
    expect(screen.getByTestId("capture-controls").style.pointerEvents).toBe("auto");
  });

  it("writes a slider live and commits on release, dropping auto for Radius", () => {
    mount();
    fireEvent.change(slider("Radius"), { target: { value: "0.8" } });
    expect(rig.develop.getState().paramBag).toMatchObject({ [KEY.radius]: 0.8, [KEY.maskRadius]: 0.8, [KEY.auto]: 0, [KEY.on]: 1 });
    expect(rig.commits).toEqual([]);
    fireEvent.mouseUp(slider("Radius"));
    expect(rig.commits).toEqual(["Capture sharpening Radius"]);
  });

  it("keeps the Radius slider mounted when its first drag clears auto, so the drag can commit", () => {
    mount();
    const el = slider("Radius");
    fireEvent.change(el, { target: { value: "0.8" } });
    expect(el.isConnected).toBe(true);
    fireEvent.mouseUp(el);
    expect(rig.commits).toEqual(["Capture sharpening Radius"]);
    const sens = slider("Contrast sensitivity");
    fireEvent.change(sens, { target: { value: "0.4" } });
    expect(sens.isConnected).toBe(true);
  });

  it("keeps auto when Iterations moves, and shows Sharp centre once Corner boost is up", () => {
    mount();
    fireEvent.change(slider("Iterations"), { target: { value: "12" } });
    expect(rig.develop.getState().paramBag).toMatchObject({ [KEY.iterations]: 12, [KEY.draws]: 24, [KEY.auto]: 1 });
    fireEvent.change(slider("Corner boost"), { target: { value: "0.5" } });
    expect(slider("Sharp centre")).toBeTruthy();
  });

  it("turns the effect off and on with one commit each", () => {
    mount();
    fireEvent.click(screen.getByLabelText("Capture sharpening"));
    expect(rig.develop.getState().paramBag).toMatchObject({ [KEY.on]: 0, [KEY.maskOn]: 0, [KEY.draws]: 0 });
    fireEvent.click(screen.getByLabelText("Capture sharpening"));
    expect(rig.develop.getState().paramBag).toMatchObject({ [KEY.on]: 1, [KEY.draws]: 16 });
    expect(rig.commits).toEqual(["Capture sharpening off", "Capture sharpening on"]);
  });

  it("badges automatic values as measured, set from the photo, or default", () => {
    mount();
    // The ISO set the sensitivity; the radius waits for a measurement.
    expect(screen.getAllByTestId("badge").map((b) => b.textContent)).toEqual(["default", "auto"]);
    act(() => store().getState().setEstimate({ radius: 0.62, sensitivity: 0.28, measured: true }));
    expect(screen.getAllByTestId("badge").map((b) => b.textContent)).toEqual(["auto", "auto"]);
    fireEvent.change(slider("Contrast sensitivity"), { target: { value: "0.4" } });
    expect(screen.queryAllByTestId("badge")).toHaveLength(0);
  });

  it("badges a radius stored by an earlier session as automatic", () => {
    mount({ [KEY.radius]: 0.7 });
    expect(screen.getAllByTestId("badge").map((b) => b.textContent)).toEqual(["auto", "auto"]);
  });

  it("tells a JPEG it is RAW only in a tooltip and disables the controls", () => {
    mount({}, "image/jpeg");
    expect(screen.queryByText(RAW_ONLY)).toBeNull();
    expect(screen.getByTestId("capture-controls").parentElement?.getAttribute("title")).toBe(RAW_ONLY);
    expect(screen.getByTestId("capture-controls").style.pointerEvents).toBe("none");
  });

  it("sets the view while Alt is held on Contrast sensitivity and on Corner boost", () => {
    mount();
    fireEvent.mouseDown(slider("Contrast sensitivity"), { altKey: true });
    expect(store().getState().view).toBe(1);
    fireEvent.mouseLeave(slider("Contrast sensitivity"));
    expect(store().getState().view).toBe(0);
    fireEvent.mouseDown(slider("Corner boost"), { altKey: true });
    expect(store().getState().view).toBe(2);
  });

  it("offers Auto once the photo's full decode is bound", async () => {
    mount();
    const auto = screen.getByText("Auto") as HTMLButtonElement;
    expect(auto.disabled).toBe(true);
    expect(auto.title).toBe("Needs the photo's full decode");
    await act(async () => {
      rig.develop.setState({ sourceSize: { width: 10, height: 10, fullWidth: 10, fullHeight: 10, native: true } });
    });
    expect(auto.disabled).toBe(false);
  });

  it("follows a change to the autoApply setting on an untouched RAW", () => {
    mount();
    act(() => rig.setSetting("autoApply", false));
    expect((screen.getByLabelText("Capture sharpening") as HTMLInputElement).checked).toBe(false);
  });
});
