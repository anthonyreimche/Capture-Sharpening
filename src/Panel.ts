// Capture Sharpening, a Safelight extension (GPL-3.0-or-later).
// The Develop panel: darktable's five controls, the Auto
// button and the badge that says whether Radius and Contrast sensitivity are
// automatic (measured, from the ISO, or stored by an earlier session) or the
// default; values set by hand have none. While auto is on, Radius and Contrast
// sensitivity show the estimates the photo renders with, and dragging either
// takes both over as the manual values. Sliders write the bag live and commit
// on release; Alt/Ctrl-drag on Contrast sensitivity shows the blend mask and on
// the corner controls the radius map (Overlay.ts). A rendered file gets every
// control disabled, each with a tooltip: capture sharpening is for sensor data.

import type { ReactElement } from "react";
import { autoApply, runAuto } from "./controller";
import { KEY, RANGE, deriveAll, effectiveParams, holdsEstimate, readParams, type Params } from "./params";
import { api, h } from "./runtime";
import { store, type ViewMode } from "./store";

export const RAW_ONLY = "Capture sharpening applies to RAW photos only.";
/** Auto measures the native sample, which only the photo's live decode carries. */
export const NEEDS_DECODE = "Needs the photo's full decode";
/** The panel switch's reason to stay off: a rendered file has no sensor data. */
export function useRawOnly(): string | undefined {
  const isRaw = store()((s) => s.isRaw);
  const t = api().i18n.useT();
  return isRaw ? undefined : t(RAW_ONLY);
}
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
  /** The computed key that holds its estimate. */
  estimateKey?: string;
  /** The view an Alt/Ctrl-drag shows. */
  view?: ViewMode;
  /** Shown only while Corner boost is above 0. */
  needsBoost?: boolean;
}

/** The slider whose drag turned auto off, so its commit says both changes. */
let autoDropped: { label: string; value: number } | null = null;

export const SLIDERS: SliderSpec[] = [
  { key: "iterations", label: "Iterations", ...RANGE.iterations, defaultValue: 8 },
  { key: "radius", label: "Radius", ...RANGE.radius, defaultValue: 0.5, clearsAuto: true, estimateKey: KEY.autoRadius },
  { key: "sensitivity", label: "Contrast sensitivity", ...RANGE.sensitivity, defaultValue: 0.32, clearsAuto: true, estimateKey: KEY.autoSensitivity, view: 1 },
  { key: "boost", label: "Corner boost", ...RANGE.boost, defaultValue: 0, view: 2 },
  { key: "center", label: "Sharp centre", ...RANGE.center, defaultValue: 0, view: 2, needsBoost: true },
];

export function CapturePanel(): ReactElement {
  const a = api();
  const Slider = a.components.Slider;
  const { Button, Row, Stack, Badge } = a.ui;
  const dev = a.stores.useDevelopStore;
  const paramBag = dev((s) => s.paramBag);
  const native = dev((s) => s.sourceSize.native);
  const isRaw = store()((s) => s.isRaw);
  const estimate = store()((s) => s.estimate);
  const busy = store()((s) => s.busy);
  const t = a.i18n.useT();
  // Subscribed for the re-render alone: readParams below reads autoApply, which
  // lives in the settings, not in a store.
  store()((s) => s.settingsVersion);
  const p = effectiveParams(paramBag, autoApply());

  const write = (next: Params) => dev.getState().setDynParams(deriveAll(next));
  const commit = (label: string) => {
    const detail = autoDropped ? `${autoDropped.label} ${autoDropped.value} · Auto off` : undefined;
    autoDropped = null;
    void dev.getState().commitEdit(label, detail ? { detail } : undefined);
  };
  const current = () => readParams(dev.getState().paramBag, autoApply());
  const shown = () => effectiveParams(dev.getState().paramBag, autoApply());

  // While auto is on, a value in the bag was written automatically: an
  // estimate (from the ISO before the decode binds, or measured), or one an
  // earlier release stored in the slider's own key.
  const automatic = (spec: SliderSpec) =>
    estimate?.measured === true || (spec.estimateKey !== undefined && holdsEstimate(paramBag, spec.estimateKey)) || typeof paramBag[KEY[spec.key]] === "number";
  const autoSpecs = SLIDERS.filter((s) => s.clearsAuto);
  const badge = p.auto
    ? h(
        "span",
        // The kit's Badge has no disabled state; 0.45 is the kit's disabled dimming.
        isRaw
          ? { title: autoSpecs.map((s) => t(automatic(s) ? "{control}: auto." : "{control}: default.", { control: t(s.label) })).join(" ") }
          : { title: t(RAW_ONLY), style: { opacity: 0.45 } },
        h(Badge, { children: t(autoSpecs.every(automatic) ? "auto" : "default") }),
      )
    : null;

  const slider = (spec: SliderSpec) =>
    h(Slider, {
      key: spec.key,
      label: t(spec.label),
      title: isRaw ? (spec.key === "radius" ? t(RADIUS_HINT) : undefined) : t(RAW_ONLY),
      disabled: !isRaw,
      value: p[spec.key],
      min: spec.min,
      max: spec.max,
      step: spec.step,
      defaultValue: spec.defaultValue,
      onChange: (v: number) => {
        if (spec.clearsAuto && (autoDropped || shown().auto)) autoDropped = { label: spec.label, value: v };
        write(spec.clearsAuto ? { ...shown(), [spec.key]: v, auto: false } : { ...current(), [spec.key]: v });
      },
      // Undo's step names are stored with the edit, so they stay English.
      onCommit: () => commit(`Capture sharpening ${spec.label}`),
      onModifierPreview: spec.view ? (active: boolean) => store().getState().setView(active ? spec.view! : 0) : undefined,
    });

  return h(
    Stack,
    { gap: 6, style: { padding: 12 } },
    h(
      Row,
      { gap: 6, style: { flexWrap: "wrap", justifyContent: "flex-end" } },
      badge,
      h(
        Button,
        {
          size: "sm",
          disabled: busy || !isRaw || !native,
          title: !isRaw ? t(RAW_ONLY) : !native ? t(NEEDS_DECODE) : undefined,
          onClick: () => void runAuto(),
        },
        t("Auto"),
      ),
    ),
    h(Stack, { gap: 2 }, ...SLIDERS.filter((s) => !s.needsBoost || p.boost > 0).map(slider)),
  );
}
