// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// The Develop panel: the enable toggle, darktable's five controls, the Auto
// button and the badges that say whether Radius and Contrast sensitivity are
// automatic (measured, from the ISO, or stored by an earlier session) or the
// default; a value set by hand has none. Sliders write the bag live and commit
// on release; Alt/Ctrl-drag on Contrast sensitivity shows the blend mask and on
// the corner controls the radius map (Overlay.ts). A rendered file gets one
// line instead: capture sharpening is for sensor data.

import type { CSSProperties, ReactElement } from "react";
import { autoApply, runAuto } from "./controller";
import { KEY, RANGE, deriveAll, readParams, type Params } from "./params";
import { api, h } from "./runtime";
import { store, type ViewMode } from "./store";

export const RAW_ONLY = "Capture sharpening applies to RAW photos only.";
/** Auto measures the native sample, which only the photo's live decode carries. */
export const NEEDS_DECODE = "Needs the photo's full decode";
export const RADIUS_HINT = "Typical 0.5 to 0.8. Raising it well above the measured value makes halos.";

export interface SliderSpec {
  key: keyof Pick<Params, "iterations" | "radius" | "sensitivity" | "boost" | "center">;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  /** Dragging it makes the value the user's: `auto` goes off. */
  clearsAuto?: boolean;
  /** The view an Alt/Ctrl-drag shows. */
  view?: ViewMode;
  /** Shown only while Corner boost is above 0. */
  needsBoost?: boolean;
}

export const SLIDERS: SliderSpec[] = [
  { key: "iterations", label: "Iterations", ...RANGE.iterations, defaultValue: 8 },
  { key: "radius", label: "Radius", ...RANGE.radius, defaultValue: 0.5, clearsAuto: true },
  { key: "sensitivity", label: "Contrast sensitivity", ...RANGE.sensitivity, defaultValue: 0.32, clearsAuto: true, view: 1 },
  { key: "boost", label: "Corner boost", ...RANGE.boost, defaultValue: 0, view: 2 },
  { key: "center", label: "Sharp centre", ...RANGE.center, defaultValue: 0, view: 2, needsBoost: true },
];

const BADGED: CSSProperties = { display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: "4px" };

export function CapturePanel(): ReactElement {
  const a = api();
  const Slider = a.components.Slider;
  const { Button, Toggle, Row, Stack, Badge } = a.ui;
  const dev = a.stores.useDevelopStore;
  const paramBag = dev((s) => s.paramBag);
  const native = dev((s) => s.sourceSize.native);
  const isRaw = store()((s) => s.isRaw);
  const estimate = store()((s) => s.estimate);
  const busy = store()((s) => s.busy);
  // Subscribed for the re-render alone: readParams below reads autoApply, which
  // lives in the settings, not in a store.
  store()((s) => s.settingsVersion);
  const p = readParams(paramBag, autoApply());

  const write = (next: Params) => dev.getState().setDynParams(deriveAll(next));
  const commit = (label: string) => void dev.getState().commitEdit(label);
  const current = () => readParams(dev.getState().paramBag, autoApply());

  // A value in the bag while auto is on was written automatically: from the
  // ISO before the decode binds, or by an earlier session's measurement.
  const automatic = (spec: SliderSpec) => estimate?.measured === true || typeof paramBag[KEY[spec.key]] === "number";
  const badge = (spec: SliderSpec) =>
    p.auto && spec.clearsAuto ? h(Badge, { key: `${spec.key}-badge`, children: automatic(spec) ? "auto" : "default" }) : null;

  const slider = (spec: SliderSpec) => {
    const control = h(Slider, {
      key: spec.key,
      label: spec.label,
      value: p[spec.key],
      min: spec.min,
      max: spec.max,
      step: spec.step,
      defaultValue: spec.defaultValue,
      onChange: (v: number) => write({ ...current(), [spec.key]: v, ...(spec.clearsAuto ? { auto: false } : {}) }),
      onCommit: () => commit(`Capture sharpening ${spec.label}`),
      onModifierPreview: spec.view ? (active: boolean) => store().getState().setView(active ? spec.view! : 0) : undefined,
    });
    // The row's presence follows the spec, never `auto`: swapping the element
    // when the badge goes would remount the Slider and end a drag in progress.
    return spec.clearsAuto
      ? h("div", { key: `${spec.key}-row`, style: BADGED, title: spec.key === "radius" ? RADIUS_HINT : undefined }, control, badge(spec))
      : control;
  };

  const controls = h(
    "div",
    {
      "data-testid": "capture-controls",
      style: { display: "flex", flexDirection: "column", gap: "1px", pointerEvents: isRaw ? "auto" : "none", opacity: isRaw ? 1 : 0.5 },
    },
    h(
      Row,
      { gap: 8, style: { marginBottom: "4px" } },
      h(Toggle, {
        checked: p.on,
        label: "Capture sharpening",
        onChange: (on: boolean) => {
          write({ ...current(), on });
          commit(on ? "Capture sharpening on" : "Capture sharpening off");
        },
      }),
      h(
        Button,
        {
          size: "sm",
          disabled: busy || !isRaw || !native,
          title: isRaw && !native ? NEEDS_DECODE : undefined,
          style: { marginLeft: "auto" },
          onClick: () => void runAuto(),
        },
        "Auto",
      ),
    ),
    ...SLIDERS.filter((s) => !s.needsBoost || p.boost > 0).map(slider),
  );

  return h(
    Stack,
    { gap: 6, style: { padding: "6px 8px 8px" } },
    h("div", { title: isRaw ? undefined : RAW_ONLY }, controls),
  );
}
