// A stand-in Safelight API over real React and zustand: the develop store holds
// a param bag and the source state and records commits; the catalogue store holds
// photos; settings fire their change listeners; captures, the source sample and
// every registration are recorded. The ui kit and the Slider are plain DOM so
// Testing Library finds controls by their labels.

import * as React from "react";
import { create } from "zustand";
import type {
  BadgeProps,
  ButtonProps,
  CaptureOptions,
  CatalogPhoto,
  CatalogStoreState,
  DevelopParams,
  DevelopStoreState,
  OverlayRect,
  PanelContribution,
  ProcessingStageContribution,
  RowProps,
  SafelightAPI,
  SettingsContribution,
  SliderProps,
  SlotContribution,
  SourceSample,
  StackProps,
  StateCreator,
  StoreApi,
  ToggleProps,
  UiKit,
} from "../../src/safelight";

const e = React.createElement;

const ui = {
  Button: ({ variant: _variant, size: _size, active, full: _full, children, ...rest }: ButtonProps) =>
    e("button", { type: "button", "aria-pressed": active, ...rest }, children),
  Toggle: ({ checked, onChange, label, ariaLabel }: ToggleProps) =>
    e(
      "label",
      null,
      e("input", {
        type: "checkbox",
        checked,
        "aria-label": ariaLabel ?? (typeof label === "string" ? label : undefined),
        onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(ev.target.checked),
      }),
      label,
    ),
  Badge: ({ children }: BadgeProps) => e("span", { "data-testid": "badge" }, children),
  Row: ({ children }: RowProps) => e("div", null, children),
  Stack: ({ children }: StackProps) => e("div", null, children),
} as unknown as UiKit;

const Slider = ({ label, value, onChange, onCommit, onModifierPreview, min, max, step }: SliderProps) =>
  e("input", {
    type: "range",
    "aria-label": label,
    value,
    min,
    max,
    step,
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(Number(ev.target.value)),
    onMouseUp: onCommit,
    onKeyUp: onCommit,
    // Alt+pointer-down previews, Alt released ends it; the real Slider tracks the modifier live.
    onMouseDown: (ev: React.MouseEvent) => onModifierPreview?.(ev.altKey),
    onMouseLeave: () => onModifierPreview?.(false),
  });

const PARAMS = {} as unknown as DevelopParams;

export function fakeBitmap(width = 2, height = 2, close: () => void = () => undefined): ImageBitmap {
  return { width, height, close } as ImageBitmap;
}

/** A flat RGBA sample of `value` in every channel, alpha 1. */
export function flatSample(width: number, height: number, value: number): SourceSample {
  const data = new Float32Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value;
    data[i * 4 + 3] = 1;
  }
  return { data, width, height, x: 0, y: 0, sourceWidth: width * 3, sourceHeight: height * 3 };
}

export interface Rig {
  api: SafelightAPI;
  develop: StoreApi<DevelopStoreState>;
  catalog: StoreApi<CatalogStoreState>;
  ui: UiKit;
  commits: string[];
  /** The options of each captureFrame call. */
  captures: CaptureOptions[];
  settings: Map<string, unknown>;
  /** Changes a setting and fires the listeners, as the host does from Preferences. */
  setSetting(key: string, value: unknown): void;
  /** What readSourceSample answers. */
  sample: SourceSample | null;
  sampleReads: number;
  overlay: { rect: OverlayRect | null; imageRect?: OverlayRect | null; nonce: number };
  stages: ProcessingStageContribution[];
  panels: PanelContribution[];
  slots: SlotContribution[];
  settingsSections: SettingsContribution[];
  unregisteredStages: string[];
  unregisteredSlots: string[];
}

export function fakeApi(
  bag: Record<string, unknown> = {},
  photos: CatalogPhoto[] = [{ id: "p1", mimeType: "image/x-nikon-nef", exif: { iso: 100 } }],
  frames?: () => Promise<ImageBitmap>,
): Rig {
  const commits: string[] = [];
  const captures: CaptureOptions[] = [];
  const settings = new Map<string, unknown>();
  const listeners = new Set<(key: string, value: unknown) => void>();
  const overlay: Rig["overlay"] = { rect: null, nonce: 0 };
  const stages: ProcessingStageContribution[] = [];
  const panels: PanelContribution[] = [];
  const slots: SlotContribution[] = [];
  const settingsSections: SettingsContribution[] = [];
  const unregisteredStages: string[] = [];
  const unregisteredSlots: string[] = [];
  const never = () => new Promise<ImageBitmap>(() => undefined);
  const develop: StoreApi<DevelopStoreState> = create<DevelopStoreState>()((set) => ({
    photoId: "p1",
    params: PARAMS,
    previewParams: null,
    previewParamBag: null,
    paramBag: bag,
    histogram: null,
    sourceSize: { width: 0, height: 0, fullWidth: 0, fullHeight: 0, native: false },
    setDynParam: (key, value) => set((s) => ({ paramBag: { ...s.paramBag, [key]: value } })),
    setDynParams: (patch) => set((s) => ({ paramBag: { ...s.paramBag, ...patch } })),
    updateMaskBag: () => undefined,
    commitEdit: async (label) => {
      commits.push(label);
    },
  }));
  const catalog: StoreApi<CatalogStoreState> = create<CatalogStoreState>()(() => ({ photos }));
  const rig: Rig = {
    api: undefined as unknown as SafelightAPI,
    develop,
    catalog,
    ui,
    commits,
    captures,
    settings,
    setSetting: (key, value) => {
      settings.set(key, value);
      for (const l of listeners) l(key, value);
    },
    sample: null,
    sampleReads: 0,
    overlay,
    stages,
    panels,
    slots,
    settingsSections,
    unregisteredStages,
    unregisteredSlots,
  };
  rig.api = {
    version: 1,
    extensionId: "capture-sharpening",
    react: React,
    registerProcessingStage: (c) => void stages.push(c),
    unregisterProcessingStage: (id) => void unregisteredStages.push(id),
    registerPanel: (c) => void panels.push(c),
    registerSlot: (c) => void slots.push(c),
    unregisterSlot: (id) => void unregisteredSlots.push(id),
    registerSettings: (c) => void settingsSections.push(c),
    settings: {
      get: <T,>(key: string, fallback: T): T => (settings.has(key) ? (settings.get(key) as T) : fallback),
      set: (key, value) => rig.setSetting(key, value),
      onChange: (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    },
    components: { Slider },
    ui,
    stores: {
      create: <T,>(init: StateCreator<T>) => create<T>()(init),
      useDevelopStore: develop,
      useCatalogStore: catalog,
    },
    cursors: { resolve: (token) => token },
    develop: {
      useDevelopOverlay: () => ({ rect: overlay.rect, imageRect: overlay.imageRect === undefined ? overlay.rect : overlay.imageRect, nonce: overlay.nonce }),
      captureFrame: (_params, options) => {
        captures.push(options ?? {});
        return (frames ?? never)();
      },
      renderPhotoFrame: () => Promise.resolve(null),
      useParamScope: () => ({
        maskId: null,
        getParam: (key) => develop.getState().paramBag[key],
        getParams: () => develop.getState().paramBag,
        setParams: (patch) => develop.getState().setDynParams(patch),
        commit: (label) => void develop.getState().commitEdit(label),
      }),
      readSourceSample: () => {
        rig.sampleReads++;
        return Promise.resolve(rig.sample);
      },
    },
  } as SafelightAPI;
  return rig;
}
