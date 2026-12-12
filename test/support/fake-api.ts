// A stand-in Safelight API over real React and zustand: the develop store holds
// a param bag and the source state and records commits; the catalogue store holds
// photos; settings fire their change listeners; captures, the source sample and
// every registration are recorded. The ui kit and the Slider are plain DOM so
// Testing Library finds controls by their labels.

import * as React from "react";
import { create, type StateCreator, type StoreApi } from "zustand";
import type {
  BadgeProps,
  ButtonProps,
  CatalogPhoto,
  DevelopParams,
  DevelopState,
  ExifData,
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
  ToggleProps,
  UIKit,
} from "../../src/safelight";

export type CaptureOptions = NonNullable<Parameters<SafelightAPI["develop"]["captureFrame"]>[1]>;

/** The photo fields the extension reads; the rest of a catalogue record is never touched. */
export interface PhotoStub {
  id: string;
  mimeType: string;
  exif: Partial<ExifData>;
}

/** The develop store fields the extension reads and the actions it calls. */
export type FakeDevelopState = Pick<
  DevelopState,
  | "photoId"
  | "params"
  | "previewParams"
  | "previewParamBag"
  | "paramBag"
  | "histogram"
  | "sourceSize"
  | "setDynParam"
  | "setDynParams"
  | "updateMaskBag"
  | "commitEdit"
>;

interface FakeCatalogState {
  photos: CatalogPhoto[];
}

const e = React.createElement;

const ui = {
  Button: ({ variant: _variant, size: _size, active, full: _full, children, ...rest }: ButtonProps) =>
    e("button", { type: "button", "aria-pressed": active, ...rest }, children),
  Toggle: ({ checked, onChange, label, ariaLabel, title, disabled }: ToggleProps) =>
    e(
      "label",
      { title },
      e("input", {
        type: "checkbox",
        checked,
        disabled,
        "aria-label": ariaLabel ?? (typeof label === "string" ? label : undefined),
        onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(ev.target.checked),
      }),
      label,
    ),
  Badge: ({ children }: BadgeProps) => e("span", { "data-testid": "badge" }, children),
  Row: ({ children, style }: RowProps) => e("div", { "data-kit": "row", style }, children),
  Stack: ({ children, style }: StackProps) => e("div", { "data-kit": "stack", style }, children),
} as unknown as UIKit;

const Slider = ({ label, value, onChange, onCommit, onModifierPreview, min, max, step, title, disabled }: SliderProps) =>
  e(
    "div",
    { "data-testid": "slider-row", title },
    e("input", {
      type: "range",
      "aria-label": label,
      // The prop as given: jsdom snaps a range input's own value to its step.
      "data-value": String(value),
      value,
      min,
      max,
      step,
      disabled,
      onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(Number(ev.target.value)),
      onMouseUp: onCommit,
      onKeyUp: onCommit,
      // Alt+pointer-down previews, Alt released ends it; the real Slider tracks the modifier live.
      onMouseDown: (ev: React.MouseEvent) => onModifierPreview?.(ev.altKey),
      onMouseLeave: () => onModifierPreview?.(false),
    }),
  );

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
  develop: StoreApi<FakeDevelopState>;
  catalog: StoreApi<FakeCatalogState>;
  ui: UIKit;
  commits: string[];
  /** The detail each commit gave, in step with `commits`. */
  details: (string | undefined)[];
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
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** The interface's language and the extension's messages in it; English when left out. */
export interface FakeLanguage {
  language?: string;
  messages?: Record<string, string>;
}

/** Fills `{name}` placeholders the way core does; plural forms aren't needed here. */
const fill = (text: string, values?: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

export function fakeApi(
  bag: Record<string, unknown> = {},
  photos: PhotoStub[] = [{ id: "p1", mimeType: "image/x-nikon-nef", exif: { iso: 100 } }],
  frames?: () => Promise<ImageBitmap>,
  { language = "en", messages = {} }: FakeLanguage = {},
): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const commits: string[] = [];
  const details: (string | undefined)[] = [];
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
  const develop = create<FakeDevelopState>()((set) => ({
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
    commitEdit: async (label, options) => {
      commits.push(label);
      details.push(options?.detail);
    },
  }));
  const catalog = create<FakeCatalogState>()(() => ({ photos: photos as unknown as CatalogPhoto[] }));
  const rig: Rig = {
    api: undefined as unknown as SafelightAPI,
    develop,
    catalog,
    ui,
    commits,
    details,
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
    asked,
  };
  rig.api = {
    version: 1,
    extensionId: "capture-sharpening",
    react: React,
    registerProcessingStage: (c: ProcessingStageContribution) => void stages.push(c),
    unregisterProcessingStage: (id: string) => void unregisteredStages.push(id),
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerSlot: (c: SlotContribution) => void slots.push(c),
    unregisterSlot: (id: string) => void unregisteredSlots.push(id),
    registerSettings: (c: SettingsContribution) => void settingsSections.push(c),
    settings: {
      get: <T,>(key: string, fallback: T): T => (settings.has(key) ? (settings.get(key) as T) : fallback),
      set: (key: string, value: unknown) => rig.setSetting(key, value),
      onChange: (cb: (key: string, value: unknown) => void) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    },
    i18n: {
      t,
      useT: () => t,
      language: () => language,
      useLanguage: () => language,
      onChange: () => () => {},
    },
    components: { Slider },
    ui,
    stores: {
      create: <T,>(init: StateCreator<T>) => create<T>()(init),
      useDevelopStore: develop,
      useCatalogStore: catalog,
    },
    cursors: { resolve: (token: string) => token },
    develop: {
      useDevelopOverlay: () => ({ rect: overlay.rect, imageRect: overlay.imageRect === undefined ? overlay.rect : overlay.imageRect, nonce: overlay.nonce }),
      captureFrame: (_params: DevelopParams, options?: CaptureOptions) => {
        captures.push(options ?? {});
        return (frames ?? never)();
      },
      renderPhotoFrame: () => Promise.resolve(null),
      useParamScope: () => ({
        maskId: null,
        getParam: (key: string) => develop.getState().paramBag[key],
        getParams: () => develop.getState().paramBag,
        setParams: (patch: Record<string, unknown>) => develop.getState().setDynParams(patch),
        commit: (label: string) => void develop.getState().commitEdit(label),
      }),
      readSourceSample: () => {
        rig.sampleReads++;
        return Promise.resolve(rig.sample);
      },
    },
  } as unknown as SafelightAPI;
  return rig;
}
