// @vitest-environment jsdom
// The panel: the toggle and sliders write the bag live and commit on release,
// Radius and Contrast sensitivity drop `auto` when dragged, a badge says
// whether the automatic values are measured or the default, a non-RAW photo
// gets the RAW-only tooltip, and Alt-dragging sets the view the overlay paints.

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
    const tip = (label: string) => slider(label).closest("[data-testid=slider-row]")?.getAttribute("title") ?? null;
    expect(tip("Radius")).toBe(RADIUS_HINT);
    expect(tip("Iterations")).toBeNull();
    expect(screen.getAllByRole("slider").some((s) => (s as HTMLInputElement).disabled)).toBe(false);
    expect((screen.getByLabelText("Capture sharpening") as HTMLInputElement).disabled).toBe(false);
    expect(screen.getByLabelText("Capture sharpening").closest("label")?.hasAttribute("title")).toBe(false);
    expect(document.querySelector("[style*='pointer-events']")).toBeNull();
  });

  it("writes a slider live and commits on release, dropping auto for Radius", () => {
    mount();
    fireEvent.change(slider("Radius"), { target: { value: "0.8" } });
    expect(rig.develop.getState().paramBag).toMatchObject({ [KEY.radius]: 0.8, [KEY.maskRadius]: 0.8, [KEY.auto]: 0, [KEY.on]: 1 });
    expect(rig.commits).toEqual([]);
    fireEvent.mouseUp(slider("Radius"));
    expect(rig.commits).toEqual(["Capture sharpening Radius"]);
  });

  it("shows the estimates while auto is on, and takes them over as the manual values when a drag clears auto", () => {
    mount({ [KEY.radius]: 0.9, [KEY.autoRadius]: 0.64, [KEY.maskAutoRadius]: 0.64 });
    expect(slider("Radius").dataset.value).toBe("0.64");
    expect(slider("Contrast sensitivity").dataset.value).toBe("0.27");
    fireEvent.change(slider("Contrast sensitivity"), { target: { value: "0.4" } });
    expect(rig.develop.getState().paramBag).toMatchObject({
      [KEY.auto]: 0,
      [KEY.maskAuto]: 0,
      [KEY.sensitivity]: 0.4,
      [KEY.radius]: 0.64,
      [KEY.maskRadius]: 0.64,
    });
    expect(slider("Radius").dataset.value).toBe("0.64");
  });

  it("keeps the manual values when a slider that leaves auto on moves", () => {
    mount({ [KEY.autoRadius]: 0.64, [KEY.maskAutoRadius]: 0.64 });
    fireEvent.change(slider("Iterations"), { target: { value: "12" } });
    const bag = rig.develop.getState().paramBag;
    expect(bag).toMatchObject({ [KEY.iterations]: 12, [KEY.auto]: 1, [KEY.radius]: 0.5, [KEY.sensitivity]: 0.32 });
    expect(bag[KEY.autoRadius]).toBe(0.64);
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

  it("badges the automatic values outside the slider rows, naming each one's source in its tooltip", () => {
    mount();
    const badge = () => screen.queryByTestId("badge");
    const tip = () => badge()?.closest("[title]")?.getAttribute("title");
    // The ISO set the sensitivity; the radius waits for a measurement.
    expect(badge()?.textContent).toBe("default");
    expect(tip()).toBe("Radius: default. Contrast sensitivity: auto.");
    expect(slider("Radius").parentElement?.querySelector("[data-testid=badge]")).toBeNull();
    act(() => store().getState().setEstimate({ radius: 0.62, sensitivity: 0.28, measured: true }));
    expect(badge()?.textContent).toBe("auto");
    expect(tip()).toBe("Radius: auto. Contrast sensitivity: auto.");
    fireEvent.change(slider("Contrast sensitivity"), { target: { value: "0.4" } });
    expect(badge()).toBeNull();
  });

  it("badges a radius stored by an earlier session as automatic", () => {
    mount({ [KEY.radius]: 0.7 });
    expect(screen.getAllByTestId("badge").map((b) => b.textContent)).toEqual(["auto"]);
  });

  it("badges a held estimate as automatic", () => {
    mount({ [KEY.autoRadius]: 0.64 });
    expect(screen.getAllByTestId("badge").map((b) => b.textContent)).toEqual(["auto"]);
  });

  it("hands the sliders values on their steps", () => {
    mount({ [KEY.radius]: 0.5372, [KEY.boost]: 0.12345 });
    expect(slider("Radius").dataset.value).toBe("0.54");
    expect(slider("Corner boost").dataset.value).toBe("0.12");
  });

  // Core panels inset their content 12 px (Panel's px-3 py-3), as the
  // extensions' panels do; with Larger text the toggle row wraps rather than
  // squeezing its label onto two lines.
  it("insets the content as the core panels do and lets the toggle row wrap", () => {
    const { container } = mount();
    const outer = container.querySelector("[data-kit=stack]") as HTMLElement;
    expect(outer.style.padding).toBe("12px");
    const toggleRow = screen.getByLabelText("Capture sharpening").closest("[data-kit=row]") as HTMLElement;
    expect(toggleRow.style.flexWrap).toBe("wrap");
  });

  it("tells a JPEG it is RAW only in each control's tooltip and disables the controls", () => {
    mount({}, "image/jpeg");
    expect(screen.queryByText(RAW_ONLY)).toBeNull();
    const sliders = screen.getAllByRole("slider") as HTMLInputElement[];
    expect(sliders.map((s) => s.disabled)).toEqual(sliders.map(() => true));
    expect(sliders.map((s) => s.closest("[data-testid=slider-row]")?.getAttribute("title"))).toEqual(sliders.map(() => RAW_ONLY));
    const toggle = screen.getByLabelText("Capture sharpening") as HTMLInputElement;
    expect(toggle.disabled).toBe(true);
    expect(toggle.closest("label")?.getAttribute("title")).toBe(RAW_ONLY);
    const auto = screen.getByText("Auto") as HTMLButtonElement;
    expect(auto.disabled).toBe(true);
    expect(auto.title).toBe(RAW_ONLY);
    expect(document.querySelector("[style*='pointer-events']")).toBeNull();
    const badge = screen.getByTestId("badge").closest("[title]") as HTMLElement;
    expect(badge.title).toBe(RAW_ONLY);
    expect(badge.style.opacity).toBe("0.45");
  });

  it("leaves the badge at full strength on a RAW photo", () => {
    mount();
    expect((screen.getByTestId("badge").closest("[title]") as HTMLElement).style.opacity).toBe("");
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
